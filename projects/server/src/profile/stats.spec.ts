import { ProfileGameRow } from '../persistence/records';
import { computeAdminProfile, computeBreakdowns, computeGeneralTotals, computeModeTotals, computeProfile, seatOutcome } from './stats';

const T0 = Date.UTC(2026, 10, 1);
let counter = 0;
// A row finished `n` minutes after T0; later n is newer.
const row = (n: number, overrides: Partial<ProfileGameRow> = {}): ProfileGameRow => ({
  gameId: `game-${n}-${(counter += 1)}`,
  seatId: 'seat-1',
  userId: 'user-1',
  mainGeneralId: 'cao-cao',
  deputyGeneralId: 'zhang-liao',
  kingdom: 'Wei',
  allegiance: 'kingdom',
  eliminated: false,
  won: true,
  finishedAt: new Date(T0 + n * 60_000),
  visibility: 'open',
  deck: null,
  ...overrides,
});
const profile = (rows: ProfileGameRow[], mode: 'all' | 'solo' | 'online' = 'all') => computeProfile({ displayName: 'Ann', memberSince: new Date(T0), rows, mode });

describe('computeProfile', () => {
  it('gives a null win rate and empty lists for an empty history', () => {
    expect(profile([])).toEqual({
      displayName: 'Ann',
      memberSince: T0,
      mode: 'all',
      totals: { games: 0, wins: 0, losses: 0, noOutcome: 0, winRate: null },
      byForce: [],
      topGenerals: [],
      form: [],
      streak: { current: 0, best: 0 },
    });
  });

  it('counts a game with no outcome in games and noOutcome but not in the win rate', () => {
    const { totals } = profile([row(1, { won: true }), row(2, { won: false }), row(3, { won: null })]);
    expect(totals).toEqual({ games: 3, wins: 1, losses: 1, noOutcome: 1, winRate: 0.5 });
  });

  it('computes the win rate as wins over wins plus losses', () => {
    expect(profile([row(1), row(2), row(3, { won: false })]).totals.winRate).toBeCloseTo(2 / 3);
  });

  it('counts an ambitionist seat only under ambitionist', () => {
    const { byForce } = profile([row(1, { kingdom: 'Qun', allegiance: 'ambitionist' }), row(2, { kingdom: 'Qun', allegiance: 'kingdom' })]);
    expect(byForce.map((f) => [f.force, f.games])).toEqual([
      ['Qun', 1],
      ['ambitionist', 1],
    ]);
  });

  it('leaves a hidden-Kingdom seat with no allegiance out of byForce but keeps it in totals', () => {
    const p = profile([row(1, { kingdom: 'hidden', allegiance: null, mainGeneralId: null, deputyGeneralId: null })]);
    expect(p.byForce).toEqual([]);
    expect(p.totals.games).toBe(1);
  });

  it('skips unrevealed Generals in topGenerals and counts the rest', () => {
    const p = profile([row(1, { mainGeneralId: null, deputyGeneralId: 'zhang-liao' })]);
    expect(p.topGenerals.map((g) => g.generalId)).toEqual(['zhang-liao']);
  });

  it('counts a General once per slot played, and its wins follow the seat', () => {
    const p = profile([row(1, { mainGeneralId: 'cao-cao', deputyGeneralId: 'zhang-liao', won: true }), row(2, { mainGeneralId: 'zhang-liao', deputyGeneralId: 'xu-chu', won: false }), row(3, { mainGeneralId: 'xu-chu', deputyGeneralId: null, won: null })]);
    const byId = Object.fromEntries(p.topGenerals.map((g) => [g.generalId, g]));
    expect(byId['zhang-liao']).toEqual({ generalId: 'zhang-liao', games: 2, wins: 1, losses: 1, winRate: 0.5 });
    expect(byId['xu-chu']).toEqual({ generalId: 'xu-chu', games: 2, wins: 0, losses: 1, winRate: 0 });
    expect(byId['cao-cao']).toMatchObject({ games: 1, wins: 1 });
  });

  it('caps topGenerals at 10 and orders by games, then wins, then id', () => {
    const rows = [
      ...Array.from({ length: 12 }, (_, i) => row(i + 1, { mainGeneralId: `g-${String(i).padStart(2, '0')}`, deputyGeneralId: null })),
      row(20, { mainGeneralId: 'g-11', deputyGeneralId: null }),
      row(21, { mainGeneralId: 'g-05', deputyGeneralId: null, won: false }),
    ];
    const ids = profile(rows).topGenerals.map((g) => g.generalId);
    expect(ids).toHaveLength(10);
    expect(ids.slice(0, 3)).toEqual(['g-11', 'g-05', 'g-00']);
  });

  it('lists the newest 10 games as win, loss or none', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(i + 1, { won: i === 11 ? false : i === 10 ? null : true }));
    const { form } = profile(rows);
    expect(form).toHaveLength(10);
    expect(form.slice(0, 3).map((f) => f.result)).toEqual(['loss', 'none', 'win']);
    expect(form[0]).toMatchObject({ gameId: rows[11].gameId, finishedAt: rows[11].finishedAt.getTime() });
  });

  it('ends the current streak at a loss or a game with no outcome, and keeps the best run', () => {
    expect(profile([row(1), row(2), row(3), row(4, { won: false }), row(5), row(6)]).streak).toEqual({ current: 2, best: 3 });
    expect(profile([row(1), row(2), row(3, { won: null }), row(4)]).streak).toEqual({ current: 1, best: 2 });
    expect(profile([row(1), row(2, { won: false })]).streak).toEqual({ current: 0, best: 1 });
  });

  it('filters by room visibility in solo and online modes', () => {
    const rows = [row(1, { visibility: 'solo' }), row(2, { visibility: 'open' }), row(3, { visibility: 'open' })];
    expect(profile(rows, 'solo').totals.games).toBe(1);
    expect(profile(rows, 'online').totals.games).toBe(2);
    expect(profile(rows, 'all').totals.games).toBe(3);
    expect(profile(rows, 'solo').mode).toBe('solo');
  });
});

