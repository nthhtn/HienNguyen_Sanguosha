import { GameState, Phase, Seat, Turn } from '../domain/types';
import { allRevealed } from '../domain/seatGenerals';
import type { ContentRegistry } from '../registry/types';
import { cardsOverHandLimit } from './handLimit';
import { isInPlay } from '../domain/inPlay';
import { canBecomeLord } from './lord';

export const PHASE_ORDER: readonly Phase[] = ['Start', 'Judgment', 'Draw', 'Play', 'Discard', 'End'];

// Whether the current phase must wait for the turn owner to act: always in
// Play, in Discard while they are over their hand limit, and in Start while its
// reveal window is open (startWindowOpens). Every other phase passes on its own
// once its entry triggers have resolved.
export function phaseWaitsForPlayer(state: GameState, registry: ContentRegistry): boolean {
  if (state.phase === 'Start') return !!state.turn.startWindow;
  // A Play Phase flagged to end (Godspeed, endFlagOf) stops waiting at once, and one that is over waits for nothing more.
  if (state.phase === 'Play') return !state.turn.playPhaseOver && !state.turn.flags?.[endFlagOf('Play')];
  if (state.phase === 'Discard') return discardOwed(state, state.turn.ownerSeatId, registry) > 0;
  return false;
}

// Whether `seatId`'s turn opens with a reveal window, before the Start Phase's
// effects: a living, face-up seat holding a hidden General, played by a human, or
// by a bot that may become the Lord (any other bot never waits). `state` is already in that turn.
export function startWindowOpens(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat || !isInPlay(seat) || seat.faceDown || !seat.generals) return false;
  if (allRevealed(seat.generals)) return false;
  return state.players.find((p) => p.seatId === seatId)?.kind === 'human' || canBecomeLord(state, seatId, registry);
}

// How many cards `seatId` must still discard in its Discard Phase: what it is
// over its hand limit, or none once the phase is flagged to skip (a skill used
// as the phase began, Self-Restraint), which then ends at once.
export function discardOwed(state: GameState, seatId: string, registry: ContentRegistry): number {
  if (seatId === state.turn.ownerSeatId && state.turn.flags?.[skipFlagOf('Discard')]) return 0;
  const over = cardsOverHandLimit(state, seatId, registry);
  const left = seatId === state.turn.ownerSeatId ? state.turn.discardsLeft : undefined;
  return left === undefined ? over : Math.min(over, left);
}

// The turn flag that ends `phase` while it runs, once nothing is left to
// resolve (Godspeed skipping a Play Phase already entered). A skip flag set
// before the phase (Capture) doesn't end it: the phase is skipped on entry.
export function endFlagOf(phase: Phase): string {
  return `end${phase}`;
}

// The turn flag that makes the turn owner skip `phase` (e.g. 'skipPlay').
export function skipFlagOf(phase: Phase): string {
  return `skip${phase}`;
}

// An extra Play Phase between Start and Judgment (Vanguard): a skill sets EXTRA_PLAY_FLAG during the Start Phase, the phase
// after Start is then a Play Phase (IN_EXTRA_PLAY_FLAG marks it), and the phase after that one is Judgment. A turn without
// the flag runs as it always did.
export const EXTRA_PLAY_FLAG = 'extraPlayNext';
export const IN_EXTRA_PLAY_FLAG = 'inExtraPlay';

