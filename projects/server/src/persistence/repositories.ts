import type { GameRules } from 'engine';
import { ChatMessageRecord, GameActionRecord, GameRecord, GameSeat, ProfileGameRow, ResetTokenRecord, RoomPlayerRecord, UserStatsRecord, IdentityRecord, RoomRecord, SeatResultRecord, SessionRecord, UnrecordedGame, UserGameRecord, UserRecord } from './records';

export class EmailTakenError extends Error {
  constructor() {
    super('A user with that email already exists');
    this.name = 'EmailTakenError';
  }
}

export class IdentityTakenError extends Error {
  constructor() {
    super('That sign-in identity already exists');
    this.name = 'IdentityTakenError';
  }
}

export class NameTakenError extends Error {
  constructor() {
    super('A current member of the room already has that name');
    this.name = 'NameTakenError';
  }
}

export class StaleGameError extends Error {
  constructor() {
    super('The game has moved past the expected action count');
    this.name = 'StaleGameError';
  }
}

export interface UserRepository {
  // Throws EmailTakenError when the email (compared case-insensitively) exists.
  createRegistered(input: { email: string; passwordHash: string; displayName: string; now: Date }): Promise<UserRecord>;
  // A registered user who signed in with Google: no password, email verified. Throws EmailTakenError.
  createFromGoogle(input: { email: string; displayName: string; now: Date }): Promise<UserRecord>;
  createGuest(input: { displayName: string; now: Date }): Promise<UserRecord>;
  findById(id: string): Promise<UserRecord | null>;
  // Case-insensitive.
  findByEmail(email: string): Promise<UserRecord | null>;
  setPasswordHash(userId: string, passwordHash: string, now: Date): Promise<void>;
  setDisplayName(userId: string, displayName: string, now: Date): Promise<void>;
  touch(userId: string, now: Date): Promise<void>;
  // Deletes guests last seen before `cutoff`, with their sessions; returns how many.
  deleteIdleGuests(cutoff: Date): Promise<number>;
  // Every user with the counts of their seat results in finished games, newest last seen first (ties by id).
  listWithStats(): Promise<UserStatsRecord[]>;
}

export interface IdentityRepository {
  findByProviderUser(provider: IdentityRecord['provider'], providerUserId: string): Promise<IdentityRecord | null>;
  // Throws IdentityTakenError when the provider's id is already used, or the user already has one for that provider.
  create(input: { userId: string; provider: IdentityRecord['provider']; providerUserId: string; email: string; now: Date }): Promise<IdentityRecord>;
}

export interface SessionRepository {
  create(input: { userId: string; tokenHash: string; now: Date; expiresAt: Date }): Promise<SessionRecord>;
  // Not revoked and not expired at `now`.
  findActiveByTokenHash(tokenHash: string, now: Date): Promise<SessionRecord | null>;
  slide(sessionId: string, now: Date, expiresAt: Date): Promise<void>;
  revoke(sessionId: string, now: Date): Promise<void>;
  revokeAllForUser(userId: string, now: Date): Promise<void>;
  // Revokes the user's other sessions and keeps `exceptSessionId`.
  revokeOthersForUser(userId: string, exceptSessionId: string, now: Date): Promise<void>;
  // Deletes sessions that expired or were revoked before `cutoff`; returns how many.
  deleteExpired(cutoff: Date): Promise<number>;
}

export interface ResetTokenRepository {
  create(input: { userId: string; tokenHash: string; now: Date; expiresAt: Date }): Promise<ResetTokenRecord>;
  // Atomically marks an unused, unexpired token used and returns it; null otherwise.
  consume(tokenHash: string, now: Date): Promise<ResetTokenRecord | null>;
  // Marks every unused token of the user used at `now`.
  invalidateAllForUser(userId: string, now: Date): Promise<void>;
  // Deletes tokens that expired before `cutoff`; returns how many.
  deleteExpired(cutoff: Date): Promise<number>;
}

export type RoomChanges = Partial<Pick<RoomRecord, 'status' | 'seatCount' | 'rules' | 'hostPlayerId' | 'modeId' | 'contentPackIds'>>;

export interface LiveRoomRecord {
  room: RoomRecord;
  // Current members (leftAt null), in join order.
  players: RoomPlayerRecord[];
}

