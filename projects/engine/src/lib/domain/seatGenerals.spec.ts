import { allRevealed, anyRevealed, generalInstances, generalSlots, lordSkillInert } from './seatGenerals';
import { Seat, SeatGenerals } from './types';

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

describe('lordSkillInert', () => {
  const seat = (role?: string) => ({ role }) as Seat;
  it('is false for the Lord, true for any other seat, false for a non-Lord skill', () => {
    expect(lordSkillInert({ lord: true }, seat('lord'))).toBe(false);
    expect(lordSkillInert({ lord: true }, seat('loyalist'))).toBe(true);
    expect(lordSkillInert({ lord: true }, seat())).toBe(true);
    expect(lordSkillInert({}, seat('loyalist'))).toBe(false);
  });
});
