import { LUBU_FLIPPED_MARK } from 'content';
import type { Seat } from 'engine';

// Which form Lü Bu is in, read from the seat alone: the flip is recorded as a seat mark and raises no event. null for any
// other seat. Presentation only: the engine and the mode decide when he flips.
export type LubuForm = 'divine' | 'enraged';

export function lubuForm(seat: Pick<Seat, 'role' | 'marks'>): LubuForm | null {
  if (seat.role !== 'lubu') return null;
  return (seat.marks?.[LUBU_FLIPPED_MARK] ?? 0) > 0 ? 'enraged' : 'divine';
}