export interface RoomRepository {
  // A new room in 'lobby' with no host yet.
  create(input: { visibility: RoomRecord['visibility']; seatCount: number; rules: RoomRecord['rules']; modeId?: string | null; contentPackIds?: string[] | null; now: Date }): Promise<RoomRecord>;
  // Applies the changes and sets updatedAt.
  update(roomId: string, changes: RoomChanges, now: Date): Promise<void>;
  // Throws NameTakenError when a current member has the name (compared
  // case-insensitively), and an Error when the user is already a current member.
  addPlayer(input: { roomId: string; userId: string | null; kind: RoomPlayerRecord['kind']; displayName: string; botNameId?: string; side?: string | null; now: Date }): Promise<RoomPlayerRecord>;
  // Sets a member's lobby side; null clears it.
  setSide(playerId: string, side: string | null): Promise<void>;
  markLeft(playerId: string, now: Date): Promise<void>;
  // Every room that is not closed, with its current members.
  listLive(): Promise<LiveRoomRecord[]>;
}

export type GameChanges = Partial<Pick<GameRecord, 'status' | 'result' | 'finishedAt'>>;
// An action to store; the repository stamps the game and the time.
export type NewGameAction = Omit<GameActionRecord, 'gameId' | 'createdAt'>;

export interface GameRepository {
  // A new 'running' game with no actions. Throws when the room already has a running game.
  create(input: { roomId: string; seed: number; seats: GameSeat[]; rules: GameRules; buildId: string; modeId?: string | null; contentPackIds?: string[] | null; now: Date }): Promise<GameRecord>;
  // Stores `actions`, numbered afterSeq + 1, afterSeq + 2, …, and sets
  // actionCount to the last. Throws StaleGameError when actionCount isn't
  // `afterSeq`. It makes two writes, so call it inside `transaction`.
  appendActions(gameId: string, afterSeq: number, actions: NewGameAction[], now: Date): Promise<void>;
  update(gameId: string, changes: GameChanges): Promise<void>;
  findById(gameId: string): Promise<GameRecord | null>;
  // Every running game, oldest first.
  listRunning(): Promise<GameRecord[]>;
  // A game's actions in seq order.
  listActions(gameId: string): Promise<GameActionRecord[]>;
  // The finished games the user sat in, newest finish first (ties by id).
  listFinishedForUser(userId: string): Promise<UserGameRecord[]>;
  // One finished game the user sat in; null for anyone else's, an unfinished or an unknown one.
  findFinishedForUser(userId: string, gameId: string): Promise<UserGameRecord | null>;
  // Stores seat results; a (game, seat) that already has one is left as it is, and a row for a user who no longer exists is skipped.
  saveSeatResults(rows: SeatResultRecord[]): Promise<void>;
  // The user's seat results in finished games, newest finish first (ties by game id).
  listSeatResultsForUser(userId: string): Promise<ProfileGameRow[]>;
  // Every user's seat results in finished games (a user that no longer exists has none), newest finish first (ties by game id).
  listAllSeatResults(): Promise<ProfileGameRow[]>;
  // The user at each human seat of a game, by seat id, from the stored players
  // (a player who left the room still counts); {} for an unknown game.
  findSeatUserIds(gameId: string): Promise<Record<string, string>>;
  // Remembers that the game's seat results could not be filled in, so it is not offered again.
  markSeatResultsFailed(gameId: string, now: Date): Promise<void>;
  // Finished games with no seat results and no recorded failure, oldest first, that have a human seat with a user.
  listUnrecordedFinishedGames(): Promise<UnrecordedGame[]>;
}

export interface NewChatMessage {
  roomId: string;
  gameId: string | null;
  afterSeq: number | null;
  roomPlayerId: string;
  body: string;
  now: Date;
}

export interface ChatRepository {
  // Throws when `roomPlayerId` is not a member of any room.
  add(input: NewChatMessage): Promise<ChatMessageRecord>;
  // The room's last `limit` messages, oldest first.
  listRecent(roomId: string, limit: number): Promise<ChatMessageRecord[]>;
  // The messages sent while a game ran, oldest first.
  listForGame(gameId: string): Promise<ChatMessageRecord[]>;
}

export interface Repositories {
  users: UserRepository;
  sessions: SessionRepository;
  identities: IdentityRepository;
  resetTokens: ResetTokenRepository;
  rooms: RoomRepository;
  games: GameRepository;
  chat: ChatRepository;
  // Runs `work` against repositories whose writes all commit together when it
  // resolves, or none of them when it throws (the error is rethrown). Not
  // nestable: don't call `transaction` on the repositories passed to `work`.
  transaction<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
}

// A store opened for a test run, and how to close it afterwards.
export interface RepositoryHarness {
  repos: Repositories;
  teardown(): Promise<void>;
}
