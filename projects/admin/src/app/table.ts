import type { AdminUserRow, WinLoss } from 'protocol';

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

export type RecordSortKey = 'games' | 'wins' | 'losses' | 'winRate';

// Sorts a table of records (a General's, a mode's): stable, a missing win rate last either way, the input left alone.
export function sortRecords<T extends WinLoss>(rows: readonly T[], key: RecordSortKey, direction: SortDirection): T[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = a[key];
    const right = b[key];
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
    return (left - right) * sign;
  });
}

// Sorts rows by a value they give: stable, the input left alone, a missing value (null) last either way, text without regard to case.
export function sortByValue<T>(rows: readonly T[], value: (row: T) => string | number | null, direction: SortDirection): T[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1;
    const order = typeof left === 'string' ? left.localeCompare(right as string, undefined, { sensitivity: 'base' }) : left - (right as number);
    return order * sign;
  });
}
