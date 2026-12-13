import { validateArrangement } from './arrangement';
import { GameState } from '../domain/types';

const state = (topOnly: boolean): GameState =>
  ({ pendingArrangement: { id: 'a1', seatId: 'seat-a', reason: { kind: 'ability', abilityId: 'x', seatId: 'seat-a' }, cardInstanceIds: ['c1', 'c2'], ...(topOnly ? { topOnly: true as const } : {}) } }) as unknown as GameState;
const act = (top: string[], bottom: string[]) => ({ kind: 'ArrangeCardsAction' as const, seatId: 'seat-a', arrangementId: 'a1', top, bottom });

describe('validateArrangement', () => {
  it('accepts every card placed once, on top or at the bottom', () => {
    expect(validateArrangement(state(false), act(['c2'], ['c1']))).toBeNull();
  });

  it('a top-only arrangement takes any order on top and nothing at the bottom', () => {
    expect(validateArrangement(state(true), act(['c2', 'c1'], []))).toBeNull();
    expect(validateArrangement(state(true), act(['c2'], ['c1']))).toMatch(/only go back on top/);
  });

  it('still needs each card exactly once', () => {
    expect(validateArrangement(state(true), act(['c1'], []))).toMatch(/Place all 2/);
  });
});
