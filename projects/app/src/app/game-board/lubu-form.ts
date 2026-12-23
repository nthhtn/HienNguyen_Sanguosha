import { LUBU_FLIPPED_MARK } from 'content';
import type { Seat } from 'engine';

// Which form Lü Bu is in, read from the seat alone: the flip is recorded as a seat mark (it also logs a SeatTransformedEvent, which the board folds, but the form is read from the mark so a restored game shows it too). null for any
// other seat. Presentation only: the engine and the mode decide when he flips.
export type LubuForm = 'divine' | 'enraged';

export function lubuForm(seat: Pick<Seat, 'role' | 'marks'>): LubuForm | null {
  if (seat.role !== 'lubu') return null;
  return (seat.marks?.[LUBU_FLIPPED_MARK] ?? 0) > 0 ? 'enraged' : 'divine';
}

// The portrait ids of Lü Bu's two forms: skin keys in skins.json, not Generals.
export const LUBU_PORTRAIT_IDS = { divine: 'hulao-lu-bu', enraged: 'hulao-lu-bu-enraged' } as const;

// The id whose picture a seat shows for one of its Generals: Hulao Gate's Lü Bu shows the picture of his form, every other
// seat (and a General not shown yet) its General's own id. The one place the portrait is chosen, so each call site agrees.
export function seatPortraitGeneralId(seat: Pick<Seat, 'role' | 'marks'>, generalId: string): string {
  const form = generalId === 'hidden' ? null : lubuForm(seat);
  return form ? LUBU_PORTRAIT_IDS[form] : generalId;
}
