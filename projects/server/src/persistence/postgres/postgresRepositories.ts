import { Kysely, Selectable, sql } from 'kysely';
import { ChatMessageRecord, GameActionRecord, GameRecord, ResetTokenRecord, RoomPlayerRecord, RoomRecord, SeatResultRecord, SessionRecord, ProfileGameRow, UnrecordedGame, UserGameRecord, UserRecord, UserStatsRecord } from '../records';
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
import { toChatMessageRecord, toIdentityRecord, toUserGameRecord, toGameActionRecord, toGameRecord, toResetTokenRecord, toRoomPlayerRecord, toRoomRecord, toSessionRecord, toUserRecord } from './mappers';
import { Database, GamesTable } from './schema';

const UNIQUE_VIOLATION = '23505';
const isUniqueViolation = (err: unknown) => (err as { code?: unknown } | null)?.code === UNIQUE_VIOLATION;

// For a unique index (not a constraint), Postgres reports the index name here.
const violatedIndex = (err: unknown) => (err as { constraint?: unknown } | null)?.constraint;

// `db` may be a Transaction (a Kysely too): then every method runs inside it.
export function createPostgresRepositories(db: Kysely<Database>): Repositories {
  return {
    users: new PostgresUsers(db),
    sessions: new PostgresSessions(db),
    identities: new PostgresIdentities(db),
    resetTokens: new PostgresResetTokens(db),
    rooms: new PostgresRooms(db),
    games: new PostgresGames(db),
    chat: new PostgresChat(db),
    transaction: (work) => db.transaction().execute((trx) => work(createPostgresRepositories(trx))),
  };
}

class PostgresUsers implements UserRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async createRegistered(input: { email: string; passwordHash: string; displayName: string; now: Date }): Promise<UserRecord> {
    try {
      const row = await this.db
        .insertInto('users')
        .values({
          kind: 'registered',
          email: input.email,
          password_hash: input.passwordHash,
          display_name: input.displayName,
          created_at: input.now,
          updated_at: input.now,
          last_seen_at: input.now,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return toUserRecord(row);
    } catch (err) {
      // `email` is citext UNIQUE, so another casing of the same email lands here.
      if (isUniqueViolation(err)) throw new EmailTakenError();
      throw err;
    }
  }

  async createFromGoogle(input: { email: string; displayName: string; now: Date }): Promise<UserRecord> {
    try {
      const row = await this.db
        .insertInto('users')
        .values({ kind: 'registered', email: input.email, password_hash: null, display_name: input.displayName, email_verified_at: input.now, created_at: input.now, updated_at: input.now, last_seen_at: input.now })
        .returningAll()
        .executeTakeFirstOrThrow();
      return toUserRecord(row);
    } catch (err) {
      if (isUniqueViolation(err)) throw new EmailTakenError();
      throw err;
    }
  }

  async createGuest(input: { displayName: string; now: Date }): Promise<UserRecord> {
    const row = await this.db
      .insertInto('users')
      .values({ kind: 'guest', display_name: input.displayName, created_at: input.now, updated_at: input.now, last_seen_at: input.now })
      .returningAll()
      .executeTakeFirstOrThrow();
    return toUserRecord(row);
  }

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.db.selectFrom('users').selectAll().where('id', '=', id).executeTakeFirst();
    return row ? toUserRecord(row) : null;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.db.selectFrom('users').selectAll().where('email', '=', email).executeTakeFirst();
    return row ? toUserRecord(row) : null;
  }

  async setPasswordHash(userId: string, passwordHash: string, now: Date): Promise<void> {
    await this.db.updateTable('users').set({ password_hash: passwordHash, updated_at: now }).where('id', '=', userId).execute();
  }

  async setDisplayName(userId: string, displayName: string, now: Date): Promise<void> {
    await this.db.updateTable('users').set({ display_name: displayName, updated_at: now }).where('id', '=', userId).execute();
  }

