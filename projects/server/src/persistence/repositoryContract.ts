import { randomUUID } from 'node:crypto';
import type { GameRules } from 'engine';
import type { ActionSource } from 'protocol';
import { GameSeat, SeatResultRecord } from './records';
import { EmailTakenError, IdentityTakenError, NameTakenError, NewGameAction, RepositoryHarness, StaleGameError } from './repositories';

const NOW = new Date('2026-10-13T12:00:00.000Z');
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);

// Behaviour every store must share. Run against the in-memory store always,
// and against Postgres when TEST_DATABASE_URL is set. One store is opened per
// suite, so every test uses its own fresh emails.
export function describeRepositoryContract(open: () => Promise<RepositoryHarness>): void {
  let harness: RepositoryHarness;
  const repos = () => harness.repos;
  const freshEmail = () => `user-${randomUUID()}@example.com`;
  const registered = (email = freshEmail()) => repos().users.createRegistered({ email, passwordHash: 'hash', displayName: 'Ann', now: NOW });

  beforeAll(async () => {
    harness = await open();
  });
  afterAll(async () => {
    await harness?.teardown();
  });

  describe('users', () => {
    it('creates a registered user and finds it by id and by email in any case', async () => {
      const email = freshEmail();
      const user = await registered(email);
      expect(user).toEqual({
        id: expect.any(String),
        kind: 'registered',
        email,
        passwordHash: 'hash',
        displayName: 'Ann',
        emailVerifiedAt: null,
        createdAt: NOW,
        updatedAt: NOW,
        lastSeenAt: NOW,
      });
      expect(await repos().users.findById(user.id)).toEqual(user);
      expect(await repos().users.findByEmail(email.toUpperCase())).toEqual(user);
    });

    it('returns null for an unknown id or email', async () => {
      expect(await repos().users.findById(randomUUID())).toBeNull();
      expect(await repos().users.findByEmail(freshEmail())).toBeNull();
    });

    it('refuses a second user with the same email in another case', async () => {
      const email = freshEmail();
      await registered(email);
      await expect(registered(email.toUpperCase())).rejects.toBeInstanceOf(EmailTakenError);
    });

    it('lets exactly one of two racing sign-ups with the same email win', async () => {
      const email = freshEmail();
      const results = await Promise.allSettled([registered(email), registered(email)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
      expect(rejected.reason).toBeInstanceOf(EmailTakenError);
    });

    it('creates a guest with no email or password', async () => {
      const guest = await repos().users.createGuest({ displayName: 'Guest', now: NOW });
      expect(guest).toMatchObject({ kind: 'guest', email: null, passwordHash: null, displayName: 'Guest' });
    });

    it('sets a new password hash and records the update time', async () => {
      const user = await registered();
      await repos().users.setPasswordHash(user.id, 'new-hash', minutes(5));
      expect(await repos().users.findById(user.id)).toMatchObject({ passwordHash: 'new-hash', updatedAt: minutes(5) });
    });

    it('touch moves last_seen_at', async () => {
      const user = await registered();
      await repos().users.touch(user.id, minutes(7));
      expect((await repos().users.findById(user.id))?.lastSeenAt).toEqual(minutes(7));
    });

    it('deletes idle guests and their sessions, and nothing else', async () => {
      const longAgo = new Date('2025-12-01T00:00:00.000Z');
      const cutoff = new Date('2026-01-01T00:00:00.000Z');
      const idleGuest = await repos().users.createGuest({ displayName: 'Idle', now: longAgo });
      const freshGuest = await repos().users.createGuest({ displayName: 'Fresh', now: NOW });
      const idleRegistered = await repos().users.createRegistered({ email: freshEmail(), passwordHash: 'h', displayName: 'Old', now: longAgo });
      const idleSessionHash = `t-${randomUUID()}`;
      await repos().sessions.create({ userId: idleGuest.id, tokenHash: idleSessionHash, now: longAgo, expiresAt: minutes(60) });

      expect(await repos().users.deleteIdleGuests(cutoff)).toBeGreaterThanOrEqual(1);

      expect(await repos().users.findById(idleGuest.id)).toBeNull();
      expect(await repos().users.findById(freshGuest.id)).not.toBeNull();
      expect(await repos().users.findById(idleRegistered.id)).not.toBeNull();
      expect(await repos().sessions.findActiveByTokenHash(idleSessionHash, new Date('2025-12-01T00:30:00.000Z'))).toBeNull();
    });
  });

  describe('sessions', () => {
    it('finds an active session by token hash until it expires', async () => {
      const user = await registered();
      const tokenHash = `t-${randomUUID()}`;
      const session = await repos().sessions.create({ userId: user.id, tokenHash, now: NOW, expiresAt: minutes(10) });
      expect(session).toEqual({ id: expect.any(String), userId: user.id, tokenHash, createdAt: NOW, lastSeenAt: NOW, expiresAt: minutes(10), revokedAt: null });
      expect(await repos().sessions.findActiveByTokenHash(tokenHash, minutes(9))).toEqual(session);
      expect(await repos().sessions.findActiveByTokenHash(tokenHash, minutes(10))).toBeNull();
    });

    it('slides last_seen_at and expires_at', async () => {
      const user = await registered();
      const tokenHash = `t-${randomUUID()}`;
      const session = await repos().sessions.create({ userId: user.id, tokenHash, now: NOW, expiresAt: minutes(10) });
      await repos().sessions.slide(session.id, minutes(9), minutes(19));
      expect(await repos().sessions.findActiveByTokenHash(tokenHash, minutes(15))).toMatchObject({ lastSeenAt: minutes(9), expiresAt: minutes(19) });
    });

    it('a revoked session is no longer active', async () => {
      const user = await registered();
      const tokenHash = `t-${randomUUID()}`;
      const session = await repos().sessions.create({ userId: user.id, tokenHash, now: NOW, expiresAt: minutes(10) });
      await repos().sessions.revoke(session.id, minutes(1));
      expect(await repos().sessions.findActiveByTokenHash(tokenHash, minutes(2))).toBeNull();
    });

    it("revokeAllForUser revokes only that user's sessions", async () => {
      const ann = await registered();
      const bo = await registered();
      const annHashes = [`t-${randomUUID()}`, `t-${randomUUID()}`];
      const boHash = `t-${randomUUID()}`;
      for (const tokenHash of annHashes) await repos().sessions.create({ userId: ann.id, tokenHash, now: NOW, expiresAt: minutes(10) });
      await repos().sessions.create({ userId: bo.id, tokenHash: boHash, now: NOW, expiresAt: minutes(10) });

      await repos().sessions.revokeAllForUser(ann.id, minutes(1));

      for (const tokenHash of annHashes) expect(await repos().sessions.findActiveByTokenHash(tokenHash, minutes(2))).toBeNull();
      expect(await repos().sessions.findActiveByTokenHash(boHash, minutes(2))).not.toBeNull();
    });

    it('deleteExpired deletes sessions expired or revoked before the cutoff, and only those', async () => {
      // Dates long before every other test's, so the count is exact on a shared store.
      const at = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
      const cutoff = at('2020-06-01');
      const user = await registered();
      const hash = () => `t-${randomUUID()}`;
      const [expired, revoked, live, revokedLater] = [hash(), hash(), hash(), hash()];
      await repos().sessions.create({ userId: user.id, tokenHash: expired, now: at('2020-01-01'), expiresAt: at('2020-03-01') });
      const revokedSession = await repos().sessions.create({ userId: user.id, tokenHash: revoked, now: at('2020-01-01'), expiresAt: at('2030-01-01') });
      await repos().sessions.revoke(revokedSession.id, at('2020-03-01'));
      await repos().sessions.create({ userId: user.id, tokenHash: live, now: at('2020-01-01'), expiresAt: at('2020-09-01') });
      const revokedLaterSession = await repos().sessions.create({ userId: user.id, tokenHash: revokedLater, now: at('2020-01-01'), expiresAt: at('2030-01-01') });
      await repos().sessions.revoke(revokedLaterSession.id, at('2020-09-01'));

      expect(await repos().sessions.deleteExpired(cutoff)).toBe(2);

      expect(await repos().sessions.deleteExpired(cutoff)).toBe(0);
      // Still there: active at a time before it expires.
      expect(await repos().sessions.findActiveByTokenHash(live, at('2020-08-01'))).not.toBeNull();
      // Gone: it would otherwise be active at this time.
      expect(await repos().sessions.findActiveByTokenHash(expired, at('2020-02-01'))).toBeNull();
    });
  });

  describe('reset tokens', () => {
    it('consumes a token once', async () => {
      const user = await registered();
      const tokenHash = `r-${randomUUID()}`;
      await repos().resetTokens.create({ userId: user.id, tokenHash, now: NOW, expiresAt: minutes(60) });
      expect(await repos().resetTokens.consume(tokenHash, minutes(1))).toMatchObject({ userId: user.id, tokenHash, usedAt: minutes(1) });
      expect(await repos().resetTokens.consume(tokenHash, minutes(2))).toBeNull();
    });

    it('lets exactly one of two racing consumes win', async () => {
      const user = await registered();
      const tokenHash = `r-${randomUUID()}`;
      await repos().resetTokens.create({ userId: user.id, tokenHash, now: NOW, expiresAt: minutes(60) });
      const results = await Promise.all([repos().resetTokens.consume(tokenHash, minutes(1)), repos().resetTokens.consume(tokenHash, minutes(1))]);
      expect(results.filter((r) => r !== null)).toHaveLength(1);
    });

    it('refuses an expired or unknown token', async () => {
      const user = await registered();
      const tokenHash = `r-${randomUUID()}`;
      await repos().resetTokens.create({ userId: user.id, tokenHash, now: NOW, expiresAt: minutes(60) });
      expect(await repos().resetTokens.consume(tokenHash, minutes(60))).toBeNull();
      expect(await repos().resetTokens.consume(`r-${randomUUID()}`, NOW)).toBeNull();
    });

    it("invalidateAllForUser uses up that user's unused tokens, and no one else's", async () => {
      const ann = await registered();
      const bo = await registered();
      const annHashes = [`r-${randomUUID()}`, `r-${randomUUID()}`];
      const boHash = `r-${randomUUID()}`;
      for (const tokenHash of annHashes) await repos().resetTokens.create({ userId: ann.id, tokenHash, now: NOW, expiresAt: minutes(60) });
      await repos().resetTokens.create({ userId: bo.id, tokenHash: boHash, now: NOW, expiresAt: minutes(60) });

      await repos().resetTokens.invalidateAllForUser(ann.id, minutes(1));

      for (const tokenHash of annHashes) expect(await repos().resetTokens.consume(tokenHash, minutes(2))).toBeNull();
      expect(await repos().resetTokens.consume(boHash, minutes(2))).not.toBeNull();
    });

    it('deleteExpired deletes tokens expired before the cutoff, and only those', async () => {
      const at = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
      const user = await registered();
      const expired = `r-${randomUUID()}`;
      const live = `r-${randomUUID()}`;
      await repos().resetTokens.create({ userId: user.id, tokenHash: expired, now: at('2020-01-01'), expiresAt: at('2020-03-01') });
      await repos().resetTokens.create({ userId: user.id, tokenHash: live, now: at('2020-01-01'), expiresAt: at('2020-09-01') });

      expect(await repos().resetTokens.deleteExpired(at('2020-06-01'))).toBe(1);

      expect(await repos().resetTokens.consume(expired, at('2020-02-01'))).toBeNull();
      expect(await repos().resetTokens.consume(live, at('2020-08-01'))).not.toBeNull();
    });
  });

  describe('transactions', () => {
    it('commits every write of the work and returns its result', async () => {
      const user = await registered();
      const tokenHash = `r-${randomUUID()}`;
      const sessionHash = `t-${randomUUID()}`;
      await repos().resetTokens.create({ userId: user.id, tokenHash, now: NOW, expiresAt: minutes(60) });

      const result = await repos().transaction(async (tx) => {
        await tx.resetTokens.consume(tokenHash, minutes(1));
        await tx.users.setPasswordHash(user.id, 'new-hash', minutes(1));
        await tx.sessions.create({ userId: user.id, tokenHash: sessionHash, now: minutes(1), expiresAt: minutes(10) });
        return 'done';
      });

      expect(result).toBe('done');
      expect(await repos().resetTokens.consume(tokenHash, minutes(2))).toBeNull();
      expect((await repos().users.findById(user.id))?.passwordHash).toBe('new-hash');
      expect(await repos().sessions.findActiveByTokenHash(sessionHash, minutes(2))).not.toBeNull();
    });

    it('rolls back every write when the work throws, and rethrows', async () => {
      const user = await registered();
      const tokenHash = `r-${randomUUID()}`;
      await repos().resetTokens.create({ userId: user.id, tokenHash, now: NOW, expiresAt: minutes(60) });
      const failure = new Error('boom');

      await expect(
        repos().transaction(async (tx) => {
          await tx.resetTokens.consume(tokenHash, minutes(1));
          await tx.users.setPasswordHash(user.id, 'new-hash', minutes(1));
          throw failure;
        })
      ).rejects.toBe(failure);

      expect((await repos().users.findById(user.id))?.passwordHash).toBe('hash');
      expect(await repos().resetTokens.consume(tokenHash, minutes(2))).not.toBeNull();
    });

    it('lets exactly one of two racing transactions consume the same token', async () => {
      const user = await registered();
      const tokenHash = `r-${randomUUID()}`;
      await repos().resetTokens.create({ userId: user.id, tokenHash, now: NOW, expiresAt: minutes(60) });
      const attempt = (passwordHash: string) =>
        repos().transaction(async (tx) => {
          const token = await tx.resetTokens.consume(tokenHash, minutes(1));
          if (!token) return false;
          await tx.users.setPasswordHash(user.id, passwordHash, minutes(1));
          return true;
        });

      const results = await Promise.all([attempt('hash-a'), attempt('hash-b')]);

      expect(results.filter(Boolean)).toHaveLength(1);
      expect((await repos().users.findById(user.id))?.passwordHash).toBe(results[0] ? 'hash-a' : 'hash-b');
    });

    it("keeps other callers' writes made while the work runs", async () => {
      const user = await registered();
      const outsideHash = `t-${randomUUID()}`;

      await repos().transaction(async (tx) => {
        await repos().sessions.create({ userId: user.id, tokenHash: outsideHash, now: NOW, expiresAt: minutes(10) });
        await tx.users.setPasswordHash(user.id, 'new-hash', minutes(1));
      });

      expect(await repos().sessions.findActiveByTokenHash(outsideHash, minutes(1))).not.toBeNull();
      expect((await repos().users.findById(user.id))?.passwordHash).toBe('new-hash');
    });
  });

  describe('rooms', () => {
    const newRoom = (rules = { firstRevealDraw: true }) => repos().rooms.create({ visibility: 'open', seatCount: 4, rules, now: NOW });
    const addHuman = (roomId: string, userId: string, displayName: string, at = NOW) =>
      repos().rooms.addPlayer({ roomId, userId, kind: 'human', displayName, now: at });
    const addBot = (roomId: string, displayName: string, at = NOW) => repos().rooms.addPlayer({ roomId, userId: null, kind: 'bot', displayName, now: at });
    const live = async (roomId: string) => (await repos().rooms.listLive()).find((entry) => entry.room.id === roomId);

    it('creates a room in the lobby with no host yet', async () => {
      const room = await newRoom();
      expect(room).toEqual({
        id: expect.any(String),
        visibility: 'open',
        status: 'lobby',
        seatCount: 4,
        rules: { firstRevealDraw: true },
        modeId: null,
        contentPackIds: null,
        hostPlayerId: null,
        createdAt: NOW,
        updatedAt: NOW,
      });
      expect((await live(room.id))?.room).toEqual(room);
    });

    it('a room stores its mode and packs and reads them back', async () => {
      const room = await repos().rooms.create({ visibility: 'open', seatCount: 4, rules: {}, modeId: 'identity', contentPackIds: ['standard', 'wind'], now: NOW });
      expect(room).toMatchObject({ modeId: 'identity', contentPackIds: ['standard', 'wind'] });
      expect((await live(room.id))?.room).toMatchObject({ modeId: 'identity', contentPackIds: ['standard', 'wind'] });
    });

    it('a room created without a mode reads back null and null', async () => {
      const room = await newRoom();
      expect(room.modeId).toBeNull();
      expect(room.contentPackIds).toBeNull();
      expect((await live(room.id))?.room).toMatchObject({ modeId: null, contentPackIds: null });
    });

    it('updating a room changes its mode and packs', async () => {
      const room = await newRoom();
      await repos().rooms.update(room.id, { modeId: 'guozhan', contentPackIds: ['kingdom-wars'] }, minutes(2));
      expect((await live(room.id))?.room).toMatchObject({ modeId: 'guozhan', contentPackIds: ['kingdom-wars'] });
      await repos().rooms.update(room.id, { modeId: null, contentPackIds: null }, minutes(3));
      expect((await live(room.id))?.room).toMatchObject({ modeId: null, contentPackIds: null });
    });

    it('a game keeps the mode and packs it started with', async () => {
      const room = await repos().rooms.create({ visibility: 'open', seatCount: 2, rules: {}, modeId: 'identity', contentPackIds: ['standard'], now: NOW });
      const game = await repos().games.create({
        roomId: room.id, seed: 1, seats: [], rules: {}, buildId: 'build-1', modeId: 'identity', contentPackIds: ['standard'], now: NOW,
      });
      expect(game).toMatchObject({ modeId: 'identity', contentPackIds: ['standard'] });
      await repos().rooms.update(room.id, { modeId: 'guozhan', contentPackIds: ['other'] }, minutes(2));
      expect(await repos().games.findById(game.id)).toMatchObject({ modeId: 'identity', contentPackIds: ['standard'] });
      const plain = await repos().games.create({ roomId: (await newRoom()).id, seed: 1, seats: [], rules: {}, buildId: 'build-1', now: NOW });
      expect(plain).toMatchObject({ modeId: null, contentPackIds: null });
    });

    it('adds members and lists them in join order, a bot with no user', async () => {
      const room = await newRoom();
      const ann = await registered();
      const host = await addHuman(room.id, ann.id, 'Ann', minutes(1));
      const bot = await addBot(room.id, 'Bot 1', minutes(2));
      expect(host).toEqual({ id: expect.any(String), roomId: room.id, userId: ann.id, kind: 'human', displayName: 'Ann', botNameId: null, side: null, joinedAt: minutes(1), leftAt: null });
      expect(bot).toMatchObject({ userId: null, kind: 'bot', displayName: 'Bot 1' });
      expect((await live(room.id))?.players).toEqual([host, bot]);
    });

    it("stores a bot's name id, and a person has none", async () => {
      const room = await newRoom();
      const bot = await repos().rooms.addPlayer({ roomId: room.id, userId: null, kind: 'bot', displayName: '[Bot] Zhou Cang', botNameId: 'zhou-cang', now: minutes(1) });
      const human = await addHuman(room.id, (await registered()).id, 'Zhou Cang', minutes(2));
      expect(bot).toMatchObject({ displayName: '[Bot] Zhou Cang', botNameId: 'zhou-cang' });
      expect(human.botNameId).toBeNull();
      expect((await live(room.id))?.players).toEqual([bot, human]);
    });

    it("stores a member's side, changes it with setSide, and a member added without one has none", async () => {
      const room = await newRoom();
      const landlord = await repos().rooms.addPlayer({ roomId: room.id, userId: (await registered()).id, kind: 'human', displayName: 'Ann', side: 'landlord', now: minutes(1) });
      const plain = await addBot(room.id, 'Bot 1', minutes(2));
      expect(landlord.side).toBe('landlord');
      expect(plain.side).toBeNull();
      await repos().rooms.setSide(landlord.id, 'peasant');
      expect((await live(room.id))?.players.map((p) => p.side)).toEqual(['peasant', null]);
      await repos().rooms.setSide(landlord.id, null);
      expect((await live(room.id))?.players.map((p) => p.side)).toEqual([null, null]);
    });

    it('updates the status, seat count, rules and host, and the update time', async () => {
      const room = await newRoom();
      const host = await addHuman(room.id, (await registered()).id, 'Ann');
      await repos().rooms.update(room.id, { hostPlayerId: host.id, seatCount: 6, rules: { firstRevealDraw: false } }, minutes(3));
      expect((await live(room.id))?.room).toMatchObject({ hostPlayerId: host.id, seatCount: 6, rules: { firstRevealDraw: false }, status: 'lobby', updatedAt: minutes(3) });
    });

    it('refuses a name a current member has, in any case (Review Focus 2)', async () => {
      const room = await newRoom();
      await addHuman(room.id, (await registered()).id, 'Ann');
      await addBot(room.id, 'Bot 1');
      await expect(addHuman(room.id, (await registered()).id, 'ANN')).rejects.toBeInstanceOf(NameTakenError);
      await expect(addHuman(room.id, (await registered()).id, 'bot 1')).rejects.toBeInstanceOf(NameTakenError);
    });

    it('allows the same name in another room', async () => {
      const first = await newRoom();
      const second = await newRoom();
      await addHuman(first.id, (await registered()).id, 'Ann');
      await expect(addHuman(second.id, (await registered()).id, 'Ann')).resolves.toMatchObject({ displayName: 'Ann' });
    });

    it('frees a name once its member has left, and drops them from the live list', async () => {
      const room = await newRoom();
      const user = await registered();
      const ann = await addHuman(room.id, user.id, 'Ann');
      await repos().rooms.markLeft(ann.id, minutes(1));
      expect((await live(room.id))?.players).toEqual([]);
      await expect(addHuman(room.id, user.id, 'Ann', minutes(2))).resolves.toMatchObject({ displayName: 'Ann', leftAt: null });
    });

    it('lets exactly one of two racing joins with the same name win', async () => {
      const room = await newRoom();
      const [a, b] = [await registered(), await registered()];
      const results = await Promise.allSettled([addHuman(room.id, a.id, 'Cao Cao'), addHuman(room.id, b.id, 'cao cao')]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toBeInstanceOf(NameTakenError);
    });

    it('refuses a second current membership for one user', async () => {
      const room = await newRoom();
      const user = await registered();
      await addHuman(room.id, user.id, 'Ann');
      await expect(addHuman(room.id, user.id, 'Annie')).rejects.toThrow();
    });

    it('leaves closed rooms out of the live list', async () => {
      const room = await newRoom();
      await repos().rooms.update(room.id, { status: 'closed' }, minutes(1));
      expect(await live(room.id)).toBeUndefined();
    });

    it("keeps a deleted guest's membership, with no user", async () => {
      const longAgo = new Date('2025-12-01T00:00:00.000Z');
      const room = await newRoom();
      const guest = await repos().users.createGuest({ displayName: 'Zhou Yu', now: longAgo });
      await addHuman(room.id, guest.id, 'Zhou Yu');
      await repos().users.deleteIdleGuests(new Date('2026-01-01T00:00:00.000Z'));
      expect((await live(room.id))?.players).toEqual([expect.objectContaining({ displayName: 'Zhou Yu', userId: null, kind: 'human' })]);
    });

    it('rolls back a room created in a failed transaction', async () => {
      const failure = new Error('boom');
      let roomId = '';
      await expect(
        repos().transaction(async (tx) => {
          const room = await tx.rooms.create({ visibility: 'open', seatCount: 4, rules: {}, now: NOW });
          roomId = room.id;
          await tx.rooms.addPlayer({ roomId: room.id, userId: null, kind: 'bot', displayName: 'Bot 1', now: NOW });
          throw failure;
        })
      ).rejects.toBe(failure);
      expect(await live(roomId)).toBeUndefined();
    });
  });

  describe('games', () => {
    const SEATS: GameSeat[] = [
      { seatId: 'seat-0', roomPlayerId: randomUUID(), name: 'Ann', kind: 'human' },
      { seatId: 'seat-1', roomPlayerId: randomUUID(), name: 'Bot 1', kind: 'bot' },
    ];
    const newRoom = () => repos().rooms.create({ visibility: 'open', seatCount: 2, rules: {}, now: NOW });
    const newGame = async (roomId?: string) =>
      repos().games.create({ roomId: roomId ?? (await newRoom()).id, seed: 2 ** 31 - 1, seats: SEATS, rules: { firstRevealDraw: true }, buildId: 'build-1', now: NOW });
    const row = (seq: number, source: ActionSource = 'human'): NewGameAction => ({
      seq,
      seatId: 'seat-0',
      source,
      action: { kind: 'EndPhaseAction', seatId: 'seat-0' },
      stateHash: `hash-${seq}`,
    });
    const append = (gameId: string, afterSeq: number, rows: NewGameAction[], at = NOW) =>
      repos().transaction((tx) => tx.games.appendActions(gameId, afterSeq, rows, at));

    it("keeps a seat's bot name id, and reads a seat saved without one", async () => {
      const seats: GameSeat[] = [
        { seatId: 'seat-0', roomPlayerId: randomUUID(), name: 'Ann', kind: 'human' },
        { seatId: 'seat-1', roomPlayerId: randomUUID(), name: '[Bot] Zhou Cang', kind: 'bot', botNameId: 'zhou-cang' },
        { seatId: 'seat-2', roomPlayerId: randomUUID(), name: 'Bot 1', kind: 'bot' },
      ];
      const game = await repos().games.create({ roomId: (await newRoom()).id, seed: 1, seats, rules: {}, buildId: 'build-1', now: NOW });
      expect(game.seats).toEqual(seats);
      expect(game.seats[2].botNameId).toBeUndefined();
    });

    it('creates a running game with no actions, and finds and lists it', async () => {
      const game = await newGame();
      expect(game).toEqual({
        id: expect.any(String),
        roomId: expect.any(String),
        seed: 2 ** 31 - 1,
        seats: SEATS,
        rules: { firstRevealDraw: true },
        buildId: 'build-1',
        modeId: null,
        contentPackIds: null,
        status: 'running',
        result: null,
        actionCount: 0,
        startedAt: NOW,
        finishedAt: null,
      });
      expect(await repos().games.findById(game.id)).toEqual(game);
      expect((await repos().games.listRunning()).map((g) => g.id)).toContain(game.id);
      expect(await repos().games.listActions(game.id)).toEqual([]);
    });

    it('refuses a second running game in one room', async () => {
      const game = await newGame();
      await expect(newGame(game.roomId)).rejects.toThrow();
    });

    it('lets a room start a new game once its last one has ended', async () => {
      const game = await newGame();
      await repos().games.update(game.id, { status: 'aborted', finishedAt: minutes(1) });
      await expect(newGame(game.roomId)).resolves.toMatchObject({ status: 'running' });
    });

    it('appends actions in order, stamps them, and counts them', async () => {
      const game = await newGame();
      await append(game.id, 0, [row(1), row(2, 'bot')], minutes(1));
      await append(game.id, 2, [row(3, 'timeout')], minutes(2));
      expect(await repos().games.listActions(game.id)).toEqual([
        { gameId: game.id, seq: 1, seatId: 'seat-0', source: 'human', action: { kind: 'EndPhaseAction', seatId: 'seat-0' }, stateHash: 'hash-1', createdAt: minutes(1) },
        expect.objectContaining({ seq: 2, source: 'bot', createdAt: minutes(1) }),
        expect.objectContaining({ seq: 3, source: 'timeout', createdAt: minutes(2) }),
      ]);
      expect((await repos().games.findById(game.id))?.actionCount).toBe(3);
    });

    it('refuses actions after a stale count, and stores none of them (Review Focus 2)', async () => {
      const game = await newGame();
      await append(game.id, 0, [row(1)]);
      await expect(append(game.id, 0, [row(1), row(2)])).rejects.toBeInstanceOf(StaleGameError);
      expect((await repos().games.listActions(game.id)).map((a) => a.seq)).toEqual([1]);
      expect((await repos().games.findById(game.id))?.actionCount).toBe(1);
    });

    it('lets exactly one of two racing appends at the same count win', async () => {
      const game = await newGame();
      const results = await Promise.allSettled([append(game.id, 0, [row(1)]), append(game.id, 0, [row(1, 'bot')])]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await repos().games.listActions(game.id)).toHaveLength(1);
    });

    it('finishes a game with its result, and drops it from the running list', async () => {
      const game = await newGame();
      const result = { endedAt: 12, winningKingdom: 'Wei' as const, winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1'] };
      await repos().games.update(game.id, { status: 'finished', result, finishedAt: minutes(5) });
      expect(await repos().games.findById(game.id)).toMatchObject({ status: 'finished', result, finishedAt: minutes(5), actionCount: 0 });
      expect((await repos().games.listRunning()).map((g) => g.id)).not.toContain(game.id);
    });

    it('rolls back appended actions in a failed transaction', async () => {
      const game = await newGame();
      const failure = new Error('boom');
      await expect(
        repos().transaction(async (tx) => {
          await tx.games.appendActions(game.id, 0, [row(1)], NOW);
          throw failure;
        })
      ).rejects.toBe(failure);
      expect(await repos().games.listActions(game.id)).toEqual([]);
      expect((await repos().games.findById(game.id))?.actionCount).toBe(0);
    });
  });
  describe('chat', () => {
    const newRoom = async () => {
      const room = await repos().rooms.create({ visibility: 'open', seatCount: 4, rules: {}, now: NOW });
      const ann = await repos().rooms.addPlayer({ roomId: room.id, userId: null, kind: 'human', displayName: 'Ann', now: NOW });
      const bo = await repos().rooms.addPlayer({ roomId: room.id, userId: null, kind: 'human', displayName: 'Bo', now: NOW });
      return { room, ann, bo };
    };
    const say = (roomId: string, roomPlayerId: string, body: string, extra: { gameId?: string; afterSeq?: number } = {}) =>
      repos().chat.add({ roomId, gameId: extra.gameId ?? null, afterSeq: extra.afterSeq ?? null, roomPlayerId, body, now: NOW });

    it('stores a message with the sender name and the game it followed', async () => {
      const { room, ann } = await newRoom();
      const game = await repos().games.create({ roomId: room.id, seed: 1, seats: [], rules: {}, buildId: 'build-1', now: NOW });
      const lobby = await say(room.id, ann.id, 'hello');
      const inGame = await say(room.id, ann.id, 'gg', { gameId: game.id, afterSeq: 3 });
      expect(lobby).toEqual({ id: expect.any(Number), roomId: room.id, gameId: null, afterSeq: null, roomPlayerId: ann.id, name: 'Ann', body: 'hello', createdAt: NOW });
      expect(inGame).toMatchObject({ gameId: game.id, afterSeq: 3, body: 'gg' });
      expect(inGame.id).toBeGreaterThan(lobby.id);
    });

    it("lists a room's last messages, oldest first, and no other room's", async () => {
      const { room, ann, bo } = await newRoom();
      const other = await newRoom();
      for (const [i, body] of ['m1', 'm2', 'm3', 'm4', 'm5'].entries()) await say(room.id, i % 2 === 0 ? ann.id : bo.id, body);
      await say(other.room.id, other.ann.id, 'elsewhere');
      expect((await repos().chat.listRecent(room.id, 3)).map((m) => [m.body, m.name])).toEqual([
        ['m3', 'Ann'],
        ['m4', 'Bo'],
        ['m5', 'Ann'],
      ]);
      expect(await repos().chat.listRecent(room.id, 100)).toHaveLength(5);
    });

    it("lists one game's messages only, oldest first", async () => {
      const { room, ann } = await newRoom();
      const first = await repos().games.create({ roomId: room.id, seed: 1, seats: [], rules: {}, buildId: 'build-1', now: NOW });
      await say(room.id, ann.id, 'lobby before');
      await say(room.id, ann.id, 'one', { gameId: first.id, afterSeq: 0 });
      await say(room.id, ann.id, 'two', { gameId: first.id, afterSeq: 5 });
      await repos().games.update(first.id, { status: 'finished', finishedAt: minutes(1) });
      const second = await repos().games.create({ roomId: room.id, seed: 2, seats: [], rules: {}, buildId: 'build-1', now: minutes(2) });
      await say(room.id, ann.id, 'other game', { gameId: second.id, afterSeq: 0 });
      expect((await repos().chat.listForGame(first.id)).map((m) => m.body)).toEqual(['one', 'two']);
    });

    it('refuses a message from someone who is not a member', async () => {
      const { room } = await newRoom();
      await expect(say(room.id, randomUUID(), 'hello')).rejects.toThrow();
    });
  });

  describe('finished games of a user', () => {
    const RESULT = { endedAt: 9, winningSeatIds: ['seat-1'], losingSeatIds: ['seat-0'] };
    // A two-seat game in which the user sits on seat-1 (not the first seat, so
    // the seat can't be found by position).
    const play = async (userId: string | null, status: 'running' | 'finished' | 'aborted', finishedAt: Date | null) => {
      const room = await repos().rooms.create({ visibility: 'open', seatCount: 2, rules: {}, now: NOW });
      const person = await repos().rooms.addPlayer({ roomId: room.id, userId, kind: 'human', displayName: 'Ann', now: NOW });
      const bot = await repos().rooms.addPlayer({ roomId: room.id, userId: null, kind: 'bot', displayName: 'Bot 1', now: NOW });
      const seats: GameSeat[] = [
        { seatId: 'seat-0', roomPlayerId: bot.id, name: 'Bot 1', kind: 'bot' },
        { seatId: 'seat-1', roomPlayerId: person.id, name: 'Ann', kind: 'human' },
      ];
      const game = await repos().games.create({ roomId: room.id, seed: 1, seats, rules: {}, buildId: 'build-1', now: NOW });
      if (status !== 'running') await repos().games.update(game.id, { status, result: status === 'finished' ? RESULT : null, finishedAt });
      return game;
    };

    it('lists the finished games the user sat in, newest first, with their own seat', async () => {
      const user = await registered();
      const other = await registered();
      const older = await play(user.id, 'finished', minutes(1));
      const newer = await play(user.id, 'finished', minutes(5));
      await play(other.id, 'finished', minutes(9));
      const list = await repos().games.listFinishedForUser(user.id);
      expect(list.map((entry) => entry.game.id)).toEqual([newer.id, older.id]);
      expect(list.map((entry) => entry.yourSeatId)).toEqual(['seat-1', 'seat-1']);
      expect(list[0].game).toEqual((await repos().games.findById(newer.id))!);
    });

    it('leaves out running and aborted games, and games of a deleted or unknown user', async () => {
      const user = await registered();
      await play(user.id, 'running', null);
      await play(user.id, 'aborted', minutes(2));
      await play(null, 'finished', minutes(3));
      expect(await repos().games.listFinishedForUser(user.id)).toEqual([]);
      expect(await repos().games.listFinishedForUser(randomUUID())).toEqual([]);
    });

    it("finds one finished game of the user, and null for someone else's, an unfinished or an unknown one", async () => {
      const user = await registered();
      const other = await registered();
      const mine = await play(user.id, 'finished', minutes(1));
      const running = await play(user.id, 'running', null);
      const aborted = await play(user.id, 'aborted', minutes(2));
      expect(await repos().games.findFinishedForUser(user.id, mine.id)).toEqual({ game: (await repos().games.findById(mine.id))!, yourSeatId: 'seat-1' });
      expect(await repos().games.findFinishedForUser(other.id, mine.id)).toBeNull();
      expect(await repos().games.findFinishedForUser(user.id, running.id)).toBeNull();
      expect(await repos().games.findFinishedForUser(user.id, aborted.id)).toBeNull();
      expect(await repos().games.findFinishedForUser(user.id, randomUUID())).toBeNull();
    });
  });

  describe('seat results', () => {
    const RESULT = { endedAt: 9, winningSeatIds: ['seat-1'], losingSeatIds: ['seat-0'] };
    // A two-seat game: a bot on seat-0 and the user (or nobody) on seat-1.
    const play = async (userId: string | null, status: 'running' | 'finished' | 'broken', finishedAt: Date | null, visibility: 'open' | 'solo' = 'open', modeId: string | null = null, rules: GameRules = {}) => {
      const room = await repos().rooms.create({ visibility, seatCount: 2, rules: {}, now: NOW });
      const person = await repos().rooms.addPlayer({ roomId: room.id, userId, kind: 'human', displayName: 'Ann', now: NOW });
      const bot = await repos().rooms.addPlayer({ roomId: room.id, userId: null, kind: 'bot', displayName: 'Bot 1', now: NOW });
      const seats: GameSeat[] = [
        { seatId: 'seat-0', roomPlayerId: bot.id, name: 'Bot 1', kind: 'bot' },
        { seatId: 'seat-1', roomPlayerId: person.id, name: 'Ann', kind: 'human' },
      ];
      const game = await repos().games.create({ roomId: room.id, seed: 1, seats, rules, buildId: 'build-1', modeId, now: NOW });
      if (status !== 'running') await repos().games.update(game.id, { status, result: status === 'finished' ? RESULT : null, finishedAt });
      return game;
    };
    const row = (gameId: string, userId: string, overrides: Partial<SeatResultRecord> = {}): SeatResultRecord => ({
      gameId,
      seatId: 'seat-1',
      userId,
      mainGeneralId: 'cao-cao',
      deputyGeneralId: 'zhang-liao',
      kingdom: 'Wei',
      allegiance: 'kingdom',
      eliminated: false,
      won: true,
      ...overrides,
    });

    it('stores a row once: saving the same seat again changes nothing', async () => {
      const user = await registered();
      const game = await play(user.id, 'finished', minutes(1));
      await repos().games.saveSeatResults([row(game.id, user.id)]);
      await repos().games.saveSeatResults([row(game.id, user.id, { won: false, mainGeneralId: null })]);
      const rows = await repos().games.listSeatResultsForUser(user.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ gameId: game.id, seatId: 'seat-1', mainGeneralId: 'cao-cao', won: true, finishedAt: minutes(1), visibility: 'open' });
    });

    it('lists only the user\'s rows of finished games, newest first, with the room visibility', async () => {
      const user = await registered();
      const other = await registered();
      const older = await play(user.id, 'finished', minutes(1), 'solo');
      const newer = await play(user.id, 'finished', minutes(5));
      const broken = await play(user.id, 'broken', minutes(7));
      const theirs = await play(other.id, 'finished', minutes(9));
      await repos().games.saveSeatResults([row(older.id, user.id, { won: null }), row(newer.id, user.id), row(broken.id, user.id), row(theirs.id, other.id)]);
      const rows = await repos().games.listSeatResultsForUser(user.id);
      expect(rows.map((r) => r.gameId)).toEqual([newer.id, older.id]);
      expect(rows.map((r) => r.visibility)).toEqual(['open', 'solo']);
      expect(rows[1].won).toBeNull();
      expect(await repos().games.listSeatResultsForUser(randomUUID())).toEqual([]);
    });

    it("carries the game's stored deck on a row, and null when the game has none", async () => {
      const user = await registered();
      const withDeck = await play(user.id, 'finished', minutes(1), 'open', null, { deck: 'kingdomWars' });
      const without = await play(user.id, 'finished', minutes(2));
      await repos().games.saveSeatResults([row(withDeck.id, user.id), row(without.id, user.id)]);
      const rows = await repos().games.listSeatResultsForUser(user.id);
      expect(rows.map((r) => [r.gameId, r.deck])).toEqual([[without.id, null], [withDeck.id, 'kingdomWars']]);
    });

    it("lists every user's rows of finished games, newest first, and leaves out running games and deleted users", async () => {
      const ann = await registered();
      const bo = await registered();
      const guest = await repos().users.createGuest({ displayName: 'Gone', now: NOW });
      const older = await play(ann.id, 'finished', minutes(1), 'solo');
      const newer = await play(bo.id, 'finished', minutes(5), 'open', null, { deck: 'identity' });
      const running = await play(ann.id, 'running', null);
      const gone = await play(guest.id, 'finished', minutes(3));
      await repos().games.saveSeatResults([row(older.id, ann.id), row(newer.id, bo.id), row(running.id, ann.id), row(gone.id, guest.id)]);
      await repos().users.deleteIdleGuests(minutes(60));
      const all = await repos().games.listAllSeatResults();
      const mine = all.filter((r) => [older.id, newer.id, running.id, gone.id].includes(r.gameId));
      expect(mine.map((r) => [r.gameId, r.userId, r.visibility, r.deck])).toEqual([
        [newer.id, bo.id, 'open', 'identity'],
        [older.id, ann.id, 'solo', null],
      ]);
    });

    it('removes the rows of a guest when the idle guest is deleted', async () => {
      const guest = await repos().users.createGuest({ displayName: 'Guest', now: NOW });
      const game = await play(guest.id, 'finished', minutes(1));
      await repos().games.saveSeatResults([row(game.id, guest.id)]);
      await repos().users.deleteIdleGuests(minutes(60));
      expect(await repos().games.listSeatResultsForUser(guest.id)).toEqual([]);
    });

    it('leaves Identity games out of the unrecorded list, so it does not grow', async () => {
      const user = await registered();
      const identity = await play(user.id, 'finished', minutes(1), 'open', 'identity');
      const guozhan = await play(user.id, 'finished', minutes(2), 'open', 'guozhan');
      const unrecorded = await repos().games.listUnrecordedFinishedGames();
      expect(unrecorded.some((entry) => entry.game.id === identity.id)).toBe(false);
      expect(unrecorded.some((entry) => entry.game.id === guozhan.id)).toBe(true);
    });

    it('lists finished games that have no rows yet with their human seats\' users, until rows are saved', async () => {
      const user = await registered();
      const game = await play(user.id, 'finished', minutes(1));
      const nobody = await play(null, 'finished', minutes(2));
      const running = await play(user.id, 'running', null);
      const unrecorded = await repos().games.listUnrecordedFinishedGames();
      expect(unrecorded.find((entry) => entry.game.id === game.id)?.userIds).toEqual({ 'seat-1': user.id });
      expect(unrecorded.some((entry) => entry.game.id === nobody.id || entry.game.id === running.id)).toBe(false);
      await repos().games.saveSeatResults([row(game.id, user.id)]);
      expect((await repos().games.listUnrecordedFinishedGames()).some((entry) => entry.game.id === game.id)).toBe(false);
    });
  });

  describe('users with stats', () => {
    // A finished two-seat game with a result row for `userId` on seat-1.
    const finishedGame = async (userId: string, won: boolean | null, eliminated: boolean, status: 'finished' | 'running' = 'finished') => {
      const room = await repos().rooms.create({ visibility: 'open', seatCount: 2, rules: {}, now: NOW });
      const person = await repos().rooms.addPlayer({ roomId: room.id, userId, kind: 'human', displayName: 'P', now: NOW });
      const game = await repos().games.create({ roomId: room.id, seed: 1, seats: [{ seatId: 'seat-1', roomPlayerId: person.id, name: 'P', kind: 'human' }], rules: {}, buildId: 'b', now: NOW });
      if (status === 'finished') await repos().games.update(game.id, { status: 'finished', result: { endedAt: 1, winningSeatIds: [], losingSeatIds: [] }, finishedAt: minutes(1) });
      await repos().games.saveSeatResults([{ gameId: game.id, seatId: 'seat-1', userId, mainGeneralId: null, deputyGeneralId: null, kingdom: 'Wei', allegiance: 'kingdom', eliminated, won }]);
    };

    it('lists every user with their seat-result counts, newest last seen first', async () => {
      const ann = await registered();
      const guest = await repos().users.createGuest({ displayName: 'Gus', now: NOW });
      const idle = await registered();
      await finishedGame(ann.id, true, false);
      await finishedGame(ann.id, false, true);
      await finishedGame(ann.id, null, false);
      await finishedGame(guest.id, true, false);
      await repos().users.touch(ann.id, minutes(30));
      await repos().users.touch(guest.id, minutes(20));
      await repos().users.touch(idle.id, minutes(10));

      const mine = (await repos().users.listWithStats()).filter((entry) => [ann.id, guest.id, idle.id].includes(entry.user.id));
      expect(mine.map((entry) => entry.user.id)).toEqual([ann.id, guest.id, idle.id]);
      expect(mine.map(({ games, wins, losses, eliminated }) => ({ games, wins, losses, eliminated }))).toEqual([
        { games: 3, wins: 1, losses: 1, eliminated: 1 },
        { games: 1, wins: 1, losses: 0, eliminated: 0 },
        { games: 0, wins: 0, losses: 0, eliminated: 0 },
      ]);
      expect(mine[1].user).toMatchObject({ kind: 'guest', email: null });
    });

    it('counts only finished games', async () => {
      const ann = await registered();
      await finishedGame(ann.id, true, false);
      await finishedGame(ann.id, true, false, 'running');
      const entry = (await repos().users.listWithStats()).find((e) => e.user.id === ann.id);
      expect(entry).toMatchObject({ games: 1, wins: 1 });
    });
  });

  describe('account changes', () => {
    it('revokeOthersForUser revokes every other session of the user and keeps the named one', async () => {
      const ann = await registered();
      const bo = await registered();
      const hashes = [`t-${randomUUID()}`, `t-${randomUUID()}`, `t-${randomUUID()}`];
      const [keep] = await Promise.all(hashes.map((tokenHash) => repos().sessions.create({ userId: ann.id, tokenHash, now: NOW, expiresAt: minutes(10) })));
      const boHash = `t-${randomUUID()}`;
      await repos().sessions.create({ userId: bo.id, tokenHash: boHash, now: NOW, expiresAt: minutes(10) });
      await repos().sessions.revokeOthersForUser(ann.id, keep.id, minutes(1));
      const active = await Promise.all(hashes.map((h) => repos().sessions.findActiveByTokenHash(h, minutes(2))));
      expect(active.map((a) => a?.id ?? null)).toEqual([keep.id, null, null]);
      expect(await repos().sessions.findActiveByTokenHash(boHash, minutes(2))).not.toBeNull();
    });

    it('setDisplayName changes the name and records the update time', async () => {
      const user = await registered();
      await repos().users.setDisplayName(user.id, 'Ann Two', minutes(5));
      expect(await repos().users.findById(user.id)).toMatchObject({ displayName: 'Ann Two', updatedAt: minutes(5) });
    });
  });

  describe('seat results in odd cases', () => {
    const RESULT = { endedAt: 9, winningSeatIds: ['seat-1'], losingSeatIds: ['seat-0'] };
    const play = async (userId: string | null, finishedAt: Date) => {
      const room = await repos().rooms.create({ visibility: 'open', seatCount: 2, rules: {}, now: NOW });
      const person = await repos().rooms.addPlayer({ roomId: room.id, userId, kind: 'human', displayName: 'Ann', now: NOW });
      const bot = await repos().rooms.addPlayer({ roomId: room.id, userId: null, kind: 'bot', displayName: 'Bot 1', now: NOW });
      const seats: GameSeat[] = [
        { seatId: 'seat-0', roomPlayerId: bot.id, name: 'Bot 1', kind: 'bot' },
        { seatId: 'seat-1', roomPlayerId: person.id, name: 'Ann', kind: 'human' },
      ];
      const game = await repos().games.create({ roomId: room.id, seed: 1, seats, rules: {}, buildId: 'build-1', now: NOW });
      await repos().games.update(game.id, { status: 'finished', result: RESULT, finishedAt });
      return { game, person };
    };
    const row = (gameId: string, userId: string): SeatResultRecord => ({ gameId, seatId: 'seat-1', userId, mainGeneralId: null, deputyGeneralId: null, kingdom: 'Wei', allegiance: 'kingdom', eliminated: false, won: true });

    it('finds the user at each human seat, even for a player who has left the room', async () => {
      const user = await registered();
      const { game, person } = await play(user.id, minutes(1));
      await repos().rooms.markLeft(person.id, minutes(2));
      expect(await repos().games.findSeatUserIds(game.id)).toEqual({ 'seat-1': user.id });
      expect(await repos().games.findSeatUserIds(randomUUID())).toEqual({});
    });

    it('skips a row whose user no longer exists instead of failing, and still saves the others', async () => {
      const user = await registered();
      const { game } = await play(user.id, minutes(1));
      const gone = await play(user.id, minutes(2));
      await expect(repos().games.saveSeatResults([row(gone.game.id, randomUUID()), row(game.id, user.id)])).resolves.toBeUndefined();
      expect((await repos().games.listSeatResultsForUser(user.id)).map((r) => r.gameId)).toEqual([game.id]);
    });

    it('stops listing a game as unrecorded once it is marked as failed', async () => {
      const user = await registered();
      const { game } = await play(user.id, minutes(1));
      expect((await repos().games.listUnrecordedFinishedGames()).some((entry) => entry.game.id === game.id)).toBe(true);
      await repos().games.markSeatResultsFailed(game.id, minutes(3));
      expect((await repos().games.listUnrecordedFinishedGames()).some((entry) => entry.game.id === game.id)).toBe(false);
    });
  });

  describe('Google users and identities', () => {
    const google = (email = freshEmail()) => repos().users.createFromGoogle({ email, displayName: 'Gail', now: NOW });
    const sub = () => `sub-${randomUUID()}`;

    it('creates a registered user with no password and a verified email', async () => {
      const email = freshEmail();
      const user = await google(email);
      expect(user).toEqual({ id: expect.any(String), kind: 'registered', email, passwordHash: null, displayName: 'Gail', emailVerifiedAt: NOW, createdAt: NOW, updatedAt: NOW, lastSeenAt: NOW });
      expect(await repos().users.findByEmail(email.toUpperCase())).toEqual(user);
    });

    it('refuses a taken email in any case, for a password user or a Google user', async () => {
      const email = freshEmail();
      await registered(email);
      await expect(google(email.toUpperCase())).rejects.toBeInstanceOf(EmailTakenError);
      const other = freshEmail();
      await google(other);
      await expect(google(other.toUpperCase())).rejects.toBeInstanceOf(EmailTakenError);
    });

    it('finds an identity by provider and Google id, and null for an unknown one', async () => {
      const user = await google();
      const providerUserId = sub();
      const identity = await repos().identities.create({ userId: user.id, provider: 'google', providerUserId, email: user.email!, now: NOW });
      expect(identity).toEqual({ id: expect.any(String), userId: user.id, provider: 'google', providerUserId, email: user.email, createdAt: NOW });
      expect(await repos().identities.findByProviderUser('google', providerUserId)).toEqual(identity);
      expect(await repos().identities.findByProviderUser('google', sub())).toBeNull();
    });

    it('refuses a second identity for the same Google id', async () => {
      const first = await google();
      const second = await google();
      const providerUserId = sub();
      await repos().identities.create({ userId: first.id, provider: 'google', providerUserId, email: 'a@example.com', now: NOW });
      await expect(repos().identities.create({ userId: second.id, provider: 'google', providerUserId, email: 'b@example.com', now: NOW })).rejects.toBeInstanceOf(IdentityTakenError);
    });

    it('refuses a second Google identity for one user', async () => {
      const user = await google();
      await repos().identities.create({ userId: user.id, provider: 'google', providerUserId: sub(), email: 'a@example.com', now: NOW });
      await expect(repos().identities.create({ userId: user.id, provider: 'google', providerUserId: sub(), email: 'a@example.com', now: NOW })).rejects.toBeInstanceOf(IdentityTakenError);
    });

    it('removes the identities of a deleted user', async () => {
      const guest = await repos().users.createGuest({ displayName: 'Guest', now: NOW });
      const providerUserId = sub();
      await repos().identities.create({ userId: guest.id, provider: 'google', providerUserId, email: 'g@example.com', now: NOW });
      await repos().users.deleteIdleGuests(minutes(60));
      expect(await repos().identities.findByProviderUser('google', providerUserId)).toBeNull();
    });

    it('leaves neither the user nor the identity when the transaction fails after both writes', async () => {
      const email = freshEmail();
      const providerUserId = sub();
      await expect(
        repos().transaction(async (tx) => {
          const user = await tx.users.createFromGoogle({ email, displayName: 'Gail', now: NOW });
          await tx.identities.create({ userId: user.id, provider: 'google', providerUserId, email, now: NOW });
          throw new Error('stop');
        })
      ).rejects.toThrow('stop');
      expect(await repos().users.findByEmail(email)).toBeNull();
      expect(await repos().identities.findByProviderUser('google', providerUserId)).toBeNull();
    });
  });
}
