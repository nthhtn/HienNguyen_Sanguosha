import type { GameState } from './types';

// Whether `seatId` is away from the table for the rest of this turn (Turn.away): it can use no card and be the
// target of none, and seating and distance pass over it. It is still in play (isInPlay): skills that are not
// cards and damage along chains reach it, and it counts among the living.
export function isAway(state: GameState, seatId: string): boolean {
  return !!state.turn.away?.includes(seatId);
}
