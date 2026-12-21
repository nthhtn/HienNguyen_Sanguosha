import { randomUUID } from 'node:crypto';
import { ChatMessageRecord, GameActionRecord, GameRecord, IdentityRecord, ResetTokenRecord, RoomPlayerRecord, RoomRecord, SeatResultRecord, SessionRecord, ProfileGameRow, UnrecordedGame, UserGameRecord, UserRecord, UserStatsRecord } from '../records';
import {
  EmailTakenError,
  GameChanges,
  ChatRepository,
  GameRepository,
  IdentityRepository,
  IdentityTakenError,
  LiveRoomRecord,
  NameTakenError,
  NewChatMessage,
  NewGameAction,
  Repositories,
  ResetTokenRepository,
  RoomChanges,
  RoomRepository,
  SessionRepository,
  StaleGameError,
  UserRepository,
} from '../repositories';

interface Store {
  users: Map<string, UserRecord>;
  sessions: Map<string, SessionRecord>;
  identities: Map<string, IdentityRecord>;
  resetTokens: Map<string, ResetTokenRecord>;
  rooms: Map<string, RoomRecord>;
  roomPlayers: Map<string, RoomPlayerRecord>;
  games: Map<string, GameRecord>;
  gameActions: Map<string, GameActionRecord>;
  chatMessages: Map<string, ChatMessageRecord>;
  seatResults: Map<string, SeatResultRecord>;
  // Games whose seat results could not be backfilled, by game id.
  seatResultFailures: Map<string, { gameId: string }>;
}

type Table = keyof Store;
const TABLES: readonly Table[] = ['users', 'sessions', 'identities', 'resetTokens', 'rooms', 'roomPlayers', 'games', 'gameActions', 'chatMessages', 'seatResults', 'seatResultFailures'];
// Retries of a transaction whose records others changed under it, before giving up.
const MAX_TRANSACTION_ATTEMPTS = 10;

// For unit tests and local runs without Postgres. Each method does its checks
// and writes with no `await` between them, so concurrent calls can't interleave
// (the uniqueness and single-use rules hold under Promise.all).
export function createMemoryRepositories(): Repositories {
  return repositoriesOver({ users: new Map(), sessions: new Map(), identities: new Map(), resetTokens: new Map(), rooms: new Map(), roomPlayers: new Map(), games: new Map(), gameActions: new Map(), chatMessages: new Map(), seatResults: new Map(), seatResultFailures: new Map() });
}

function repositoriesOver(store: Store): Repositories {
  return {
    users: new MemoryUsers(store),
    sessions: new MemorySessions(store),
    identities: new MemoryIdentities(store),
    resetTokens: new MemoryResetTokens(store),
    rooms: new MemoryRooms(store),
    games: new MemoryGames(store),
    chat: new MemoryChat(store),
    transaction: (work) => transact(store, work),
  };
}

// The work runs on a private copy of the store. On success, the records it
// changed are written back in one synchronous step, unless someone changed one
// of them meanwhile: then the work reruns on a fresh copy (optimistic
// concurrency, so two racing transactions can't both consume one token).
// Writes to records the work didn't touch are kept. Uniqueness across records
// (a user's email) is not re-checked at commit.
async function transact<T>(store: Store, work: (repos: Repositories) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    const snapshot = cloneStore(store);
    const draft = cloneStore(snapshot);
    const result = await work(repositoriesOver(draft));
    if (commit(store, snapshot, draft)) return result;
    if (attempt === MAX_TRANSACTION_ATTEMPTS) throw new Error('Memory transaction kept conflicting with other writes');
  }
}

function commit(store: Store, snapshot: Store, draft: Store): boolean {
  const changes = TABLES.map((table) => {
    const keys = new Set([...snapshot[table].keys(), ...draft[table].keys()]);
    return { table, keys: [...keys].filter((key) => !sameRecord(snapshot[table].get(key), draft[table].get(key))) };
  });
  if (changes.some(({ table, keys }) => keys.some((key) => !sameRecord(store[table].get(key), snapshot[table].get(key))))) return false;
  for (const { table, keys } of changes) {
    const target = store[table] as Map<string, object>;
    for (const key of keys) {
      const record = draft[table].get(key);
      if (record) target.set(key, record);
      else target.delete(key);
    }
  }
  return true;
}

