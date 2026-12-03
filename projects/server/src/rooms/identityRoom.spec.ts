import { randomUUID } from 'node:crypto';
import { buildContentRegistry } from 'content';
import type { GameState } from 'engine';
import type { RoomSnapshot, ServerMessage } from 'protocol';
import { engineContext, replay } from '../game/engineGame';
import { TAKEOVER_AWAY_MS } from '../game/gameRunner';
import { ManualScheduler } from '../game/testing';
import { createMemoryRepositories } from '../persistence/memory/memoryRepositories';
import { Repositories } from '../persistence/repositories';
import { UserRecord } from '../persistence/records';
import { RoomService } from './roomService';
import { FakeConnection } from './testing';

const T0 = Date.parse('2026-12-03T12:00:00.000Z');
const LIMITS = { min: 2, max: 8 };
const registry = buildContentRegistry();
const identityCtx = engineContext(registry, 'identity');
const ROLES = ['lord', 'loyalist', 'rebel', 'traitor'];

function service(repos: Repositories, scheduler: ManualScheduler, buildId = 'test-build', logError = jest.fn()) {
  return new RoomService({ repos, seatLimits: LIMITS, production: false, now: scheduler.clock, logError, registry, buildId, randomSeed: () => 1234, scheduler, startHoldMs: 0 });
}

async function setup() {
  const repos = createMemoryRepositories();
  const scheduler = new ManualScheduler(T0);
  const logError = jest.fn();
  const rooms = service(repos, scheduler, 'test-build', logError);
  const registered = (name: string) =>
    repos.users.createRegistered({ email: `${name.toLowerCase()}-${randomUUID()}@example.com`, passwordHash: 'h', displayName: name, now: new Date(scheduler.now) });
  const connect = async (user: UserRecord, roomId: string, via: RoomService = rooms) => {
    const connection = new FakeConnection();
    const playerId = await via.connect(user, roomId, connection);
    return { user, connection, playerId };
  };
  // Ann hosts a five-seat Identity room with Bo, a second person, and three bots; both people are connected.
  const table = async () => {
    const ann = await registered('Ann');
    const bo = await registered('Bo');
    const roomId = await rooms.create(ann, { seatCount: 5, rules: {}, displayName: 'Ann', modeId: 'identity' });
    await rooms.join(bo, roomId, 'Bo');
    const a = await connect(ann, roomId);
    const b = await connect(bo, roomId);
    for (let i = 0; i < 3; i += 1) await rooms.command(ann, roomId, a.playerId, { type: 'lobby.addBot' });
    return { roomId, a, b };
  };
  const start = (host: Awaited<ReturnType<typeof connect>>, roomId: string) => rooms.command(host.user, roomId, host.playerId, { type: 'lobby.start' });
  // The game's full state from its stored actions (the server's own view of the truth).
  const fullState = async (): Promise<GameState> => {
    const [game] = await repos.games.listRunning();
    return replay(identityCtx, game, await repos.games.listActions(game.id), false);
  };
  return { repos, rooms, scheduler, logError, registered, connect, table, start, fullState };
}

// Every place a `role` key sits in a message, as a dotted path.
function rolePaths(value: unknown, path = ''): string[] {
  if (value === null || typeof value !== 'object') return [];
  const out: string[] = [];
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    const here = path ? `${path}.${key}` : key;
    if (key === 'role' && typeof item === 'string') out.push(here);
    out.push(...rolePaths(item, here));
  }
  return out;
}

// What one member's messages may show of roles: a seat's `role` inside a game view, only the viewer's own, a
// revealed one, or any once the game is over; the final seat list once it is over. Returns every breach.
function leaks(messages: readonly ServerMessage[], viewerSeatId: string): string[] {
  const out: string[] = [];
  messages.forEach((message, index) => {
    const game = message.type === 'game.update' ? message.game : message.type === 'welcome' ? message.game : null;
    const over = !!game?.view.result;
    const seatRoles = new Set<string>();
    game?.view.seats.forEach((seat, i) => {
      if (seat.role !== undefined && !(seat.id === viewerSeatId || seat.roleRevealed || over)) out.push(`#${index} seat ${seat.id} shows a hidden role`);
      if (seat.role !== undefined) seatRoles.add(`game.view.seats.${i}.role`);
    });
    for (const path of rolePaths(message)) {
      if (seatRoles.has(path) || (over && /lastGame\.finalSeats\.\d+\.role$/.test(path))) continue;
      if (/lastGame\.finalSeats\.\d+\.role$/.test(path) && message.type !== 'game.update') continue;
      out.push(`#${index} ${message.type} has a role at ${path}`);
    }
    if (game && !over && JSON.stringify(message).includes('seatRoles')) out.push(`#${index} seatRoles before the game ended`);
  });
  return out;
}

