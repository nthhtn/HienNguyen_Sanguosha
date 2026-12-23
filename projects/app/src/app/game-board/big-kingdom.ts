import { ContentRegistry, GameState } from 'engine';
import { kingdomSize } from 'content';

// The seats the board crowns: those of a big Kingdom, in a game that plays the Strategic Advantage pack. What makes a
// Kingdom big is content's rule; this only asks it.
export function bigKingdomSeatIds(state: GameState, registry: ContentRegistry): ReadonlySet<string> {
  if (!state.rules?.addOnPackIds?.includes('strategicAdvantage')) return new Set();
  return new Set(state.seats.filter((seat) => kingdomSize(state, seat.id, registry) === 'big').map((seat) => seat.id));
}
