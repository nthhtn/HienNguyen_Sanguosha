import { borrowedCards, usesACard, cardBarredAsSelf, type ContentRegistry, type Effect, type GameState, type PhaseChangedEvent, type PhaseSkippedEvent, type SkillDefinition, type AbilityOwner, type GeneralOwner, type CardPlayedEvent, type DamageDealtEvent, type SkillTrigger, type Target, NO_TOOLS_FLAG } from 'engine';
import { abilityKey, actedOn, askAtStep, atStep, type CardStep } from '../shared/steps';
import { recastEffects } from '../cards/chains';
import { seatGender } from '../shared/gender';
import { seatCardOptions } from '../shared/choices';
import { duelCard } from '../cards/duel';
import { lordAnswerStep, lordAnswerTrigger } from '../shared/lordAnswer';
import { seatForce } from '../shared/force';
import { colourFor, suitOf } from '../shared/suits';
import type { GeneralSkillSet } from './types';
import { ask, choiceOf, discardMoves, draw, heal, on, ownCards, skillDamage, equipZoneId, handZoneId, isLiving, otherLivingSeatIds, selectionOf, skillStep, used } from '../shared/skills';
import { inAttackRange, handOf, isShaCard, seatDistance } from '../shared/queries';

// The OKF 2015 Generals' skills (OKF 2015 rules specs in docs/superpowers/specs/). Every skill acts for the `owner`
// the engine passes in, as the earlier OKF ones do.

const wornBy = (state: GameState, seatId: string) => state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? [];
const inRangeCount = (state: GameState, seatId: string, registry: ContentRegistry) =>
  otherLivingSeatIds(state, seatId).filter((id) => inAttackRange(state, seatId, id, registry)).length;

// Stabilize the Nation (Zhu Zhi, active, once per Play Phase): another seat takes 1 of the cards it wears back into its hand.
// If that leaves fewer players in that seat's attack range, he draws 1.
export const stabilizeTheNation: SkillDefinition = {
  id: 'stabilize-the-nation',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => isLiving(state, seatId) && otherLivingSeatIds(state, seatId).some((id) => wornBy(state, id).length > 0),
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, seatId).filter((id) => wornBy(state, id).length > 0), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'pick') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'pick') {
      const target = (step.data?.['picked'] as string[] | undefined)?.[0];
      if (!target) return [];
      const before = inRangeCount(state, target, registry!);
      const hand = handZoneId(state, target);
      return [
        choiceOf(state, owner, {
          verb: 'pick',
          targetSeatId: target,
          options: wornBy(state, target).map((card) => ({
            id: card.instanceId,
            shows: { kind: 'card' as const, card },
            effects: [used(owner, 'returned', target, card.instanceId), { kind: 'MoveCardEffect', cardInstanceId: card.instanceId, toZoneId: hand } as Effect, skillStep(owner, 'check', { target, before })],
          })),
        }),
      ];
    }
    // 'check': the card is back in its owner's hand.
    const target = step.data?.['target'] as string;
    const before = step.data?.['before'] as number;
    return isLiving(state, target) && inRangeCount(state, target, registry!) < before ? [draw(owner.seatId, 1)] : [];
  },
};

// Determination (Zhang Yi, compulsory): while he has exactly 1 HP, each Shan in his hand is only a Sha.
const determined = (state: GameState, seatId: string) => state.seats.find((s) => s.id === seatId)?.combinedHp === 1;
export const determination: SkillDefinition = {
  id: 'determination',
  compulsory: true,
  modifiers: { cardOnlyAs: (state, seatId, card) => (card.definitionId === 'shan' && determined(state, seatId) ? 'sha' : undefined) },
  conversions: [{ id: 'shan-as-sha', as: 'sha', cards: 1, accepts: (card, state, seatId) => card.definitionId === 'shan' && determined(state, seatId), when: 'both' }],
};

