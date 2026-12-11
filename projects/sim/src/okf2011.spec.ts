import { createGame } from 'engine';
import { buildContentRegistry, identityMode, identityPool } from 'content';
import { runGame } from './runGame';
import { checkInvariants, checkRestingState } from './invariants';
import { firedSkills } from './forcedPairing';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };
const rules = { addOnPackIds: ['okf'], deck: 'identity', judgmentNotice: true, logPasses: true };
const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);

describe('simulated Identity games with the OKF 2011 Generals', () => {
  it('the pool grows by the OKF Generals only when the pack is on', () => {
    expect(identityPool(registry)).toHaveLength(57);
    expect(identityPool(registry, ['okf'])).toHaveLength(58);
    expect(identityPool(registry, ['okf'])).toContain('cao-zhi');
  });

  it('8 seats, rule-based bots: games finish with no invariant broken, and Cao Zhi, once chosen, fires Fallen Bloom', () => {
    const failures: string[] = [];
    let sawCaoZhi = false;
    let bloom = false;
    for (let seed = 1; seed <= 120 && !(sawCaoZhi && bloom); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const resting = new Set<string>();
      const { finalState } = runGame(initial, ctx, seed * 11 + 3, 30000, 'rule-based', (s) => checkRestingState(s).forEach((v) => resting.add(v)));
      const label = `seed ${seed}`;
      if (resting.size > 0) failures.push(`${label}: ${[...resting].join('; ')}`);
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`${label}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`${label}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'cao-zhi') continue;
        sawCaoZhi = true;
        if (firedSkills(finalState, seat.id).has('fallen-bloom')) bloom = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawCaoZhi).toBe(true);
    expect(bloom).toBe(true);
  }, 600000);

  it('without the pack no game ever deals Cao Zhi', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const state = createGame(identityMode, registry, seatIds(8), seed);
      expect(Object.values(state.generalSelection!.candidates).flat()).not.toContain('cao-zhi');
    }
  });
});
