import type { CardDefinition, GameState } from 'engine';
import { usedCardKey } from 'engine';
import { playColour, toolOnTargets } from '../shared/tools';
import { otherLivingSeatTargets } from '../shared/queries';
import { untargetableBy } from '../shared/abilities';
import { discardMoves } from '../shared/skills';

// The cards a seat wears.
const wornIds = (state: GameState, seatId: string): string[] => {
  const zoneId = state.seats.find((s) => s.id === seatId)?.equipped.zoneId;
  return state.zones.find((z) => z.id === zoneId)?.cards.map((c) => c.instanceId) ?? [];
};

// Drowning: one other living seat wearing equipment. That seat chooses to
// discard all of it, or take 1 thunder damage from the user. A target that no
// longer wears anything when the Tool takes effect is not affected.
export const drowningCard: CardDefinition = {
  id: 'drowning',
  name: 'Drowning',
  category: 'tool',
  legalPlayTargets: (state, ctx, registry) =>
    otherLivingSeatTargets(state, ctx.seatId).filter(
      ([target]) => target.kind === 'seat' && wornIds(state, target.seatId).length > 0 && !untargetableBy(state, target.seatId, 'drowning', registry, playColour(state, ctx, registry)),
    ),
  play: (_state, ctx) => (ctx.respondingTo || ctx.targets.length === 0 ? [] : toolOnTargets(ctx.card, ctx.seatId, ctx.targets)),
  onTarget: (state, { tool, userSeatId, target }) => {
    if (target.kind !== 'seat') return [];
    const worn = wornIds(state, target.seatId);
    if (worn.length === 0) return [];
    const first = tool.physical[0]?.instanceId;
    return [
      {
        kind: 'OpenChoiceEffect',
        choice: {
          id: `drowning-${usedCardKey(tool)}-${target.seatId}-${state.log.length}`,
          seatId: target.seatId,
          reason: { kind: 'choice', card: tool, userSeatId, targetSeatId: target.seatId },
          verb: 'pick',
          options: [
            { id: 'drowning-discard', shows: { kind: 'label', text: 'Discard All Your Equipment' }, effects: discardMoves(state, worn) },
            {
              id: 'drowning-damage',
              shows: { kind: 'label', text: 'Take 1 Thunder Damage' },
              effects: [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: userSeatId }, target, amount: 1, nature: 'thunder', cause: { ...(first ? { cardInstanceId: first } : {}), card: tool } } }],
            },
          ],
        },
      },
    ];
  },
};
