import { randomUUID } from 'node:crypto';
import { botNameDisplay, botNameIds, buildContentRegistry, identityMaxSeats } from 'content';
import type { ContentRegistry } from 'engine';
import type { RoomSnapshot } from 'protocol';
import { createMemoryRepositories } from '../persistence/memory/memoryRepositories';
import { UserRecord } from '../persistence/records';
import type { Repositories } from '../persistence/repositories';
import { HOST_AWAY_MS, LOBBY_IDLE_MS, RoomService, RoomServiceDeps } from './roomService';
import { FakeConnection, markIdentityDevelopmentOnly, restoreIdentityRegistration } from './testing';

const T0 = Date.parse('2026-10-13T12:00:00.000Z');
const LIMITS = { min: 2, max: 6 };
let content: ContentRegistry | null = null;
// The content, built once for the tests that start a game or read Identity's limits.
const registry = (): ContentRegistry => (content ??= buildContentRegistry());

async function setup(options: Partial<RoomServiceDeps> = {}) {
  const repos = createMemoryRepositories();
  let now = T0;
  const logError = jest.fn();
  const rooms = new RoomService({ repos, seatLimits: LIMITS, production: false, now: () => now, logError, ...options });
  const advance = (ms: number) => {
    now += ms;
  };
  const registered = (name: string) =>
    repos.users.createRegistered({ email: `${name.toLowerCase()}-${randomUUID()}@example.com`, passwordHash: 'h', displayName: name, now: new Date(now) });
  const guest = (name: string) => repos.users.createGuest({ displayName: name, now: new Date(now) });
  const open = (host: UserRecord, seatCount = 4) => rooms.create(host, { seatCount, rules: { firstRevealDraw: true }, displayName: host.displayName });
  const connect = async (user: UserRecord, roomId: string) => {
    const connection = new FakeConnection();
    const playerId = await rooms.connect(user, roomId, connection);
    return { connection, playerId };
  };
  const names = (snapshot: RoomSnapshot | undefined) => snapshot?.members.map((m) => m.name);
  return { repos, rooms, advance, registered, guest, open, connect, names, logError };
}

const code = (code: string) => expect.objectContaining({ code });
// What a synchronous call threw, for comparing with code(…).
const thrown = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (err) {
    return err;
  }
  return undefined;
};

