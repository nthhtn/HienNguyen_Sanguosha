import { GameState } from '../domain/types';
import { isInPlay } from '../domain/inPlay';

// Living seat ids (in play: neither eliminated nor retreating) in turn order, starting at `firstSeatId` (included when
// living) and wrapping round the table.
export function livingSeatOrderFrom(state: GameState, firstSeatId: string): string[] {
  const ordered = [...state.seats].sort((a, b) => a.index - b.index);
  const start = ordered.findIndex((s) => s.id === firstSeatId);
  if (start === -1) throw new Error(`Unknown seat: ${firstSeatId}`);
  return [...ordered.slice(start), ...ordered.slice(0, start)].filter(isInPlay).map((s) => s.id);
}
