import { policyById, registerPolicy } from 'bots';
import { formatIdentityVersus, runIdentityVersus } from './identityVersus';

const V7 = 'rule-based-v7';

describe('runIdentityVersus', () => {
  it('the same bot on both sides differs by nothing', () => {
    const { rows } = runIdentityVersus({ games: 3, seats: [5, 5], challenger: V7, baseline: V7, firstSeed: 1 });
    expect(rows).toHaveLength(6); // three sides, each with a row for 5 seats and a pooled one
    for (const row of rows) {
      expect(row.difference.mean).toBe(0);
      expect(row.challengerWins).toBe(row.baselineWins);
      expect(row.lordAim.challenger).toEqual(row.lordAim.baseline);
      expect(row.unfinished).toBe(0);
    }
  });

  it('only the challenger side plays the challenger', () => {
    const roles: Record<string, Set<string>> = { spyNew: new Set(), spyOld: new Set() };
    for (const id of ['spyNew', 'spyOld'] as const) {
      registerPolicy({
        id,
        decide: (view, seatId, legal, registry, memory) => {
          roles[id].add(view.seats.find((s) => s.id === seatId)!.role!);
          return policyById(V7).decide(view, seatId, legal, registry, memory);
        },
      });
    }
    runIdentityVersus({ games: 1, seats: [5, 5], challenger: 'spyNew', baseline: V7, firstSeed: 1, sides: ['lord'] });
    expect([...roles['spyNew']].sort()).toEqual(['lord', 'loyalist']);
    runIdentityVersus({ games: 1, seats: [5, 5], challenger: V7, baseline: 'spyOld', firstSeed: 1, sides: ['rebel'] });
    expect([...roles['spyOld']].sort()).toEqual(['lord', 'loyalist', 'rebel', 'traitor']); // the all-baseline game
  });

  it('ally reads leave out the Lord and certain seats', () => {
    // At 4 seats the Lord has no Loyalist to find; the Traitor's one ally is the Lord.
    const { rows } = runIdentityVersus({ games: 2, seats: [4, 4], challenger: 'rule-based', baseline: V7, firstSeed: 1, sides: ['lord', 'traitor'] });
    for (const row of rows) expect(row.allyReads).toEqual({ right: 0, total: 0 });
  });

  it('a Rebel reads allies, and never more right ones than reads', () => {
    const { rows } = runIdentityVersus({ games: 3, seats: [6, 6], challenger: 'rule-based', baseline: V7, firstSeed: 1, sides: ['rebel'] });
    expect(rows[0].allyReads.total).toBeGreaterThan(0);
    expect(rows[0].allyReads.right).toBeLessThanOrEqual(rows[0].allyReads.total);
  });

  it('the pooled row sums the seat rows', () => {
    const { rows } = runIdentityVersus({ games: 2, seats: [5, 6], challenger: 'rule-based', baseline: V7, firstSeed: 1, sides: ['lord'] });
    const [five, six, pooled] = rows;
    expect([five.seats, six.seats, pooled.seats]).toEqual([5, 6, 'pooled']);
    expect(pooled.games).toBe(4);
    expect(pooled.challengerWins).toBe(five.challengerWins + six.challengerWins);
    expect(pooled.baselineWins).toBe(five.baselineWins + six.baselineWins);
    expect(pooled.allyReads.total).toBe(five.allyReads.total + six.allyReads.total);
    expect(pooled.lordAim.baseline.plays).toBe(five.lordAim.baseline.plays + six.lordAim.baseline.plays);
    expect(pooled.difference.mean).toBeCloseTo((five.difference.mean + six.difference.mean) / 2);
  });

  it('formatIdentityVersus prints a title, a header, a rule and one line per row', () => {
    const report = runIdentityVersus({ games: 1, seats: [5, 5], challenger: V7, baseline: V7, firstSeed: 3, sides: ['traitor'] });
    const lines = formatIdentityVersus(report).split('\n');
    expect(lines).toHaveLength(3 + report.rows.length);
    expect(lines[0]).toBe('rule-based-v7 on one side against rule-based-v7: Identity, 1 games per seat count, seeds 3 to 3');
  });
});