  async touch(userId: string, now: Date): Promise<void> {
    await this.db.updateTable('users').set({ last_seen_at: now }).where('id', '=', userId).execute();
  }

  async deleteIdleGuests(cutoff: Date): Promise<number> {
    // Sessions and reset tokens go with them (ON DELETE CASCADE).
    const result = await this.db.deleteFrom('users').where('kind', '=', 'guest').where('last_seen_at', '<', cutoff).executeTakeFirst();
    return Number(result.numDeletedRows);
  }

  async listWithStats(): Promise<UserStatsRecord[]> {
    // One grouped query, not one per user. Seat results exist only for finished games, but the join keeps the rule explicit.
    const rows = await this.db
      .selectFrom('users as u')
      .leftJoin('game_seat_results as r', 'r.user_id', 'u.id')
      .leftJoin('games as g', (join) => join.onRef('g.id', '=', 'r.game_id').on('g.status', '=', 'finished'))
      .selectAll('u')
      .select([
        sql<string>`count(g.id)`.as('games'),
        sql<string>`count(g.id) filter (where r.won = true)`.as('wins'),
        sql<string>`count(g.id) filter (where r.won = false)`.as('losses'),
        sql<string>`count(g.id) filter (where r.eliminated)`.as('eliminated'),
      ])
      .groupBy('u.id')
      .orderBy('u.last_seen_at', 'desc')
      .orderBy('u.id')
      .execute();
    return rows.map(({ games, wins, losses, eliminated, ...user }) => ({ user: toUserRecord(user), games: Number(games), wins: Number(wins), losses: Number(losses), eliminated: Number(eliminated) }));
  }
}

class PostgresIdentities implements IdentityRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async findByProviderUser(provider: 'google', providerUserId: string) {
    const row = await this.db.selectFrom('identities').selectAll().where('provider', '=', provider).where('provider_user_id', '=', providerUserId).executeTakeFirst();
    return row ? toIdentityRecord(row) : null;
  }

  async create(input: { userId: string; provider: 'google'; providerUserId: string; email: string; now: Date }) {
    try {
      const row = await this.db
        .insertInto('identities')
        .values({ user_id: input.userId, provider: input.provider, provider_user_id: input.providerUserId, email: input.email, created_at: input.now })
        .returningAll()
        .executeTakeFirstOrThrow();
      return toIdentityRecord(row);
    } catch (err) {
      if (isUniqueViolation(err)) throw new IdentityTakenError();
      throw err;
    }
  }
}

class PostgresSessions implements SessionRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async create(input: { userId: string; tokenHash: string; now: Date; expiresAt: Date }): Promise<SessionRecord> {
    const row = await this.db
      .insertInto('sessions')
      .values({ user_id: input.userId, token_hash: input.tokenHash, created_at: input.now, last_seen_at: input.now, expires_at: input.expiresAt })
      .returningAll()
      .executeTakeFirstOrThrow();
    return toSessionRecord(row);
  }

  async findActiveByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null> {
    const row = await this.db
      .selectFrom('sessions')
      .selectAll()
      .where('token_hash', '=', tokenHash)
      .where('revoked_at', 'is', null)
      .where('expires_at', '>', now)
      .executeTakeFirst();
    return row ? toSessionRecord(row) : null;
  }

  async slide(sessionId: string, now: Date, expiresAt: Date): Promise<void> {
    await this.db.updateTable('sessions').set({ last_seen_at: now, expires_at: expiresAt }).where('id', '=', sessionId).execute();
  }

  async revoke(sessionId: string, now: Date): Promise<void> {
    await this.db.updateTable('sessions').set({ revoked_at: now }).where('id', '=', sessionId).where('revoked_at', 'is', null).execute();
  }

  async revokeOthersForUser(userId: string, exceptSessionId: string, now: Date): Promise<void> {
    await this.db.updateTable('sessions').set({ revoked_at: now }).where('user_id', '=', userId).where('id', '!=', exceptSessionId).where('revoked_at', 'is', null).execute();
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    await this.db.updateTable('sessions').set({ revoked_at: now }).where('user_id', '=', userId).where('revoked_at', 'is', null).execute();
  }

  async deleteExpired(cutoff: Date): Promise<number> {
    const result = await this.db
      .deleteFrom('sessions')
      .where((eb) => eb.or([eb('expires_at', '<', cutoff), eb('revoked_at', '<', cutoff)]))
      .executeTakeFirst();
    return Number(result.numDeletedRows);
  }
}

