import type { GameResult, GameState, RngState } from 'engine';
import { shuffle } from 'engine';

export type IdentityRole = 'lord' | 'loyalist' | 'rebel' | 'traitor';

export const IDENTITY_MIN_SEATS = 4;
export const IDENTITY_MAX_SEATS = 8;

// Loyalists and Rebels per table size; every table has one Lord and one Traitor.
const LOYALISTS_AND_REBELS: Record<number, [number, number]> = {
  4: [0, 2],
  5: [1, 2],
  6: [1, 3],
  7: [2, 3],
  8: [2, 4],
};

export function roleSet(seatCount: number): IdentityRole[] {
  const counts = LOYALISTS_AND_REBELS[seatCount];
  if (!Number.isInteger(seatCount) || !counts) {
    throw new Error(`Identity needs ${IDENTITY_MIN_SEATS} to ${IDENTITY_MAX_SEATS} seats, got ${seatCount}`);
  }
  const [loyalists, rebels] = counts;
  return [
    'lord',
    ...Array<IdentityRole>(loyalists).fill('loyalist'),
    ...Array<IdentityRole>(rebels).fill('rebel'),
    'traitor',
  ];
}

export function dealRoles(
  seatIds: string[],
  rng: RngState,
): { roles: Record<string, IdentityRole>; rng: RngState } {
  const shuffled = shuffle(roleSet(seatIds.length), rng);
  const roles: Record<string, IdentityRole> = {};
  seatIds.forEach((id, i) => {
    roles[id] = shuffled.items[i];
  });
  return { roles, rng: shuffled.rng };
}

// The Lord's death is checked first. Dead seats stay in winningSeatIds: a side wins as a whole.
export function identityResult(state: GameState): GameResult | null {
  const alive = state.seats.filter((s) => !s.eliminated);
  const lordAlive = alive.some((s) => s.role === 'lord');
  const rebelOrTraitorAlive = alive.some((s) => s.role === 'rebel' || s.role === 'traitor');

  let winningSide: 'lord' | 'rebel' | 'traitor';
  if (!lordAlive) {
    winningSide = alive.length === 1 && alive[0].role === 'traitor' ? 'traitor' : 'rebel';
  } else if (!rebelOrTraitorAlive) {
    winningSide = 'lord';
  } else {
    return null;
  }

  const onWinningSide = (role: string | undefined) =>
    winningSide === 'lord' ? role === 'lord' || role === 'loyalist' : role === winningSide;
  return {
    endedAt: state.turn.turnNumber,
    winningSide,
    winningSeatIds: state.seats.filter((s) => onWinningSide(s.role)).map((s) => s.id),
    losingSeatIds: state.seats.filter((s) => !onWinningSide(s.role)).map((s) => s.id),
    seatRoles: Object.fromEntries(state.seats.filter((s) => s.role !== undefined).map((s) => [s.id, s.role as string])),
  };
}