// Warrior's Regret (Zhang Yi, active, once per Play Phase): he and another seat each pick a hand card unseen, then both are
// shown. His Sha against anything but a Shan: the Sha is discarded and he deals 1 damage. Anything but a Sha against a Shan:
// his card is discarded and he takes 1 of that seat's cards (hand or equipment).
const findCard = (state: GameState, id: unknown) => state.zones.flatMap((z) => z.cards).find((c) => c.instanceId === id);
export const warriorsRegret: SkillDefinition = {
  id: 'warriors-regret',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => isLiving(state, seatId) && handOf(state, seatId).length > 0 && otherLivingSeatIds(state, seatId).some((id) => handOf(state, id).length > 0),
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, seatId).filter((id) => handOf(state, id).length > 0), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'mine') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    const hand = (seatId: string) => handOf(state, seatId).map((c) => c.instanceId);
    if (step.step === 'mine') {
      const target = picked[0];
      if (!target || hand(owner.seatId).length === 0) return [];
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: hand(owner.seatId), min: 1, max: 1, targetSeatId: target, then: { kind: 'skill-step', step: skillStep(owner, 'theirs', { target }) }, onCancel: [] })];
    }
    const target = step.data?.['target'] as string;
    if (step.step === 'theirs') {
      const mine = picked[0];
      if (!mine || !isLiving(state, target) || hand(target).length === 0) return [];
      return [selectionOf(state, owner, { seatId: target, targetSeatId: target, of: 'cards', eligibleIds: hand(target), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'show', { target, mine }) } })];
    }
    if (step.step === 'show') {
      const mine = findCard(state, step.data?.['mine']);
      const theirs = findCard(state, picked[0]);
      if (!mine || !theirs || !isLiving(state, owner.seatId) || !isLiving(state, target)) return [];
      const shown: Effect[] = [
        used(owner, 'showed', target),
        { kind: 'ShowCardEffect', seatId: owner.seatId, cardInstanceId: mine.instanceId, abilityId: owner.skillId },
        { kind: 'ShowCardEffect', seatId: target, cardInstanceId: theirs.instanceId, abilityId: owner.skillId },
      ];
      const isSha = (mine.definitionId === 'shan' && determined(state, owner.seatId)) || (isShaCard(registry!, mine.definitionId) && !cardBarredAsSelf(state, owner.seatId, mine, registry!));
      const isShan = theirs.definitionId === 'shan' && !cardBarredAsSelf(state, target, theirs, registry!);
      if (isSha === isShan) return shown;
      const discard = discardMoves(state, [mine.instanceId]);
      return isSha ? [...shown, ...discard, skillDamage(owner, target)] : [...shown, ...discard, skillStep(owner, 'take', { target })];
    }
    // 'take': his card is in the discard pile.
    if (!isLiving(state, owner.seatId) || !isLiving(state, target)) return [];
    const options = seatCardOptions(state, target, handZoneId(state, owner.seatId), { judgment: false });
    return options.length === 0 ? [] : [choiceOf(state, owner, { verb: 'take', targetSeatId: target, options })];
  },
};

// Collect Firewood (Lady Xiahou, may): when another seat's End Phase begins and it holds as many hand cards as she does,
// she may have both of them draw 1.
export const collectFirewood: SkillDefinition = {
  id: 'collect-firewood',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) =>
        event.phase === 'End' && event.seatId !== owner.seatId && isLiving(state, owner.seatId) && isLiving(state, event.seatId) && handOf(state, owner.seatId).length === handOf(state, event.seatId).length,
      effect: (_state, event, owner) => [ask(owner, [used(owner, 'drew', event.seatId), draw(owner.seatId, 1), draw(event.seatId, 1)])],
    }),
  ],
};

// Bird Song (Lady Xiahou): in her Play Phase she may recast a Sha, any number of times. When that phase ends, having recast
// 2 or more this way, she may have 1 male player draw 2.
function recastThisPhase(state: GameState, seatId: string): number {
  let count = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'PhaseChangedEvent' && entry.phase === 'Play' && entry.seatId === seatId) break;
    if (entry.kind === 'AbilityUsedEvent' && entry.abilityId === 'bird-song' && entry.outcome === 'recast') count++;
  }
  return count;
}
const shaIn = (state: GameState, seatId: string, registry: ContentRegistry) => handOf(state, seatId).filter((c) => isShaCard(registry, c.definitionId)).map((c) => c.instanceId);
const maleSeats = (state: GameState, registry: ContentRegistry) => state.seats.filter((s) => !s.eliminated && seatGender(state, s.id, registry) === 'male').map((s) => s.id);
const songOver = (state: GameState, event: { seatId: string; phase: string }, seatId: string, registry: ContentRegistry) =>
  event.phase === 'Discard' && event.seatId === seatId && isLiving(state, seatId) && recastThisPhase(state, seatId) >= 2 && maleSeats(state, registry).length > 0;
const reward = (state: GameState, owner: GeneralOwner, registry: ContentRegistry): Effect[] => [
  ask(owner, [selectionOf(state, owner, { of: 'seats', eligibleIds: maleSeats(state, registry), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'reward') }, onCancel: [] })]),
];
export const birdSong: SkillDefinition = {
  id: 'bird-song',
  active: {
    canUse: (state, { seatId }, registry) => isLiving(state, seatId) && shaIn(state, seatId, registry).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, { of: 'cards', eligibleIds: shaIn(state, seatId, registry), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'recast') }, onCancel: [] }),
    ],
  },
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner, registry) => songOver(state, event, owner.seatId, registry),
      effect: (state, _event, owner, registry) => reward(state, owner as GeneralOwner, registry),
    }),
    on<PhaseSkippedEvent>('after:PhaseSkippedEvent', {
      condition: (state, event, owner, registry) => songOver(state, event, owner.seatId, registry),
      effect: (state, _event, owner, registry) => reward(state, owner as GeneralOwner, registry),
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    if (picked.length !== 1) return [];
    if (step.step === 'reward') return isLiving(state, picked[0]) ? [used(owner, 'rewarded', picked[0]), draw(picked[0], 2)] : [];
    return [...discardMoves(state, picked), used(owner, 'recast'), ...recastEffects(owner.seatId)];
  },
};

// Harbor Suspicion (Gongsun Yuan, active, once per Play Phase): he shows his hand. With both colours in it he discards one
// colour, takes 1 card from each of up to that many other seats, and loses 1 HP if he took 2 or more.
const handOfColour = (state: GameState, seatId: string, colour: string, registry: ContentRegistry) =>
  handOf(state, seatId).filter((c) => colourFor(state, seatId, c, registry) === colour).map((c) => c.instanceId);
