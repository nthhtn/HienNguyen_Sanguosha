import { GameState, Seat } from '../domain/types';
import type { ContentRegistry } from '../registry/types';
import { skillsInPlay } from '../skills/generalSkills';

function requireSeat(state: GameState, seatId: string): Seat {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat) throw new Error(`Unknown seat: ${seatId}`);
  return seat;
}

// The most cards a seat may keep through its Discard phase: its current HP plus
// the bonus of each skill in play (Bloodline). The only place it is computed.
export function handLimit(state: GameState, seatId: string, registry: ContentRegistry): number {
  const bonus = skillsInPlay(state, seatId, registry).reduce((sum, { skill }) => sum + (skill.modifiers?.handLimitBonus?.(state, seatId) ?? 0), 0);
  return Math.max(0, requireSeat(state, seatId).combinedHp + bonus);
}

// How many cards the seat must still discard to get down to its hand limit.
export function cardsOverHandLimit(state: GameState, seatId: string, registry: ContentRegistry): number {
  const seat = requireSeat(state, seatId);
  const handSize = state.zones.find((z) => z.id === seat.hand.zoneId)?.cards.length ?? 0;
  return Math.max(0, handSize - handLimit(state, seatId, registry));
}
