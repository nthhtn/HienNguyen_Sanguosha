import type { Effect, GameState } from 'engine';
import { requireZoneOfKind } from 'engine';
import { seatCardOptions } from './choices';
import { choiceOf, discardMoves, handZoneId, isLiving, ownCards, selectionOf, skillStep } from './skills';
import type { SkillStep } from './skills';

interface CardFromEach {
  // Taken into the owner's hand, or discarded.
  verb: 'take' | 'discard';
  // Whether a card in the Judgment slot may be chosen.
  judgment: boolean;
}

// One card from each of the players in `queue`, one player at a time: an unseen hand card, or a worn or Judgment card the
// owner of the skill chooses. The rest wait in `queue` in the data of the same step, which comes back here with them. A
// player who is out or has no such card is skipped. When the owner is one of them (only to discard), he picks one of his own
// cards, hand and worn, seeing his hand. Null once nobody is left.
export function cardFromEach(state: GameState, step: SkillStep, queue: readonly string[], { verb, judgment }: CardFromEach): Effect[] | null {
  const { owner } = step;
  const own = step.data?.['picked'] as string[] | undefined;
  if (own) return [...discardMoves(state, own), skillStep(owner, step.step, { queue: [...queue] })];
  const toZoneId = verb === 'take' ? handZoneId(state, owner.seatId) : requireZoneOfKind(state.zones, 'discardPile').id;
  for (let i = 0; i < queue.length; i++) {
    const seatId = queue[i];
    if (!isLiving(state, seatId)) continue;
    const next = skillStep(owner, step.step, { queue: queue.slice(i + 1) });
    if (seatId === owner.seatId) {
      const eligibleIds = ownCards(state, seatId, true).map((c) => c.instanceId);
      if (eligibleIds.length > 0) return [selectionOf(state, owner, { of: 'cards', eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: next } })];
      continue;
    }
    const options = seatCardOptions(state, seatId, toZoneId, { judgment });
    if (options.length === 0) continue;
    // Nothing but an unseen hand: there is nothing to choose.
    if (options.length === 1 && options[0].id === 'hand') return [...options[0].effects, next];
    return [choiceOf(state, owner, { verb, options: options.map((o) => ({ ...o, effects: [...o.effects, next] })), targetSeatId: seatId })];
  }
  return null;
}
