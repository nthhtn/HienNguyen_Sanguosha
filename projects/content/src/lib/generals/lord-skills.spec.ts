import type { GameState } from 'engine';
import { handLimit } from 'engine';
import { registry, table, TableOptions } from './skills.testing';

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
