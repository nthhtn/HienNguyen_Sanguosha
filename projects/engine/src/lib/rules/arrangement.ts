import { GameState, PendingArrangement } from '../domain/types';
import { Action } from '../pipeline/actions';

// Why `action` can't fill the pending arrangement, or null when it can: the
// arranger, the arrangement's id, and every card placed exactly once, on top
// or at the bottom, with no others. One with `take` has exactly that many cards
// taken and nothing on top. The engine, bots and the UI share this check.
export function validateArrangement(state: GameState, action: Extract<Action, { kind: 'ArrangeCardsAction' }>): string | null {
  const arrangement = state.pendingArrangement;
  if (!arrangement || arrangement.id !== action.arrangementId) return `No matching pending arrangement: ${action.arrangementId}`;
  if (action.seatId !== arrangement.seatId) return `Seat ${action.seatId} is not the arranger for ${arrangement.id}`;
  if (arrangement.topOnly && action.bottom.length > 0) return 'These cards can only go back on top';
  if (arrangement.take === undefined && action.taken) return 'These cards can’t be taken';
  if (arrangement.take !== undefined && action.top.length > 0) return 'None of these cards stays on top';
  const taken = action.taken ?? [];
  const placed = [...taken, ...action.top, ...action.bottom];
  if (new Set(placed).size !== placed.length) return 'The same card was placed twice';
  const stray = placed.find((id) => !arrangement.cardInstanceIds.includes(id));
  if (stray) return `${stray} is not one of the cards being arranged`;
  if (placed.length !== arrangement.cardInstanceIds.length) return `Place all ${arrangement.cardInstanceIds.length} cards; got ${placed.length}`;
  if (arrangement.take !== undefined && taken.length !== arrangement.take) return `Take ${arrangement.take} cards; got ${taken.length}`;
  return null;
}

// The arrangement nobody made: the cards in the order given, all on top, or the first ones taken and the rest below.
export function arrangementAsGiven({ cardInstanceIds, take }: PendingArrangement): { top: string[]; bottom: string[]; taken?: string[] } {
  return take === undefined ? { top: [...cardInstanceIds], bottom: [] } : { top: [], bottom: cardInstanceIds.slice(take), taken: cardInstanceIds.slice(0, take) };
}
