import { allRevealed, anyRevealed, generalInstances, generalSlots } from './seatGenerals';
import { SeatGenerals } from './types';

const g = (id: string, revealed: boolean) => ({ generalDefinitionId: id, revealed });

describe('seatGenerals', () => {
  it('handles a one-General seat', () => {
    const one: SeatGenerals = { main: g('a', true) };
    expect(generalSlots(one)).toEqual(['main']);
    expect(generalInstances(one)).toEqual([one.main]);
    expect(allRevealed(one)).toBe(true);
    expect(anyRevealed({ main: g('a', false) })).toBe(false);
  });
  it('handles a two-General seat', () => {
    const two: SeatGenerals = { main: g('a', true), deputy: g('b', false) };
    expect(generalSlots(two)).toEqual(['main', 'deputy']);
    expect(generalInstances(two)).toHaveLength(2);
    expect(allRevealed(two)).toBe(false);
    expect(anyRevealed(two)).toBe(true);
  });
});
