import { buildContentRegistry } from 'content';
import { checkInvariants } from './invariants';
import { playLandlordGame } from './landlord';

describe('Landlord in the simulator', () => {
  it('playLandlordGame finishes seeds 1 to 20 with a side winning and no invariant broken', () => {
    const registry = buildContentRegistry();
    for (let seed = 1; seed <= 20; seed++) {
      const { finalState, actionsSubmitted } = playLandlordGame(seed);
      expect(actionsSubmitted).toBeLessThan(20000);
      expect(['landlord', 'peasant']).toContain(finalState.result?.winningSide);
      expect(checkInvariants(finalState, registry)).toEqual([]);
    }
  });

  it('seats the Landlord where asked', () => {
    const { finalState } = playLandlordGame(1, 'rule-based', 'seat-2');
    expect(finalState.seats.find((s) => s.role === 'landlord')?.id).toBe('seat-2');
  });
});
