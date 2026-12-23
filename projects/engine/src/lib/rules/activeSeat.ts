import { GameState, PendingChoice } from '../domain/types';
import { awaitsAcknowledgement } from './judgmentWait';
import { isInPlay } from '../domain/inPlay';

// The one decision a seat out of play (eliminated or retreating) still makes: a choice opened by a General skill of its own
// (an afterDeath skill asks the dead seat's player: Kingdom Wars Sorrow). Any other choice it is named in waits for no one.
export function ownSkillChoice(choice: PendingChoice): boolean {
  return choice.reason.kind === 'ability' && choice.reason.owner.kind === 'general' && choice.reason.owner.seatId === choice.seatId;
}

// The single source of truth for "whose move is it". During GeneralSelection
// this is the first seat still choosing (every such seat may choose: see
// getActingSeatIds); afterwards a pending chooser, selector or
// arranger, then a pending responder, acts before the turn owner. An unknown seat, or one out of play (eliminated or retreating), can never act,
// but for a choice its own skill opened (ownSkillChoice).
export function getActiveSeatId(state: GameState): string | null {
  if (state.result) return null;
  if (state.phase === 'GeneralSelection') {
    const candidates = state.generalSelection?.candidates ?? {};
    const first = state.generalSelection?.firstSeatId;
    if (first !== undefined) return Object.prototype.hasOwnProperty.call(candidates, first) ? first : null;
    return state.seats.find((s) => Object.prototype.hasOwnProperty.call(candidates, s.id))?.id ?? null;
  }
  if (awaitsAcknowledgement(state.judgmentView)) return noticeSeatId(state);
  if (state.pendingChoice && ownSkillChoice(state.pendingChoice) && state.seats.some((s) => s.id === state.pendingChoice!.seatId)) return state.pendingChoice.seatId;
  const candidateId =
    state.pendingChoice?.seatId ??
    state.pendingSelection?.seatId ??
    state.pendingArrangement?.seatId ??
    state.pendingResponse?.respondingSeatId ??
    state.turn.ownerSeatId;
  const seat = state.seats.find((s) => s.id === candidateId);
  return seat && isInPlay(seat) ? candidateId : null;
}

// Every seat that may act now. During GeneralSelection that is every seat that
// still has candidates, in seat order: they choose at the same time, in any
// order (when the selection names a firstSeatId, that seat alone until it has chosen). Otherwise it is the active seat alone (none when nobody can act).
export function getActingSeatIds(state: GameState): string[] {
  if (state.phase === 'GeneralSelection' && !state.result) {
    const candidates = state.generalSelection?.candidates ?? {};
    const first = state.generalSelection?.firstSeatId;
    if (first !== undefined) return Object.prototype.hasOwnProperty.call(candidates, first) ? [first] : [];
    return state.seats.filter((s) => Object.prototype.hasOwnProperty.call(candidates, s.id)).map((s) => s.id);
  }
  const active = getActiveSeatId(state);
  return active ? [active] : [];
}

// Whether a seat owes a decision that pauses the queue: a response, a choice,
// a selection, an arrangement or a judgment waiting to be acknowledged.
export function decisionPending(state: GameState): boolean {
  return awaitsAcknowledgement(state.judgmentView) || !!state.pendingResponse || !!state.pendingChoice || !!state.pendingSelection || !!state.pendingArrangement;
}

// Who acts on a settled judgment: the first living human in seat order, else the
// judged seat, else the first living seat. Anyone playing a human may press Close;
// the application layer submits that as this seat's action (with `by`).
function noticeSeatId(state: GameState): string | null {
  const living = state.seats.filter(isInPlay);
  const humanSeatIds = new Set(state.players.filter((p) => p.kind === 'human').map((p) => p.seatId));
  const judged = living.find((s) => s.id === state.judgmentView?.seatId);
  return (living.find((s) => humanSeatIds.has(s.id)) ?? judged ?? living[0])?.id ?? null;
}