const seatOf = (room: RoomSnapshot, playerId: string) => room.members.find((m) => m.playerId === playerId)!.seatId!;

describe('Identity rooms on the server', () => {
  it('a solo Identity room with bots plays to a result with winningSide and every seat\'s role in LastGame.finalSeats', async () => {
    const { rooms, scheduler, registered, connect } = await setup();
    const ann = await registered('Ann');
    const roomId = await rooms.createSolo(ann, { seatCount: 5, rules: {}, modeId: 'identity' });
    const a = await connect(ann, roomId);
    await scheduler.runUntil(() => rooms.snapshot(ann, roomId).status === 'lobby', 60_000);
    const last = rooms.snapshot(ann, roomId).lastGame!;
    expect(last.outcome).toBe('finished');
    expect(last.result!.winningSide).toBeDefined();
    expect(last.finalSeats).toHaveLength(5);
    for (const seat of last.finalSeats) {
      expect(ROLES).toContain(seat.role);
      expect(seat.role).toBe(last.result!.seatRoles![seat.seatId]);
    }
    expect(leaks(a.connection.sent, a.connection.last('welcome')!.you.seatId!)).toEqual([]);
  }, 120_000);

  it('every seat\'s game.update and welcome never contain another living seat\'s role during play', async () => {
    const { table, start, scheduler } = await setup();
    const { roomId, a, b } = await table();
    await start(a, roomId);
    const seatA = seatOf(a.connection.room!, a.playerId);
    const seatB = seatOf(b.connection.room!, b.playerId);
    await scheduler.runUntil(() => (a.connection.game?.seq ?? 0) >= 60 || !!a.connection.game?.view.result, 20_000);
    expect(a.connection.game!.seq).toBeGreaterThan(5);
    expect(leaks(a.connection.sent, seatA)).toEqual([]);
    expect(leaks(b.connection.sent, seatB)).toEqual([]);
    // Not vacuous: your own role and the Lord's are in your view, and not every seat's.
    const view = a.connection.game!.view;
    expect(view.seats.find((s) => s.id === seatA)!.role).toBeDefined();
    expect(view.seats.filter((s) => s.role !== undefined).length).toBeLessThan(view.seats.length);
  }, 120_000);

  it('a dead seat\'s role and the Lord\'s appear in every view, and all roles appear after the result', async () => {
    const { table, start, scheduler, fullState } = await setup();
    const { roomId, a, b } = await table();
    await start(a, roomId);
    let sawDead = false;
    for (let i = 0; i < 400 && !a.connection.game?.view.result; i += 1) {
      await scheduler.runUntil(() => (a.connection.game?.seq ?? 0) > i * 3 || !!a.connection.game?.view.result, 2_000);
      const roles = (await fullState().catch(() => null))?.seats;
      for (const connection of [a.connection, b.connection]) {
        const view = connection.game?.view;
        if (!view) continue;
        for (const seat of view.seats) {
          if (seat.eliminated) {
            sawDead = true;
            expect(seat.role).toBeDefined();
          }
          const real = roles?.find((s) => s.id === seat.id);
          if (real?.role === 'lord') expect(seat.role).toBe('lord');
        }
      }
    }
    expect(a.connection.game!.view.result).toBeTruthy();
    expect(sawDead).toBe(true);
    for (const connection of [a.connection, b.connection]) {
      const view = connection.game!.view;
      expect(view.seats.every((s) => ROLES.includes(s.role ?? ''))).toBe(true);
    }
  }, 240_000);

  it('the room snapshot and the room list never carry a role', async () => {
    const { rooms, table, start, scheduler } = await setup();
    const { roomId, a, b } = await table();
    expect(rolePaths(rooms.snapshot(a.user, roomId))).toEqual([]);
    expect(rolePaths(rooms.list(a.user))).toEqual([]);
    await start(a, roomId);
    await scheduler.runUntil(() => (a.connection.game?.seq ?? 0) >= 20, 5_000);
    expect(rooms.snapshot(a.user, roomId).status).toBe('playing');
    expect(rolePaths(rooms.snapshot(a.user, roomId))).toEqual([]);
    expect(rolePaths(rooms.list(b.user))).toEqual([]);
    expect(rolePaths(a.connection.room)).toEqual([]);
    expect(rolePaths(b.connection.sent.filter((m) => m.type === 'room.updated'))).toEqual([]);
  }, 60_000);

  it('a takeover bot plays an away human\'s Identity seat and no view leaks a role', async () => {
    const { rooms, table, start, scheduler } = await setup();
    const { roomId, a, b } = await table();
    await start(a, roomId);
    const seatA = seatOf(a.connection.room!, a.playerId);
    const seatB = seatOf(b.connection.room!, b.playerId);
    await rooms.disconnect(roomId, a.playerId, a.connection);
    await scheduler.advance(TAKEOVER_AWAY_MS);
    await rooms.tick();
    expect(rooms.snapshot(b.user, roomId).members.find((m) => m.playerId === a.playerId)!.botControlled).toBe(true);
    const before = b.connection.game!.seq;
    await scheduler.runUntil(() => b.connection.game!.seq > before + 25 || !!b.connection.game!.view.result, 5_000);
    expect(b.connection.game!.seq).toBeGreaterThan(before);
    expect(leaks(b.connection.sent, seatB)).toEqual([]);
    // Ann returns: her welcome shows her own role and nobody else's hidden one.
    const back = new FakeConnection();
    await rooms.connect(a.user, roomId, back);
    expect(leaks(back.sent, seatA)).toEqual([]);
    expect(back.last('welcome')!.game!.view.seats.find((s) => s.id === seatA)!.role).toBeDefined();
  }, 120_000);

  it('a game.resync mid-game answers with a log that holds no hidden role', async () => {
    const { rooms, table, start, scheduler } = await setup();
    const { roomId, a, b } = await table();
    await start(a, roomId);
    const seatB = seatOf(b.connection.room!, b.playerId);
    await scheduler.runUntil(() => (b.connection.game?.seq ?? 0) >= 30, 5_000);
    expect(b.connection.game!.seq).toBeGreaterThanOrEqual(30);
    await rooms.command(b.user, roomId, b.playerId, { type: 'game.resync', reqId: 'r1' });
    const resynced = b.connection.last('game.update')!;
    expect(resynced.game.logFrom).toBe(0);
    expect(leaks([resynced], seatB)).toEqual([]);
    expect(JSON.stringify(resynced.game.events)).not.toMatch(/"role"/);
  }, 60_000);

  it('a restart mid-game restores the Identity game with matching hashes', async () => {
    const { repos, table, start, scheduler } = await setup();
    const { roomId, a } = await table();
    await start(a, roomId);
    await scheduler.runUntil(() => (a.connection.game?.seq ?? 0) >= 40, 5_000);
    const stored = (await repos.games.listActions(a.connection.game!.gameId)).length;
    expect(stored).toBeGreaterThanOrEqual(40);
    const [game] = await repos.games.listRunning();
    expect(game).toMatchObject({ modeId: 'identity', contentPackIds: ['identity'] });
    const after = new ManualScheduler(scheduler.now);
    const logError = jest.fn();
    // Another build id: every stored hash is checked on the way back.
    const restarted = service(repos, after, 'newer-build', logError);
    await restarted.restore();
    expect(logError).not.toHaveBeenCalled();
    const snapshot = restarted.snapshot(a.user, roomId);
    expect(snapshot).toMatchObject({ status: 'playing', modeId: 'identity' });
    const back = new FakeConnection();
    await restarted.connect(a.user, roomId, back);
    expect(back.last('welcome')!.game!.seq).toBeGreaterThanOrEqual(stored);
  }, 60_000);

  // Guards the picks' masking at the wire (it fails without `isMaskedPick`). The skill ids are masked in
  // pending windows and events by the engine's own redact specs: no such window exists during selection today.
  it('no skill id or General id of another seat\'s pick appears in any update during selection', async () => {
    const { table, start, scheduler, fullState } = await setup();
    const { roomId, a, b } = await table();
    await start(a, roomId);
    const selectionMessages = (connection: FakeConnection) => {
      const out: ServerMessage[] = [];
      for (const message of connection.sent) {
        const game = message.type === 'game.update' ? message.game : message.type === 'welcome' ? message.game : null;
        if (game && !game.view.generalSelection) break;
        out.push(message);
      }
      return out;
    };
    const seatA = seatOf(a.connection.room!, a.playerId);
    const seatB = seatOf(b.connection.room!, b.playerId);
    // Both humans choose, the Lord first; bots pick at once.
    await scheduler.runUntil(() => a.connection.game!.view.generalSelection === null && b.connection.game!.view.generalSelection === null, 5_000);
    const state = await fullState();
    for (const [viewer, connection] of [[seatA, a.connection], [seatB, b.connection]] as const) {
      const text = JSON.stringify(selectionMessages(connection));
      for (const seat of state.seats) {
        if (seat.id === viewer || seat.roleRevealed || !seat.generals) continue;
        const general = seat.generals.main.generalDefinitionId;
        const skills = registry.generals.get(general)!.skills.map((s) => s.id);
        expect(text).not.toContain(`"${general}"`);
        for (const skill of skills) expect(text).not.toContain(`"${skill}"`);
      }
    }
  }, 60_000);
});