const holding = (state: GameState, seatId: string) => seatCardOptions(state, seatId, handZoneId(state, seatId), { judgment: false }).length > 0;
export const harborSuspicion: SkillDefinition = {
  id: 'harbor-suspicion',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => isLiving(state, seatId) && handOf(state, seatId).length > 0,
    start: (state, { seatId, owner }, registry) => {
      const shown = handOf(state, seatId).map((c): Effect => ({ kind: 'ShowCardEffect', seatId, cardInstanceId: c.instanceId, abilityId: owner.skillId }));
      const colours = (['red', 'black'] as const).filter((colour) => handOfColour(state, seatId, colour, registry).length > 0);
      if (colours.length < 2) return [used(owner, 'mixed'), ...shown];
      return [
        ...shown,
        choiceOf(state, owner, {
          verb: 'pick',
          options: colours.map((colour) => ({
            id: `suspicion-${colour}`,
            shows: { kind: 'label' as const, text: colour === 'red' ? 'Discard the Red Cards' : 'Discard the Black Cards' },
            effects: [skillStep(owner, 'discard', { colour })],
          })),
        }),
      ];
    },
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    if (step.step === 'discard') {
      const cards = handOfColour(state, owner.seatId, step.data?.['colour'] as string, registry!);
      if (cards.length === 0) return [];
      return [used(owner, 'discarded'), ...discardMoves(state, cards), skillStep(owner, 'aim', { count: cards.length })];
    }
    if (step.step === 'aim') {
      const eligibleIds = otherLivingSeatIds(state, owner.seatId).filter((id) => holding(state, id));
      const max = Math.min(step.data?.['count'] as number, eligibleIds.length);
      return max === 0 ? [] : [selectionOf(state, owner, { of: 'seats', eligibleIds, min: 1, max, then: { kind: 'skill-step', step: skillStep(owner, 'start') }, onCancel: [] })];
    }
    // 'start' orders the picked seats in turn order from him; 'take' takes from one at a time.
    const from = state.seats.findIndex((s) => s.id === owner.seatId);
    const queue =
      step.step === 'start'
        ? [...state.seats.slice(from), ...state.seats.slice(0, from)].filter((s) => picked.includes(s.id)).map((s) => s.id)
        : (step.data?.['queue'] as string[]);
    const taken = (step.data?.['taken'] as number | undefined) ?? 0;
    if (!isLiving(state, owner.seatId)) return [];
    const at = queue.findIndex((id) => isLiving(state, id) && holding(state, id));
    if (at < 0) return taken >= 2 ? [used(owner, 'lost'), { kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: owner.skillId }] : [];
    const target = queue[at];
    return [
      choiceOf(state, owner, {
        verb: 'take',
        targetSeatId: target,
        options: seatCardOptions(state, target, handZoneId(state, owner.seatId), { judgment: false }).map((option) => ({
          ...option,
          effects: [...option.effects, skillStep(owner, 'take', { queue: queue.slice(at + 1), taken: taken + 1 })],
        })),
      }),
    ];
  },
};

// Battle's End (Liu Chen, active, Play Phase): his whole hand is used as a Duel. Once it has resolved, he and each seat it
// damaged draw 1. Having drawn 2 or more this way in the turn, the skill is off.
const BATTLE_OFF = (seatId: string) => `battles-end-off:${seatId}`;
const battleKey = (seatId: string) => `battles-end:${seatId}`;
const duelTargets = (state: GameState, seatId: string, registry: ContentRegistry) =>
  (duelCard.legalPlayTargets!(state, { seatId, cardInstanceId: handOf(state, seatId)[0]?.instanceId ?? '' }, registry) as Target[][]).flatMap((list) => list.map((t) => (t.kind === 'seat' ? t.seatId : '')));
export const battlesEnd: SkillDefinition = {
  id: 'battles-end',
  active: {
    canUse: (state, { seatId }, registry) =>
      isLiving(state, seatId) && !state.turn.flags?.[BATTLE_OFF(seatId)] && !state.turn.flags?.[NO_TOOLS_FLAG] && handOf(state, seatId).length > 0 && duelTargets(state, seatId, registry).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: duelTargets(state, seatId, registry), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'duel') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'duel') {
      const target = (step.data?.['picked'] as string[] | undefined)?.[0];
      const hand = handOf(state, owner.seatId);
      if (!target || hand.length === 0) return [];
      const colours = new Set(hand.map((c) => colourFor(state, owner.seatId, c, registry!)));
      return [
        used(owner, 'duelled', target),
        { kind: 'UseCardEffect', seatId: owner.seatId, card: { as: 'duel', colour: colours.size === 1 ? [...colours][0] : 'none', physical: hand }, targets: [{ kind: 'seat', seatId: target }] },
        skillStep(owner, 'draw', { since: state.log.length, first: hand[0].instanceId }),
      ];
    }
    // 'draw': the Duel has resolved.
    const damaged = state.log
      .slice(step.data?.['since'] as number)
      .filter((e): e is DamageDealtEvent => e.kind === 'DamageDealtEvent' && e.damage.cause?.cardInstanceId === step.data?.['first'])
      .map((e) => (e.damage.target.kind === 'seat' ? e.damage.target.seatId : ''));
    const drawers = [owner.seatId, ...damaged].filter((id) => isLiving(state, id));
    const own = drawers.filter((id) => id === owner.seatId).length;
    const total = (state.turn.abilityUses?.[battleKey(owner.seatId)] ?? 0) + own;
    return [
      ...drawers.map((id) => draw(id, 1)),
      { kind: 'IncrementEffect', scope: 'turn', key: battleKey(owner.seatId), by: own },
      ...(total >= 2 ? [{ kind: 'SetTurnFlagEffect', flag: BATTLE_OFF(owner.seatId) } as Effect] : []),
    ];
  },
};

