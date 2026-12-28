import type { ContentRegistry, GameState } from 'engine';
import { endFlagOf, findSkill } from 'engine';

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

/** Whether `seatId` skipped the Play Phase it is in: it ends by a skill that skips it as it begins (`skipsPlayPhase`), not because something cut it short.
 *  It counts an accepted ask, not a completed skip: one whose payment was then cancelled counts too if something else ended the phase. */
export function playPhaseSkipped(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  if (!state.turn.flags?.[endFlagOf('Play')]) return false;
  return latestPlayPhase(state).some(
    (e) =>
      e.kind === 'ChoiceMadeEvent' && e.seatId === seatId && e.shows.kind === 'use' && e.reason.kind === 'ability' && !!findSkill(registry, e.reason.abilityId)?.skipsPlayPhase
  );
}