class PostgresResetTokens implements ResetTokenRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async create(input: { userId: string; tokenHash: string; now: Date; expiresAt: Date }): Promise<ResetTokenRecord> {
    const row = await this.db
      .insertInto('password_reset_tokens')
      .values({ user_id: input.userId, token_hash: input.tokenHash, expires_at: input.expiresAt, created_at: input.now })
      .returningAll()
      .executeTakeFirstOrThrow();
    return toResetTokenRecord(row);
  }

  async consume(tokenHash: string, now: Date): Promise<ResetTokenRecord | null> {
    // One UPDATE … WHERE used_at IS NULL: of two racing consumes, only one row update wins.
    const row = await this.db
      .updateTable('password_reset_tokens')
      .set({ used_at: now })
      .where('token_hash', '=', tokenHash)
      .where('used_at', 'is', null)
      .where('expires_at', '>', now)
      .returningAll()
      .executeTakeFirst();
    return row ? toResetTokenRecord(row) : null;
  }

  async invalidateAllForUser(userId: string, now: Date): Promise<void> {
    await this.db.updateTable('password_reset_tokens').set({ used_at: now }).where('user_id', '=', userId).where('used_at', 'is', null).execute();
  }

  async deleteExpired(cutoff: Date): Promise<number> {
    const result = await this.db.deleteFrom('password_reset_tokens').where('expires_at', '<', cutoff).executeTakeFirst();
    return Number(result.numDeletedRows);
  }
}

