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

  it('seats Lü Bu where asked', () => {
    const { finalState } = playHulaoGateGame(1, 'rule-based', 'seat-2');
    expect(finalState.seats.find((s) => s.role === 'lubu')?.id).toBe('seat-2');
  });
});
