import type { CardDefinition, Target } from 'engine';
import { isChained, isInPlay } from 'engine';
import { playColour, toolOnTargets } from '../shared/tools';
import { untargetableBy } from '../shared/abilities';
import { seatsOfSize } from '../shared/kingdom';
import { recastEffects } from './chains';

// Fight Together (spec "Fight Together"): a Tool at all players of big Kingdoms, or at all players of
// small ones (the user included when it is in that group). Each target in turn: unchained becomes
// chained, a chained one draws 1. Or Recast (no target), which a conversion is not offered.
export const fightTogetherCard: CardDefinition = {
  id: 'fight-together',
  name: 'Fight Together',
  category: 'tool',
  recastable: true,
  legalPlayTargets: (state, ctx, registry) => {
    const recast: Target[][] = ctx.via ? [] : [[]];
    const colour = playColour(state, ctx, registry);
    const groups = (['big', 'small'] as const).map((size) =>
      seatsOfSize(state, size, ctx.seatId, registry)
        .filter((id) => !untargetableBy(state, id, 'fight-together', registry, colour))
        .map((seatId): Target => ({ kind: 'seat', seatId }))
    );
    // An empty group is left out: a play with no target is the Recast.
    return [...recast, ...groups.filter((targets) => targets.length > 0)];
  },
  play: (_state, ctx) => {
    if (ctx.respondingTo) return [];
    return ctx.targets.length === 0 ? recastEffects(ctx.seatId) : toolOnTargets(ctx.card, ctx.seatId, ctx.targets);
  },
  onTarget: (state, { target }) => {
    if (target.kind !== 'seat' || !state.seats.some((s) => s.id === target.seatId && isInPlay(s))) return [];
    return isChained(state, target.seatId)
      ? [{ kind: 'DrawCardsEffect', seatId: target.seatId, count: 1 }]
      : [{ kind: 'SetChainedEffect', seatId: target.seatId, chained: true }];
  },
};
