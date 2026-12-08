import type { AdminUserRow } from 'protocol';

export type KindFilter = 'all' | 'registered' | 'guest';
export type SortKey = 'displayName' | 'kind' | 'email' | 'createdAt' | 'lastSeenAt' | 'games' | 'wins' | 'losses' | 'noResult' | 'winRate' | 'eliminated' | 'soloGames' | 'onlineGames' | 'currentStreak' | 'bestStreak';
export type SortDirection = 'asc' | 'desc';

export function filterUsers(rows: readonly AdminUserRow[], kind: KindFilter): AdminUserRow[] {
  return kind === 'all' ? [...rows] : rows.filter((row) => row.kind === kind);
}

// A stable sort that leaves its input alone. A missing value (a guest's email, an undecided win rate) goes last either way.
export function sortUsers(rows: readonly AdminUserRow[], key: SortKey, direction: SortDirection): AdminUserRow[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = a[key];
    const right = b[key];
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
    const order = typeof left === 'string' ? left.localeCompare(right as string, undefined, { sensitivity: 'base' }) : (left as number) - (right as number);
    return order * sign;
  });
}
