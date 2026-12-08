import type { UserStatsRecord } from '../persistence/records';
import { toAdminUserRow } from './adminRow';

const T = new Date('2026-12-07T10:00:00.000Z');
const record = (over: Partial<UserStatsRecord> & { kind?: 'registered' | 'guest'; email?: string | null } = {}): UserStatsRecord => ({
  user: { id: 'u1', kind: over.kind ?? 'registered', email: over.email === undefined ? 'ann@example.com' : over.email, passwordHash: 'secret-hash', displayName: 'Ann', emailVerifiedAt: null, createdAt: T, updatedAt: T, lastSeenAt: new Date(T.getTime() + 1000) },
  games: over.games ?? 0,
  wins: over.wins ?? 0,
  losses: over.losses ?? 0,
  eliminated: over.eliminated ?? 0,
});

const EXTRAS = { soloGames: 0, onlineGames: 0, currentStreak: 0, bestStreak: 0 };

describe('toAdminUserRow', () => {
  it('maps a registered user, with times as epoch milliseconds and no password hash', () => {
    const row = toAdminUserRow(record({ games: 4, wins: 3, losses: 1, eliminated: 2 }), { soloGames: 1, onlineGames: 3, currentStreak: 2, bestStreak: 3 });
    expect(row).toEqual({ id: 'u1', displayName: 'Ann', kind: 'registered', email: 'ann@example.com', createdAt: T.getTime(), lastSeenAt: T.getTime() + 1000, games: 4, wins: 3, losses: 1, eliminated: 2, noResult: 0, soloGames: 1, onlineGames: 3, currentStreak: 2, bestStreak: 3, winRate: 0.75 });
    expect(JSON.stringify(row)).not.toContain('secret-hash');
  });

  it('gives a guest a null email', () => {
    expect(toAdminUserRow(record({ kind: 'guest', email: null }), EXTRAS).email).toBeNull();
  });

  it('has no win rate when no game was decided, including a user with only undecided games', () => {
    expect(toAdminUserRow(record(), EXTRAS).winRate).toBeNull();
    expect(toAdminUserRow(record({ games: 2 }), EXTRAS).winRate).toBeNull();
  });

  it('derives No Result from the games that were neither won nor lost', () => {
    expect(toAdminUserRow(record({ games: 6, wins: 3, losses: 1 }), EXTRAS).noResult).toBe(2);
  });
});