// Records hold dates and objects (rules, seats, results, actions). These are
// replaced, never mutated in place, so copying each record is a deep enough copy.
const cloneMap = <T extends object>(map: Map<string, T>) => new Map([...map].map(([key, record]) => [key, { ...record }]));
const cloneStore = (store: Store): Store => ({
  users: cloneMap(store.users),
  sessions: cloneMap(store.sessions),
  identities: cloneMap(store.identities),
  resetTokens: cloneMap(store.resetTokens),
  rooms: cloneMap(store.rooms),
  roomPlayers: cloneMap(store.roomPlayers),
  games: cloneMap(store.games),
  gameActions: cloneMap(store.gameActions),
  chatMessages: cloneMap(store.chatMessages),
  seatResults: cloneMap(store.seatResults),
  seatResultFailures: cloneMap(store.seatResultFailures),
});

// Compare field by field: dates by time, plain objects (rules) by their JSON.
function sameRecord(a: object | undefined, b: object | undefined): boolean {
  if (!a || !b) return a === b;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => {
    const x = left[key];
    const y = right[key];
    if (x instanceof Date && y instanceof Date) return x.getTime() === y.getTime();
    if (x !== null && y !== null && typeof x === 'object' && typeof y === 'object') return JSON.stringify(x) === JSON.stringify(y);
    return x === y;
  });
}

const copy = <T extends object>(record: T | undefined): T | null => (record ? { ...record } : null);

class MemoryUsers implements UserRepository {
  constructor(private readonly store: Store) {}

  private byEmail(email: string): UserRecord | undefined {
    const key = email.toLowerCase();
    for (const user of this.store.users.values()) if (user.email?.toLowerCase() === key) return user;
    return undefined;
  }

  async createRegistered(input: { email: string; passwordHash: string; displayName: string; now: Date }): Promise<UserRecord> {
    if (this.byEmail(input.email)) throw new EmailTakenError();
    const user: UserRecord = {
      id: randomUUID(),
      kind: 'registered',
      email: input.email,
      passwordHash: input.passwordHash,
      displayName: input.displayName,
      emailVerifiedAt: null,
      createdAt: input.now,
      updatedAt: input.now,
      lastSeenAt: input.now,
    };
    this.store.users.set(user.id, user);
    return { ...user };
  }

  async createFromGoogle(input: { email: string; displayName: string; now: Date }): Promise<UserRecord> {
    if (this.byEmail(input.email)) throw new EmailTakenError();
    const user: UserRecord = { id: randomUUID(), kind: 'registered', email: input.email, passwordHash: null, displayName: input.displayName, emailVerifiedAt: input.now, createdAt: input.now, updatedAt: input.now, lastSeenAt: input.now };
    this.store.users.set(user.id, user);
    return { ...user };
  }

  async createGuest(input: { displayName: string; now: Date }): Promise<UserRecord> {
    const user: UserRecord = {
      id: randomUUID(),
      kind: 'guest',
      email: null,
      passwordHash: null,
      displayName: input.displayName,
      emailVerifiedAt: null,
      createdAt: input.now,
      updatedAt: input.now,
      lastSeenAt: input.now,
    };
    this.store.users.set(user.id, user);
    return { ...user };
  }

  async findById(id: string): Promise<UserRecord | null> {
    return copy(this.store.users.get(id));
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return copy(this.byEmail(email));
  }

  async setDisplayName(userId: string, displayName: string, now: Date): Promise<void> {
    const user = this.store.users.get(userId);
    if (user) Object.assign(user, { displayName, updatedAt: now });
  }

  async setPasswordHash(userId: string, passwordHash: string, now: Date): Promise<void> {
    const user = this.store.users.get(userId);
    if (user) Object.assign(user, { passwordHash, updatedAt: now });
  }

  async touch(userId: string, now: Date): Promise<void> {
    const user = this.store.users.get(userId);
    if (user) user.lastSeenAt = now;
  }