// Rally to the King (Liu Chen, Lord skill): when he is to answer with a Sha and does not, he may discard 1 card to have the
// other Shu seats asked for one, as Fierce General does; the seat that provides it draws 1.
const RALLY = { cardId: 'sha', force: 'Shu' } as const;
const rallyPaid = (windowId: string) => `rally:${windowId}`;
const rallyAsked = (seatId: string) => `rally-asked:${seatId}`;
const unask = (state: GameState): Effect[] =>
  state.seats.filter((s) => state.turn.flags?.[rallyAsked(s.id)]).map((s): Effect => ({ kind: 'SetTurnFlagEffect', flag: rallyAsked(s.id), value: false }));
const rallyWindow = lordAnswerTrigger(RALLY);
export const rallyToTheKing: SkillDefinition = {
  id: 'rally-to-the-king',
  lord: true,
  triggers: [
    { ...rallyWindow, condition: (state, event, owner, registry) => ownCards(state, owner!.seatId, true).length > 0 && rallyWindow.condition!(state, event, owner, registry) } as SkillTrigger,
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) =>
        !!event.inResponseTo && event.seatId !== owner.seatId && !!state.turn.flags?.[rallyAsked(event.seatId)] && seatForce(state, event.seatId, registry) === RALLY.force,
      effect: (_state, event, owner) => [{ kind: 'SetTurnFlagEffect', flag: rallyAsked(event.seatId), value: false }, used(owner, 'answered', event.seatId), draw(event.seatId, 1)],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const template = step.data?.['template'] as { id: string } | undefined;
    const original = step.data?.['original'] as Effect;
    if (!template) return [];
    if (step.step === 'lord-answer') {
      if (!state.turn.flags?.[rallyPaid(template.id)]) {
        return ownCards(state, owner.seatId, true).length === 0 ? [original] : [ask(owner, [skillStep(owner, 'pay', step.data)], [original])];
      }
      // Paid: the next Shu seat holding a Sha is asked, and marked so that its answer draws.
      return (lordAnswerStep(RALLY)(state, step, registry!) as Effect[]).flatMap((effect): Effect[] =>
        effect.kind === 'OpenResponseEffect' ? [...unask(state), { kind: 'SetTurnFlagEffect', flag: rallyAsked(effect.pendingResponse.respondingSeatId) }, effect] : [...unask(state), effect],
      );
    }
    if (step.step === 'pay') {
      const eligibleIds = ownCards(state, owner.seatId, true).map((c) => c.instanceId);
      return [selectionOf(state, owner, { of: 'cards', eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'paid', step.data) }, onCancel: [original] })];
    }
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    if (picked.length !== 1) return [original];
    const { picked: _picked, ...rest } = step.data as Record<string, unknown>;
    return [...discardMoves(state, picked), used(owner, 'rallied'), { kind: 'SetTurnFlagEffect', flag: rallyPaid(template.id) }, skillStep(owner, 'lord-answer', rest)];
  },
};

// Expand and Recover (Cao Rui, may): after he takes damage, a seat of his choice performs a judgment. Red: it recovers 1;
// black: it draws as many cards as the damage.
export const expandAndRecover: SkillDefinition = {
  id: 'expand-and-recover',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (_state, event, owner) => [ask(owner, [skillStep(owner, 'aim', { amount: event.damage.amount })])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const amount = step.data?.['amount'] as number;
    if (step.step === 'aim') {
      const eligibleIds = state.seats.filter((s) => isLiving(state, s.id)).map((s) => s.id);
      return [selectionOf(state, owner, { of: 'seats', eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'judge', { amount }) }, onCancel: [] })];
    }
    const target = (step.data?.['picked'] as string[] | undefined)?.[0];
    if (!target || !isLiving(state, target)) return [];
    return [used(owner, 'judged', target), { kind: 'JudgeEffect', seatId: target, reader: { kind: 'skill', owner }, data: { target, amount } }];
  },
  onJudged: (state, { judged, data, done }, registry) => {
    const target = data?.['target'] as string;
    if (!isLiving(state, target)) return [done];
    return [done, colourFor(state, target, judged, registry) === 'red' ? heal(target) : draw(target, data?.['amount'] as number)];
  },
};

