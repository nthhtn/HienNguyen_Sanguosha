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

// One page of rows, counting pages from 1; an empty page past the end. The input is left alone.
export function paginate<T>(rows: readonly T[], page: number, size: number): T[] {
  return rows.slice((page - 1) * size, page * size);
}

// How many pages `total` rows make: at least 1, so an empty list is still page 1 of 1.
export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

// The page numbers to show: the first, the last and the current page with its neighbours. A gap of one page shows that page; a longer
// gap is null (an ellipsis).
export function pageWindow(page: number, count: number): (number | null)[] {
  const shown = [...new Set([1, count, page - 1, page, page + 1])].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  shown.forEach((n, i) => {
    const previous = i === 0 ? null : shown[i - 1];
    if (previous !== null && n - previous === 2) out.push(previous + 1);
    else if (previous !== null && n - previous > 2) out.push(null);
    out.push(n);
  });
  return out;
}
