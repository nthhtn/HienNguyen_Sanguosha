import type { CardDefinition, PhaseChangedEvent, SkillTrigger, UsedCard } from 'engine';
import { endFlagOf, isInPlay } from 'engine';
import { playColour, toolOnTargets } from '../shared/tools';
import { untargetableBy } from '../shared/abilities';
import { kingdomSize } from '../shared/kingdom';
import { handOf } from '../shared/queries';
import { discardMoves } from '../shared/skills';
import { cardStep } from '../shared/steps';

// The turn flag it leaves: its user may buy an extra turn as the End Phase begins.
const MAY_BUY_TURN = 'threaten-emperor';

const THREATEN_EMPEROR: UsedCard = { as: 'threaten-emperor', colour: 'none', physical: [] };

// Threaten Emperor: a player of a big Kingdom uses it on themself. It ends their Play Phase, and lets them discard a
// hand card at the end of the turn for an extra turn after it (threatenEmperorAsk).
export const threatenEmperorCard: CardDefinition = {
  id: 'threaten-emperor',
  name: 'Threaten Emperor',
  category: 'tool',
  legalPlayTargets: (state, ctx, registry) =>
    kingdomSize(state, ctx.seatId, registry) === 'big' && !untargetableBy(state, ctx.seatId, 'threaten-emperor', registry, playColour(state, ctx, registry))
      ? [[{ kind: 'seat', seatId: ctx.seatId }]]
      : [],
  play: (_state, ctx) => (ctx.respondingTo ? [] : toolOnTargets(ctx.card, ctx.seatId, ctx.targets)),
  onTarget: () => [
    { kind: 'SetTurnFlagEffect', flag: endFlagOf('Play') },
    { kind: 'SetTurnFlagEffect', flag: MAY_BUY_TURN },
  ],
  onStep: (state, step) => {
    if (step.step !== 'threaten-emperor-turn') throw new Error(`Threaten Emperor has no step ${step.step}`);
    const seatId = step.userSeatId;
    return [...discardMoves(state, step.data?.['picked'] as string[]), { kind: 'GrantExtraTurnEffect', seatId, resumeAfterSeatId: seatId, cardId: 'threaten-emperor' }];
  },
};

// The ask, as the End Phase of a turn it took effect in begins, once. None with an empty hand.
export const threatenEmperorAsk: SkillTrigger = {
  point: 'after:PhaseChangedEvent',
  condition: (state, subject) => {
    const { phase, seatId } = subject as PhaseChangedEvent;
    return phase === 'End' && seatId === state.turn.ownerSeatId && !!state.turn.flags?.[MAY_BUY_TURN] && handOf(state, seatId).length > 0 && state.seats.some((s) => s.id === seatId && isInPlay(s));
  },
  effect: (state, subject) => {
    const { seatId } = subject as PhaseChangedEvent;
    return [
      {
        kind: 'OpenSelectionEffect',
        selection: {
          id: `threaten-emperor-${seatId}-${state.log.length}`,
          seatId,
          reason: { kind: 'card-effect', card: THREATEN_EMPEROR, userSeatId: seatId },
          of: 'cards',
          eligibleIds: handOf(state, seatId).map((c) => c.instanceId),
          min: 1,
          max: 1,
          then: { kind: 'card-step', step: cardStep('threaten-emperor-turn', THREATEN_EMPEROR, seatId, { kind: 'seat', seatId }) },
          onCancel: [],
        },
      },
    ];
  },
};
