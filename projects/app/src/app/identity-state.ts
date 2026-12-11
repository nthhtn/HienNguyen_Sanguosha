import type { GameState } from 'engine';

// Identity games deal every seat a role; Guozhan seats have none. The UI asks here instead of re-deriving the mode.
export function isIdentityState(state: Pick<GameState, 'seats'>): boolean {
  return state.seats.some((seat) => seat.role !== undefined);
}

export function roleOf(state: Pick<GameState, 'seats'>, seatId: string): string | undefined {
  return state.seats.find((seat) => seat.id === seatId)?.role;
}