  async deleteIdleGuests(cutoff: Date): Promise<number> {
    let deleted = 0;
    for (const user of [...this.store.users.values()]) {
      if (user.kind !== 'guest' || user.lastSeenAt >= cutoff) continue;
      this.store.users.delete(user.id);
      for (const [id, session] of this.store.sessions) if (session.userId === user.id) this.store.sessions.delete(id);
      for (const [id, token] of this.store.resetTokens) if (token.userId === user.id) this.store.resetTokens.delete(id);
      for (const [id, identity] of this.store.identities) if (identity.userId === user.id) this.store.identities.delete(id);
      for (const [key, result] of this.store.seatResults) if (result.userId === user.id) this.store.seatResults.delete(key);
      for (const player of this.store.roomPlayers.values()) if (player.userId === user.id) player.userId = null;
      deleted += 1;
    }
    return deleted;
  }

  async listWithStats(): Promise<UserStatsRecord[]> {
    const counts = new Map<string, { games: number; wins: number; losses: number; eliminated: number }>();
    for (const result of this.store.seatResults.values()) {
      if (this.store.games.get(result.gameId)?.status !== 'finished') continue;
      const count = counts.get(result.userId) ?? { games: 0, wins: 0, losses: 0, eliminated: 0 };
      count.games += 1;
      if (result.won === true) count.wins += 1;
      if (result.won === false) count.losses += 1;
      if (result.eliminated) count.eliminated += 1;
      counts.set(result.userId, count);
    }
    return [...this.store.users.values()]
      .map((user) => ({ user: copy(user)!, ...(counts.get(user.id) ?? { games: 0, wins: 0, losses: 0, eliminated: 0 }) }))
      .sort((a, b) => b.user.lastSeenAt.getTime() - a.user.lastSeenAt.getTime() || a.user.id.localeCompare(b.user.id));
  }
}

class MemoryIdentities implements IdentityRepository {
  constructor(private readonly store: Store) {}

  async findByProviderUser(provider: 'google', providerUserId: string): Promise<IdentityRecord | null> {
    for (const identity of this.store.identities.values()) if (identity.provider === provider && identity.providerUserId === providerUserId) return { ...identity };
    return null;
  }

  async create(input: { userId: string; provider: 'google'; providerUserId: string; email: string; now: Date }): Promise<IdentityRecord> {
    for (const identity of this.store.identities.values()) {
      if (identity.provider === input.provider && (identity.providerUserId === input.providerUserId || identity.userId === input.userId)) throw new IdentityTakenError();
    }
    const identity: IdentityRecord = { id: randomUUID(), userId: input.userId, provider: input.provider, providerUserId: input.providerUserId, email: input.email, createdAt: input.now };
    this.store.identities.set(identity.id, identity);
    return { ...identity };
  }
}

class MemorySessions implements SessionRepository {
  constructor(private readonly store: Store) {}

  async create(input: { userId: string; tokenHash: string; now: Date; expiresAt: Date }): Promise<SessionRecord> {
    const session: SessionRecord = {
      id: randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      createdAt: input.now,
      lastSeenAt: input.now,
      expiresAt: input.expiresAt,
      revokedAt: null,
    };
    this.store.sessions.set(session.id, session);
    return { ...session };
  }

  async findActiveByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null> {
    for (const session of this.store.sessions.values()) {
      if (session.tokenHash === tokenHash) return session.revokedAt === null && session.expiresAt > now ? { ...session } : null;
    }
    return null;
  }

  async slide(sessionId: string, now: Date, expiresAt: Date): Promise<void> {
    const session = this.store.sessions.get(sessionId);
    if (session) Object.assign(session, { lastSeenAt: now, expiresAt });
  }

  async revoke(sessionId: string, now: Date): Promise<void> {
    const session = this.store.sessions.get(sessionId);
    if (session && session.revokedAt === null) session.revokedAt = now;
  }

  async revokeOthersForUser(userId: string, exceptSessionId: string, now: Date): Promise<void> {
    for (const session of this.store.sessions.values()) {
      if (session.userId === userId && session.id !== exceptSessionId && session.revokedAt === null) session.revokedAt = now;
    }
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    for (const session of this.store.sessions.values()) {
      if (session.userId === userId && session.revokedAt === null) session.revokedAt = now;
    }
  }

