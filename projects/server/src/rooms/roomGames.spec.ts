import { randomUUID } from 'node:crypto';
import type { BotPolicy } from 'bots';
import { buildContentRegistry } from 'content';
import type { RoomCommand } from 'protocol';
import { TAKEOVER_AWAY_MS } from '../game/gameRunner';
import { ManualScheduler } from '../game/testing';
import { createMemoryRepositories } from '../persistence/memory/memoryRepositories';
import { UserRecord } from '../persistence/records';
import { RoomService, RoomServiceDeps } from './roomService';
import { FakeConnection } from './testing';

const T0 = Date.parse('2026-10-13T12:00:00.000Z');
const LIMITS = { min: 2, max: 6 };
const registry = buildContentRegistry();
const code = (value: string) => expect.objectContaining({ code: value });
const failing: BotPolicy = {
  id: 'failing',
  decide: () => {
    throw new Error('bot bug');
  },
};

async function setup(options: Partial<RoomServiceDeps> = {}) {
  const repos = createMemoryRepositories();
  const scheduler = new ManualScheduler(T0);
  const logError = jest.fn();
  const rooms = new RoomService({
    repos,
    seatLimits: LIMITS,
    production: false,
    now: scheduler.clock,
    logError,
    registry,
    buildId: 'test-build',
    randomSeed: () => 1234,
    scheduler,
    startHoldMs: 0,
    ...options,
  });
  const registered = (name: string) =>
    repos.users.createRegistered({ email: `${name.toLowerCase()}-${randomUUID()}@example.com`, passwordHash: 'h', displayName: name, now: new Date(scheduler.now) });
  const guest = (name: string) => repos.users.createGuest({ displayName: name, now: new Date(scheduler.now) });
  const connect = async (user: UserRecord, roomId: string) => {
    const connection = new FakeConnection();
    const playerId = await rooms.connect(user, roomId, connection);
    return { user, connection, playerId };
  };
  type Seat = Awaited<ReturnType<typeof connect>>;
  const command = (seat: Seat, roomId: string, message: RoomCommand) => rooms.command(seat.user, roomId, seat.playerId, message);
  const start = (seat: Seat, roomId: string) => command(seat, roomId, { type: 'lobby.start' });
  // Ann (registered host) and Bo, both connected, in a two-seat room.
  const pair = async (bo: 'registered' | 'guest' = 'registered') => {
    const annUser = await registered('Ann');
    const boUser = bo === 'registered' ? await registered('Bo') : await guest('Bo');
    const roomId = await rooms.create(annUser, { seatCount: 2, rules: {}, displayName: 'Ann' });
    await rooms.join(boUser, roomId, 'Bo');
    return { roomId, a: await connect(annUser, roomId), b: await connect(boUser, roomId) };
  };
  // Ann (registered host, connected) and Bot 1 in a two-seat room.
  const withBot = async () => {
    const annUser = await registered('Ann');
    const roomId = await rooms.create(annUser, { seatCount: 2, rules: {}, displayName: 'Ann' });
    const a = await connect(annUser, roomId);
    await command(a, roomId, { type: 'lobby.addBot' });
    return { roomId, a };
  };
  // Ann (registered host, connected) with two bots in a Landlord room: sides Landlord, Peasant, Peasant.
  const landlordRoom = async () => {
    const annUser = await registered('Ann');
    const roomId = await rooms.create(annUser, { seatCount: 3, rules: {}, modeId: 'landlord', displayName: 'Ann' });
    const a = await connect(annUser, roomId);
    await command(a, roomId, { type: 'lobby.addBot' });
    await command(a, roomId, { type: 'lobby.addBot' });
    return { roomId, a };
  };
  // Ann (registered host, connected) with three bots in a Hulao Gate room: sides Lu Bu, Ally, Ally, Ally.
  const hulaoRoom = async () => {
    const annUser = await registered('Ann');
    const roomId = await rooms.create(annUser, { seatCount: 4, rules: {}, modeId: 'hulao-gate', displayName: 'Ann' });
    const a = await connect(annUser, roomId);
    for (let i = 0; i < 3; i += 1) await command(a, roomId, { type: 'lobby.addBot' });
    return { roomId, a };
  };
  // Whichever of these seats has moves offered now.
  const mover = (...seats: Seat[]) => seats.find((s) => (s.connection.game?.legalActions.length ?? 0) > 0)!;
  return { repos, rooms, scheduler, logError, registered, guest, connect, command, start, pair, withBot, landlordRoom, hulaoRoom, mover };
}

