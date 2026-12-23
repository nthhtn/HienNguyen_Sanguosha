import type { Effect, PhaseChangedEvent, SkillDefinition } from 'engine';
import type { GeneralSkillSet } from './types';
import { ask, discardMoves, draw, isLiving, on, ownCards, selectionOf, skillStep, used } from '../shared/skills';
import { handOf } from '../shared/queries';
import { colourFor } from '../shared/suits';

// The OKF 2014 Generals' skills (OKF 2014 rules specs in docs/superpowers/specs/). Every skill acts for the `owner`
// the engine passes in, as the earlier OKF ones do.

// Cautious Action (Gu Yong, active, any number of times in his Play Phase): he discards 2 cards (hand or equipment) and draws 1.
export const cautiousAction: SkillDefinition = {
  id: 'cautious-action',
  active: {
    canUse: (state, { seatId }) => ownCards(state, seatId, true).length >= 2,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'cards', eligibleIds: ownCards(state, seatId, true).map((c) => c.instanceId), min: 2, max: 2, then: { kind: 'skill-step', step: skillStep(owner, 'discarded') }, onCancel: [] }),
    ],
  },
  onStep: (state, step) => [...discardMoves(state, (step.data?.['picked'] as string[] | undefined) ?? []), draw(step.owner.seatId, 1)],
};

// Uphold Unity (Gu Yong, may): when his End Phase begins and he holds a hand card, he may show his whole hand. If every card
// is the same colour, he picks up to X seats (himself too), X being the cards shown, and each draws 1 card, in turn order from him.
export const upholdUnity: SkillDefinition = {
  id: 'uphold-unity',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'End' && event.seatId === owner.seatId && isLiving(state, owner.seatId) && handOf(state, owner.seatId).length > 0,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'show')])],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'show') {
      const hand = handOf(state, owner.seatId);
      const shown = hand.map((c): Effect => ({ kind: 'ShowCardEffect', seatId: owner.seatId, cardInstanceId: c.instanceId, abilityId: owner.skillId }));
      const oneColour = new Set(hand.map((c) => colourFor(state, owner.seatId, c, registry!))).size === 1;
      if (!oneColour) return [...shown, used(owner, 'mixed')];
      const living = state.seats.filter((s) => !s.eliminated).map((s) => s.id);
      return [
        ...shown,
        selectionOf(state, owner, { of: 'seats', eligibleIds: living, min: 1, max: Math.min(hand.length, living.length), then: { kind: 'skill-step', step: skillStep(owner, 'deal') }, onCancel: [] }),
      ];
    }
    // 'deal': the picked seats draw in turn order, starting with his own.
    const picked = new Set((step.data?.['picked'] as string[] | undefined) ?? []);
    const from = state.seats.findIndex((s) => s.id === owner.seatId);
    const order = [...state.seats.slice(from), ...state.seats.slice(0, from)];
    return order.filter((s) => !s.eliminated && picked.has(s.id)).flatMap((s): Effect[] => [used(owner, 'dealt', s.id), draw(s.id, 1)]);
  },
};

export const OKF_2014_GENERALS: GeneralSkillSet[] = [{ id: 'gu-yong', skills: [cautiousAction, upholdUnity] }];