// Clear Insight (Cao Rui, may): as his Play Phase starts, he gives all his hand cards to another seat; his turn ends at once
// and that seat takes a Play Phase.
export const clearInsight: SkillDefinition = {
  id: 'clear-insight',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Play' && event.seatId === owner.seatId && handOf(state, owner.seatId).length > 0 && otherLivingSeatIds(state, owner.seatId).length > 0,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'aim')])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (step.step === 'aim') {
      return [selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, owner.seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'give') }, onCancel: [] })];
    }
    const target = (step.data?.['picked'] as string[] | undefined)?.[0];
    const hand = handOf(state, owner.seatId);
    if (!target || !isLiving(state, target) || hand.length === 0) return [];
    const toZoneId = handZoneId(state, target);
    return [
      used(owner, 'given', target),
      ...hand.map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId })),
      { kind: 'CutShortTurnEffect', extraSeatId: target, playPhaseOnly: true },
    ];
  },
};

// Rise and Decline (Cao Rui, Lord skill, once per game): as his dying round starts, each other Wei seat may, in turn order,
// have him recover 1; then each of those that did takes 1 damage.
const RISE_MARK = 'rise-and-decline-used';
export const riseAndDecline: SkillDefinition = {
  id: 'rise-and-decline',
  lord: true,
  limited: true,
  triggers: [
    on<Extract<Effect, { kind: 'DyingEffect' }>>('before:DyingEffect', {
      condition: (state, dying, owner, registry) =>
        dying.entering === true && dying.seatId === owner.seatId && !(dying.acted ?? []).includes(abilityKey(owner)) &&
        !state.seats.find((s) => s.id === owner.seatId)?.marks?.[RISE_MARK] &&
        otherLivingSeatIds(state, owner.seatId).some((id) => seatForce(state, id, registry!) === 'Wei'),
      effect: (_state, dying, owner): Effect[] => {
        const passed = { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] };
        return [ask(owner, [{ kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key: RISE_MARK, by: 1 }, skillStep(owner, 'start', { passed })], [passed])];
      },
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const passed = step.data?.['passed'] as Effect;
    const helped = (step.data?.['helped'] as string[] | undefined) ?? [];
    const from = state.seats.findIndex((s) => s.id === owner.seatId);
    const queue =
      step.step === 'start'
        ? [...state.seats.slice(from + 1), ...state.seats.slice(0, from)].map((s) => s.id).filter((id) => seatForce(state, id, registry!) === 'Wei')
        : (step.data?.['queue'] as string[]);
    const at = queue.findIndex((id) => isLiving(state, id));
    if (at < 0) return [...helped.filter((id) => isLiving(state, id)).map((id): Effect => ({ kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId: id }, amount: 1, nature: 'normal', cause: { skillId: owner.skillId } } })), passed];
    const seatId = queue[at];
    const rest = queue.slice(at + 1);
    return [
      ...(step.step === 'start' ? [used(owner, 'called')] : []),
      choiceOf(state, owner, {
        seatId,
        targetSeatId: seatId,
        verb: 'pick',
        options: [
          { id: 'rise-heal', shows: { kind: 'label', text: 'Let Cao Rui Recover HP, Then Take Damage' }, effects: [heal(owner.seatId, 1, seatId), skillStep(owner, 'next', { passed, queue: rest, helped: [...helped, seatId] })] },
          { id: 'decline', shows: { kind: 'decline' }, effects: [skillStep(owner, 'next', { passed, queue: rest, helped })] },
        ],
      }),
    ];
  },
};

// Banquet of Treachery (Sun Xiu, active, once per Play Phase): another seat with cards discards 1, or gives him all its
// equipment and he loses this skill (a seat mark).
const BANQUET_LOST = 'banquet-lost';
const banquetLost = (state: GameState, seatId: string) => !!state.seats.find((s) => s.id === seatId)?.marks?.[BANQUET_LOST];
const banquetTargets = (state: GameState, seatId: string) => otherLivingSeatIds(state, seatId).filter((id) => ownCards(state, id, true).length > 0);
export const banquetOfTreachery: SkillDefinition = {
  id: 'banquet-of-treachery',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => isLiving(state, seatId) && !banquetLost(state, seatId) && banquetTargets(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: banquetTargets(state, seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'aim') }, onCancel: [] }),
    ],
  },
  onStep: (state, step) => {
    const { owner } = step;
    const target = (step.data?.['target'] as string | undefined) ?? (step.data?.['picked'] as string[] | undefined)?.[0];
    if (!target || !isLiving(state, target)) return [];
    const worn = state.zones.find((z) => z.id === equipZoneId(state, target))?.cards ?? [];
    const discard = selectionOf(state, owner, { seatId: target, targetSeatId: target, of: 'cards', eligibleIds: ownCards(state, target, true).map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'discard' } });
    if (step.step === 'give') {
      const toZoneId = handZoneId(state, owner.seatId);
      return [
        used(owner, 'given', target),
        ...worn.map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId })),
        { kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key: BANQUET_LOST, by: 1 },
      ];
    }
    if (worn.length === 0) return [used(owner, 'used', target), discard];
    return [
      used(owner, 'used', target),
      choiceOf(state, owner, {
        seatId: target,
        targetSeatId: target,
        verb: 'pick',
        options: [
          { id: 'banquet-discard', shows: { kind: 'label', text: 'Discard a Card' }, effects: [discard] },
          { id: 'banquet-give', shows: { kind: 'label', text: 'Give Up All Equipment' }, effects: [skillStep(owner, 'give', { target })] },
        ],
      }),
    ];
  },
};

