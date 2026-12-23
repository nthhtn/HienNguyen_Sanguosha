import { buildContentRegistry } from 'content';
import { checkInvariants } from './invariants';
import { playHulaoGateGame } from './hulaoGate';

const SEEDS = 30;

describe('Hulao Gate in the simulator', () => {
  // Correct play, not balance: each seed must end with a side winning, under the action cap, with no invariant
  // broken. Win counts at the time of writing, seeds 1-30: Allies 29, Lü Bu 1 (seed 24); seeds 1-60: Allies 59,
  // Lü Bu 1. Balance is a follow-up, not asserted (a Lü Bu win is proven in the mode spec, content's hulaoGate.spec.ts).
  it(`playHulaoGateGame finishes seeds 1 to ${SEEDS} with a side winning and no invariant broken`, () => {
    const registry = buildContentRegistry();
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { finalState, actionsSubmitted } = playHulaoGateGame(seed);
      expect(actionsSubmitted).toBeLessThan(20000);
      expect(['lubu', 'ally']).toContain(finalState.result?.winningSide);
      expect(checkInvariants(finalState, registry)).toEqual([]);
    }
  });

  // The OKF add-on ticked: each seed below is the first (seeds 1-480) where an Ally plays the OKF General named, so these
  // games seat all of the 2013 and 2014 ones. Adding Generals to the pool moves them.
  const OKF_SEEDS: Record<string, number> = {
    'pan-zhang-and-ma-zhong': 8, 'yu-fan': 25, 'liu-feng': 39, 'guan-ping': 49, 'guo-huai': 85, 'li-ru': 111, 'zhu-ran': 116,
    'man-chong': 179, 'empress-fu': 324, 'jian-yong': 364, 'cao-chong': 480,
    'zhou-cang': 7, 'zhu-huan': 16, 'lady-cai': 25, 'han-hao-shi-huan': 32, 'wu-yi': 32, 'cao-zhen': 37, 'sun-luban': 55,
    'chen-qun': 140, 'zhang-song': 152, 'gu-yong': 171, 'ju-shou': 256,
  };
  it('finishes games with the OKF add-on ticked, seating every OKF 2013 and 2014 General, with no invariant broken', () => {
    const registry = buildContentRegistry();
    for (const seed of new Set(Object.values(OKF_SEEDS))) {
      const { finalState, actionsSubmitted } = playHulaoGateGame(seed, 'rule-based', undefined, ['okf']);
      expect(actionsSubmitted).toBeLessThan(20000);
      expect(['lubu', 'ally']).toContain(finalState.result?.winningSide);
      expect(checkInvariants(finalState, registry)).toEqual([]);
      const seated = finalState.seats.map((s) => s.generals?.main.generalDefinitionId);
      for (const [id, at] of Object.entries(OKF_SEEDS)) if (at === seed) expect(seated).toContain(id);
    }
  });

  it('seats Lü Bu where asked', () => {
    const { finalState } = playHulaoGateGame(1, 'rule-based', 'seat-2');
    expect(finalState.seats.find((s) => s.role === 'lubu')?.id).toBe('seat-2');
  });
});
