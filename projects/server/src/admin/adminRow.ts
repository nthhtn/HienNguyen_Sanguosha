import type { AdminUserRow } from 'protocol';
import type { UserStatsRecord } from '../persistence/records';

// A repository record to the wire shape: no password hash, times as epoch milliseconds.
export function toAdminUserRow({ user, games, wins, losses, eliminated }: UserStatsRecord): AdminUserRow {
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
    winRate: decided === 0 ? null : wins / decided,
  };
}
