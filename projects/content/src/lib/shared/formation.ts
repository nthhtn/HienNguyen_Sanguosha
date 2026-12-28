import { isAway, skillsInPlay } from 'engine';
import type { ContentRegistry, GameState } from 'engine';
import { besiegersOf, formationOf } from './kingdom';

/** The others in `seatId`'s formation; none for a row of one, or while it is away. */
export function formationMates(state: GameState, seatId: string): string[] {
  return isAway(state, seatId) ? [] : formationOf(state, seatId).filter((id) => id !== seatId);
}

/** The besieged seats, while a face-up General at the table has a siege skill in play; else none. */
export function besiegedSeatIds(state: GameState, registry: ContentRegistry): ReadonlySet<string> {
  const siege = state.seats.some((seat) => skillsInPlay(state, seat.id, registry).some(({ skill }) => skill.formation === 'siege'));
  return new Set(siege ? state.seats.map((seat) => seat.id).filter((id) => besiegersOf(state, id)) : []);
}