describe('RoomService', () => {
  afterEach(restoreIdentityRegistration);
  describe('create', () => {
    it('makes the registered creator the first member and the host', async () => {
      const { rooms, registered, open } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const snapshot = rooms.snapshot(ann, id);
      expect(snapshot).toEqual({
        id,
        visibility: 'open',
        status: 'lobby',
        seatCount: 4,
        rules: {},
        modeId: 'guozhan',
        contentPackIds: ['kingdomWars'],
        hostPlayerId: snapshot.members[0].playerId,
        members: [{ playerId: expect.any(String), name: 'Ann', kind: 'human', side: null, seatId: null, isRegistered: true, connected: false, botControlled: false }],
        lastGame: null,
        seatLimits: LIMITS,
      });
    });

    it('keeps First Reveal Bonus only from the minimum seat count', async () => {
      const { rooms, registered } = await setup();
      const rulesOf = async (name: string, seatCount: number) => {
        const user = await registered(name);
        const id = await rooms.create(user, { seatCount, rules: { firstRevealDraw: true }, displayName: name });
        return rooms.snapshot(user, id).rules;
      };
      expect(await rulesOf('Ann', 3)).toEqual({});
      expect(await rulesOf('Bo', 5)).toEqual({ firstRevealDraw: true });
    });

    it('turns First Reveal Bonus on from the minimum seat count, whatever was asked', async () => {
      const { rooms, registered } = await setup();
      const user = await registered('Cy');
      const id = await rooms.create(user, { seatCount: 6, rules: { firstRevealDraw: false }, displayName: 'Cy' });
      expect(rooms.snapshot(user, id).rules).toEqual({ firstRevealDraw: true });
      const di = await registered('Di');
      const none = await rooms.create(di, { seatCount: 6, rules: {}, displayName: 'Di' });
      expect(rooms.snapshot(di, none).rules).toEqual({ firstRevealDraw: true });
    });

    it('keeps the pack at any seat count, stores its deck in the rules, and no deck for Kingdom Wars', async () => {
      const { rooms, repos, registered } = await setup();
      const created = async (name: string, seatCount: number, pack: 'identity' | 'kingdomWars') => {
        const user = await registered(name);
        const id = await rooms.create(user, { seatCount, rules: {}, contentPackIds: [pack], displayName: name });
        const stored = (await repos.rooms.listLive()).find((entry) => entry.room.id === id)!.room;
        const { rules, modeId, contentPackIds } = rooms.snapshot(user, id);
        return { rules, modeId, contentPackIds, stored: { rules: stored.rules, modeId: stored.modeId, contentPackIds: stored.contentPackIds } };
      };
      expect(await created('Ann', 3, 'identity')).toEqual({
        rules: {}, modeId: 'guozhan', contentPackIds: ['identity'],
        stored: { rules: { deck: 'identity' }, modeId: 'guozhan', contentPackIds: ['identity'] },
      });
      expect(await created('Bo', 5, 'identity')).toMatchObject({ rules: { firstRevealDraw: true }, stored: { rules: { firstRevealDraw: true, deck: 'identity' } } });
      expect(await created('Cy', 3, 'kingdomWars')).toMatchObject({ rules: {}, contentPackIds: ['kingdomWars'], stored: { rules: {} } });
    });

    it('creating an Identity room works when not in production', async () => {
      const { rooms, repos, registered } = await setup({ registry: registry() });
      const ann = await registered('Ann');
      const id = await rooms.create(ann, { seatCount: 5, rules: { firstRevealDraw: true }, modeId: 'identity', displayName: 'Ann' });
      expect(rooms.snapshot(ann, id)).toMatchObject({ modeId: 'identity', contentPackIds: ['identity'], rules: {}, seatCount: 5 });
      const stored = (await repos.rooms.listLive()).find((entry) => entry.room.id === id)!.room;
      expect(stored).toMatchObject({ modeId: 'identity', contentPackIds: ['identity'], rules: { deck: 'identity' } });
    });

    it('creating a development-only Identity room in production fails with mode_not_available and stores nothing', async () => {
      markIdentityDevelopmentOnly();
      const { rooms, repos, registered } = await setup({ production: true, registry: registry() });
      const ann = await registered('Ann');
      await expect(rooms.create(ann, { seatCount: 5, rules: {}, modeId: 'identity', contentPackIds: ['identity'], displayName: 'Ann' })).rejects.toEqual(code('mode_not_available'));
      await expect(rooms.create(ann, { seatCount: 5, rules: {}, contentPackIds: ['identity'], displayName: 'Ann' })).rejects.toEqual(code('mode_not_available'));
      expect(await repos.rooms.listLive()).toEqual([]);
      expect(rooms.list(ann).rooms).toEqual([]);
    });

    it('refuses an unknown mode and a pack the mode does not accept', async () => {
      const { rooms, repos, registered } = await setup();
      const ann = await registered('Ann');
      await expect(rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'chess', displayName: 'Ann' })).rejects.toEqual(code('unknown_mode'));
      await expect(rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'identity', contentPackIds: ['kingdomWars'], displayName: 'Ann' })).rejects.toEqual(code('invalid_content_pack'));
      await expect(rooms.create(ann, { seatCount: 4, rules: {}, contentPackIds: ['nope'], displayName: 'Ann' })).rejects.toEqual(code('invalid_content_pack'));
      expect(await repos.rooms.listLive()).toEqual([]);
    });

    it('checks an Identity seat count against 4..max', async () => {
      const { rooms, registered } = await setup({ registry: registry() });
      const ann = await registered('Ann');
      const max = identityMaxSeats(registry());
      await expect(rooms.create(ann, { seatCount: 3, rules: {}, modeId: 'identity', displayName: 'Ann' })).rejects.toEqual(code('invalid_seat_count'));
      await expect(rooms.create(ann, { seatCount: max + 1, rules: {}, modeId: 'identity', displayName: 'Ann' })).rejects.toEqual(code('invalid_seat_count'));
      const id = await rooms.create(ann, { seatCount: max, rules: {}, modeId: 'identity', displayName: 'Ann' });
      expect(rooms.snapshot(ann, id)).toMatchObject({ seatCount: max, seatLimits: { min: 4, max } });
    });

    it('stores the room with its host', async () => {
      const { repos, registered, open } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const stored = (await repos.rooms.listLive()).find((entry) => entry.room.id === id);
      expect(stored?.players.map((p) => [p.displayName, p.userId])).toEqual([['Ann', ann.id]]);
      expect(stored?.room.hostPlayerId).toBe(stored?.players[0].id);
    });

    it('refuses a guest host, a bad seat count and a blank name', async () => {
      const { rooms, registered, guest } = await setup();
      const ann = await registered('Ann');
      await expect(rooms.create(await guest('Gus'), { seatCount: 4, rules: {}, displayName: 'Gus' })).rejects.toEqual(code('host_must_be_registered'));
      await expect(rooms.create(ann, { seatCount: 1, rules: {}, displayName: 'Ann' })).rejects.toEqual(code('invalid_seat_count'));
      await expect(rooms.create(ann, { seatCount: 7, rules: {}, displayName: 'Ann' })).rejects.toEqual(code('invalid_seat_count'));
      await expect(rooms.create(ann, { seatCount: 4, rules: {}, displayName: '   ' })).rejects.toEqual(code('invalid_name'));
    });

    it('refuses a second live room for the same user', async () => {
      const { rooms, registered, open } = await setup();
      const ann = await registered('Ann');
      await open(ann);
      await expect(rooms.create(ann, { seatCount: 4, rules: {}, displayName: 'Ann' })).rejects.toEqual(code('already_in_room'));
    });

    it('of two racing creates by one user, exactly one wins', async () => {
      const { rooms, registered } = await setup();
      const ann = await registered('Ann');
      const body = { seatCount: 4, rules: {}, displayName: 'Ann' };
      const results = await Promise.allSettled([rooms.create(ann, body), rooms.create(ann, body)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    });
  });

  describe('join', () => {
    it('adds the member, and connected members see it', async () => {
      const { rooms, registered, guest, open, connect, names } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      const gus = await guest('Gus');
      await rooms.join(gus, id, '  Gus  ');
      expect(names(host.connection.room)).toEqual(['Ann', 'Gus']);
      expect(host.connection.room?.members[1]).toMatchObject({ isRegistered: false, connected: false, kind: 'human' });
    });

    it("refuses a person's name taken in any case (Review Focus 2)", async () => {
      const { rooms, registered, open } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      await expect(rooms.join(await registered('Bo'), id, ' ann ')).rejects.toEqual(code('name_taken'));
    });

    it("lets a person take a bot's plain name in either language, and refuses a name starting with [Bot]", async () => {
      const { rooms, registered, open, connect } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      await rooms.command(ann, id, host.playerId, { type: 'lobby.addBot' });
      const bot = host.connection.room!.members[1];
      expect(bot.name).toBe(`[Bot] ${botNameDisplay(bot.botNameId!, 'en')}`);
      await expect(rooms.join(await registered('Di'), id, bot.name)).rejects.toEqual(code('invalid_name'));
      await expect(rooms.join(await registered('Bo'), id, botNameDisplay(bot.botNameId!, 'en')!)).resolves.toBeUndefined();
      await expect(rooms.join(await registered('Cy'), id, botNameDisplay(bot.botNameId!, 'vi')!)).resolves.toBeUndefined();
    });

    it('lets a member rejoin, keeping their name', async () => {
      const { rooms, registered, open, names } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const bo = await registered('Bo');
      await rooms.join(bo, id, 'Bo');
      await rooms.join(bo, id, 'Someone Else');
      expect(names(rooms.snapshot(ann, id))).toEqual(['Ann', 'Bo']);
    });

    it('refuses a full room', async () => {
      const { rooms, registered, open } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann, 2);
      await rooms.join(await registered('Bo'), id, 'Bo');
      await expect(rooms.join(await registered('Cy'), id, 'Cy')).rejects.toEqual(code('room_full'));
    });

    it('of two racing joins for the last seat, exactly one wins (Review Focus 1)', async () => {
      const { rooms, registered, open } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann, 2);
      const [bo, cy] = [await registered('Bo'), await registered('Cy')];
      const results = await Promise.allSettled([rooms.join(bo, id, 'Bo'), rooms.join(cy, id, 'Cy')]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toEqual(code('room_full'));
      expect(rooms.snapshot(ann, id).members).toHaveLength(2);
    });

    it('refuses joining while a member of another room, and an unknown room', async () => {
      const { rooms, registered, open } = await setup();
      const first = await open(await registered('Ann'));
      const second = await open(await registered('Bo'));
      const cy = await registered('Cy');
      await rooms.join(cy, first, 'Cy');
      await expect(rooms.join(cy, second, 'Cy')).rejects.toEqual(code('already_in_room'));
      await expect(rooms.join(cy, randomUUID(), 'Cy')).rejects.toEqual(code('not_found'));
    });
  });

  describe('connections', () => {
    it('welcomes a member with their id and the room, and tells the others they are here', async () => {
      const { rooms, registered, open, connect } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      const bo = await registered('Bo');
      await rooms.join(bo, id, 'Bo');
      const guestSide = await connect(bo, id);
      expect(guestSide.connection.last('welcome')).toEqual({ type: 'welcome', you: { playerId: guestSide.playerId, seatId: null }, room: expect.any(Object), game: null, chat: [] });
      expect(host.connection.room?.members.map((m) => m.connected)).toEqual([true, true]);
    });

    it('refuses a connection from a non-member, and to an unknown room', async () => {
      const { rooms, registered, open } = await setup();
      const id = await open(await registered('Ann'));
      await expect(rooms.connect(await registered('Bo'), id, new FakeConnection())).rejects.toEqual(code('not_member'));
      await expect(rooms.connect(await registered('Cy'), randomUUID(), new FakeConnection())).rejects.toEqual(code('not_found'));
    });

    it("replaces an older connection, and the older one's late close keeps the member connected (Review Focus 4)", async () => {
      const { rooms, registered, open, connect } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const first = await connect(ann, id);
      const second = await connect(ann, id);
      expect(first.connection.last('replaced')).toEqual({ type: 'replaced' });
      expect(first.connection.closed).toBe(true);
      await rooms.disconnect(id, first.playerId, first.connection);
      expect(rooms.snapshot(ann, id).members[0].connected).toBe(true);
      expect(second.connection.closed).toBe(false);
    });

    it('marks a member away when their connection drops', async () => {
      const { rooms, registered, open, connect } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      const bo = await registered('Bo');
      await rooms.join(bo, id, 'Bo');
      const other = await connect(bo, id);
      await rooms.disconnect(id, other.playerId, other.connection);
      expect(host.connection.room?.members[1].connected).toBe(false);
    });
  });

  describe('host commands', () => {
    async function lobby() {
      const ctx = await setup();
      const ann = await ctx.registered('Ann');
      const id = await ctx.open(ann);
      const host = await ctx.connect(ann, id);
      const run = (command: Parameters<RoomService['command']>[3]) => ctx.rooms.command(ann, id, host.playerId, command);
      return { ...ctx, ann, id, host, run };
    }

    it('adds bots with distinct pool names, and refuses when full', async () => {
      const { run, host } = await lobby();
      for (let i = 0; i < 3; i += 1) await run({ type: 'lobby.addBot' });
      const bots = host.connection.room!.members.slice(1);
      expect(new Set(bots.map((b) => b.botNameId)).size).toBe(3);
      for (const bot of bots) {
        expect(botNameIds()).toContain(bot.botNameId);
        expect(bot.name).toBe(`[Bot] ${botNameDisplay(bot.botNameId!, 'en')}`);
      }
      await expect(run({ type: 'lobby.addBot' })).rejects.toEqual(code('room_full'));
    });

    it('refuses every lobby command from a member who is not the host', async () => {
      const { rooms, registered, id, host } = await lobby();
      const bo = await registered('Bo');
      await rooms.join(bo, id, 'Bo');
      const boId = await rooms.connect(bo, id, new FakeConnection());
      const hostId = host.playerId;
      for (const command of [
        { type: 'lobby.addBot' } as const,
        { type: 'lobby.removePlayer', playerId: hostId } as const,
        { type: 'lobby.setRules', seatCount: 5, rules: {} } as const,
        { type: 'lobby.makeHost', playerId: boId } as const,
      ]) {
        await expect(rooms.command(bo, id, boId, command)).rejects.toEqual(code('not_host'));
      }
    });

    it("refuses a command for someone else's player id", async () => {
      const { rooms, registered, id, host } = await lobby();
      const bo = await registered('Bo');
      await rooms.join(bo, id, 'Bo');
      await expect(rooms.command(bo, id, host.playerId, { type: 'lobby.addBot' })).rejects.toEqual(code('not_member'));
    });

    it('removes a human: they are told and disconnected, and their name is free again', async () => {
      const { rooms, registered, id, run, host, names } = await lobby();
      const bo = await registered('Bo');
      await rooms.join(bo, id, 'Bo');
      const kicked = new FakeConnection();
      const boId = await rooms.connect(bo, id, kicked);
      await run({ type: 'lobby.removePlayer', playerId: boId });
      expect(kicked.last('room.left')).toEqual({ type: 'room.left', reason: 'removed' });
      expect(kicked.closed).toBe(true);
      expect(names(host.connection.room)).toEqual(['Ann']);
      await rooms.join(await registered('Cy'), id, 'bo');
      expect(names(host.connection.room)).toEqual(['Ann', 'bo']);
    });

    it('refuses removing the host, or someone who is not there', async () => {
      const { run, host } = await lobby();
      await expect(run({ type: 'lobby.removePlayer', playerId: host.playerId })).rejects.toEqual(code('invalid_message'));
      await expect(run({ type: 'lobby.removePlayer', playerId: 'nobody' })).rejects.toEqual(code('not_found'));
    });

    it('drops First Reveal Bonus below the minimum seat count, keeps it from there', async () => {
      const { run, host } = await lobby();
      await run({ type: 'lobby.setRules', seatCount: 6, rules: { firstRevealDraw: true } });
      expect(host.connection.room).toMatchObject({ seatCount: 6, rules: { firstRevealDraw: true } });
      await run({ type: 'lobby.setRules', seatCount: 5, rules: { firstRevealDraw: true } });
      expect(host.connection.room?.rules).toEqual({ firstRevealDraw: true });
      await run({ type: 'lobby.setRules', seatCount: 4, rules: { firstRevealDraw: true } });
      expect(host.connection.room).toMatchObject({ seatCount: 4, rules: {} });
      expect(host.connection.room?.rules).toEqual({});
    });

    it('keeps the pack when the seat count drops below the First Reveal Bonus minimum', async () => {
      const { run, host } = await lobby();
      await run({ type: 'lobby.setRules', seatCount: 5, rules: { firstRevealDraw: true }, contentPackIds: ['identity'] });
      expect(host.connection.room).toMatchObject({ rules: { firstRevealDraw: true }, modeId: 'guozhan', contentPackIds: ['identity'] });
      await run({ type: 'lobby.setRules', seatCount: 4, rules: { firstRevealDraw: true }, contentPackIds: ['identity'] });
      expect(host.connection.room).toMatchObject({ rules: {}, contentPackIds: ['identity'] });
      await run({ type: 'lobby.setRules', seatCount: 4, rules: {} });
      expect(host.connection.room).toMatchObject({ rules: {}, contentPackIds: ['kingdomWars'] });
    });

    it('setRules to a development-only Identity in production is refused and the room keeps its setup', async () => {
      markIdentityDevelopmentOnly();
      const ctx = await setup({ production: true, registry: registry() });
      const ann = await ctx.registered('Ann');
      const id = await ctx.open(ann, 5);
      const host = await ctx.connect(ann, id);
      const run = (command: Parameters<RoomService['command']>[3]) => ctx.rooms.command(ann, id, host.playerId, command);
      await expect(run({ type: 'lobby.setRules', seatCount: 5, rules: {}, modeId: 'identity', contentPackIds: ['identity'] })).rejects.toEqual(code('mode_not_available'));
      await expect(run({ type: 'lobby.setRules', seatCount: 5, rules: {}, contentPackIds: ['identity'] })).rejects.toEqual(code('mode_not_available'));
      expect(ctx.rooms.snapshot(ann, id)).toMatchObject({ seatCount: 5, modeId: 'guozhan', contentPackIds: ['kingdomWars'], rules: { firstRevealDraw: true } });
      const stored = (await ctx.repos.rooms.listLive()).find((entry) => entry.room.id === id)!.room;
      expect(stored).toMatchObject({ modeId: 'guozhan', contentPackIds: ['kingdomWars'], rules: { firstRevealDraw: true } });
    });

    it('setRules to Identity checks the seat count against 4..max', async () => {
      const ctx = await setup({ registry: registry() });
      const ann = await ctx.registered('Ann');
      const id = await ctx.open(ann, 3);
      const host = await ctx.connect(ann, id);
      const run = (command: Parameters<RoomService['command']>[3]) => ctx.rooms.command(ann, id, host.playerId, command);
      const max = identityMaxSeats(registry());
      await expect(run({ type: 'lobby.setRules', seatCount: 3, rules: {}, modeId: 'identity' })).rejects.toEqual(code('invalid_seat_count'));
      await expect(run({ type: 'lobby.setRules', seatCount: max + 1, rules: {}, modeId: 'identity' })).rejects.toEqual(code('invalid_seat_count'));
      expect(ctx.rooms.snapshot(ann, id)).toMatchObject({ seatCount: 3, modeId: 'guozhan' });
      await run({ type: 'lobby.setRules', seatCount: max, rules: { firstRevealDraw: true }, modeId: 'identity' });
      expect(host.connection.room).toMatchObject({ seatCount: max, modeId: 'identity', contentPackIds: ['identity'], rules: {}, seatLimits: { min: 4, max } });
      // Back to Guozhan: its own limits again.
      await expect(run({ type: 'lobby.setRules', seatCount: 7, rules: {} })).rejects.toEqual(code('invalid_seat_count'));
      await run({ type: 'lobby.setRules', seatCount: 2, rules: {} });
      expect(host.connection.room).toMatchObject({ seatCount: 2, modeId: 'guozhan', contentPackIds: ['kingdomWars'], seatLimits: LIMITS });
    });

    it('start refuses a development-only room in production', async () => {
      markIdentityDevelopmentOnly();
      const dev = await setup();
      const ann = await dev.registered('Ann');
      const id = await dev.rooms.create(ann, { seatCount: 2, rules: {}, contentPackIds: ['identity'], displayName: 'Ann' });
      await dev.rooms.join(await dev.guest('Bo'), id, 'Bo');

      const production = new RoomService({ repos: dev.repos, seatLimits: LIMITS, now: () => T0, production: true, registry: registry() });
      await production.restore();
      const connection = new FakeConnection();
      const playerId = await production.connect(ann, id, connection);
      await expect(production.command(ann, id, playerId, { type: 'lobby.start' })).rejects.toEqual(code('mode_not_available'));
      expect(production.snapshot(ann, id).status).toBe('lobby');
      expect(await dev.repos.games.listRunning()).toEqual([]);
    });

    it('changes the seat count and rules, within the limits and never below the member count', async () => {
      const { run, host } = await lobby();
      await run({ type: 'lobby.setRules', seatCount: 6, rules: { firstRevealDraw: false } });
      expect(host.connection.room).toMatchObject({ seatCount: 6, rules: { firstRevealDraw: true } });
      await run({ type: 'lobby.addBot' });
      await run({ type: 'lobby.addBot' });
      await expect(run({ type: 'lobby.setRules', seatCount: 2, rules: {} })).rejects.toEqual(code('invalid_seat_count'));
      await expect(run({ type: 'lobby.setRules', seatCount: 7, rules: {} })).rejects.toEqual(code('invalid_seat_count'));
      await run({ type: 'lobby.setRules', seatCount: 3, rules: {} });
      expect(host.connection.room?.seatCount).toBe(3);
    });

    it('passes the host role only to a registered human', async () => {
      const { rooms, registered, guest, id, run, host } = await lobby();
      const bo = await registered('Bo');
      await rooms.join(bo, id, 'Bo');
      await rooms.join(await guest('Gus'), id, 'Gus');
      await run({ type: 'lobby.addBot' });
      const [, boMember, gusMember, botMember] = host.connection.room!.members;
      await expect(run({ type: 'lobby.makeHost', playerId: gusMember.playerId })).rejects.toEqual(code('host_must_be_registered'));
      await expect(run({ type: 'lobby.makeHost', playerId: botMember.playerId })).rejects.toEqual(code('host_must_be_registered'));
      await run({ type: 'lobby.makeHost', playerId: boMember.playerId });
      expect(host.connection.room?.hostPlayerId).toBe(boMember.playerId);
      await expect(run({ type: 'lobby.addBot' })).rejects.toEqual(code('not_host'));
    });
  });

  describe('leaving', () => {
    it('drops a member who leaves, for everyone', async () => {
      const { rooms, registered, open, connect, names } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      const bo = await registered('Bo');
      await rooms.join(bo, id, 'Bo');
      const other = await connect(bo, id);
      await rooms.command(bo, id, other.playerId, { type: 'room.leave' });
      expect(names(host.connection.room)).toEqual(['Ann']);
      // The socket layer closes the leaver's connection; its close changes nothing.
      await rooms.disconnect(id, other.playerId, other.connection);
      expect(names(rooms.snapshot(ann, id))).toEqual(['Ann']);
    });

    it('passes the role to a connected registered member first when the host leaves', async () => {
      const { rooms, registered, open, connect } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      const [bo, cy] = [await registered('Bo'), await registered('Cy')];
      await rooms.join(bo, id, 'Bo');
      await rooms.join(cy, id, 'Cy');
      const cySide = await connect(cy, id);
      await rooms.command(ann, id, host.playerId, { type: 'room.leave' });
      expect(cySide.connection.room?.hostPlayerId).toBe(cySide.playerId);
    });

    it('passes the role to an away registered member when no registered member is connected', async () => {
      const { rooms, registered, open, connect } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      const bo = await registered('Bo');
      await rooms.join(bo, id, 'Bo');
      await rooms.command(ann, id, host.playerId, { type: 'room.leave' });
      const snapshot = rooms.snapshot(bo, id);
      expect(snapshot.members.find((m) => m.playerId === snapshot.hostPlayerId)?.name).toBe('Bo');
    });

    it('closes the room when the host leaves and only guests and bots remain (Review Focus 3)', async () => {
      const { rooms, repos, registered, guest, open, connect } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      await rooms.command(ann, id, host.playerId, { type: 'lobby.addBot' });
      const gus = await guest('Gus');
      await rooms.join(gus, id, 'Gus');
      const gusSide = await connect(gus, id);
      await rooms.command(ann, id, host.playerId, { type: 'room.leave' });
      expect(gusSide.connection.last('room.left')).toEqual({ type: 'room.left', reason: 'host_left' });
      expect(gusSide.connection.closed).toBe(true);
      expect(rooms.list(gus).rooms).toEqual([]);
      expect((await repos.rooms.listLive()).find((entry) => entry.room.id === id)).toBeUndefined();
      expect(thrown(() => rooms.snapshot(gus, id))).toEqual(code('not_found'));
    });

    it('changes nothing when the store fails while the host leaves', async () => {
      const repos = createMemoryRepositories();
      let failNext = false;
      // Delegates to the real store; only `update` can be made to fail once.
      const failing = (rooms: Repositories['rooms']): Repositories['rooms'] => ({
        create: (input) => rooms.create(input),
        addPlayer: (input) => rooms.addPlayer(input),
        setSide: (playerId, side) => rooms.setSide(playerId, side),
        markLeft: (playerId, at) => rooms.markLeft(playerId, at),
        listLive: () => rooms.listLive(),
        update: async (roomId, changes, at) => {
          if (failNext) {
            failNext = false;
            throw new Error('store down');
          }
          return rooms.update(roomId, changes, at);
        },
      });
      const wrapped: Repositories = {
        ...repos,
        rooms: failing(repos.rooms),
        transaction: (work) => repos.transaction((tx) => work({ ...tx, rooms: failing(tx.rooms) })),
      };
      const rooms = new RoomService({ repos: wrapped, seatLimits: LIMITS, production: false, now: () => T0 });
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: new Date(T0) });
      const bo = await repos.users.createRegistered({ email: 'bo@example.com', passwordHash: 'h', displayName: 'Bo', now: new Date(T0) });
      const id = await rooms.create(ann, { seatCount: 4, rules: {}, displayName: 'Ann' });
      await rooms.join(bo, id, 'Bo');
      const before = rooms.snapshot(ann, id);

      failNext = true;
      await expect(rooms.command(ann, id, before.hostPlayerId!, { type: 'room.leave' })).rejects.toThrow('store down');

      expect(rooms.snapshot(ann, id)).toEqual(before);
      const stored = (await repos.rooms.listLive()).find((entry) => entry.room.id === id);
      expect(stored?.players.map((p) => p.displayName)).toEqual(['Ann', 'Bo']);
      expect(stored?.room.hostPlayerId).toBe(before.hostPlayerId);
    });

    it('closes the room when the last human leaves', async () => {
      const { rooms, registered, open, connect } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      await rooms.command(ann, id, host.playerId, { type: 'lobby.addBot' });
      await rooms.command(ann, id, host.playerId, { type: 'room.leave' });
      expect(rooms.list(ann).rooms).toEqual([]);
    });
  });

  describe('tick', () => {
    async function hostAway() {
      const ctx = await setup();
      const ann = await ctx.registered('Ann');
      const id = await ctx.open(ann);
      const host = await ctx.connect(ann, id);
      const bo = await ctx.registered('Bo');
      await ctx.rooms.join(bo, id, 'Bo');
      const boSide = await ctx.connect(bo, id);
      await ctx.rooms.disconnect(id, host.playerId, host.connection);
      return { ...ctx, ann, bo, id, host, boSide };
    }

    it('keeps the host role while the host has been away for less than 60 s', async () => {
      const { rooms, advance, boSide, host } = await hostAway();
      advance(HOST_AWAY_MS - 1);
      await rooms.tick();
      expect(boSide.connection.room?.hostPlayerId).toBe(host.playerId);
    });

    it('passes the role to the earliest connected registered member after 60 s', async () => {
      const { rooms, advance, boSide } = await hostAway();
      advance(HOST_AWAY_MS);
      await rooms.tick();
      expect(boSide.connection.room?.hostPlayerId).toBe(boSide.playerId);
    });

    it('keeps the role, so the room waits, when no registered member is connected', async () => {
      const { rooms, advance, boSide, host, bo, id } = await hostAway();
      await rooms.disconnect(id, boSide.playerId, boSide.connection);
      advance(HOST_AWAY_MS * 2);
      await rooms.tick();
      expect(rooms.snapshot(bo, id).hostPlayerId).toBe(host.playerId);
    });

    it('closes a lobby with no input for 30 minutes, and tells its members', async () => {
      const { rooms, advance, boSide, bo } = await hostAway();
      advance(LOBBY_IDLE_MS - 1);
      await rooms.tick();
      expect(rooms.list(bo).rooms).toHaveLength(1);
      advance(1);
      await rooms.tick();
      expect(boSide.connection.last('room.left')).toEqual({ type: 'room.left', reason: 'idle' });
      expect(boSide.connection.closed).toBe(true);
      expect(rooms.list(bo).rooms).toEqual([]);
    });

    it('counts a lobby command as activity', async () => {
      const { rooms, advance, registered, open } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await rooms.connect(ann, id, new FakeConnection());
      advance(LOBBY_IDLE_MS - 1000);
      await rooms.command(ann, id, host, { type: 'lobby.addBot' });
      advance(2000);
      await rooms.tick();
      expect(rooms.list(await registered('Bo')).rooms).toHaveLength(1);
    });
  });

  describe('list and snapshot', () => {
    it("lists open rooms with the host's name, the count and capacity, your rooms first", async () => {
      const { rooms, registered, open } = await setup();
      const ann = await registered('Ann');
      const bo = await registered('Bo');
      const annRoom = await open(ann, 4);
      const boRoom = await open(bo, 6);
      const list = rooms.list(ann);
      expect(list.seatLimits).toEqual(LIMITS);
      expect(list.rooms).toEqual([
        { id: annRoom, visibility: 'open', hostName: 'Ann', memberCount: 1, capacity: 4, status: 'lobby', youAreMember: true, modeId: 'guozhan', contentPackIds: ['kingdomWars'] },
        { id: boRoom, visibility: 'open', hostName: 'Bo', memberCount: 1, capacity: 6, status: 'lobby', youAreMember: false, modeId: 'guozhan', contentPackIds: ['kingdomWars'] },
      ]);
    });

    it('an Identity room is listed with its mode and packs', async () => {
      const { rooms, registered } = await setup({ registry: registry() });
      const ann = await registered('Ann');
      const id = await rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'identity', displayName: 'Ann' });
      expect(rooms.list(await registered('Bo')).rooms).toEqual([
        { id, visibility: 'open', hostName: 'Ann', memberCount: 1, capacity: 4, status: 'lobby', youAreMember: false, modeId: 'identity', contentPackIds: ['identity'] },
      ]);
    });

    it('lists the modes with their packs, development-only ones marked, when not in production', async () => {
      markIdentityDevelopmentOnly();
      const { rooms, registered } = await setup({ registry: registry() });
      expect(rooms.list(await registered('Ann')).modes).toEqual([
        { id: 'guozhan', style: 'dual', packs: [{ id: 'kingdomWars', developmentOnly: false }, { id: 'identity', developmentOnly: true }, { id: 'strategicAdvantage', developmentOnly: false, addOn: true }, { id: 'formation', developmentOnly: true, addOn: true }, { id: 'momentum', developmentOnly: true, addOn: true }], defaultPackId: 'kingdomWars', developmentOnly: false, seatLimits: LIMITS },
        { id: 'identity', style: 'single', packs: [{ id: 'identity', developmentOnly: true }, { id: 'okf', developmentOnly: false, addOn: true }, { id: 'god', developmentOnly: true, addOn: true }], defaultPackId: 'identity', developmentOnly: true, seatLimits: { min: 4, max: identityMaxSeats(registry()) } },
        { id: 'landlord', style: 'single', packs: [{ id: 'identity', developmentOnly: true }, { id: 'okf', developmentOnly: false, addOn: true }], defaultPackId: 'identity', developmentOnly: false, seatLimits: { min: 3, max: 3 } },
        { id: 'hulao-gate', style: 'single', packs: [{ id: 'identity', developmentOnly: true }, { id: 'okf', developmentOnly: false, addOn: true }], defaultPackId: 'identity', developmentOnly: false, seatLimits: { min: 4, max: 4 } },
      ]);
    });

    it('an Identity room with god stores the add-on in the game rules, production refuses it, and Guozhan refuses it', async () => {
      const { rooms, registered, repos } = await setup({ registry: registry() });
      const ann = await registered('Ann');
      const id = await rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'identity', contentPackIds: ['identity', 'god'], displayName: 'Ann' });
      expect((await repos.rooms.listLive()).find((live) => live.room.id === id)!.room.rules).toEqual({ deck: 'identity', addOnPackIds: ['god'] });
      await expect(rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'guozhan', contentPackIds: ['kingdomWars', 'god'], displayName: 'Ann' })).rejects.toBeDefined();
      const prod = await setup({ production: true, registry: registry() });
      await expect(prod.rooms.create(await prod.registered('Cy'), { seatCount: 4, rules: {}, modeId: 'identity', contentPackIds: ['identity', 'god'], displayName: 'Cy' })).rejects.toMatchObject({ code: 'mode_not_available' });
    });

    it('an Identity room with okf stores the add-on in the game rules, in production too', async () => {
      const { rooms, registered, repos } = await setup({ registry: registry() });
      const ann = await registered('Ann');
      const id = await rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'identity', contentPackIds: ['identity', 'okf'], displayName: 'Ann' });
      expect(rooms.snapshot(ann, id)).toMatchObject({ modeId: 'identity', contentPackIds: ['identity', 'okf'] });
      expect((await repos.rooms.listLive()).find((live) => live.room.id === id)!.room.rules).toEqual({ deck: 'identity', addOnPackIds: ['okf'] });
      const prod = await setup({ production: true, registry: registry() });
      await expect(prod.rooms.create(await prod.registered('Cy'), { seatCount: 4, rules: {}, modeId: 'identity', contentPackIds: ['identity', 'okf'], displayName: 'Cy' })).resolves.toBeDefined();
    });

    it('a production listing leaves a development-only Identity and its pack out of modes', async () => {
      markIdentityDevelopmentOnly();
      const { rooms, registered } = await setup({ production: true, registry: registry() });
      expect(rooms.list(await registered('Ann')).modes).toEqual([
        { id: 'guozhan', style: 'dual', packs: [{ id: 'kingdomWars', developmentOnly: false }, { id: 'strategicAdvantage', developmentOnly: false, addOn: true }], defaultPackId: 'kingdomWars', developmentOnly: false, seatLimits: LIMITS },
        { id: 'landlord', style: 'single', packs: [{ id: 'okf', developmentOnly: false, addOn: true }], defaultPackId: 'identity', developmentOnly: false, seatLimits: { min: 3, max: 3 } },
        { id: 'hulao-gate', style: 'single', packs: [{ id: 'okf', developmentOnly: false, addOn: true }], defaultPackId: 'identity', developmentOnly: false, seatLimits: { min: 4, max: 4 } },
      ]);
    });

    it('a production listing offers every mode, without the Formation, Momentum and God packs', async () => {
      const { rooms, registered } = await setup({ production: true, registry: registry() });
      expect(rooms.list(await registered('Ann')).modes).toEqual([
        { id: 'guozhan', style: 'dual', packs: [{ id: 'kingdomWars', developmentOnly: false }, { id: 'identity', developmentOnly: false }, { id: 'strategicAdvantage', developmentOnly: false, addOn: true }], defaultPackId: 'kingdomWars', developmentOnly: false, seatLimits: LIMITS },
        { id: 'identity', style: 'single', packs: [{ id: 'identity', developmentOnly: false }, { id: 'okf', developmentOnly: false, addOn: true }], defaultPackId: 'identity', developmentOnly: false, seatLimits: { min: 4, max: identityMaxSeats(registry()) } },
        { id: 'landlord', style: 'single', packs: [{ id: 'identity', developmentOnly: false }, { id: 'okf', developmentOnly: false, addOn: true }], defaultPackId: 'identity', developmentOnly: false, seatLimits: { min: 3, max: 3 } },
        { id: 'hulao-gate', style: 'single', packs: [{ id: 'identity', developmentOnly: false }, { id: 'okf', developmentOnly: false, addOn: true }], defaultPackId: 'identity', developmentOnly: false, seatLimits: { min: 4, max: 4 } },
      ]);
    });

    it('creates an Identity room in production', async () => {
      const { rooms, registered } = await setup({ production: true, registry: registry() });
      const ann = await registered('Ann');
      const id = await rooms.create(ann, { seatCount: 5, rules: {}, modeId: 'identity', contentPackIds: ['identity'], displayName: 'Ann' });
      expect(rooms.snapshot(ann, id)).toMatchObject({ modeId: 'identity', contentPackIds: ['identity'] });
    });

    it('a legacy room stored with deck identity still lists and starts as Guozhan', async () => {
      const { repos, registered, guest } = await setup();
      const ann = await registered('Ann');
      const bo = await guest('Bo');
      const room = await repos.rooms.create({ visibility: 'open', seatCount: 2, rules: { deck: 'identity' }, now: new Date(T0) });
      const host = await repos.rooms.addPlayer({ roomId: room.id, userId: ann.id, kind: 'human', displayName: 'Ann', now: new Date(T0) });
      await repos.rooms.addPlayer({ roomId: room.id, userId: bo.id, kind: 'human', displayName: 'Bo', now: new Date(T0 + 1) });
      await repos.rooms.update(room.id, { hostPlayerId: host.id }, new Date(T0));

      const restarted = new RoomService({ repos, seatLimits: LIMITS, production: false, now: () => T0, registry: registry(), startHoldMs: 0, pacePlayback: false });
      await restarted.restore();
      expect(restarted.list(ann).rooms).toEqual([expect.objectContaining({ id: room.id, modeId: 'guozhan', contentPackIds: ['identity'] })]);
      const connection = new FakeConnection();
      const playerId = await restarted.connect(ann, room.id, connection);
      expect(connection.room).toMatchObject({ modeId: 'guozhan', contentPackIds: ['identity'], rules: {} });
      await restarted.command(ann, room.id, playerId, { type: 'lobby.start' });
      const [game] = await repos.games.listRunning();
      expect(game.rules).toMatchObject({ deck: 'identity' });
      expect(connection.game).toBeDefined();
      await restarted.stop();
    });

    it('lists the newest open rooms first', async () => {
      const { rooms, registered, open, advance } = await setup();
      const first = await open(await registered('Ann'));
      advance(1000);
      const second = await open(await registered('Bo'));
      expect(rooms.list(await registered('Cy')).rooms.map((r) => r.id)).toEqual([second, first]);
    });

    it('answers not_member to a non-member and not_found to an unknown room', async () => {
      const { rooms, registered, open } = await setup();
      const id = await open(await registered('Ann'));
      const bo = await registered('Bo');
      expect(thrown(() => rooms.snapshot(bo, id))).toEqual(code('not_member'));
      expect(thrown(() => rooms.snapshot(bo, randomUUID()))).toEqual(code('not_found'));
    });

    it('never puts user ids in a snapshot', async () => {
      const { rooms, registered, open } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      expect(JSON.stringify(rooms.snapshot(ann, id))).not.toContain(ann.id);
    });
  });

  describe('restore', () => {
    it('reloads live lobbies with every human away and bots connected', async () => {
      const { rooms, repos, registered, open, connect } = await setup();
      const ann = await registered('Ann');
      const id = await open(ann);
      const host = await connect(ann, id);
      await rooms.command(ann, id, host.playerId, { type: 'lobby.addBot' });

      const restarted = new RoomService({ repos, seatLimits: LIMITS, production: false, now: () => T0 + 5000 });
      await restarted.restore();

      const snapshot = restarted.snapshot(ann, id);
      expect(snapshot.members.map((m) => [m.name, m.connected, m.isRegistered])).toEqual([
        ['Ann', false, true],
        [expect.stringMatching(/^\[Bot\] /), true, false],
      ]);
      expect(snapshot.hostPlayerId).toBe(host.playerId);
    });

    it('closes a stored room that has no human member', async () => {
      const { repos } = await setup();
      const room = await repos.rooms.create({ visibility: 'open', seatCount: 4, rules: {}, now: new Date(T0) });
      await repos.rooms.addPlayer({ roomId: room.id, userId: null, kind: 'bot', displayName: 'Bot 1', now: new Date(T0) });

      const restarted = new RoomService({ repos, seatLimits: LIMITS, production: false, now: () => T0 });
      await restarted.restore();

      expect((await repos.rooms.listLive()).find((entry) => entry.room.id === room.id)).toBeUndefined();
    });
  });
});