  async deleteExpired(cutoff: Date): Promise<number> {
    let deleted = 0;
    for (const [id, session] of this.store.sessions) {
      if (session.expiresAt >= cutoff && (session.revokedAt === null || session.revokedAt >= cutoff)) continue;
      this.store.sessions.delete(id);
      deleted += 1;
    }
    return deleted;
  }
}

class MemoryResetTokens implements ResetTokenRepository {
  constructor(private readonly store: Store) {}

  async create(input: { userId: string; tokenHash: string; now: Date; expiresAt: Date }): Promise<ResetTokenRecord> {
    const token: ResetTokenRecord = {
      id: randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
      createdAt: input.now,
    };
    this.store.resetTokens.set(token.id, token);
    return { ...token };
  }

  async consume(tokenHash: string, now: Date): Promise<ResetTokenRecord | null> {
    for (const token of this.store.resetTokens.values()) {
      if (token.tokenHash !== tokenHash) continue;
      if (token.usedAt !== null || token.expiresAt <= now) return null;
      token.usedAt = now;
      return { ...token };
    }
    return null;
  }

  async invalidateAllForUser(userId: string, now: Date): Promise<void> {
    for (const token of this.store.resetTokens.values()) {
      if (token.userId === userId && token.usedAt === null) token.usedAt = now;
    }
  }

  async deleteExpired(cutoff: Date): Promise<number> {
    let deleted = 0;
    for (const [id, token] of this.store.resetTokens) {
      if (token.expiresAt >= cutoff) continue;
      this.store.resetTokens.delete(id);
      deleted += 1;
    }
    return deleted;
  }
}

const copyRoom = (room: RoomRecord): RoomRecord => ({ ...room, rules: { ...room.rules }, contentPackIds: room.contentPackIds && [...room.contentPackIds] });

class MemoryRooms implements RoomRepository {
  constructor(private readonly store: Store) {}

  async create(input: { visibility: RoomRecord['visibility']; seatCount: number; rules: RoomRecord['rules']; modeId?: string | null; contentPackIds?: string[] | null; now: Date }): Promise<RoomRecord> {
    const room: RoomRecord = {
      id: randomUUID(),
      visibility: input.visibility,
      status: 'lobby',
      seatCount: input.seatCount,
      rules: { ...input.rules },
      modeId: input.modeId ?? null,
      contentPackIds: input.contentPackIds ? [...input.contentPackIds] : null,
      hostPlayerId: null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    this.store.rooms.set(room.id, room);
    return copyRoom(room);
  }

  async update(roomId: string, changes: RoomChanges, now: Date): Promise<void> {
    const room = this.store.rooms.get(roomId);
    if (!room) return;
    this.store.rooms.set(roomId, { ...room, ...changes, ...(changes.rules ? { rules: { ...changes.rules } } : {}),
      ...(changes.contentPackIds ? { contentPackIds: [...changes.contentPackIds] } : {}), updatedAt: now });
  }

  async addPlayer(input: { roomId: string; userId: string | null; kind: RoomPlayerRecord['kind']; displayName: string; botNameId?: string; side?: string | null; now: Date }): Promise<RoomPlayerRecord> {
    if (!this.store.rooms.has(input.roomId)) throw new Error(`No room ${input.roomId}`);
    const current = [...this.store.roomPlayers.values()].filter((p) => p.roomId === input.roomId && p.leftAt === null);
    const name = input.displayName.toLowerCase();
    if (current.some((p) => p.displayName.toLowerCase() === name)) throw new NameTakenError();
    if (input.userId !== null && current.some((p) => p.userId === input.userId)) throw new Error('That user is already a member of this room');
    const player: RoomPlayerRecord = {
      id: randomUUID(),
      roomId: input.roomId,
      userId: input.userId,
      kind: input.kind,
      displayName: input.displayName,
      botNameId: input.botNameId ?? null,
      side: input.side ?? null,
      joinedAt: input.now,
      leftAt: null,
    };
    this.store.roomPlayers.set(player.id, player);
    return { ...player };
  }

  async setSide(playerId: string, side: string | null): Promise<void> {
    const player = this.store.roomPlayers.get(playerId);
    if (player) player.side = side;
  }

  async markLeft(playerId: string, now: Date): Promise<void> {
    const player = this.store.roomPlayers.get(playerId);
    if (player && player.leftAt === null) player.leftAt = now;
  }

  async listLive(): Promise<LiveRoomRecord[]> {
    // A stable sort keeps insertion order for members who joined at the same time.
    const current = [...this.store.roomPlayers.values()].filter((p) => p.leftAt === null).sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
    return [...this.store.rooms.values()]
      .filter((room) => room.status !== 'closed')
      .map((room) => ({ room: copyRoom(room), players: current.filter((p) => p.roomId === room.id).map((p) => ({ ...p })) }));
  }
}

// A deep copy of a record's plain data. Not structuredClone: under Jest that
// builds its Dates in another realm, which `instanceof Date` rejects.

function deepCopy<T>(value: T): T {
  if (Object.prototype.toString.call(value) === '[object Date]') return new Date((value as Date).getTime()) as T;
  if (Array.isArray(value)) return value.map((item) => deepCopy(item)) as T;
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, deepCopy(item)])) as T;
  return value;
}

