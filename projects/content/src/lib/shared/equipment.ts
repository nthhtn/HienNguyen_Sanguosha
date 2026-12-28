import { livingSeatOrderFrom } from 'engine';
import type { CardInstance, GameState } from 'engine';
import { equipSlotOf } from '../cards/equipment';
import { equipZoneId } from './skills';

/** The living seats that could take `card` in its equipment slot, in turn order from `ownerSeatId`: those with nothing in it. The owner's own seat only with `withOwner`. */
export function freeSlotSeats(state: GameState, ownerSeatId: string, card: CardInstance, { withOwner = false }: { withOwner?: boolean } = {}): string[] {
  const slot = equipSlotOf(card.definitionId);
  if (!slot) return [];
  const fills = (seatId: string) => state.zones.find((z) => z.id === equipZoneId(state, seatId))!.cards.some((c) => equipSlotOf(c.definitionId) === slot);
  return livingSeatOrderFrom(state, ownerSeatId).filter((id) => (withOwner || id !== ownerSeatId) && !fills(id));
}
