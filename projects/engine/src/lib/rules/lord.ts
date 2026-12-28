import { isInPlay } from '../domain/inPlay';
import type { GameState } from '../domain/types';
import type { ContentRegistry } from '../registry/types';
import { revealBlockedFor } from '../skills/generalSkills';

/** The Lord General that may replace `generalId` in a game with these add-on packs, or null. */
export function lordVersionOf(generalId: string, registry: ContentRegistry, addOnPackIds: readonly string[] = []): string | null {
  for (const general of registry.generals.values()) {
    if (general.lordOf === generalId && (general.pack === undefined || addOnPackIds.includes(general.pack))) return general.id;
  }
  return null;
}

/**
 * Whether the seat may reveal its Main General as the Lord now: its own first turn is beginning (it has entered no phase
 * yet, so a turn spent turning face up does not count), that General is face down with a Lord version in this game, and
 * nothing blocks its reveals.
 */
export function canBecomeLord(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  if (state.turn.ownerSeatId !== seatId) return false;
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat?.generals?.deputy || seat.generals.main.revealed || !isInPlay(seat)) return false;
  if (lordVersionOf(seat.generals.main.generalDefinitionId, registry, state.rules?.addOnPackIds) === null) return false;
  return !revealBlockedFor(state, seatId, registry) && !state.log.some((e) => e.kind === 'PhaseChangedEvent' && e.seatId === seatId);
}