const actionKey = (gameId: string, seq: number) => `${gameId}:${seq}`;

class MemoryGames implements GameRepository {
  constructor(private readonly store: Store) {}

  async create(input: { roomId: string; seed: number; seats: GameRecord['seats']; rules: GameRecord['rules']; buildId: string; modeId?: string | null; contentPackIds?: string[] | null; now: Date }): Promise<GameRecord> {
    if (!this.store.rooms.has(input.roomId)) throw new Error(`No room ${input.roomId}`);
    if ([...this.store.games.values()].some((g) => g.roomId === input.roomId && g.status === 'running')) throw new Error('That room already has a running game');
    const game: GameRecord = {
      id: randomUUID(),
      roomId: input.roomId,
      seed: input.seed,
      seats: deepCopy(input.seats),
      rules: { ...input.rules },
      buildId: input.buildId,
      modeId: input.modeId ?? null,
      contentPackIds: input.contentPackIds ? [...input.contentPackIds] : null,
      status: 'running',
      result: null,
      actionCount: 0,
      startedAt: input.now,
      finishedAt: null,
    };
    this.store.games.set(game.id, game);
    return deepCopy(game);
  }

  async appendActions(gameId: string, afterSeq: number, actions: NewGameAction[], now: Date): Promise<void> {
    const game = this.store.games.get(gameId);
    if (!game) throw new Error(`No game ${gameId}`);
    if (game.actionCount !== afterSeq) throw new StaleGameError();
    actions.forEach((action, i) => {
      if (action.seq !== afterSeq + 1 + i) throw new Error(`Action ${action.seq} is out of order`);
    });
    for (const action of actions) this.store.gameActions.set(actionKey(gameId, action.seq), { ...deepCopy(action), gameId, createdAt: now });
    this.store.games.set(gameId, { ...game, actionCount: afterSeq + actions.length });
  }

  async update(gameId: string, changes: GameChanges): Promise<void> {
    const game = this.store.games.get(gameId);
    if (game) this.store.games.set(gameId, { ...game, ...deepCopy(changes) });
  }

  async findById(gameId: string): Promise<GameRecord | null> {
    const game = this.store.games.get(gameId);
    return game ? deepCopy(game) : null;
  }

  async listRunning(): Promise<GameRecord[]> {
    return [...this.store.games.values()]
      .filter((game) => game.status === 'running')
      .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
      .map((game) => deepCopy(game));
  }

  async listActions(gameId: string): Promise<GameActionRecord[]> {
    return [...this.store.gameActions.values()]
      .filter((action) => action.gameId === gameId)
      .sort((a, b) => a.seq - b.seq)
      .map((action) => deepCopy(action));
  }

  async listFinishedForUser(userId: string): Promise<UserGameRecord[]> {
    return [...this.store.games.values()]
      .filter((game) => game.status === 'finished')
      .flatMap((game) => {
        const seat = game.seats.find((s) => this.store.roomPlayers.get(s.roomPlayerId)?.userId === userId);
        return seat ? [{ game: deepCopy(game), yourSeatId: seat.seatId }] : [];
      })
      .sort((a, b) => (b.game.finishedAt?.getTime() ?? 0) - (a.game.finishedAt?.getTime() ?? 0) || a.game.id.localeCompare(b.game.id));
  }

