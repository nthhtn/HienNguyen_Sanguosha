import { Seat } from './types';

// Whether a seat is in play: neither eliminated nor retreating (Seat.retreat). Only a seat in play can be
// targeted, damaged, healed, counted among the living or asked to act. An eliminated seat has left the game;
// a retreating one is out of play for a while and comes back when it regroups.
export function isInPlay(seat: Seat): boolean {
  return !seat.eliminated && !seat.retreat;
}