describe('seatOutcome', () => {
  const result = { endedAt: 1, winningSeatIds: ['a'], losingSeatIds: ['b'] };
  it('is true for a winning seat, false for a losing seat and null otherwise', () => {
    expect(seatOutcome(result, 'a')).toBe(true);
    expect(seatOutcome(result, 'b')).toBe(false);
    expect(seatOutcome(result, 'c')).toBeNull();
    expect(seatOutcome(null, 'a')).toBeNull();
  });
});

describe('computeBreakdowns', () => {
  it('counts each deck, most games first then deck order, and a row with no deck is the default deck', () => {
    const rows = [
      row(1, { deck: null, won: true }),
      row(2, { deck: 'kingdomWars', won: false }),
      row(3, { deck: 'identity', won: true }),
      row(4, { deck: 'identity', won: null }),
      row(5, { deck: 'identity', won: true }),
    ];
    const { byMode } = computeBreakdowns(rows, 'all');
    expect(byMode).toEqual([
      { deck: 'identity', games: 3, wins: 2, losses: 0, winRate: 1 },
      { deck: 'kingdomWars', games: 2, wins: 1, losses: 1, winRate: 0.5 },
    ]);
    expect(JSON.stringify(byMode)).not.toContain('undefined');
  });

  it('lists decks with equal games in deck order', () => {
    const { byMode } = computeBreakdowns([row(1, { deck: 'kingdomWars' }), row(2, { deck: 'identity' })], 'all');
    expect(byMode.map((m) => m.deck)).toEqual(['identity', 'kingdomWars']);
  });

  it('follows the mode filter', () => {
    const rows = [row(1, { visibility: 'solo', deck: 'identity', mainGeneralId: 'cao-cao', deputyGeneralId: null }), row(2, { visibility: 'open', deck: 'kingdomWars', mainGeneralId: 'liu-bei', deputyGeneralId: null })];
    const solo = computeBreakdowns(rows, 'solo');
    expect(solo.byMode.map((m) => m.deck)).toEqual(['identity']);
    expect(solo.allGenerals.map((g) => g.generalId)).toEqual(['cao-cao']);
    const online = computeBreakdowns(rows, 'online');
    expect(online.byMode.map((m) => m.deck)).toEqual(['kingdomWars']);
    expect(online.allGenerals.map((g) => g.generalId)).toEqual(['liu-bei']);
  });

  it('lists every General, main and deputy, with no cap, by games then wins then id', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `general-${String(i).padStart(2, '0')}`);
    const rows = ids.map((id, i) => row(i + 1, { mainGeneralId: id, deputyGeneralId: null, won: true }));
    rows.push(row(20, { mainGeneralId: 'general-05', deputyGeneralId: 'general-11', won: false }));
    const { allGenerals } = computeBreakdowns(rows, 'all');
    expect(allGenerals).toHaveLength(12);
    expect(allGenerals.slice(0, 2).map((g) => [g.generalId, g.games, g.wins, g.losses])).toEqual([
      ['general-05', 2, 1, 1],
      ['general-11', 2, 1, 1],
    ]);
    expect(allGenerals[2].generalId).toBe('general-00');
  });

  it('skips a General that was never shown', () => {
    const { allGenerals } = computeBreakdowns([row(1, { mainGeneralId: null, deputyGeneralId: null })], 'all');
    expect(allGenerals).toEqual([]);
  });

  it('computeAdminProfile is computeProfile plus byMode and allGenerals', () => {
    const rows = [row(1), row(2, { deck: 'identity', won: false })];
    const input = { displayName: 'Ann', memberSince: new Date(T0), rows, mode: 'all' as const };
    expect(computeAdminProfile(input)).toEqual({ ...computeProfile(input), ...computeBreakdowns(rows, 'all') });
  });
});

