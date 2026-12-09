import type { AdminUserRow } from 'protocol';
import { filterUsers, pageCount, pageWindow, paginate, sortByValue, sortRecords, sortUsers } from './table';

const row = (over: Partial<AdminUserRow>): AdminUserRow => ({ id: 'u', displayName: 'X', kind: 'registered', email: null, createdAt: 0, lastSeenAt: 0, games: 0, wins: 0, losses: 0, eliminated: 0, noResult: 0, soloGames: 0, onlineGames: 0, currentStreak: 0, bestStreak: 0, winRate: null, ...over });
const ann = row({ id: '1', displayName: 'ann', email: 'ann@example.com', games: 5, winRate: 0.6, lastSeenAt: 30 });
const bo = row({ id: '2', displayName: 'Bo', kind: 'guest', games: 9, winRate: null, lastSeenAt: 20 });
const cy = row({ id: '3', displayName: 'Cy', email: 'cy@example.com', games: 1, winRate: 0.2, lastSeenAt: 10 });
const ids = (rows: AdminUserRow[]) => rows.map((r) => r.id);

describe('filterUsers', () => {
  it('keeps every user for All, and one kind otherwise', () => {
    expect(ids(filterUsers([ann, bo, cy], 'all'))).toEqual(['1', '2', '3']);
    expect(ids(filterUsers([ann, bo, cy], 'registered'))).toEqual(['1', '3']);
    expect(ids(filterUsers([ann, bo, cy], 'guest'))).toEqual(['2']);
  });
});

describe('sortUsers', () => {
  it('sorts a number column both ways', () => {
    expect(ids(sortUsers([ann, bo, cy], 'games', 'asc'))).toEqual(['3', '1', '2']);
    expect(ids(sortUsers([ann, bo, cy], 'games', 'desc'))).toEqual(['2', '1', '3']);
  });

  it('sorts names without regard to case', () => {
    expect(ids(sortUsers([cy, bo, ann], 'displayName', 'asc'))).toEqual(['1', '2', '3']);
    expect(ids(sortUsers([ann, bo, cy], 'displayName', 'desc'))).toEqual(['3', '2', '1']);
  });

  it('puts missing values last in both directions', () => {
    expect(ids(sortUsers([ann, bo, cy], 'winRate', 'asc'))).toEqual(['3', '1', '2']);
    expect(ids(sortUsers([ann, bo, cy], 'winRate', 'desc'))).toEqual(['1', '3', '2']);
    expect(ids(sortUsers([ann, bo, cy], 'email', 'asc'))).toEqual(['1', '3', '2']);
    expect(ids(sortUsers([ann, bo, cy], 'email', 'desc'))).toEqual(['3', '1', '2']);
  });

  it('keeps the order of equal rows, and leaves its input alone', () => {
    const twin = row({ id: '4', games: 5 });
    const input = [twin, ann];
    expect(ids(sortUsers(input, 'games', 'asc'))).toEqual(['4', '1']);
    expect(ids(sortUsers(input, 'games', 'desc'))).toEqual(['4', '1']);
    expect(ids(input)).toEqual(['4', '1']);
  });

  it('sorts by kind', () => {
    expect(ids(sortUsers([bo, ann], 'kind', 'asc'))).toEqual(['2', '1']);
  });

  it.each(['losses', 'noResult', 'soloGames', 'onlineGames', 'currentStreak', 'bestStreak'] as const)('sorts by %s both ways', (key) => {
    const low = row({ id: 'low', [key]: 1 });
    const high = row({ id: 'high', [key]: 7 });
    expect(ids(sortUsers([high, low], key, 'asc'))).toEqual(['low', 'high']);
    expect(ids(sortUsers([low, high], key, 'desc'))).toEqual(['high', 'low']);
  });
});

