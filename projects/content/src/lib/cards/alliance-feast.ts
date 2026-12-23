import type { CardDefinition, GameState, Target } from 'engine';
import { isChained, isInPlay, livingSeatOrderFrom, usedCardKey } from 'engine';
import { playColour, toolOnTargets } from '../shared/tools';
import { untargetableBy } from '../shared/abilities';
import { exposedGroup } from '../shared/kingdom';

// Living players other than `userSeatId` showing a Kingdom other than theirs, by Kingdom (exposedGroup), in turn order.
const otherKingdoms = (state: GameState, userSeatId: string): Map<string, string[]> => {
  const mine = exposedGroup(state, userSeatId);
  const kingdoms = new Map<string, string[]>();
  if (mine === null) return kingdoms;
  for (const seatId of livingSeatOrderFrom(state, userSeatId).slice(1)) {
    const group = exposedGroup(state, seatId);
    if (group !== null && group !== mine) kingdoms.set(group, [...(kingdoms.get(group) ?? []), seatId]);
  }
  return kingdoms;
};

const toTarget = (seatId: string): Target => ({ kind: 'seat', seatId });

// Alliance Feast (spec "Alliance Feast"): a user showing a Kingdom chooses another shown Kingdom; the targets are
// the user, then its players. The user draws as many cards as it has living players; then each of them recovers
// 1 HP, or draws 1 and is unchained.
export const allianceFeastCard: CardDefinition = {
  id: 'alliance-feast',
  name: 'Alliance Feast',
  category: 'tool',
  legalPlayTargets: (state, ctx, registry) => {
    const colour = playColour(state, ctx, registry);
    const canTarget = (seatId: string) => !untargetableBy(state, seatId, 'alliance-feast', registry, colour);
    // A Kingdom none of whose players can be targeted is left out: the list could not name it.
    return [...otherKingdoms(state, ctx.seatId).values()]
      .map((members) => members.filter(canTarget))
      .filter((members) => members.length > 0)
      .map((members) => [...(canTarget(ctx.seatId) ? [ctx.seatId] : []), ...members].map(toTarget));
  },
  play: (state, ctx) => {
    if (ctx.respondingTo) return [];
    const named = ctx.targets.find((t) => t.kind === 'seat' && t.seatId !== ctx.seatId);
    if (named?.kind !== 'seat') return [];
    // The whole Kingdom rides along, untargetable players too: the user's draw counts them.
    const group = exposedGroup(state, named.seatId);
    const members = [...otherKingdoms(state, ctx.seatId)].find(([kingdom]) => kingdom === group)?.[1] ?? [];
    return toolOnTargets(ctx.card, ctx.seatId, ctx.targets, members.map(toTarget));
  },
  onTarget: (state, { tool, userSeatId, target, extra }) => {
    if (target.kind !== 'seat') return [];
    const seat = state.seats.find((s) => s.id === target.seatId && isInPlay(s));
    if (!seat) return [];
    if (seat.id === userSeatId) {
      const count = (extra ?? []).filter((t) => t.kind === 'seat' && state.seats.some((s) => s.id === t.seatId && isInPlay(s))).length;
      return count > 0 ? [{ kind: 'DrawCardsEffect', seatId: userSeatId, count }] : [];
    }
    return [
      {
        kind: 'OpenChoiceEffect',
        choice: {
          id: `alliance-feast-${usedCardKey(tool)}-${seat.id}-${state.log.length}`,
          seatId: seat.id,
          reason: { kind: 'choice', card: tool, userSeatId, targetSeatId: seat.id },
          verb: 'pick',
          options: [
            {
              id: 'feast-recover',
              shows: { kind: 'label', text: 'Recover 1 HP' },
              effects: [{ kind: 'HealEffect', target, amount: 1, source: userSeatId }],
              ...(seat.combinedHp < seat.maxCombinedHp ? {} : { disabled: true as const }),
            },
            {
              id: 'feast-draw',
              shows: { kind: 'label', text: 'Draw 1 Card and Unchain' },
              effects: [
                { kind: 'DrawCardsEffect', seatId: seat.id, count: 1 },
                ...(isChained(state, seat.id) ? [{ kind: 'SetChainedEffect' as const, seatId: seat.id, chained: false }] : []),
              ],
            },
          ],
        },
      },
    ];
  },
};
