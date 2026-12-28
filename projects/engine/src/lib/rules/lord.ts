import { isInPlay } from '../domain/inPlay';
import type { GameState } from '../domain/types';
import type { ContentRegistry, GeneralDefinition } from '../registry/types';
import { revealBlockedFor } from '../skills/generalSkills';

const isInGame = (general: GeneralDefinition, addOnPackIds: readonly string[]) => general.pack === undefined || addOnPackIds.includes(general.pack);

/** The Lord General that may replace `generalId` in a game with these add-on packs, or null. */
export function lordVersionOf(generalId: string, registry: ContentRegistry, addOnPackIds: readonly string[] = []): string | null {
  for (const general of registry.generals.values()) {
    if (general.lordOf === generalId && isInGame(general, addOnPackIds)) return general.id;
  }
  return null;
}

// Whether the seat's own first turn is beginning (it has entered no phase yet, so a turn spent turning face up does not
// count) with its Main General face down. Every seat at the table can tell.
function firstTurnMainHidden(state: GameState, seatId: string): boolean {
  if (state.turn.ownerSeatId !== seatId) return false;
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat?.generals?.deputy || seat.generals.main.revealed || !isInPlay(seat)) return false;
  return !state.log.some((e) => e.kind === 'PhaseChangedEvent' && e.seatId === seatId);
}

/**
 * Whether a seat that needs no reveal window gets one all the same: on its first turn with its Main General face down, in a
 * game that has any Lord General. It never depends on what that General is, or on whether the seat's reveals are blocked:
 * the other seats see the window, and it must not tell them who may become the Lord.
 */
export function lordWindowOpens(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  const packs = state.rules?.addOnPackIds ?? [];
  return [...registry.generals.values()].some((g) => g.lordOf !== undefined && isInGame(g, packs)) && firstTurnMainHidden(state, seatId);
}

/** Whether the seat may reveal its Main General as the Lord now: `firstTurnMainHidden`, a Lord version in this game, and nothing blocking its reveals. */
export function canBecomeLord(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  if (!firstTurnMainHidden(state, seatId)) return false;
  const main = state.seats.find((s) => s.id === seatId)!.generals!.main.generalDefinitionId;
  return lordVersionOf(main, registry, state.rules?.addOnPackIds) !== null && !revealBlockedFor(state, seatId, registry);
}
