import { buildContentRegistry } from 'content';
import { checkInvariants } from './invariants';
import { playHulaoGateGame } from './hulaoGate';

const SEEDS = 30;

describe('Hulao Gate in the simulator', () => {
  it(`playHulaoGateGame finishes seeds 1 to ${SEEDS} with a side winning, no invariant broken, and both sides winning at least once`, () => {
    const registry = buildContentRegistry();
    const wins: Record<string, number> = {};
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { finalState, actionsSubmitted } = playHulaoGateGame(seed);
      expect(actionsSubmitted).toBeLessThan(20000);
      const side = finalState.result?.winningSide;
      expect(['lubu', 'ally']).toContain(side);
      expect(checkInvariants(finalState, registry)).toEqual([]);
      wins[side!] = (wins[side!] ?? 0) + 1;
    }
    expect(wins['lubu'] ?? 0).toBeGreaterThan(0);
    expect(wins['ally'] ?? 0).toBeGreaterThan(0);
  });

  it('seats Lü Bu where asked', () => {
    const { finalState } = playHulaoGateGame(1, 'rule-based', 'seat-2');
    expect(finalState.seats.find((s) => s.role === 'lubu')?.id).toBe('seat-2');
  });
});