describe('RoomService lobby sides', () => {
  // A seeded random, so a shuffle is the same on every run.
  const seeded = (seed: number) => () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
    return seed / 2 ** 31;
  };

  // Ann (registered host, connected) in an open Landlord room, with `bots` bots added.
  async function landlordLobby(bots: number, options: Partial<RoomServiceDeps> = {}) {
    const ctx = await setup({ registry: registry(), ...options });
    const ann = await ctx.registered('Ann');
    const id = await ctx.rooms.create(ann, { seatCount: 3, rules: {}, modeId: 'landlord', displayName: 'Ann' });
    const host = await ctx.connect(ann, id);
    const run = (command: Parameters<RoomService['command']>[3]) => ctx.rooms.command(ann, id, host.playerId, command);
    for (let i = 0; i < bots; i += 1) await run({ type: 'lobby.addBot' });
    const members = () => host.connection.room?.members ?? ctx.rooms.snapshot(ann, id).members;
    const sides = () => members().map((m) => m.side);
    return { ...ctx, ann, id, host, run, members, sides };
  }

  it('gives each arrival the first side with room: the host, then two bots, are Landlord, Peasant, Peasant', async () => {
    const { sides } = await landlordLobby(2);
    expect(sides()).toEqual(['landlord', 'peasant', 'peasant']);
  });

  it('gives no side in a mode without sides', async () => {
    const { rooms, registered, connect } = await setup({ registry: registry() });
    const ann = await registered('Ann');
    const id = await rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'identity', displayName: 'Ann' });
    const host = await connect(ann, id);
    await rooms.command(ann, id, host.playerId, { type: 'lobby.addBot' });
    expect(host.connection.room!.members.map((m) => m.side)).toEqual([null, null]);
  });

  it('lets a guest move only themselves: moving a bot or the host is not_host', async () => {
    const { rooms, guest, id, run, members, sides } = await landlordLobby(1);
    const gus = await guest('Gus');
    await rooms.join(gus, id, 'Gus');
    const gusId = await rooms.connect(gus, id, new FakeConnection());
    const [host, bot] = members();
    const move = (playerId: string, side: string) => rooms.command(gus, id, gusId, { type: 'lobby.setSide', playerId, side });
    await expect(move(bot.playerId, 'landlord')).rejects.toEqual(code('not_host'));
    await expect(move(host.playerId, 'peasant')).rejects.toEqual(code('not_host'));
    await move(gusId, 'landlord');
    expect(sides()).toEqual(['landlord', 'peasant', 'landlord']);
    expect(members().filter((m) => m.side === 'landlord')).toHaveLength(2);
    // The host moves a bot.
    await run({ type: 'lobby.setSide', playerId: bot.playerId, side: 'landlord' });
    expect(sides()).toEqual(['landlord', 'landlord', 'landlord']);
  });

  it('refuses an unknown side, and any side in a mode without sides', async () => {
    const { run, host } = await landlordLobby(0);
    await expect(run({ type: 'lobby.setSide', playerId: host.playerId, side: 'lord' })).rejects.toEqual(code('invalid_side'));
    const { rooms, registered, connect } = await setup({ registry: registry() });
    const ann = await registered('Ann');
    const id = await rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'identity', displayName: 'Ann' });
    const identityHost = await connect(ann, id);
    await expect(rooms.command(ann, id, identityHost.playerId, { type: 'lobby.setSide', playerId: identityHost.playerId, side: 'landlord' })).rejects.toEqual(code('invalid_side'));
  });

  it('refuses to move someone who is not in the room', async () => {
    const { run } = await landlordLobby(0);
    await expect(run({ type: 'lobby.setSide', playerId: 'nobody', side: 'peasant' })).rejects.toEqual(code('not_found'));
  });

  it('stores the side, so a restart keeps it', async () => {
    const { repos, ann, id, run, members } = await landlordLobby(1);
    await run({ type: 'lobby.setSide', playerId: members()[0].playerId, side: 'peasant' });
    const restarted = new RoomService({ repos, seatLimits: LIMITS, production: false, now: () => T0, registry: registry() });
    await restarted.restore();
    expect(restarted.snapshot(ann, id).members.map((m) => m.side)).toEqual(['peasant', 'peasant']);
  });

  it('puts the next arrival into the side a removed member left', async () => {
    const { run, members, sides } = await landlordLobby(2);
    await run({ type: 'lobby.setSide', playerId: members()[0].playerId, side: 'peasant' });
    await run({ type: 'lobby.setSide', playerId: members()[1].playerId, side: 'landlord' });
    const landlordBot = members()[1];
    await run({ type: 'lobby.removePlayer', playerId: landlordBot.playerId });
    expect(sides()).toEqual(['peasant', 'peasant']);
    await run({ type: 'lobby.addBot' });
    expect(sides()).toEqual(['peasant', 'peasant', 'landlord']);
  });

  it('deals sides in join order when the mode gets sides, and clears them when it loses them', async () => {
    const { rooms, registered, connect } = await setup({ registry: registry() });
    const ann = await registered('Ann');
    const id = await rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'identity', displayName: 'Ann' });
    const host = await connect(ann, id);
    const run = (command: Parameters<RoomService['command']>[3]) => rooms.command(ann, id, host.playerId, command);
    await run({ type: 'lobby.addBot' });
    await run({ type: 'lobby.addBot' });
    const sides = () => host.connection.room!.members.map((m) => m.side);
    expect(sides()).toEqual([null, null, null]);
    await run({ type: 'lobby.setRules', seatCount: 3, rules: {}, modeId: 'landlord' });
    expect(sides()).toEqual(['landlord', 'peasant', 'peasant']);
    await run({ type: 'lobby.setRules', seatCount: 4, rules: {}, modeId: 'identity' });
    expect(sides()).toEqual([null, null, null]);
  });

  it('drops the Hulao Gate sides when the room switches to Identity', async () => {
    const { rooms, registered, connect } = await setup({ registry: registry() });
    const ann = await registered('Ann');
    const id = await rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'hulao-gate', displayName: 'Ann' });
    const host = await connect(ann, id);
    const run = (command: Parameters<RoomService['command']>[3]) => rooms.command(ann, id, host.playerId, command);
    for (let i = 0; i < 3; i += 1) await run({ type: 'lobby.addBot' });
    const sides = () => host.connection.room!.members.map((m) => m.side);
    expect(sides()).toEqual(['lubu', 'ally', 'ally', 'ally']);
    await run({ type: 'lobby.setRules', seatCount: 4, rules: {}, modeId: 'identity' });
    expect(sides()).toEqual([null, null, null, null]);
  });

  it('refuses a Hulao Gate room with other than 4 seats', async () => {
    const { rooms, registered } = await setup({ registry: registry() });
    const ann = await registered('Ann');
    await expect(rooms.create(ann, { seatCount: 3, rules: {}, modeId: 'hulao-gate', displayName: 'Ann' })).rejects.toBeDefined();
    await expect(rooms.create(ann, { seatCount: 5, rules: {}, modeId: 'hulao-gate', displayName: 'Ann' })).rejects.toBeDefined();
  });

  it('accepts Landlord, Hulao Gate and Strategic Advantage rooms in production, and refuses Formation there', async () => {
    const prod = await setup({ production: true, registry: registry() });
    await expect(prod.rooms.create(await prod.registered('Cy'), { seatCount: 4, rules: {}, modeId: 'hulao-gate', displayName: 'Cy' })).resolves.toBeDefined();
    await expect(prod.rooms.create(await prod.registered('Bo'), { seatCount: 3, rules: {}, modeId: 'landlord', contentPackIds: ['identity', 'okf'], displayName: 'Bo' })).resolves.toBeDefined();
    await expect(prod.rooms.create(await prod.registered('Ann'), { seatCount: 4, rules: {}, modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'], displayName: 'Ann' })).resolves.toBeDefined();
    await expect(prod.rooms.create(await prod.registered('Di'), { seatCount: 4, rules: {}, modeId: 'guozhan', contentPackIds: ['kingdomWars', 'formation'], displayName: 'Di' })).rejects.toMatchObject({ code: 'mode_not_available' });
  });

  it('keeps the sides when the rules change but the mode does not', async () => {
    const { run, members, sides } = await landlordLobby(2);
    await run({ type: 'lobby.setSide', playerId: members()[2].playerId, side: 'landlord' });
    await run({ type: 'lobby.setRules', seatCount: 3, rules: {}, modeId: 'landlord', contentPackIds: ['identity', 'okf'] });
    expect(sides()).toEqual(['landlord', 'peasant', 'landlord']);
  });

  it('shuffles the sides for the host, one Landlord and two Peasants, and refuses a guest', async () => {
    const { rooms, guest, id, run, members, sides } = await landlordLobby(1, { random: seeded(7) });
    const gus = await guest('Gus');
    await rooms.join(gus, id, 'Gus');
    const gusId = await rooms.connect(gus, id, new FakeConnection());
    await run({ type: 'lobby.setSide', playerId: members()[0].playerId, side: 'peasant' });
    await run({ type: 'lobby.shuffleSides' });
    expect(sides().filter((s) => s === 'landlord')).toHaveLength(1);
    expect(sides().filter((s) => s === 'peasant')).toHaveLength(2);
    await expect(rooms.command(gus, id, gusId, { type: 'lobby.shuffleSides' })).rejects.toEqual(code('not_host'));
  });

  it('refuses to move or shuffle once the game is running', async () => {
    const { run, members } = await landlordLobby(2);
    await run({ type: 'lobby.start' });
    await expect(run({ type: 'lobby.setSide', playerId: members()[0].playerId, side: 'peasant' })).rejects.toEqual(code('in_progress'));
    await expect(run({ type: 'lobby.shuffleSides' })).rejects.toEqual(code('in_progress'));
  });

  it('refuses to shuffle in a mode without sides', async () => {
    const { rooms, registered, connect } = await setup({ registry: registry() });
    const ann = await registered('Ann');
    const id = await rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'identity', displayName: 'Ann' });
    const host = await connect(ann, id);
    await expect(rooms.command(ann, id, host.playerId, { type: 'lobby.shuffleSides' })).rejects.toEqual(code('invalid_side'));
  });

  it.each([
    ['Landlord to Identity', 'landlord', 'identity', 3, 4, ['landlord', 'peasant', 'peasant']],
    ['Identity to Landlord', 'identity', 'landlord', 4, 3, [null, null, null]],
  ])('changes nothing when the store fails while the mode changes, %s', async (_name, from, to, seatsFrom, seatsTo, sidesBefore) => {
    const repos = createMemoryRepositories();
    let failSetSide = false;
    // Delegates to the real store; only `setSide` can be made to fail.
    const failing = (rooms: Repositories['rooms']): Repositories['rooms'] => ({
      ...rooms,
      create: (input) => rooms.create(input),
      addPlayer: (input) => rooms.addPlayer(input),
      markLeft: (playerId, at) => rooms.markLeft(playerId, at),
      listLive: () => rooms.listLive(),
      update: (roomId, changes, at) => rooms.update(roomId, changes, at),
      setSide: async (playerId, side) => {
        if (failSetSide) throw new Error('store down');
        return rooms.setSide(playerId, side);
      },
    });
    const wrapped: Repositories = {
      ...repos,
      rooms: failing(repos.rooms),
      transaction: (work) => repos.transaction((tx) => work({ ...tx, rooms: failing(tx.rooms) })),
    };
    const rooms = new RoomService({ repos: wrapped, seatLimits: LIMITS, production: false, now: () => T0, registry: registry() });
    const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: new Date(T0) });
    const id = await rooms.create(ann, { seatCount: seatsFrom, rules: {}, modeId: from, displayName: 'Ann' });
    const host = new FakeConnection();
    const playerId = await rooms.connect(ann, id, host);
    await rooms.command(ann, id, playerId, { type: 'lobby.addBot' });
    await rooms.command(ann, id, playerId, { type: 'lobby.addBot' });
    const before = rooms.snapshot(ann, id);
    expect(before.members.map((m) => m.side)).toEqual(sidesBefore);

    failSetSide = true;
    await expect(rooms.command(ann, id, playerId, { type: 'lobby.setRules', seatCount: seatsTo, rules: {}, modeId: to })).rejects.toThrow('store down');

    expect(rooms.snapshot(ann, id)).toEqual(before);
    const stored = (await repos.rooms.listLive()).find((entry) => entry.room.id === id);
    expect(stored?.room.modeId).toBe(from);
    expect(stored?.players.map((p) => p.side)).toEqual(sidesBefore);
  });

  it('shows each member\'s side in the snapshot', async () => {
    const { rooms, ann, id } = await landlordLobby(2);
    for (const member of rooms.snapshot(ann, id).members) expect(member.side).not.toBeNull();
  });
});
