import type { ContentRegistry, GameState, UsedCard } from 'engine';
import { endFlagOf, findSkill, usedCardKey } from 'engine';
import { isRecast } from '../cards/chains';

// The log since the latest Play Phase began, up to the phase after it.
function latestPlayPhase(state: GameState): GameState['log'] {
  const from = state.log.map((e) => e.kind === 'PhaseChangedEvent' && e.phase === 'Play').lastIndexOf(true);
  const after = state.log.slice(from + 1);
  const to = after.findIndex((e) => e.kind === 'PhaseChangedEvent');
  return to === -1 ? after : after.slice(0, to);
}

/** The damage `seatId` dealt in the latest Play Phase, to anyone, damage passed along chains included. HP loss is no damage. */
export function damageDealtInPlayPhase(state: GameState, seatId: string): number {
  return latestPlayPhase(state).reduce(
    (sum, e) => sum + (e.kind === 'DamageDealtEvent' && e.damage.source?.kind === 'seat' && e.damage.source.seatId === seatId ? e.damage.amount : 0),
    0
  );
}

/** Whether `card` is the first card `seatId` used in the latest Play Phase. A Sha played as an answer (a Duel, Barbarians) is played, not used, and a
 *  card put away by a Recast is not used either. The card used once more in the same phase, having come back to the hand, is not the first again. */
export function isFirstUseOfPlayPhase(state: GameState, seatId: string, card: UsedCard): boolean {
  const uses = latestPlayPhase(state).flatMap((e) => (e.kind === 'CardPlayedEvent' && e.seatId === seatId && !(e.card.as === 'sha' && e.inResponseTo) && !isRecast(e) ? [e.card] : []));
  return uses.length === 1 && uses[0].as === card.as && usedCardKey(uses[0]) === usedCardKey(card);
}

/** Whether `seatId` skipped the Play Phase it is in: it ends by a skill that skips it as it begins (`skipsPlayPhase`), not because something cut it short.
 *  It counts an accepted ask, not a completed skip: one whose payment was then cancelled counts too if something else ended the phase. */
export function playPhaseSkipped(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  if (!state.turn.flags?.[endFlagOf('Play')]) return false;
  return latestPlayPhase(state).some(
    (e) =>
      e.kind === 'ChoiceMadeEvent' && e.seatId === seatId && e.shows.kind === 'use' && e.reason.kind === 'ability' && !!findSkill(registry, e.reason.abilityId)?.skipsPlayPhase
  );
}
