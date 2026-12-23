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

  // The OKF add-on ticked: each seed below is the first (seeds 1-350) where an Ally plays the OKF 2013 General named, so the
  // 10 games seat all 11 of them (seed 28 seats two).
  const OKF_2013_SEEDS: Record<string, number> = {
    'guo-huai': 6, 'li-ru': 28, 'pan-zhang-and-ma-zhong': 28, 'yu-fan': 32, 'man-chong': 39, 'liu-feng': 60,
    'guan-ping': 64, 'empress-fu': 83, 'zhu-ran': 93, 'cao-chong': 127, 'jian-yong': 350,
  };
  it('finishes games with the OKF add-on ticked, seating every OKF 2013 General, with no invariant broken', () => {
    const registry = buildContentRegistry();
    for (const seed of new Set(Object.values(OKF_2013_SEEDS))) {
      const { finalState, actionsSubmitted } = playHulaoGateGame(seed, 'rule-based', undefined, ['okf']);
      expect(actionsSubmitted).toBeLessThan(20000);
      expect(['lubu', 'ally']).toContain(finalState.result?.winningSide);
      expect(checkInvariants(finalState, registry)).toEqual([]);
      const seated = finalState.seats.map((s) => s.generals?.main.generalDefinitionId);
      for (const [id, at] of Object.entries(OKF_2013_SEEDS)) if (at === seed) expect(seated).toContain(id);
    }
  });

  it('seats Lü Bu where asked', () => {
    const { finalState } = playHulaoGateGame(1, 'rule-based', 'seat-2');
    expect(finalState.seats.find((s) => s.role === 'lubu')?.id).toBe('seat-2');
  });
});
