import type { GameState, PendingResponse } from 'engine';

// A Peach or Wuxie window opens for every seat in turn, and only a seat holding the card can answer. A highlight or a
// "thinking" line on the seat would show who holds one, so the table does not point at the seat in these windows.
export function hidesAnswerer(pending: PendingResponse | null | undefined): boolean {
  const kind = pending?.reason?.kind;
  return kind === 'dying' || kind === 'wuxie' || kind === 'counter-wuxie';
}

// The seat the table highlights as answering, or null when none is shown.
export function respondingSeatId(state: Pick<GameState, 'pendingChoice' | 'pendingResponse'>): string | null {
  if (state.pendingChoice) return state.pendingChoice.seatId;
  const pending = state.pendingResponse;
  return pending && !hidesAnswerer(pending) ? pending.respondingSeatId : null;
}
