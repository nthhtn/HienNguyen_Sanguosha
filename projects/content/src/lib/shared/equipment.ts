import { livingSeatOrderFrom } from 'engine';
import type { CardInstance, ContentRegistry, GameState } from 'engine';
import { equipZoneId } from './skills';

/** The living seats that could take `card` in its equipment slot, in turn order from `ownerSeatId`: those with nothing in it. The owner's own seat only with `withOwner`. */
export function freeSlotSeats(state: GameState, ownerSeatId: string, card: CardInstance, registry: ContentRegistry, { withOwner = false }: { withOwner?: boolean } = {}): string[] {
  const slotOf = (c: CardInstance) => registry.cards.get(c.definitionId)?.equipSlot;
  const slot = slotOf(card);
  if (!slot) return [];
  const fills = (seatId: string) => state.zones.find((z) => z.id === equipZoneId(state, seatId))!.cards.some((c) => slotOf(c) === slot);
  return livingSeatOrderFrom(state, ownerSeatId).filter((id) => (withOwner || id !== ownerSeatId) && !fills(id));
}