describe('computeGeneralTotals', () => {
  it('counts players as distinct users and games as seat results, main and deputy alike', () => {
    const rows = [
      row(1, { userId: 'a', mainGeneralId: 'cao-cao', deputyGeneralId: 'zhang-liao', won: true }),
      row(2, { userId: 'b', mainGeneralId: 'cao-cao', deputyGeneralId: null, won: false }),
      row(3, { userId: 'a', mainGeneralId: 'cao-cao', deputyGeneralId: null, won: null }),
    ];
    expect(computeGeneralTotals(rows, 'all')).toEqual([
      { generalId: 'cao-cao', players: 2, games: 3, wins: 1, losses: 1, winRate: 0.5 },
      { generalId: 'zhang-liao', players: 1, games: 1, wins: 1, losses: 0, winRate: 1 },
    ]);
  });

  it('skips a General that was never shown', () => {
    expect(computeGeneralTotals([row(1, { mainGeneralId: null, deputyGeneralId: null })], 'all')).toEqual([]);
  });

  it('follows the mode filter, and a General played only online is gone from solo (Review Focus 2)', () => {
    const rows = [row(1, { visibility: 'solo', mainGeneralId: 'cao-cao', deputyGeneralId: null }), row(2, { visibility: 'open', mainGeneralId: 'liu-bei', deputyGeneralId: null })];
    expect(computeGeneralTotals(rows, 'solo').map((g) => g.generalId)).toEqual(['cao-cao']);
    expect(computeGeneralTotals(rows, 'online').map((g) => g.generalId)).toEqual(['liu-bei']);
    expect(computeGeneralTotals(rows, 'all').map((g) => g.generalId).sort()).toEqual(['cao-cao', 'liu-bei']);
  });

  it('keeps kingdomWars:x and x as separate rows (Review Focus 4)', () => {
    const rows = [row(1, { mainGeneralId: 'kingdomWars:liu-bei', deputyGeneralId: null }), row(2, { mainGeneralId: 'liu-bei', deputyGeneralId: null })];
    expect(computeGeneralTotals(rows, 'all').map((g) => g.generalId)).toEqual(['kingdomWars:liu-bei', 'liu-bei']);
  });

  it('counts Lord Liu Bei as a General of his own, apart from Liu Bei', () => {
    const rows = [row(1, { mainGeneralId: 'kingdomWars:lord-liu-bei', deputyGeneralId: null }), row(2, { mainGeneralId: 'kingdomWars:liu-bei', deputyGeneralId: null })];
    expect(computeGeneralTotals(rows, 'all').map((g) => g.generalId).sort()).toEqual(['kingdomWars:liu-bei', 'kingdomWars:lord-liu-bei']);
  });

  it('sorts by games, then wins, then id', () => {
    const rows = [
      row(1, { mainGeneralId: 'b', deputyGeneralId: null, won: true }),
      row(2, { mainGeneralId: 'a', deputyGeneralId: null, won: false }),
      row(3, { mainGeneralId: 'c', deputyGeneralId: null, won: true }),
      row(4, { mainGeneralId: 'c', deputyGeneralId: null, won: false }),
    ];
    expect(computeGeneralTotals(rows, 'all').map((g) => g.generalId)).toEqual(['c', 'b', 'a']);
  });
});

describe('computeModeTotals', () => {
  it('counts one game with two human seats as 1 game and 2 players, with both results in wins and losses (Review Focus 3)', () => {
    const rows = [
      row(1, { gameId: 'g1', userId: 'a', seatId: 'seat-0', deck: 'identity', won: true }),
      row(1, { gameId: 'g1', userId: 'b', seatId: 'seat-1', deck: 'identity', won: false }),
      row(2, { gameId: 'g2', userId: 'a', seatId: 'seat-1', deck: 'identity', won: true }),
    ];
    expect(computeModeTotals(rows, 'all')).toEqual([{ deck: 'identity', games: 2, players: 2, wins: 2, losses: 1, winRate: 2 / 3 }]);
  });

  it('reads a row with no deck as the default deck, and orders equal games by deck order', () => {
    const rows = [row(1, { gameId: 'g1', deck: null }), row(2, { gameId: 'g2', deck: 'identity' })];
    expect(computeModeTotals(rows, 'all').map((m) => m.deck)).toEqual(['identity', 'kingdomWars']);
  });

  it('has no win rate when no result was decided, and follows the mode filter', () => {
    const rows = [row(1, { gameId: 'g1', visibility: 'solo', deck: 'identity', won: null }), row(2, { gameId: 'g2', visibility: 'open', deck: 'kingdomWars', won: true })];
    expect(computeModeTotals(rows, 'solo')).toEqual([{ deck: 'identity', games: 1, players: 1, wins: 0, losses: 0, winRate: null }]);
    expect(computeModeTotals(rows, 'online').map((m) => m.deck)).toEqual(['kingdomWars']);
  });
});
