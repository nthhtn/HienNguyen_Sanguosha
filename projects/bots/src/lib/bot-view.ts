import { createRng, redactStateForSeat } from 'engine';
import type { GameState } from 'engine';

// What a bot sees: the seat's redacted view with the seed replaced by a fixed placeholder, so a bot cannot
// replay the shuffle to re-derive the dealt roles or hidden cards. The log stays as redacted (bots read it).
export function botViewOf(state: GameState, seatId: string): GameState {
  return { ...redactStateForSeat(state, seatId), rng: createRng(0) };
}
