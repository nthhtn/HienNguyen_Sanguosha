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

  // The OKF add-on ticked: each seed below is the first (seeds 1-600) where an Ally plays the OKF General named, so these
  // games seat all of the 2013, 2014 and 2015 ones. Adding Generals to the pool moves them.
  const OKF_SEEDS: Record<string, number> = {
    'han-hao-shi-huan': 1, 'pan-zhang-and-ma-zhong': 7, 'yu-fan': 166, 'liu-feng': 49, 'guan-ping': 100, 'guo-huai': 40, 'li-ru': 286, 'zhu-ran': 24,
    'man-chong': 30, 'empress-fu': 183, 'jian-yong': 301, 'cao-chong': 184,
    'zhou-cang': 4, 'zhu-huan': 6, 'lady-cai': 51, 'wu-yi': 49, 'cao-zhen': 23, 'sun-luban': 51,
    'chen-qun': 135, 'zhang-song': 104, 'gu-yong': 453, 'ju-shou': 563,
    'zhu-zhi': 1, 'zhang-yi': 182, 'lady-xiahou': 70, 'gongsun-yuan': 131, 'liu-chen': 22, 'cao-rui': 443,
    'sun-xiu': 178, 'quan-cong': 13, 'cao-xiu': 65, 'zhong-yao': 16, 'guo-tu-and-pang-ji': 164,
  };
  it('finishes games with the OKF add-on ticked, seating every OKF 2013, 2014 and 2015 General, with no invariant broken', () => {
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
