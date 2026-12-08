import type { AdminUserRow } from 'protocol';
import type { UserStatsRecord } from '../persistence/records';

// What the list adds to the counts: how many games were solo and online, and the streaks.
export interface UserExtras {
  soloGames: number;
  onlineGames: number;
  currentStreak: number;
  bestStreak: number;
}

// A repository record to the wire shape: no password hash, times as epoch milliseconds.
export function toAdminUserRow({ user, games, wins, losses, eliminated }: UserStatsRecord, extras: UserExtras): AdminUserRow {
  const decided = wins + losses;
  return {
    id: user.id,
    displayName: user.displayName,
    kind: user.kind,
    email: user.email,
    createdAt: user.createdAt.getTime(),
    lastSeenAt: user.lastSeenAt.getTime(),
    games,
    wins,
    losses,
    eliminated,
    noResult: games - decided,
    ...extras,
    winRate: decided === 0 ? null : wins / decided,
  };
}
