import { isAway } from '../domain/away';
import { CardInstance, GameState } from '../domain/types';

// The cards `seatId` can use as if in hand, for a play, an answer or a conversion: its hand in order, then the cards under its
// Treasure; none while it is away from the table. Only that: hand size, hand limit, discards and picks from a hand read the hand zone itself.
export function usableHandCards(state: GameState, seatId: string): CardInstance[] {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat || isAway(state, seatId)) return [];
  const cardsIn = (zoneId: string) => state.zones.find((z) => z.id === zoneId)?.cards ?? [];
  return [...cardsIn(seat.hand.zoneId), ...(seat.underTreasure ? cardsIn(seat.underTreasure.zoneId) : [])];
}
