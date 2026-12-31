import { arrangementAsGiven, validateArrangement } from './arrangement';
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

describe('an arrangement that takes cards', () => {
  const arrangement = { id: 'a1', seatId: 'seat-a', reason: { kind: 'dying' as const, seatId: 'seat-a' }, cardInstanceIds: ['c1', 'c2', 'c3', 'c4'], take: 2 };
  const taking = { pendingArrangement: arrangement } as unknown as GameState;
  const take = (taken: string[] | undefined, bottom: string[], top: string[] = []) => ({ ...act(top, bottom), ...(taken ? { taken } : {}) });

  it('takes that many cards and puts the rest at the bottom, in any order', () => {
    expect(validateArrangement(taking, take(['c4', 'c1'], ['c3', 'c2']))).toBeNull();
  });

  it('takes no more and no fewer, and leaves nothing on top', () => {
    expect(validateArrangement(taking, take(['c1'], ['c2', 'c3', 'c4']))).toMatch(/Take 2/);
    expect(validateArrangement(taking, take(['c1', 'c2', 'c3'], ['c4']))).toMatch(/Take 2/);
    expect(validateArrangement(taking, take(undefined, ['c1', 'c2', 'c3', 'c4']))).toMatch(/Take 2/);
    expect(validateArrangement(taking, take(['c1', 'c2'], ['c3'], ['c4']))).toMatch(/on top/);
  });

  it('still places each card exactly once, and no other', () => {
    expect(validateArrangement(taking, take(['c1', 'c1'], ['c2', 'c3']))).toMatch(/twice/);
    expect(validateArrangement(taking, take(['c1', 'c2'], ['c2', 'c3', 'c4']))).toMatch(/twice/);
    expect(validateArrangement(taking, take(['c1', 'x'], ['c3', 'c4']))).toMatch(/not one of the cards/);
    expect(validateArrangement(taking, take(['c1', 'c2'], ['c3']))).toMatch(/Place all 4/);
  });

  it('a plain arrangement takes none', () => {
    expect(validateArrangement(state(false), take(['c1'], ['c2']))).toMatch(/can’t be taken/);
    expect(validateArrangement(state(false), take([], ['c1', 'c2']))).toMatch(/can’t be taken/);
  });

  it('as given: the first cards are taken and the rest keep their order; without a take, all go back on top', () => {
    expect(arrangementAsGiven(arrangement)).toEqual({ top: [], bottom: ['c3', 'c4'], taken: ['c1', 'c2'] });
    const { take: _take, ...plain } = arrangement;
    expect(arrangementAsGiven(plain)).toEqual({ top: ['c1', 'c2', 'c3', 'c4'], bottom: [] });
  });
});
