import type { GameState } from 'engine';

// Identity games deal every seat a role; Guozhan seats have none. The UI asks here instead of re-deriving the mode.
export function isIdentityState(state: Pick<GameState, 'seats'>): boolean {
  return state.seats.some((seat) => seat.role !== undefined);
}

export function roleOf(state: Pick<GameState, 'seats'>, seatId: string): string | undefined {
  return state.seats.find((seat) => seat.id === seatId)?.role;
}

// The Lord's General on a one-General table, once the Lord has chosen: public to every seat. Null before that, in
// a Guozhan state, or when the view masks it.
export function lordPickOf(state: Pick<GameState, 'seats'>): string | null {
  const id = state.seats.find((seat) => seat.role === 'lord')?.generals?.main.generalDefinitionId;
  return id && id !== 'hidden' ? id : null;
}
