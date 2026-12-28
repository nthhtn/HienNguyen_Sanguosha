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
  // `extra` is the chosen Kingdom's targets: any of them names it when the user's draw takes effect.
  play: (_state, ctx) => {
    if (ctx.respondingTo) return [];
    const theirs = ctx.targets.filter((t) => t.kind === 'seat' && t.seatId !== ctx.seatId);
    return theirs.length === 0 ? [] : toolOnTargets(ctx.card, ctx.seatId, ctx.targets, theirs);
  },
  onTarget: (state, { tool, userSeatId, target, extra }) => {
    if (target.kind !== 'seat') return [];
    const seat = state.seats.find((s) => s.id === target.seatId && isInPlay(s));
    if (!seat) return [];
    if (seat.id === userSeatId) {
      // Counted now: a player who has started showing the Kingdom since counts too, though they are not a target.
      const kingdom = (extra ?? []).map((t) => (t.kind === 'seat' ? exposedGroup(state, t.seatId) : null)).find((group) => group !== null);
      const count = state.seats.filter((s) => isInPlay(s) && kingdom !== undefined && exposedGroup(state, s.id) === kingdom).length;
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