// The next phase, passing over any phase flagged to skip this turn (`skipped`,
// in order). After End, the next turn's Start: a new turn has no flags.
export function advancePhaseOrTurn(state: GameState): { phase: Phase; turn: Turn; skipped: Phase[] } {
  const currentIndex = PHASE_ORDER.indexOf(state.phase);
  // An unrecognized phase means a real bug upstream, not a case to paper over
  // by silently restarting the phase sequence.
  if (currentIndex === -1) {
    throw new Error(`Unrecognized phase: ${state.phase}`);
  }
  if (currentIndex === PHASE_ORDER.length - 1) {
    const turn = advanceTurn(state.turn, state.seats);
    return { phase: turn.playOnly ? 'Play' : PHASE_ORDER[0], turn, skipped: [] };
  }
  // A turn that is a Play Phase alone (Turn.playOnly) ends with it.
  if (state.phase === 'Play' && state.turn.playOnly) {
    return advancePhaseOrTurn({ ...state, phase: 'End' });
  }
  const flags = state.turn.flags;
  if (state.phase === 'Start' && flags?.[EXTRA_PLAY_FLAG]) {
    return { phase: 'Play', turn: { ...state.turn, flags: { ...flags, [EXTRA_PLAY_FLAG]: false, [IN_EXTRA_PLAY_FLAG]: true } }, skipped: [] };
  }
  if (state.phase === 'Play' && flags?.[IN_EXTRA_PLAY_FLAG]) {
    return { phase: 'Judgment', turn: { ...state.turn, flags: { ...flags, [IN_EXTRA_PLAY_FLAG]: false } }, skipped: [] };
  }
  const skipped: Phase[] = [];
  let next = currentIndex + 1;
  // End is never skipped, so a turn always ends.
  while (next < PHASE_ORDER.length - 1 && state.turn.flags?.[skipFlagOf(PHASE_ORDER[next])]) {
    skipped.push(PHASE_ORDER[next]);
    next++;
  }
  return { phase: PHASE_ORDER[next], turn: state.turn, skipped };
}

// What a turn coming round to `seat` does while it is in Retreat (Seat.retreat): 'play' for a seat not in Retreat.
// - 'skip': An extra turn (`extraTurn`) is passed over, the counter kept.
// - 'count': A normal turn with turns left is passed over, and the counter drops by 1.
// - 'regroup': A normal turn with no turns left plays, once the seat's regroup is due (SeatRegroupDueEvent).
// A turn passed over is silent: no phases, no events, no turn number used.
export type RetreatTurn = 'play' | 'skip' | 'count' | 'regroup';
export function retreatTurnOf(seat: Seat | undefined, extraTurn: boolean): RetreatTurn {
  if (!seat?.retreat || seat.eliminated) return 'play';
  if (extraTurn) return 'skip';
  return seat.retreat.turnsLeft > 0 ? 'count' : 'regroup';
}

function advanceTurn(turn: Turn, seats: Seat[]): Turn {
  const resume = turn.resumeAfterSeatId ?? turn.ownerSeatId;
  if (turn.extraTurnStack.length > 0) {
    return {
      turnNumber: turn.turnNumber + 1,
      ownerSeatId: turn.extraTurnStack[turn.extraTurnStack.length - 1],
      extraTurnStack: turn.extraTurnStack.slice(0, -1),
      ...(turn.playOnlyNext ? { playOnly: true as const } : {}),
      // The grantor's mark travels with the extra turn (GrantExtraTurnEffect sets it).
      ...(turn.resumeAfterSeatId ? { resumeAfterSeatId: turn.resumeAfterSeatId } : {}),
    };
  }
  const ordered = [...seats].sort((a, b) => a.index - b.index);
  const currentIdx = ordered.findIndex((s) => s.id === resume);
  if (currentIdx === -1) {
    throw new Error(`Cannot advance the turn: unknown current turn owner ${resume}`);
  }
  // Walk clockwise from the current owner's seat position rather than from its
  // position within the living-seats subsequence: the current owner may itself
  // have just been eliminated, and turn order must still continue from where it
  // sat rather than restarting at the first living seat.
  for (let step = 1; step <= ordered.length; step++) {
    const candidate = ordered[(currentIdx + step) % ordered.length];
    if (!candidate.eliminated) {
      return { turnNumber: turn.turnNumber + 1, ownerSeatId: candidate.id, extraTurnStack: [] };
    }
  }
  // Zero living seats. The mode's win condition should already have ended the
  // game before this point, so reaching here is a bug worth reporting loudly
  // rather than falling back to an arbitrary seat.
  throw new Error('Cannot advance the turn: every seat is eliminated');
}
