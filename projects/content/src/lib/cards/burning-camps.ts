import type { CardDefinition, ContentRegistry, GameState, PlayOptionsContext, Target } from 'engine';
import { isAway, livingSeatOrderFrom } from 'engine';
import { playColour, toolOnTargets } from '../shared/tools';
import { untargetableBy } from '../shared/abilities';
import { formationOf } from '../shared/kingdom';

// Whom it burns: the next player at the table and everyone in their formation, in turn order from the user, who
// may be one of them. A player it cannot target (Curtain) is left out.
function burnt(state: GameState, ctx: PlayOptionsContext, registry: ContentRegistry): Target[] {
  const order = livingSeatOrderFrom(state, ctx.seatId);
  const next = order.find((id) => id !== ctx.seatId && !isAway(state, id));
  if (!next) return [];
  const row = formationOf(state, next);
  const colour = playColour(state, ctx, registry);
  return order.filter((id) => row.includes(id) && !untargetableBy(state, id, 'burning-camps', registry, colour)).map((seatId) => ({ kind: 'seat', seatId }));
}

// Burning Camps: 1 fire damage from the user to each target. Its targets are fixed when it is played.
export const burningCampsCard: CardDefinition = {
  id: 'burning-camps',
  name: 'Burning Camps',
  category: 'tool',
  legalPlayTargets: (state, ctx, registry) => {
    const targets = burnt(state, ctx, registry);
    return targets.length > 0 ? [targets] : [];
  },
  play: (_state, ctx) => (ctx.respondingTo ? [] : toolOnTargets(ctx.card, ctx.seatId, ctx.targets)),
  onTarget: (_state, { tool, userSeatId, target }) => {
    const first = tool.physical[0]?.instanceId;
    return [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: userSeatId }, target, amount: 1, nature: 'fire', cause: { ...(first ? { cardInstanceId: first } : {}), card: tool } } }];
  },
};