// Promote Learning (Sun Xiu, may): as his End Phase starts, up to X seats (X his HP; his maximum HP once Banquet of
// Treachery is lost) each in turn order draw 1, then put 1 card on top of the Draw Pile.
const learners = (state: GameState, seatId: string) => {
  const seat = state.seats.find((s) => s.id === seatId)!;
  return Math.max(0, banquetLost(state, seatId) ? seat.maxCombinedHp : seat.combinedHp);
};
export const promoteLearning: SkillDefinition = {
  id: 'promote-learning',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'End' && event.seatId === owner.seatId && learners(state, owner.seatId) > 0,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'aim')])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    if (step.step === 'aim') {
      const eligibleIds = state.seats.filter((s) => isLiving(state, s.id)).map((s) => s.id);
      return [selectionOf(state, owner, { of: 'seats', eligibleIds, min: 1, max: Math.min(learners(state, owner.seatId), eligibleIds.length), then: { kind: 'skill-step', step: skillStep(owner, 'start') }, onCancel: [] })];
    }
    if (step.step === 'put') {
      const seatId = step.data?.['seatId'] as string;
      const eligibleIds = ownCards(state, seatId, true).map((c) => c.instanceId);
      const next = skillStep(owner, 'next', { queue: step.data?.['queue'] });
      if (!isLiving(state, seatId) || eligibleIds.length === 0) return [next];
      return [selectionOf(state, owner, { seatId, targetSeatId: seatId, of: 'cards', eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'top', { queue: step.data?.['queue'] }) } })];
    }
    if (step.step === 'top') {
      const toZoneId = state.zones.find((z) => z.kind === 'drawPile')!.id;
      return [...picked.map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId, toTop: true })), skillStep(owner, 'next', { queue: step.data?.['queue'] })];
    }
    // 'start' orders the picked seats in turn order from him; 'next' serves one.
    const from = state.seats.findIndex((s) => s.id === owner.seatId);
    const queue =
      step.step === 'start'
        ? [...state.seats.slice(from), ...state.seats.slice(0, from)].filter((s) => picked.includes(s.id)).map((s) => s.id)
        : (step.data?.['queue'] as string[]);
    const at = queue.findIndex((id) => isLiving(state, id));
    if (at < 0) return [];
    return [...(step.step === 'start' ? [used(owner, 'taught')] : []), draw(queue[at], 1), skillStep(owner, 'put', { seatId: queue[at], queue: queue.slice(at + 1) })];
  },
};

// Imperial Command (Sun Xiu, Lord skill, compulsory): the seats at distance 1 from him are in every other Wu seat's attack range.
export const imperialCommand: SkillDefinition = {
  id: 'imperial-command',
  lord: true,
  compulsory: true,
  modifiers: {
    putsInRange: (state, ownerSeatId, attackerSeatId, targetSeatId, registry) =>
      attackerSeatId !== ownerSeatId && targetSeatId !== ownerSeatId && seatForce(state, attackerSeatId, registry) === 'Wu' && seatDistance(state, ownerSeatId, targetSeatId, registry) === 1,
  },
};

// Inspire Courage (Quan Cong, once in each turn): when he needs a Basic card, he swaps hands with a seat holding fewer hand
// cards and counts as using it.
const COURAGE_USED = (seatId: string) => `inspire-courage:${seatId}`;
const fewerThan = (state: GameState, seatId: string) => otherLivingSeatIds(state, seatId).filter((id) => handOf(state, id).length < handOf(state, seatId).length);
export const inspireCourage: SkillDefinition = {
  id: 'inspire-courage',
  conversions: (['sha', 'shan', 'peach', 'wine'] as const).map((as) => ({
    id: `inspire-courage-${as}`,
    as,
    cards: 0 as const,
    when: as === 'shan' ? ('respond' as const) : ('both' as const),
    payable: (state: GameState, seatId: string) => !state.turn.flags?.[COURAGE_USED(seatId)] && fewerThan(state, seatId).length > 0,
    cost: (state: GameState, seatId: string, owner: AbilityOwner): Effect[] => [
      { kind: 'SetTurnFlagEffect', flag: COURAGE_USED(seatId) },
      selectionOf(state, owner as GeneralOwner, { of: 'seats', eligibleIds: fewerThan(state, seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner as GeneralOwner, 'swap') } }),
    ],
  })),
  onStep: (state, step) => {
    const { owner } = step;
    const other = (step.data?.['picked'] as string[] | undefined)?.[0];
    if (!other || !isLiving(state, other)) return [];
    const move = (from: string, to: string) => handOf(state, from).map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, to) }));
    return [used(owner, 'swapped', other), ...move(owner.seatId, other), ...move(other, owner.seatId)];
  },
};

