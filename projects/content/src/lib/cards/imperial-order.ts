import type { CardDefinition, ChoiceOption, ContentRegistry, Effect, GameState, PlayOptionsContext, Target } from 'engine';
import { livingSeatOrderFrom, revealBlockedFor, usedCardKey } from 'engine';
import { playColour, toolOnTargets } from '../shared/tools';
import { untargetableBy } from '../shared/abilities';
import { exposedGroup } from '../shared/kingdom';
import { discardMoves, ownCards } from '../shared/skills';

// Every player with no Kingdom shown it may target, in turn order from the user, who may be one of them.
function unshown(state: GameState, ctx: PlayOptionsContext, registry: ContentRegistry): Target[] {
  const colour = playColour(state, ctx, registry);
  return livingSeatOrderFrom(state, ctx.seatId)
    .filter((id) => exposedGroup(state, id) === null && !untargetableBy(state, id, 'imperial-order', registry, colour))
    .map((seatId) => ({ kind: 'seat', seatId }));
}

const REVEAL_LABELS = { main: 'Reveal Main General, Draw 1', deputy: 'Reveal Deputy General, Draw 1' } as const;

// Imperial Order: each target reveals a General then draws 1, discards an Equipment card (from the hand or worn), or
// loses 1 HP. A target who shows a Kingdom by the time it is reached is passed over. The choice is secret: with no
// Equipment its discard is disabled, which would tell the others about the hand.
export const imperialOrderCard: CardDefinition = {
  id: 'imperial-order',
  name: 'Imperial Order',
  category: 'tool',
  legalPlayTargets: (state, ctx, registry) => {
    const targets = unshown(state, ctx, registry);
    return targets.length > 0 ? [targets] : [];
  },
  play: (_state, ctx) => (ctx.respondingTo ? [] : toolOnTargets(ctx.card, ctx.seatId, ctx.targets)),
  onTarget: (state, { tool, userSeatId, target }, registry) => {
    const { seatId } = target;
    const seat = state.seats.find((s) => s.id === seatId);
    if (!seat?.generals || exposedGroup(state, seatId) !== null) return [];
    const { generals } = seat;
    const key = `imperial-order-${usedCardKey(tool)}-${seatId}-${state.log.length}`;
    const slots = revealBlockedFor(state, seatId, registry) ? [] : (['main', 'deputy'] as const).filter((slot) => generals[slot] && !generals[slot].revealed);
    const equipment = ownCards(state, seatId, true).filter((c) => registry.cards.get(c.definitionId)?.category === 'equipment').map((c) => c.instanceId);
    const discard: Effect[] =
      equipment.length <= 1
        ? discardMoves(state, equipment)
        : [{ kind: 'OpenSelectionEffect', selection: { id: `${key}-discard`, seatId, reason: { kind: 'card-effect', card: tool, userSeatId }, of: 'cards', eligibleIds: equipment, min: 1, max: 1, then: { kind: 'discard' } } }];
    const options: ChoiceOption[] = [
      ...slots.map((slot): ChoiceOption => ({
        id: `order-reveal-${slot}`,
        shows: { kind: 'label', text: REVEAL_LABELS[slot] },
        effects: [{ kind: 'RevealGeneralEffect', seatId, slot }, { kind: 'DrawCardsEffect', seatId, count: 1 }],
      })),
      { id: 'order-discard', shows: { kind: 'label', text: 'Discard an Equipment Card' }, effects: discard, ...(equipment.length > 0 ? {} : { disabled: true as const }) },
      { id: 'order-lose-hp', shows: { kind: 'label', text: 'Lose 1 HP' }, effects: [{ kind: 'LoseHpEffect', seatId, amount: 1 }] },
    ];
    return [{ kind: 'OpenChoiceEffect', choice: { id: key, seatId, reason: { kind: 'choice', card: tool, userSeatId, targetSeatId: seatId }, verb: 'pick', secret: true, options } }];
  },
};
