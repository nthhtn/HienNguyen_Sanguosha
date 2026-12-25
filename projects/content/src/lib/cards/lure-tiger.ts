import type { CardDefinition, ContentRegistry, GameState, PlayOptionsContext } from 'engine';
import { livingSeatOrderFrom } from 'engine';
import { playColour, toolOnTargets } from '../shared/tools';
import { untargetableBy } from '../shared/abilities';

// The other living seats it may target, in turn order from the user.
function eligibleSeats(state: GameState, ctx: PlayOptionsContext, registry: ContentRegistry): string[] {
  const colour = playColour(state, ctx, registry);
  return livingSeatOrderFrom(state, ctx.seatId).filter((id) => id !== ctx.seatId && !untargetableBy(state, id, 'lure-tiger', registry, colour));
}

// Lure Tiger: 1 or 2 other players. Until the end of the turn each is away from the table (the engine's isAway).
// The user then draws 1, once, whether or not Wuxie cancelled any of it.
export const lureTigerCard: CardDefinition = {
  id: 'lure-tiger',
  name: 'Lure Tiger',
  category: 'tool',
  legalPlayTargets: (state, ctx, registry) => eligibleSeats(state, ctx, registry).map((seatId) => [{ kind: 'seat' as const, seatId }]),
  targetPick: (state, ctx, registry) => {
    const eligibleIds = eligibleSeats(state, ctx, registry);
    return eligibleIds.length > 1 ? { eligibleIds, min: 1, max: 2 } : null;
  },
  play: (state, ctx) => {
    if (ctx.respondingTo || ctx.targets.length === 0) return [];
    // In turn order from the user, whatever order they were picked in.
    const order = livingSeatOrderFrom(state, ctx.seatId);
    const targets = [...ctx.targets].sort((a, b) => order.indexOf(a.seatId) - order.indexOf(b.seatId));
    return [...toolOnTargets(ctx.card, ctx.seatId, targets), { kind: 'DrawCardsEffect', seatId: ctx.seatId, count: 1 }];
  },
  onTarget: (_state, { target }) => [{ kind: 'SetAwayEffect', seatId: target.seatId }],
};