describe('sortRecords', () => {
  const a = { id: 'a', games: 5, wins: 1, losses: 4, winRate: 0.2 };
  const b = { id: 'b', games: 2, wins: 2, losses: 0, winRate: 1 };
  const c = { id: 'c', games: 9, wins: 0, losses: 9, winRate: null };
  const order = (rows: { id: string }[]) => rows.map((r) => r.id);

  it.each([
    ['games', ['b', 'a', 'c'], ['c', 'a', 'b']],
    ['wins', ['c', 'a', 'b'], ['b', 'a', 'c']],
    ['losses', ['b', 'a', 'c'], ['c', 'a', 'b']],
  ] as const)('sorts by %s both ways', (key, asc, desc) => {
    expect(order(sortRecords([a, b, c], key, 'asc'))).toEqual(asc);
    expect(order(sortRecords([a, b, c], key, 'desc'))).toEqual(desc);
  });

  it('puts a missing win rate last both ways, and leaves its input alone', () => {
    const input = [c, a, b];
    expect(order(sortRecords(input, 'winRate', 'asc'))).toEqual(['a', 'b', 'c']);
    expect(order(sortRecords(input, 'winRate', 'desc'))).toEqual(['b', 'a', 'c']);
    expect(order(input)).toEqual(['c', 'a', 'b']);
  });
});

describe('sortByValue', () => {
  const items = [{ id: 'a', n: 5, s: 'b' }, { id: 'b', n: null, s: 'A' }, { id: 'c', n: 2, s: 'c' }];
  const order = (rows: { id: string }[]) => rows.map((r) => r.id);

  it('sorts numbers both ways, with a missing value last either way', () => {
    expect(order(sortByValue(items, (r) => r.n, 'asc'))).toEqual(['c', 'a', 'b']);
    expect(order(sortByValue(items, (r) => r.n, 'desc'))).toEqual(['a', 'c', 'b']);
  });

  it('sorts text without regard to case, and leaves its input alone', () => {
    expect(order(sortByValue(items, (r) => r.s, 'asc'))).toEqual(['b', 'a', 'c']);
    expect(order(sortByValue(items, (r) => r.s, 'desc'))).toEqual(['c', 'a', 'b']);
    expect(order(items)).toEqual(['a', 'b', 'c']);
  });

  it('keeps the order of equal rows', () => {
    const same = [{ id: 'x', n: 1 }, { id: 'y', n: 1 }];
    expect(order(sortByValue(same, (r) => r.n, 'asc'))).toEqual(['x', 'y']);
    expect(order(sortByValue(same, (r) => r.n, 'desc'))).toEqual(['x', 'y']);
  });
});

describe('paginate', () => {
  const rows = Array.from({ length: 45 }, (_, i) => i + 1);

  it('cuts a page, counting from 1', () => {
    expect(paginate(rows, 1, 20)).toEqual(rows.slice(0, 20));
    expect(paginate(rows, 2, 20)).toEqual(rows.slice(20, 40));
    expect(paginate(rows, 3, 20)).toEqual([41, 42, 43, 44, 45]);
  });

  it('gives an empty page past the end, and leaves its input alone', () => {
    expect(paginate(rows, 4, 20)).toEqual([]);
    expect(rows).toHaveLength(45);
  });
});

describe('pageCount', () => {
  it('rounds up, and is at least 1 even with no rows', () => {
    expect(pageCount(45, 20)).toBe(3);
    expect(pageCount(40, 20)).toBe(2);
    expect(pageCount(1, 20)).toBe(1);
    expect(pageCount(0, 20)).toBe(1);
  });
});

describe('pageWindow', () => {
  it('lists every page when there are few', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps the first, the last and the neighbours of the current page, with null for a gap', () => {
    expect(pageWindow(1, 10)).toEqual([1, 2, null, 10]);
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageWindow(10, 10)).toEqual([1, null, 9, 10]);
    expect(pageWindow(3, 10)).toEqual([1, 2, 3, 4, null, 10]);
    expect(pageWindow(8, 10)).toEqual([1, null, 7, 8, 9, 10]);
  });
});