// Trap (Cao Xiu, may, once per Play Phase): after his card names one other seat alone, he is shown a card of its hand and may
// use it this turn; if that seat still holds it as the turn ends, he loses 1 HP.
const TRAP_USED = (seatId: string) => `trap:${seatId}`;
export const trap: SkillDefinition = {
  id: 'trap',
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner) => {
        const [target] = event.targets;
        return (
          event.seatId === owner.seatId && state.phase === 'Play' && state.turn.ownerSeatId === owner.seatId && !state.turn.flags?.[TRAP_USED(owner.seatId)] &&
          event.targets.length === 1 && target.kind === 'seat' && target.seatId !== owner.seatId && isLiving(state, target.seatId) && handOf(state, target.seatId).length > 0
        );
      },
      effect: (_state, event, owner) => {
        const target = (event.targets[0] as { seatId: string }).seatId;
        return [ask(owner, [{ kind: 'SetTurnFlagEffect', flag: TRAP_USED(owner.seatId) }, used(owner, 'trapped', target), { kind: 'BorrowCardEffect', seatId: owner.seatId, ownerSeatId: target, abilityId: owner.skillId }], [], target)];
      },
    }),
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'End' && event.seatId === owner.seatId && borrowedCards(state, owner.seatId).length > 0,
      effect: (_state, _event, owner) => [used(owner, 'caught'), { kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: owner.skillId }],
    }),
  ],
};

// Living Ink (Zhong Yao, may): when he needs to use a Basic card he has not used this turn, he puts a black non-Basic card on
// top of the Draw Pile and uses that Basic card with none.
const BASICS = ['sha', 'shan', 'peach', 'wine'] as const;
const INKED = (seatId: string, as: string) => `living-ink:${seatId}:${as}`;
const inkCards = (state: GameState, seatId: string, registry: ContentRegistry) =>
  ownCards(state, seatId, true).filter((c) => registry.cards.get(c.definitionId)?.category !== 'basic' && colourFor(state, seatId, c, registry) === 'black');
export const livingInk: SkillDefinition = {
  id: 'living-ink',
  conversions: BASICS.map((as) => ({
    id: `living-ink-${as}`,
    as,
    cards: 0 as const,
    when: as === 'shan' ? ('respond' as const) : ('both' as const),
    payable: (state: GameState, seatId: string, registry?: ContentRegistry) =>
      !state.turn.flags?.[INKED(seatId, as)] && (!state.pendingResponse || usesACard(state.pendingResponse)) && inkCards(state, seatId, registry!).length > 0,
    cost: (state: GameState, seatId: string, owner: AbilityOwner): Effect[] => [skillStep(owner as GeneralOwner, 'pick')],
  })),
  triggers: [
    // Any use of that name spends it, a real card's too; a Sha played in a Duel or against Barbarians is not a use.
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (_state, event, owner) => event.seatId === owner.seatId && (BASICS as readonly string[]).includes(event.card.as) && !(event.card.as === 'sha' && event.inResponseTo),
      effect: (_state, event, owner) => [{ kind: 'SetTurnFlagEffect', flag: INKED(owner.seatId, event.card.as) }],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'pick') {
      const eligibleIds = inkCards(state, owner.seatId, registry!).map((c) => c.instanceId);
      return eligibleIds.length === 0 ? [] : [selectionOf(state, owner, { of: 'cards', eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'top') } })];
    }
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    const toZoneId = state.zones.find((z) => z.kind === 'drawPile')!.id;
    return [used(owner, 'inked'), ...picked.map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId, toTop: true }))];
  },
};

// Secure (Zhong Yao, may): after another seat's spade card names targets in its Play Phase, while nobody has been damaged in
// that phase, one of the targets draws 1.
const spadeTargets = (state: GameState, event: CardPlayedEvent, registry: ContentRegistry): string[] => {
  const named = event.targets.flatMap((t) => (t.kind === 'seat' ? [t.seatId] : []));
  const all = state.seats.map((s) => s.id);
  const as = event.card.as;
  const implied =
    named.length > 0 ? named
    : as === 'barbarians' || as === 'hail-of-arrows' ? all.filter((id) => id !== event.seatId)
    : as === 'peach-garden' || as === 'harvest' ? all
    : registry.cards.get(as)?.category === 'equipment' || as === 'draw-two' || as === 'peach' || as === 'wine' ? [event.seatId]
    : [];
  return implied.filter((id) => isLiving(state, id));
};
const damagedThisPhase = (state: GameState) => {
  const from = state.log.map((e) => e.kind).lastIndexOf('PhaseChangedEvent');
  return state.log.slice(from + 1).some((e) => e.kind === 'DamageDealtEvent');
};
export const secure: SkillDefinition = {
  id: 'secure',
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) => {
        const card = event.card.physical[0];
        return (
          event.seatId !== owner.seatId && state.phase === 'Play' && state.turn.ownerSeatId === event.seatId && !event.inResponseTo &&
          !!card && event.card.physical.length === 1 && suitOf(state, event.seatId, card, registry!) === 'spade' &&
          !damagedThisPhase(state) && spadeTargets(state, event, registry!).length > 0
        );
      },
      effect: (state, event, owner, registry) => [ask(owner, [skillStep(owner, 'aim', { targets: spadeTargets(state, event, registry!) })])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (step.step === 'aim') {
      const eligibleIds = (step.data?.['targets'] as string[]).filter((id) => isLiving(state, id));
      return eligibleIds.length === 0 ? [] : [selectionOf(state, owner, { of: 'seats', eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'give') }, onCancel: [] })];
    }
    const target = (step.data?.['picked'] as string[] | undefined)?.[0];
    return target && isLiving(state, target) ? [used(owner, 'secured', target), draw(target, 1)] : [];
  },
};

