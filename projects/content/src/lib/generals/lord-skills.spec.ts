import type { GameState } from 'engine';
import { handLimit } from 'engine';
import { harness, registry, table, TableOptions } from './skills.testing';

const h = harness();

// The Lord skills work only while their holder is the Lord (lordSkillInert).
const at = (seatId: string, main: string, deputy = 'filler-dong-zhuo'): TableOptions['generals'] => ({ [seatId]: [main, deputy] });
const withRole = (s: GameState, seatId: string, role: string): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, role } : x)) });
const lord = (s: GameState, seatId = 'seat-a') => withRole(s, seatId, 'lord');
const eliminate = (s: GameState, seatId: string): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, eliminated: true } : x)) });

describe('Yuan Shao — Bloodline', () => {
  const yuanShao = () => table({}, { generals: at('seat-a', 'yuan-shao') });

  it('raises the hand limit by 2 for every other living seat', () => {
    const s = lord(yuanShao());
    expect(handLimit(s, 'seat-a', registry)).toBe(4 + 3 * 2);
    expect(handLimit(eliminate(s, 'seat-d'), 'seat-a', registry)).toBe(4 + 2 * 2);
  });

  it('is inert unless he is the Lord', () => {
    expect(handLimit(withRole(yuanShao(), 'seat-a', 'rebel'), 'seat-a', registry)).toBe(4);
    expect(handLimit(yuanShao(), 'seat-a', registry)).toBe(4);
  });
});

describe('Liu Shan — Seem Foolish', () => {
  // seat-d's End Phase ends, so seat-a's turn starts.
  const startOfTurn = (hp: Record<string, number>, role = 'lord') =>
    h.settle(withRole(table({}, { generals: at('seat-a', 'liu-shan'), owner: 'seat-d', phase: 'End', hp }), 'seat-a', role));
  const fierce = (s: GameState) => (s.seats[0].gainedSkills ?? []).some((g) => g.skillId === 'fierce-general');

  it('at the lowest HP: +1 max HP, +1 HP and Fierce General for good', () => {
    const s = startOfTurn({ 'seat-a': 3 });
    expect(s.seats[0]).toMatchObject({ maxCombinedHp: 5, combinedHp: 4 });
    expect(fierce(s)).toBe(true);
  });

  it('tied for the lowest HP counts', () => {
    const s = startOfTurn({});
    expect(s.seats[0]).toMatchObject({ maxCombinedHp: 5, combinedHp: 5 });
    expect(fierce(s)).toBe(true);
  });

  it('not while another seat has less HP', () => {
    const s = startOfTurn({ 'seat-b': 3 });
    expect(s.seats[0]).toMatchObject({ maxCombinedHp: 4, combinedHp: 4 });
    expect(fierce(s)).toBe(false);
  });

  it('once per game: a second qualifying turn does nothing', () => {
    const first = startOfTurn({ 'seat-a': 3 });
    const again = h.settle({ ...first, seats: first.seats.map((x) => (x.id === 'seat-a' ? { ...x, combinedHp: 1 } : x)), turn: { ...first.turn, ownerSeatId: 'seat-d' }, phase: 'End' });
    expect(again.seats[0]).toMatchObject({ maxCombinedHp: 5, combinedHp: 1 });
  });

  it('is inert unless he is the Lord', () => {
    const s = startOfTurn({ 'seat-a': 3 }, 'rebel');
    expect(s.seats[0]).toMatchObject({ maxCombinedHp: 4, combinedHp: 3 });
    expect(fierce(s)).toBe(false);
  });
});