describe('RoomService games', () => {
  it('starts a full room for its host: seats drawn at random, and each member gets their own view', async () => {
    const { repos, pair, start } = await setup();
    const { roomId, a, b } = await pair();
    await start(a, roomId);
    const room = a.connection.room!;
    expect(room.status).toBe('playing');
    expect(room.members.map((m) => m.seatId).sort()).toEqual(['seat-0', 'seat-1']);
    const annSeat = room.members.find((m) => m.playerId === a.playerId)!.seatId!;
    expect(a.connection.game).toMatchObject({ seq: 0, logFrom: 0, paused: false });
    expect(a.connection.game!.view).not.toHaveProperty('rng');
    expect(a.connection.game!.view.players.find((p) => p.seatId === annSeat)?.name).toBe('Ann');
    expect([a, b].filter((s) => s.connection.game!.legalActions.length > 0)).toHaveLength(2);
    const [game] = await repos.games.listRunning();
    expect(game).toMatchObject({ roomId, seed: 1234, buildId: 'test-build', status: 'running' });
    expect(game.seats.map((s) => s.name).sort()).toEqual(['Ann', 'Bo']);
  });

  it('stores the judgment notice on every started game, while the room rules stay as chosen', async () => {
    const { repos, pair, start } = await setup();
    const { roomId, a } = await pair();
    await start(a, roomId);
    const [game] = await repos.games.listRunning();
    expect(game.rules).toEqual({ judgmentNotice: true, logPasses: true, partnerReward: true });
    expect(a.connection.room!.rules).toEqual({});
  });

  it('refuses to start a Landlord room whose sides are unbalanced, and it stays in the lobby', async () => {
    const { repos, command, start, landlordRoom } = await setup();
    const { roomId, a } = await landlordRoom();
    const bot = a.connection.room!.members[1];
    await command(a, roomId, { type: 'lobby.setSide', playerId: bot.playerId, side: 'landlord' });
    await expect(start(a, roomId)).rejects.toEqual(code('sides_unbalanced'));
    expect(a.connection.room!.status).toBe('lobby');
    expect(await repos.games.listRunning()).toEqual([]);
  });

  it('starts a Landlord room with the Landlord-side member as Landlord, and stores the seat but no choice', async () => {
    const { repos, command, start, landlordRoom } = await setup();
    const { roomId, a } = await landlordRoom();
    const bot = a.connection.room!.members[2];
    await command(a, roomId, { type: 'lobby.setSide', playerId: a.playerId, side: 'peasant' });
    await command(a, roomId, { type: 'lobby.setSide', playerId: bot.playerId, side: 'landlord' });
    await start(a, roomId);
    const botSeat = a.connection.room!.members.find((m) => m.playerId === bot.playerId)!.seatId!;
    const [game] = await repos.games.listRunning();
    expect(game.rules.landlordSeatId).toBe(botSeat);
    expect(game.rules).not.toHaveProperty('landlord');
    expect(a.connection.room!.rules).not.toHaveProperty('landlord');
    expect(a.connection.game!.view.seats.find((s) => s.id === botSeat)?.role).toBe('landlord');
  });

  it('starts a Hulao Gate room with the Lu Bu-side member as Lu Bu, and stores the seat but no choice', async () => {
    const { repos, command, start, hulaoRoom } = await setup();
    const { roomId, a } = await hulaoRoom();
    expect(a.connection.room!.members.map((m) => m.side)).toEqual(['lubu', 'ally', 'ally', 'ally']);
    const bot = a.connection.room!.members[3];
    await command(a, roomId, { type: 'lobby.setSide', playerId: a.playerId, side: 'ally' });
    await command(a, roomId, { type: 'lobby.setSide', playerId: bot.playerId, side: 'lubu' });
    await start(a, roomId);
    const botSeat = a.connection.room!.members.find((m) => m.playerId === bot.playerId)!.seatId!;
    const [game] = await repos.games.listRunning();
    expect(game.rules.lubuSeatId).toBe(botSeat);
    expect(game.rules).not.toHaveProperty('landlordSeatId');
    expect(a.connection.room!.rules).not.toHaveProperty('lubuSeatId');
    expect(a.connection.room!.status).toBe('playing');
  });

  it.each([
    ['two Lu Bu members', ['lubu', 'lubu', 'ally', 'ally']],
    ['no Lu Bu member', ['ally', 'ally', 'ally', 'ally']],
  ])('refuses to start a Hulao Gate room with %s, and it stays in the lobby', async (_name, sides) => {
    const { repos, command, start, hulaoRoom } = await setup();
    const { roomId, a } = await hulaoRoom();
    for (const [i, member] of a.connection.room!.members.entries()) await command(a, roomId, { type: 'lobby.setSide', playerId: member.playerId, side: sides[i] });
    await expect(start(a, roomId)).rejects.toEqual(code('sides_unbalanced'));
    expect(a.connection.room!.status).toBe('lobby');
    expect(await repos.games.listRunning()).toEqual([]);
  });

  it('refuses to start a Hulao Gate room with three members', async () => {
    const { repos, command, start, registered, connect, rooms } = await setup();
    const annUser = await registered('Ann');
    const roomId = await rooms.create(annUser, { seatCount: 4, rules: {}, modeId: 'hulao-gate', displayName: 'Ann' });
    const a = await connect(annUser, roomId);
    await command(a, roomId, { type: 'lobby.addBot' });
    await command(a, roomId, { type: 'lobby.addBot' });
    await expect(start(a, roomId)).rejects.toEqual(code('not_full'));
    expect(a.connection.room!.status).toBe('lobby');
    expect(await repos.games.listRunning()).toEqual([]);
  });

  it('keeps the sides when a game returns the room to the lobby', async () => {
    const { scheduler, command, start, landlordRoom } = await setup({ botPolicy: failing });
    const { roomId, a } = await landlordRoom();
    await command(a, roomId, { type: 'lobby.setSide', playerId: a.playerId, side: 'peasant' });
    await command(a, roomId, { type: 'lobby.setSide', playerId: a.connection.room!.members[1].playerId, side: 'landlord' });
    const before = a.connection.room!.members.map((m) => m.side);
    await start(a, roomId);
    await scheduler.runUntil(() => a.connection.room!.status === 'lobby');
    expect(a.connection.room!.members.map((m) => m.side)).toEqual(before);
  });

  it('deals a started game from the pack the room chose', async () => {
    const { repos, rooms, registered, guest, connect, start } = await setup();
    const annUser = await registered('Ann');
    const roomId = await rooms.create(annUser, { seatCount: 2, rules: {}, contentPackIds: ['identity'], displayName: 'Ann' });
    await rooms.join(await guest('Bo'), roomId, 'Bo');
    const a = await connect(annUser, roomId);
    await start(a, roomId);
    const [game] = await repos.games.listRunning();
    expect(game.rules).toEqual({ deck: 'identity', judgmentNotice: true, logPasses: true, partnerReward: true });
    expect(a.connection.room).toMatchObject({ rules: {}, modeId: 'guozhan', contentPackIds: ['identity'] });
  });

  it('refuses Start Game from a member who is not the host, and while a game runs', async () => {
    const { pair, start } = await setup();
    const { roomId, a, b } = await pair();
    await expect(start(b, roomId)).rejects.toEqual(code('not_host'));
    await start(a, roomId);
    await expect(start(a, roomId)).rejects.toEqual(code('in_progress'));
  });

  it('refuses Start Game until every seat is filled', async () => {
    const { rooms, registered, connect, start } = await setup();
    const ann = await registered('Ann');
    const roomId = await rooms.create(ann, { seatCount: 3, rules: {}, displayName: 'Ann' });
    const a = await connect(ann, roomId);
    await expect(start(a, roomId)).rejects.toEqual(code('not_full'));
  });

  it("applies a member's move, stores it, and sends everyone the new events", async () => {
    const { repos, pair, start, command, mover } = await setup();
    const { roomId, a, b } = await pair();
    await start(a, roomId);
    const seat = mover(a, b);
    const before = seat.connection.game!;
    const move = before.legalActions[0];
    await command(seat, roomId, { type: 'game.submit', gameId: before.gameId, baseSeq: 0, actions: [move] });
    for (const each of [a, b]) expect(each.connection.game).toMatchObject({ seq: 1, logFrom: before.events.length });
    expect(await repos.games.listActions(before.gameId)).toEqual([expect.objectContaining({ seq: 1, source: 'human', action: move })]);
  });

  it('refuses a move out of turn or stale, and game messages with no game running', async () => {
    const { pair, start, command, mover } = await setup();
    const { roomId, a, b } = await pair();
    const someGame = randomUUID();
    await expect(command(a, roomId, { type: 'game.submit', gameId: someGame, baseSeq: 0, actions: [{ kind: 'EndPhaseAction', seatId: 'seat-0' }] })).rejects.toEqual(code('no_game'));
    await expect(command(a, roomId, { type: 'game.resync' })).rejects.toEqual(code('no_game'));
    await start(a, roomId);
    const seat = mover(a, b);
    const other = seat === a ? b : a;
    const { gameId, legalActions } = seat.connection.game!;
    // A choice names its own seat: the other member cannot make it.
    await expect(command(other, roomId, { type: 'game.submit', gameId, baseSeq: 0, actions: [legalActions[0]] })).rejects.toEqual(code('illegal_action'));
    for (const each of [a, b]) {
      const own = each.connection.game!;
      await command(each, roomId, { type: 'game.submit', gameId, baseSeq: 0, actions: [own.legalActions[0]] });
    }
    const next = mover(a, b);
    const afterwards = next.connection.game!;
    await expect(command(next === a ? b : a, roomId, { type: 'game.submit', gameId, baseSeq: 2, actions: [afterwards.legalActions[0]] })).rejects.toEqual(code('not_your_turn'));
    await expect(command(next, roomId, { type: 'game.submit', gameId, baseSeq: 9, actions: [afterwards.legalActions[0]] })).rejects.toEqual(code('stale'));
  });

  it('answers game.resync with the full game again', async () => {
    const { pair, start, command } = await setup();
    const { roomId, a } = await pair();
    await start(a, roomId);
    const first = a.connection.last('game.update')!;
    await command(a, roomId, { type: 'game.resync' });
    const again = a.connection.last('game.update')!;
    expect(again).not.toBe(first);
    expect(again.game).toEqual(first.game);
  });

  it('welcomes a returning member with their seat and the whole game', async () => {
    const { rooms, pair, start, connect } = await setup();
    const { roomId, a, b } = await pair();
    await start(a, roomId);
    await rooms.disconnect(roomId, b.playerId, b.connection);
    const back = await connect(b.user, roomId);
    const seatId = a.connection.room!.members.find((m) => m.playerId === b.playerId)!.seatId;
    const welcome = back.connection.last('welcome')!;
    expect(welcome.you).toEqual({ playerId: b.playerId, seatId });
    expect(welcome.game).toMatchObject({ logFrom: 0, seq: 0 });
  });

  it("hands an away member's seat to a bot after 60 s, and gives it back when they return", async () => {
    const { rooms, scheduler, pair, start, connect } = await setup();
    const { roomId, a, b } = await pair();
    await start(a, roomId);
    await rooms.disconnect(roomId, b.playerId, b.connection);
    await scheduler.advance(TAKEOVER_AWAY_MS);
    await rooms.tick();
    const bo = () => a.connection.room!.members.find((m) => m.playerId === b.playerId)!;
    expect(bo().botControlled).toBe(true);
    const back = await connect(b.user, roomId);
    expect(bo().botControlled).toBe(false);
    expect(back.connection.last('welcome')!.room.members.find((m) => m.playerId === b.playerId)!.botControlled).toBe(false);
  });

  it('lets a member leave a running game: a bot plays their seat, and the host role passes', async () => {
    const { repos, scheduler, pair, start, command } = await setup();
    const { roomId, a, b } = await pair();
    await start(a, roomId);
    const gameId = a.connection.game!.gameId;
    await command(a, roomId, { type: 'room.leave' });
    expect(b.connection.room).toMatchObject({ status: 'playing', hostPlayerId: b.playerId });
    expect(b.connection.room!.members.map((m) => m.name)).toEqual(['Bo']);
    const tookOver = async () => (await repos.games.listActions(gameId)).some((x) => x.source === 'takeover');
    for (let i = 0; i < 100 && !(await tookOver()); i += 1) await scheduler.advance(10_000);
    expect(await tookOver()).toBe(true);
  });

  it('ends the game and closes the room when the last human leaves (Review Focus 5)', async () => {
    const { rooms, repos, scheduler, withBot, start, command } = await setup();
    const { roomId, a } = await withBot();
    await start(a, roomId);
    const gameId = a.connection.game!.gameId;
    await command(a, roomId, { type: 'room.leave' });
    expect(rooms.list(a.user).rooms).toEqual([]);
    expect(await repos.games.findById(gameId)).toMatchObject({ status: 'aborted', finishedAt: expect.any(Date) });
    const stored = (await repos.games.listActions(gameId)).length;
    expect(scheduler.pending).toBe(0);
    await scheduler.advance(3_600_000);
    expect(await repos.games.listActions(gameId)).toHaveLength(stored);
  });

  it('returns the room to the lobby with the result when the game ends, keeping its members', async () => {
    const { rooms, repos, scheduler, withBot, start, connect } = await setup();
    const { roomId, a } = await withBot();
    await start(a, roomId);
    const gameId = a.connection.game!.gameId;
    // Away, Ann times out twice and a bot takes her seat; the bots finish the game.
    await rooms.disconnect(roomId, a.playerId, a.connection);
    await scheduler.runUntil(() => rooms.snapshot(a.user, roomId).status === 'lobby', 50_000);
    const room = rooms.snapshot(a.user, roomId);
    expect(room.members.map((m) => m.name)).toEqual(['Ann', expect.stringMatching(/^\[Bot\] /)]);
    expect(room.members.every((m) => m.seatId === null && !m.botControlled)).toBe(true);
    expect(room.lastGame).toMatchObject({ gameId, outcome: 'finished', result: expect.objectContaining({ winningSeatIds: expect.any(Array) }) });
    expect(room.lastGame!.seats.map((s) => s.name).sort()).toEqual(['Ann', expect.stringMatching(/^\[Bot\] /)]);
    expect(await repos.games.findById(gameId)).toMatchObject({ status: 'finished', result: room.lastGame!.result, finishedAt: expect.any(Date) });
    const back = await connect(a.user, roomId);
    expect(back.connection.last('welcome')).toMatchObject({ game: null, you: { seatId: null } });
  }, 60_000);

  it("retries storing the game's end on the room tick when the store fails", async () => {
    const { rooms, repos, scheduler, logError, withBot, start } = await setup();
    // The first transaction that marks a game finished fails.
    const transaction = repos.transaction.bind(repos);
    let failNext = true;
    jest.spyOn(repos, 'transaction').mockImplementation((work) =>
      transaction((tx) => {
        const update = tx.games.update.bind(tx.games);
        tx.games.update = async (gameId, changes) => {
          if (failNext && changes.status === 'finished') {
            failNext = false;
            throw new Error('store down');
          }
          return update(gameId, changes);
        };
        return work(tx);
      })
    );
    const { roomId, a } = await withBot();
    await start(a, roomId);
    const gameId = a.connection.game!.gameId;
    await rooms.disconnect(roomId, a.playerId, a.connection);
    await scheduler.runUntil(() => !failNext, 50_000);
    expect(failNext).toBe(false);
    expect(rooms.snapshot(a.user, roomId).status).toBe('playing');
    expect(logError).toHaveBeenCalled();
    expect(await repos.games.findById(gameId)).toMatchObject({ status: 'running' });
    await rooms.tick();
    const room = rooms.snapshot(a.user, roomId);
    expect(room.status).toBe('lobby');
    expect(room.lastGame).toMatchObject({ gameId, outcome: 'finished' });
    // The pending end kept the seat summary.
    expect(room.lastGame!.finalSeats.map((s) => s.seatId)).toEqual(room.lastGame!.seats.map((s) => s.seatId));
    expect(room.lastGame!.finalSeats).toHaveLength(2);
    expect(await repos.games.findById(gameId)).toMatchObject({ status: 'finished', result: room.lastGame!.result });
  }, 60_000);

  it('goes on with a game whose move was stored though the answer was lost', async () => {
    const { repos, scheduler, withBot, start, command } = await setup();
    const { roomId, a } = await withBot();
    await start(a, roomId);
    await scheduler.advance(0);
    const { gameId, seq, legalActions } = a.connection.game!;
    const transaction = repos.transaction.bind(repos);
    const spy = jest.spyOn(repos, 'transaction').mockImplementationOnce(async (work) => {
      await transaction(work);
      throw new Error('connection lost');
    });
    const move = { type: 'game.submit' as const, gameId, baseSeq: seq, actions: [legalActions[0]] as never };
    await expect(command(a, roomId, move)).rejects.toThrow('connection lost');
    await command(a, roomId, move);
    spy.mockRestore();
    expect(a.connection.game!.seq).toBeGreaterThan(seq);
    expect(await repos.games.listActions(gameId)).toHaveLength(a.connection.game!.seq);
  });

  it('gives a host who is away when the game ends 60 s before the role passes', async () => {
    const { rooms, scheduler, pair, start } = await setup({ botPolicy: failing });
    const { roomId, a, b } = await pair();
    await start(a, roomId);
    await rooms.disconnect(roomId, a.playerId, a.connection);
    // The failing bot breaks the game as soon as one plays: Ann's seat, once she has been away 60 s.
    await scheduler.advance(TAKEOVER_AWAY_MS);
    await rooms.tick();
    await scheduler.runUntil(() => b.connection.room!.status === 'lobby');
    expect(b.connection.room!.hostPlayerId).toBe(a.playerId);
    await rooms.tick();
    expect(b.connection.room!.hostPlayerId).toBe(a.playerId);
    await scheduler.advance(60_000);
    await rooms.tick();
    expect(b.connection.room!.hostPlayerId).toBe(b.playerId);
  });

  it('marks the game broken when a bot fails, and returns the room to the lobby', async () => {
    const { repos, scheduler, logError, withBot, start } = await setup({ botPolicy: failing });
    const { roomId, a } = await withBot();
    await start(a, roomId);
    const gameId = a.connection.game!.gameId;
    await scheduler.runUntil(() => a.connection.room!.status === 'lobby');
    expect(a.connection.room!.lastGame).toMatchObject({ gameId, outcome: 'broken', result: null });
    expect(await repos.games.findById(gameId)).toMatchObject({ status: 'broken' });
    expect(logError).toHaveBeenCalled();
  });

  it('a finished Identity game writes no seat results and a finished Guozhan game still does', async () => {
    const { rooms, repos, scheduler, registered, connect, command, start, withBot } = await setup();
    const annUser = await registered('Ann');
    const roomId = await rooms.create(annUser, { seatCount: 5, rules: {}, displayName: 'Ann', modeId: 'identity' });
    const a = await connect(annUser, roomId);
    for (let i = 0; i < 4; i += 1) await command(a, roomId, { type: 'lobby.addBot' });
    await start(a, roomId);
    const identityGameId = a.connection.game!.gameId;
    await rooms.disconnect(roomId, a.playerId, a.connection);
    await scheduler.runUntil(() => rooms.snapshot(annUser, roomId).status === 'lobby', 50_000);
    expect(await repos.games.findById(identityGameId)).toMatchObject({ modeId: 'identity', status: 'finished' });
    expect(rooms.snapshot(annUser, roomId).lastGame).toMatchObject({ gameId: identityGameId, outcome: 'finished' });
    expect(await repos.games.listSeatResultsForUser(annUser.id)).toEqual([]);
    // Guozhan, as before.
    const guozhan = await withBot();
    await start(guozhan.a, guozhan.roomId);
    const guozhanGameId = guozhan.a.connection.game!.gameId;
    await rooms.disconnect(guozhan.roomId, guozhan.a.playerId, guozhan.a.connection);
    await scheduler.runUntil(() => rooms.snapshot(guozhan.a.user, guozhan.roomId).status === 'lobby', 50_000);
    expect(await repos.games.findById(guozhanGameId)).toMatchObject({ modeId: 'guozhan', contentPackIds: ['kingdomWars'], status: 'finished' });
    expect(await repos.games.listSeatResultsForUser(guozhan.a.user.id)).toEqual([expect.objectContaining({ gameId: guozhanGameId })]);
  }, 120_000);

  it('stores a seat result for the human seat of a finished game, and none for the bot', async () => {
    const { rooms, repos, scheduler, withBot, start } = await setup();
    const { roomId, a } = await withBot();
    await start(a, roomId);
    await rooms.disconnect(roomId, a.playerId, a.connection);
    await scheduler.runUntil(() => rooms.snapshot(a.user, roomId).status === 'lobby', 50_000);
    const { gameId, result, seats, finalSeats } = rooms.snapshot(a.user, roomId).lastGame!;
    const annSeat = seats.find((s) => s.name === 'Ann')!.seatId;
    const final = finalSeats.find((s) => s.seatId === annSeat)!;
    const rows = await repos.games.listSeatResultsForUser(a.user.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      gameId,
      seatId: annSeat,
      userId: a.user.id,
      mainGeneralId: final.mainGeneralId,
      deputyGeneralId: final.deputyGeneralId,
      kingdom: final.kingdom,
      allegiance: final.allegiance,
      eliminated: final.eliminated,
      won: result!.winningSeatIds.includes(annSeat) ? true : result!.losingSeatIds.includes(annSeat) ? false : null,
      visibility: 'open',
    });
  }, 60_000);

  it('still stores a seat result for a player who left the running game, whose seat a bot finished', async () => {
    const { rooms, repos, scheduler, pair, start, command } = await setup();
    const { roomId, a, b } = await pair();
    await start(a, roomId);
    await command(b, roomId, { type: 'room.leave' });
    await rooms.disconnect(roomId, a.playerId, a.connection);
    await scheduler.runUntil(() => rooms.snapshot(a.user, roomId).status === 'lobby', 50_000);
    const { gameId } = rooms.snapshot(a.user, roomId).lastGame!;
    expect(await repos.games.listSeatResultsForUser(b.user.id)).toEqual([expect.objectContaining({ gameId, userId: b.user.id })]);
    expect(await repos.games.listSeatResultsForUser(a.user.id)).toHaveLength(1);
  }, 60_000);

  it('stores no seat results for a game that broke', async () => {
    const { repos, scheduler, withBot, start } = await setup({ botPolicy: failing });
    const { roomId, a } = await withBot();
    await start(a, roomId);
    await scheduler.runUntil(() => a.connection.room!.status === 'lobby');
    expect(await repos.games.listSeatResultsForUser(a.user.id)).toEqual([]);
  });

  it("a finished game's lastGame carries a summary of every seat", async () => {
    const { rooms, scheduler, withBot, start } = await setup();
    const { roomId, a } = await withBot();
    await start(a, roomId);
    await rooms.disconnect(roomId, a.playerId, a.connection);
    await scheduler.runUntil(() => rooms.snapshot(a.user, roomId).status === 'lobby', 50_000);
    const lastGame = rooms.snapshot(a.user, roomId).lastGame!;
    expect(lastGame.outcome).toBe('finished');
    expect(lastGame.finalSeats).toHaveLength(2);
    expect(lastGame.finalSeats.map((s) => s.seatId)).toEqual(lastGame.seats.map((s) => s.seatId));
    for (const seat of lastGame.finalSeats) {
      expect(seat.mainGeneralId).not.toBeNull();
      expect(seat.deputyGeneralId).not.toBeNull();
    }
  }, 60_000);

  it("a stopped game's lastGame has no summary", async () => {
    const { scheduler, withBot, start } = await setup({ botPolicy: failing });
    const { roomId, a } = await withBot();
    await start(a, roomId);
    await scheduler.runUntil(() => a.connection.room!.status === 'lobby');
    expect(a.connection.room!.lastGame).toMatchObject({ outcome: 'broken', finalSeats: [] });
  });

  it('closes the room when its game ends with no registered member left to host', async () => {
    const { rooms, repos, scheduler, pair, start, command } = await setup();
    const { roomId, a, b } = await pair('guest');
    await start(a, roomId);
    const gameId = a.connection.game!.gameId;
    await command(a, roomId, { type: 'room.leave' });
    expect(b.connection.room!.hostPlayerId).toBeNull();
    await rooms.disconnect(roomId, b.playerId, b.connection);
    await scheduler.runUntil(() => rooms.list(b.user).rooms.length === 0, 50_000);
    expect(await repos.games.findById(gameId)).toMatchObject({ status: 'finished' });
    expect((await repos.rooms.listLive()).map((entry) => entry.room.id)).not.toContain(roomId);
  }, 60_000);
});