// Fierce Assault (Guo Tu and Pang Ji, may): as their Play Phase begins they draw 2, and this turn their hand limit is the damage
// they deal in that phase.
const ASSAULT = (seatId: string) => `fierce-assault:${seatId}`;
const dealtInPlayPhase = (state: GameState, seatId: string) => {
  const from = state.log.map((e) => e.kind === 'PhaseChangedEvent' && e.phase === 'Play').lastIndexOf(true);
  const after = state.log.slice(from + 1);
  const to = after.findIndex((e) => e.kind === 'PhaseChangedEvent');
  return (to === -1 ? after : after.slice(0, to)).reduce((sum, e) => sum + (e.kind === 'DamageDealtEvent' && e.damage.source?.kind === 'seat' && e.damage.source.seatId === seatId ? e.damage.amount : 0), 0);
};
export const fierceAssault: SkillDefinition = {
  id: 'fierce-assault',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Play' && event.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [used(owner, 'drew'), { kind: 'SetTurnFlagEffect', flag: ASSAULT(owner.seatId) }, draw(owner.seatId, 2)])],
    }),
  ],
  modifiers: {
    handLimitBonus: (state, seatId) =>
      state.turn.ownerSeatId === seatId && state.turn.flags?.[ASSAULT(seatId)] ? dealtInPlayPhase(state, seatId) - state.seats.find((s) => s.id === seatId)!.combinedHp : 0,
  },
};

// Feign Innocence (Guo Tu and Pang Ji, may): needing a Shan, they let the turn's player draw 1; unless that player then holds
// the most hand cards, they discard 1 card of a player who does, and it counts as a Shan.
const mostCards = (state: GameState) => {
  const living = state.seats.filter((s) => isLiving(state, s.id)).map((s) => s.id);
  const most = Math.max(...living.map((id) => handOf(state, id).length));
  return living.filter((id) => handOf(state, id).length === most);
};
export const feignInnocence: SkillDefinition = {
  id: 'feign-innocence',
  triggers: [
    atStep(['sha-shan', 'hail-shan'], {
      condition: (state, step, owner) => {
        const { needed = 1, provided = 0 } = (step.data ?? {}) as { needed?: number; provided?: number };
        return step.target.seatId === owner.seatId && provided < needed && isLiving(state, state.turn.ownerSeatId);
      },
      effect: (state, step, owner) =>
        owner.kind !== 'general'
          ? [actedOn(step, owner)]
          : [askAtStep(owner, owner.skillId, step, [used(owner, 'feigned'), draw(state.turn.ownerSeatId, 1), skillStep(owner, 'weigh', { resume: actedOn(step, owner) })])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const resume = step.data?.['resume'] as CardStep;
    const { provided = 0 } = (resume.data ?? {}) as { provided?: number };
    const counted: CardStep = { ...resume, data: { ...resume.data, provided: provided + 1 } };
    if (step.step === 'weigh') {
      const holders = mostCards(state);
      if (!isLiving(state, owner.seatId) || holders.includes(state.turn.ownerSeatId)) return [resume];
      return [selectionOf(state, owner, { of: 'seats', eligibleIds: holders, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'aim', { resume }) }, onCancel: [resume] })];
    }
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    if (step.step === 'aim') {
      const [target] = picked;
      if (!target) return [resume];
      const discardPileId = state.zones.find((z) => z.kind === 'discardPile')!.id;
      // Their own cards they choose; another seat's hand card is taken unseen.
      if (target === owner.seatId) {
        const eligibleIds = ownCards(state, owner.seatId, true).map((c) => c.instanceId);
        return [selectionOf(state, owner, { of: 'cards', eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'own', { resume }) }, onCancel: [resume] })];
      }
      const options = seatCardOptions(state, target, discardPileId, { judgment: false }).map((o) => ({ ...o, effects: [...o.effects, counted] }));
      return options.length === 0 ? [resume] : [choiceOf(state, owner, { verb: 'discard', targetSeatId: target, options })];
    }
    return picked.length === 0 ? [resume] : [...discardMoves(state, picked), counted];
  },
};

export const OKF_2015_GENERALS: GeneralSkillSet[] = [
  { id: 'guo-tu-and-pang-ji', skills: [fierceAssault, feignInnocence] },
  { id: 'zhong-yao', skills: [livingInk, secure] },
  { id: 'cao-xiu', skills: [trap] },
  { id: 'quan-cong', skills: [inspireCourage] },
  { id: 'sun-xiu', skills: [banquetOfTreachery, promoteLearning, imperialCommand] },{ id: 'zhu-zhi', skills: [stabilizeTheNation] }, { id: 'zhang-yi', skills: [warriorsRegret, determination] }, { id: 'lady-xiahou', skills: [collectFirewood, birdSong] }, { id: 'gongsun-yuan', skills: [harborSuspicion] }, { id: 'liu-chen', skills: [battlesEnd, rallyToTheKing] }, { id: 'cao-rui', skills: [expandAndRecover, clearInsight, riseAndDecline] }];
