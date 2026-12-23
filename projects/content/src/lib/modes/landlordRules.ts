import type { GameResult, GameState } from 'engine';
import { isInPlay } from 'engine';

export type LandlordRole = 'landlord' | 'peasant';

// The Landlord mode seats exactly one Landlord and two Peasants.
export const LANDLORD_SEATS = 3;

// The Landlord mode's lobby sides, in order: one Landlord, then two Peasants.
export const LANDLORD_SIDES = [
  { id: 'landlord', count: 1 },
  { id: 'peasant', count: 2 },
] as const satisfies readonly { id: LandlordRole; count: number }[];

// The Landlord's death is checked first: then both Peasants win, even one that is out. The Landlord wins once both Peasants are out.
export function landlordResult(state: GameState): GameResult | null {
  const alive = state.seats.filter(isInPlay);
  const landlordAlive = alive.some((s) => s.role === 'landlord');
  const peasantAlive = alive.some((s) => s.role === 'peasant');
  if (landlordAlive && peasantAlive) return null;

  const winningSide: LandlordRole = landlordAlive ? 'landlord' : 'peasant';
  const winners = state.seats.filter((s) => s.role === winningSide);
  const winnerIds = new Set(winners.map((s) => s.id));
  return {
    endedAt: state.turn.turnNumber,
    winningSide,
    winningSeatIds: winners.map((s) => s.id),
    losingSeatIds: state.seats.filter((s) => !winnerIds.has(s.id)).map((s) => s.id),
    seatRoles: Object.fromEntries(state.seats.filter((s) => s.role !== undefined).map((s) => [s.id, s.role as string])),
  };
}
