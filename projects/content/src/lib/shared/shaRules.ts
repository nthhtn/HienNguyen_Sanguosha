import type { ContentRegistry, GameState } from 'engine';
import { ambushTarget, attackRange, SHA_FLAGS, seatDistance, shaFlag } from './queries';
import { untargetableBy } from './abilities';
import { isInPlay } from 'engine';

export { SHA_FLAGS, shaFlag } from './queries';

// The seats `seatId`'s Sha may target now, in seat order: other living seats a
// Sha may target, within attack range unless its Sha ignore distance this turn.
// `ignoresRange`: the Sha is made by a conversion that lifts the range limit (War God).
export function shaTargetIds(state: GameState, seatId: string, registry: ContentRegistry, ignoresRange = false): string[] {
  const range = attackRange(state, seatId, registry);
  const anyDistance = ignoresRange || shaFlag(state, seatId, SHA_FLAGS.anyDistance);
  return [...state.seats]
    .sort((a, b) => a.index - b.index)
    .filter((s) => s.id !== seatId && isInPlay(s))
    .map((s) => s.id)
    .filter((id) => !untargetableBy(state, id, 'sha', registry) && (anyDistance || ambushTarget(state, seatId, id) || seatDistance(state, seatId, id, registry) <= range));
}
