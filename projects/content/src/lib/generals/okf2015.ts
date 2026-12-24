import { cardBarredAsSelf, type ContentRegistry, type Effect, type GameState, type PhaseChangedEvent, type PhaseSkippedEvent, type SkillDefinition, type GeneralOwner } from 'engine';
import { recastEffects } from '../cards/chains';
import { seatGender } from '../shared/gender';
import { seatCardOptions } from '../shared/choices';
import { colourFor } from '../shared/suits';
import type { GeneralSkillSet } from './types';
import { ask, choiceOf, discardMoves, draw, on, skillDamage, equipZoneId, handZoneId, isLiving, otherLivingSeatIds, selectionOf, skillStep, used } from '../shared/skills';
import { attackRange, handOf, isShaCard, seatDistance } from '../shared/queries';

// The OKF 2015 Generals' skills (OKF 2015 rules specs in docs/superpowers/specs/). Every skill acts for the `owner`
// the engine passes in, as the earlier OKF ones do.

const wornBy = (state: GameState, seatId: string) => state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? [];
const inRangeCount = (state: GameState, seatId: string, registry: ContentRegistry) =>
  otherLivingSeatIds(state, seatId).filter((id) => seatDistance(state, seatId, id, registry) <= attackRange(state, seatId, registry)).length;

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

export const OKF_2015_GENERALS: GeneralSkillSet[] = [{ id: 'zhu-zhi', skills: [stabilizeTheNation] }, { id: 'zhang-yi', skills: [warriorsRegret, determination] }, { id: 'lady-xiahou', skills: [collectFirewood, birdSong] }, { id: 'gongsun-yuan', skills: [harborSuspicion] }];
