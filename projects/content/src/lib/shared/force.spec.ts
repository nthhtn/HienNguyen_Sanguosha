import type { GameState } from 'engine';
import { registry, table } from '../generals/skills.testing';
import { seatForce } from './force';

const withSeat = (patch: Record<string, unknown>, main = 'cao-cao'): GameState => {
  const s = table({}, { generals: { 'seat-a': [main, 'filler-dong-zhuo'] } });
  return { ...s, seats: s.seats.map((x) => (x.id === 'seat-a' ? ({ ...x, ...patch } as typeof x) : x)) };
};
const form = (generalId: string) => ({ forms: { slot: 'main' as const, held: [generalId], chosen: { generalId, skillId: 'any' } } });

describe('seatForce', () => {
  it('is the printed Force of the shown General', () => {
    expect(seatForce(withSeat({}), 'seat-a', registry)).toBe('Wei');
    expect(seatForce(withSeat({}, 'liu-bei'), 'seat-a', registry)).toBe('Shu');
  });

  it('is none for a seat with no General or a hidden one', () => {
    const hidden = table({}, { generals: { 'seat-a': ['cao-cao', 'filler-dong-zhuo', false] } });
    expect(seatForce(hidden, 'seat-a', registry)).toBeNull();
    expect(seatForce(withSeat({ generals: null }), 'seat-a', registry)).toBeNull();
  });

  it('is none for Zuo Ci before he picks a Form', () => {
    expect(seatForce(withSeat({}, 'zuo-ci'), 'seat-a', registry)).toBeNull();
    expect(seatForce(withSeat({ forms: { slot: 'main', held: ['liu-bei', 'sun-quan'] } }, 'zuo-ci'), 'seat-a', registry)).toBeNull();
  });

  it('follows the Form Zuo Ci has chosen, and changes when the pick changes', () => {
    expect(seatForce(withSeat(form('liu-bei'), 'zuo-ci'), 'seat-a', registry)).toBe('Shu');
    expect(seatForce(withSeat(form('sun-quan'), 'zuo-ci'), 'seat-a', registry)).toBe('Wu');
  });

  it('ignores a Form while its slot is silenced', () => {
    expect(seatForce(withSeat({ ...form('liu-bei'), silencedSlots: ['main'] }, 'zuo-ci'), 'seat-a', registry)).toBeNull();
  });
});