class PostgresRooms implements RoomRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async create(input: { visibility: RoomRecord['visibility']; seatCount: number; rules: RoomRecord['rules']; modeId?: string | null; contentPackIds?: string[] | null; now: Date }): Promise<RoomRecord> {
    const row = await this.db
      .insertInto('rooms')
      .values({
        visibility: input.visibility,
        status: 'lobby',
        seat_count: input.seatCount,
        rules: JSON.stringify(input.rules),
        mode_id: input.modeId ?? null,
        content_pack_ids: input.contentPackIds ? JSON.stringify(input.contentPackIds) : null,
        created_at: input.now,
        updated_at: input.now,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return toRoomRecord(row);
  }

  async update(roomId: string, changes: RoomChanges, now: Date): Promise<void> {
    await this.db
      .updateTable('rooms')
      .set({
        updated_at: now,
        ...(changes.status !== undefined ? { status: changes.status } : {}),
        ...(changes.seatCount !== undefined ? { seat_count: changes.seatCount } : {}),
        ...(changes.rules !== undefined ? { rules: JSON.stringify(changes.rules) } : {}),
        ...(changes.modeId !== undefined ? { mode_id: changes.modeId } : {}),
        ...(changes.contentPackIds !== undefined ? { content_pack_ids: changes.contentPackIds ? JSON.stringify(changes.contentPackIds) : null } : {}),
        ...(changes.hostPlayerId !== undefined ? { host_player_id: changes.hostPlayerId } : {}),
      })
      .where('id', '=', roomId)
      .execute();
  }

  async addPlayer(input: { roomId: string; userId: string | null; kind: RoomPlayerRecord['kind']; displayName: string; botNameId?: string; side?: string | null; now: Date }): Promise<RoomPlayerRecord> {
    try {
      const row = await this.db
        .insertInto('room_players')
        .values({ room_id: input.roomId, user_id: input.userId, kind: input.kind, display_name: input.displayName, bot_name_id: input.botNameId ?? null, side: input.side ?? null, joined_at: input.now })
        .returningAll()
        .executeTakeFirstOrThrow();
      return toRoomPlayerRecord(row);
    } catch (err) {
      if (isUniqueViolation(err) && violatedIndex(err) === 'room_players_current_name') throw new NameTakenError();
      throw err;
    }
  }

  async setSide(playerId: string, side: string | null): Promise<void> {
    await this.db.updateTable('room_players').set({ side }).where('id', '=', playerId).execute();
  }

  async markLeft(playerId: string, now: Date): Promise<void> {
    await this.db.updateTable('room_players').set({ left_at: now }).where('id', '=', playerId).where('left_at', 'is', null).execute();
  }

  async listLive(): Promise<LiveRoomRecord[]> {
    const rooms = await this.db.selectFrom('rooms').selectAll().where('status', '<>', 'closed').orderBy('created_at').execute();
    if (rooms.length === 0) return [];
    const players = await this.db
      .selectFrom('room_players')
      .selectAll()
      .where(
        'room_id',
        'in',
        rooms.map((room) => room.id)
      )
      .where('left_at', 'is', null)
      .orderBy('joined_at')
      .orderBy('id')
      .execute();
    return rooms.map((row) => ({ room: toRoomRecord(row), players: players.filter((p) => p.room_id === row.id).map(toRoomPlayerRecord) }));
  }
}

class PostgresGames implements GameRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async create(input: { roomId: string; seed: number; seats: GameRecord['seats']; rules: GameRecord['rules']; buildId: string; modeId?: string | null; contentPackIds?: string[] | null; now: Date }): Promise<GameRecord> {
    const row = await this.db
      .insertInto('games')
      .values({
        room_id: input.roomId,
        seed: input.seed,
        seats: JSON.stringify(input.seats),
        rules: JSON.stringify(input.rules),
        build_id: input.buildId,
        mode_id: input.modeId ?? null,
        content_pack_ids: input.contentPackIds ? JSON.stringify(input.contentPackIds) : null,
        status: 'running',
        result: null,
        started_at: input.now,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return toGameRecord(row);
  }

  async appendActions(gameId: string, afterSeq: number, actions: NewGameAction[], now: Date): Promise<void> {
    actions.forEach((action, i) => {
      if (action.seq !== afterSeq + 1 + i) throw new Error(`Action ${action.seq} is out of order`);
    });
    // The row lock this takes makes a racing append wait, then find the count moved.
    const updated = await this.db
      .updateTable('games')
      .set({ action_count: afterSeq + actions.length })
      .where('id', '=', gameId)
      .where('action_count', '=', afterSeq)
      .executeTakeFirst();
    if (Number(updated.numUpdatedRows) !== 1) throw new StaleGameError();
    await this.db
      .insertInto('game_actions')
      .values(
        actions.map((action) => ({
          game_id: gameId,
          seq: action.seq,
          seat_id: action.seatId,
          source: action.source,
          action: JSON.stringify(action.action),
          state_hash: action.stateHash,
          created_at: now,
        }))
      )
      .execute();
  }

  async update(gameId: string, changes: GameChanges): Promise<void> {
    const set = {
      ...(changes.status !== undefined ? { status: changes.status } : {}),
      ...(changes.result !== undefined ? { result: changes.result === null ? null : JSON.stringify(changes.result) } : {}),
      ...(changes.finishedAt !== undefined ? { finished_at: changes.finishedAt } : {}),
    };
    if (Object.keys(set).length === 0) return;
    await this.db.updateTable('games').set(set).where('id', '=', gameId).execute();
  }

  async findById(gameId: string): Promise<GameRecord | null> {
    const row = await this.db.selectFrom('games').selectAll().where('id', '=', gameId).executeTakeFirst();
    return row ? toGameRecord(row) : null;
  }

  async listRunning(): Promise<GameRecord[]> {
    const rows = await this.db.selectFrom('games').selectAll().where('status', '=', 'running').orderBy('started_at').orderBy('id').execute();
    return rows.map(toGameRecord);
  }

  async listActions(gameId: string): Promise<GameActionRecord[]> {
    const rows = await this.db.selectFrom('game_actions').selectAll().where('game_id', '=', gameId).orderBy('seq').execute();
    return rows.map(toGameActionRecord);
  }

  async listFinishedForUser(userId: string): Promise<UserGameRecord[]> {
    const { rows } = await sql<Selectable<GamesTable> & { your_seat_id: string }>`
      SELECT g.*, s.seat ->> 'seatId' AS your_seat_id
      FROM games g
      JOIN room_players rp ON rp.room_id = g.room_id AND rp.user_id = ${userId}::uuid
      CROSS JOIN LATERAL jsonb_array_elements(g.seats) AS s(seat)
      WHERE g.status = 'finished' AND s.seat ->> 'roomPlayerId' = rp.id::text
      ORDER BY g.finished_at DESC, g.id
    `.execute(this.db);
    return rows.map(toUserGameRecord);
  }

  async findFinishedForUser(userId: string, gameId: string): Promise<UserGameRecord | null> {
    const { rows } = await sql<Selectable<GamesTable> & { your_seat_id: string }>`
      SELECT g.*, s.seat ->> 'seatId' AS your_seat_id
      FROM games g
      JOIN room_players rp ON rp.room_id = g.room_id AND rp.user_id = ${userId}::uuid
      CROSS JOIN LATERAL jsonb_array_elements(g.seats) AS s(seat)
      WHERE g.status = 'finished' AND g.id = ${gameId}::uuid AND s.seat ->> 'roomPlayerId' = rp.id::text
    `.execute(this.db);
    return rows[0] ? toUserGameRecord(rows[0]) : null;
  }

  async saveSeatResults(rows: SeatResultRecord[]): Promise<void> {
    if (rows.length === 0) return;
    // A user purged since the game began (an idle guest) has no row to keep, and must not fail the game's end.
    const existing = new Set((await this.db.selectFrom('users').select('id').where('id', 'in', [...new Set(rows.map((r) => r.userId))]).execute()).map((u) => u.id));
    const kept = rows.filter((r) => existing.has(r.userId));
    if (kept.length === 0) return;
    await this.db
      .insertInto('game_seat_results')
      .values(
        kept.map((r) => ({
          game_id: r.gameId,
          seat_id: r.seatId,
          user_id: r.userId,
          main_general_id: r.mainGeneralId,
          deputy_general_id: r.deputyGeneralId,
          kingdom: r.kingdom,
          allegiance: r.allegiance,
          eliminated: r.eliminated,
          won: r.won,
        })),
      )
      .onConflict((oc) => oc.columns(['game_id', 'seat_id']).doNothing())
      .execute();
  }

  async listSeatResultsForUser(userId: string): Promise<ProfileGameRow[]> {
    return this.profileRows(userId);
  }

  async listAllSeatResults(): Promise<ProfileGameRow[]> {
    return this.profileRows(null);
  }

  // One user's rows, or every user's when `userId` is null.
  private async profileRows(userId: string | null): Promise<ProfileGameRow[]> {
    let query = this.db
      .selectFrom('game_seat_results as r')
      .innerJoin('games as g', 'g.id', 'r.game_id')
      .innerJoin('rooms as room', 'room.id', 'g.room_id')
      .where('g.status', '=', 'finished');
    if (userId !== null) query = query.where('r.user_id', '=', userId);
    const rows = await query
      .select(['r.game_id', 'r.seat_id', 'r.user_id', 'r.main_general_id', 'r.deputy_general_id', 'r.kingdom', 'r.allegiance', 'r.eliminated', 'r.won', 'g.finished_at', 'g.started_at', 'g.rules', 'room.visibility'])
      .orderBy('g.finished_at', 'desc')
      .orderBy('g.id')
      .execute();
    return rows.map((r) => ({
      gameId: r.game_id,
      seatId: r.seat_id,
      userId: r.user_id,
      mainGeneralId: r.main_general_id,
      deputyGeneralId: r.deputy_general_id,
      kingdom: r.kingdom,
      allegiance: r.allegiance,
      eliminated: r.eliminated,
      won: r.won,
      finishedAt: r.finished_at ?? r.started_at,
      visibility: r.visibility,
      deck: r.rules.deck ?? null,
    }));
  }

  async findSeatUserIds(gameId: string): Promise<Record<string, string>> {
    const { rows } = await sql<{ seat_users: Record<string, string> | null }>`
      SELECT (
        SELECT jsonb_object_agg(s.seat ->> 'seatId', rp.user_id::text)
        FROM jsonb_array_elements(g.seats) AS s(seat)
        JOIN room_players rp ON rp.id = (s.seat ->> 'roomPlayerId')::uuid
        WHERE rp.user_id IS NOT NULL
      ) AS seat_users
      FROM games g
      WHERE g.id = ${gameId}::uuid
    `.execute(this.db);
    return rows[0]?.seat_users ?? {};
  }

  async markSeatResultsFailed(gameId: string, now: Date): Promise<void> {
    await this.db.updateTable('games').set({ seat_results_failed_at: now }).where('id', '=', gameId).execute();
  }

  async listUnrecordedFinishedGames(): Promise<UnrecordedGame[]> {
    const { rows } = await sql<Selectable<GamesTable> & { seat_users: Record<string, string> | null }>`
      SELECT g.*, (
        SELECT jsonb_object_agg(s.seat ->> 'seatId', rp.user_id::text)
        FROM jsonb_array_elements(g.seats) AS s(seat)
        JOIN room_players rp ON rp.id = (s.seat ->> 'roomPlayerId')::uuid
        WHERE rp.user_id IS NOT NULL
      ) AS seat_users
      FROM games g
      WHERE g.status = 'finished'
        AND (g.mode_id IS NULL OR g.mode_id = 'guozhan')
        AND g.seat_results_failed_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM game_seat_results r WHERE r.game_id = g.id)
      ORDER BY g.finished_at, g.id
    `.execute(this.db);
    return rows.flatMap((row) => (row.seat_users ? [{ game: toGameRecord(row), userIds: row.seat_users }] : []));
  }
}

class PostgresChat implements ChatRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async add(input: NewChatMessage): Promise<ChatMessageRecord> {
    const { id } = await this.db
      .insertInto('chat_messages')
      .values({ room_id: input.roomId, game_id: input.gameId, after_seq: input.afterSeq, room_player_id: input.roomPlayerId, body: input.body, created_at: input.now })
      .returning('id')
      .executeTakeFirstOrThrow();
    return toChatMessageRecord(await this.withName().where('chat_messages.id', '=', id).executeTakeFirstOrThrow());
  }

  async listRecent(roomId: string, limit: number): Promise<ChatMessageRecord[]> {
    const rows = await this.withName().where('chat_messages.room_id', '=', roomId).orderBy('chat_messages.id', 'desc').limit(limit).execute();
    return rows.reverse().map(toChatMessageRecord);
  }

  async listForGame(gameId: string): Promise<ChatMessageRecord[]> {
    const rows = await this.withName().where('chat_messages.game_id', '=', gameId).orderBy('chat_messages.id').execute();
    return rows.map(toChatMessageRecord);
  }

  // A message row with the sender's name from room_players.
  private withName() {
    return this.db
      .selectFrom('chat_messages')
      .innerJoin('room_players', 'room_players.id', 'chat_messages.room_player_id')
      .selectAll('chat_messages')
      .select('room_players.display_name as name');
  }
}