  async findFinishedForUser(userId: string, gameId: string): Promise<UserGameRecord | null> {
    return (await this.listFinishedForUser(userId)).find((entry) => entry.game.id === gameId) ?? null;
  }

  async saveSeatResults(rows: SeatResultRecord[]): Promise<void> {
    for (const row of rows) {
      const key = `${row.gameId}/${row.seatId}`;
      if (this.store.users.has(row.userId) && !this.store.seatResults.has(key)) this.store.seatResults.set(key, { ...row });
    }
  }

  async listSeatResultsForUser(userId: string): Promise<ProfileGameRow[]> {
    return this.profileRows((row) => row.userId === userId);
  }

  async listAllSeatResults(): Promise<ProfileGameRow[]> {
    return this.profileRows(() => true);
  }

  private profileRows(keep: (row: SeatResultRecord) => boolean): ProfileGameRow[] {
    return [...this.store.seatResults.values()]
      .filter(keep)
      .flatMap((row) => {
        const game = this.store.games.get(row.gameId);
        const room = game && this.store.rooms.get(game.roomId);
        return game && room && game.status === 'finished' ? [{ ...row, finishedAt: game.finishedAt ?? game.startedAt, visibility: room.visibility, deck: game.rules.deck ?? null }] : [];
      })
      .sort((a, b) => b.finishedAt.getTime() - a.finishedAt.getTime() || a.gameId.localeCompare(b.gameId));
  }

  async findSeatUserIds(gameId: string): Promise<Record<string, string>> {
    const game = this.store.games.get(gameId);
    const userIds: Record<string, string> = {};
    for (const seat of game?.seats ?? []) {
      const userId = this.store.roomPlayers.get(seat.roomPlayerId)?.userId;
      if (userId) userIds[seat.seatId] = userId;
    }
    return userIds;
  }

  async markSeatResultsFailed(gameId: string): Promise<void> {
    this.store.seatResultFailures.set(gameId, { gameId });
  }

  async listUnrecordedFinishedGames(): Promise<UnrecordedGame[]> {
    const recorded = new Set([...this.store.seatResults.values()].map((row) => row.gameId));
    return (
      await Promise.all(
        [...this.store.games.values()]
          .filter((game) => game.status === 'finished' && (game.modeId === null || game.modeId === 'guozhan') && !recorded.has(game.id) && !this.store.seatResultFailures.has(game.id))
          .map(async (game) => ({ game: deepCopy(game), userIds: await this.findSeatUserIds(game.id) }))
      )
    )
      .filter((entry) => Object.keys(entry.userIds).length > 0)
      .sort((a, b) => (a.game.finishedAt?.getTime() ?? 0) - (b.game.finishedAt?.getTime() ?? 0) || a.game.id.localeCompare(b.game.id));
  }
}

class MemoryChat implements ChatRepository {
  constructor(private readonly store: Store) {}

  async add(input: NewChatMessage): Promise<ChatMessageRecord> {
    const player = this.store.roomPlayers.get(input.roomPlayerId);
    if (!player) throw new Error(`No room player ${input.roomPlayerId}`);
    const id = [...this.store.chatMessages.values()].reduce((max, m) => Math.max(max, m.id), 0) + 1;
    const record: ChatMessageRecord = {
      id,
      roomId: input.roomId,
      gameId: input.gameId,
      afterSeq: input.afterSeq,
      roomPlayerId: input.roomPlayerId,
      name: player.displayName,
      body: input.body,
      createdAt: input.now,
    };
    this.store.chatMessages.set(String(id), record);
    return { ...record };
  }

  async listRecent(roomId: string, limit: number): Promise<ChatMessageRecord[]> {
    return [...this.store.chatMessages.values()]
      .filter((m) => m.roomId === roomId)
      .sort((a, b) => a.id - b.id)
      .slice(-limit)
      .map((m) => ({ ...m }));
  }

  async listForGame(gameId: string): Promise<ChatMessageRecord[]> {
    return [...this.store.chatMessages.values()]
      .filter((m) => m.gameId === gameId)
      .sort((a, b) => a.id - b.id)
      .map((m) => ({ ...m }));
  }
}
