import type { CardsTurnedUpEvent, SeatEliminatedEvent, ChainToggledEvent, SeatTurnedEvent, ContentRegistry, PhaseSkippedEvent, CardInstance, GeneralOwner, CardMovedEvent, CardPlayedEvent, DamageDealtEvent, Effect, GameState, PhaseChangedEvent, SkillDefinition, UsedCard } from 'engine';
import type { GeneralSkillSet } from './types';
import { ask, choiceOf, discardMoves, draw, equipZoneId, handZoneId, heal, isHurt, isLiving, on, otherLivingSeatIds, ownCards, seatOptions, selectionOf, skillStep, used } from '../shared/skills';
import { SHA_FLAGS, attackRange, seatDistance, handOf, isShaCard, shaFlag } from '../shared/queries';
import { colourFor } from '../shared/suits';
import { seatCardOptions } from '../shared/choices';
import { REWRITE_TARGETS_FLAG, requireZoneOfKind } from 'engine';
import { shaAt } from '../cards/sha';
import { equipSlotOf } from '../cards/equipment';
import { holdsDelayed, placeInJudgmentArea } from '../shared/delayed';
import { ARMOR_OFF, untargetableBy } from '../shared/abilities';
import { seatGender } from '../shared/gender';
import { stashMove, stashZoneOf } from '../shared/farm';
import { CardStep, abilityKey, actedOn, askAtStep, atStep } from '../shared/steps';
import { shaTargetIds } from '../shared/shaRules';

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

// The card `seatId` used just before its latest one in the current Play Phase, or undefined. A Sha played as an answer (to a Duel
// or Barbarians) is played, not used, so it is skipped.
function previousUse(state: GameState, seatId: string): UsedCard | undefined {
  const uses: UsedCard[] = [];
  for (let i = state.log.length - 1; i >= 0 && uses.length < 2; i--) {
    const entry = state.log[i];
    if (entry.kind === 'PhaseChangedEvent' && entry.seatId === seatId && entry.phase === 'Play') break;
    if (entry.kind === 'CardPlayedEvent' && entry.seatId === seatId && !(entry.card.as === 'sha' && entry.inResponseTo)) uses.push(entry.card);
  }
  return uses[1];
}

// Progressive Strategy (Ju Shou, may): in his Play Phase, each time he uses a card with the same suit or number as the card he
// used just before it in that phase, he may draw 1 card.
export const progressiveStrategy: SkillDefinition = {
  id: 'progressive-strategy',
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner) => {
        if (event.seatId !== owner.seatId || state.phase !== 'Play' || state.turn.ownerSeatId !== owner.seatId || !isLiving(state, owner.seatId)) return false;
        if (event.card.as === 'sha' && event.inResponseTo) return false;
        const last = previousUse(state, owner.seatId);
        return !!last && ((!!event.card.suit && event.card.suit === last.suit) || (event.card.rank !== undefined && event.card.rank === last.rank));
      },
      effect: (_state, _event, owner) => [ask(owner, [used(owner, 'drew'), draw(owner.seatId, 1)])],
    }),
  ],
};

// Arrow of the North (Ju Shou, compulsory): the first time he takes damage in a turn he recovers 1 HP; every later time in that
// turn he loses 1 HP instead. One damage of any amount counts once.
export const arrowOfTheNorth: SkillDefinition = {
  id: 'arrow-of-the-north',
  compulsory: true,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && event.damage.amount > 0 && isLiving(state, owner.seatId),
      effect: (_state, _event, owner) => [skillStep(owner, 'strike')],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    const key = `arrow-of-the-north:${owner.seatId}`;
    const again = !!state.turn.abilityUses?.[key];
    return [
      { kind: 'IncrementEffect', scope: 'turn', key, by: 1 },
      used(owner, again ? 'lost' : 'healed'),
      again ? { kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: owner.skillId } : heal(owner.seatId),
    ];
  },
};

// Lure (Zhu Huan, may): when his End Phase begins and he holds a hand card, he picks another seat. That seat discards one of his
// hand cards without seeing it; unless it is a Sha, he takes one of that seat's cards (hand face down, or equipment).
export const lure: SkillDefinition = {
  id: 'lure',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'End' && event.seatId === owner.seatId && isLiving(state, owner.seatId) && handOf(state, owner.seatId).length > 0 && otherLivingSeatIds(state, owner.seatId).length > 0,
      effect: (state, _event, owner) => [
        ask(owner, [selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, owner.seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'discard') }, onCancel: [] })]),
      ],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const discardPile = requireZoneOfKind(state.zones, 'discardPile');
    if (step.step === 'discard') {
      const target = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      if (!target || !isLiving(state, target) || handOf(state, owner.seatId).length === 0) return [];
      return [{ kind: 'MoveRandomCardEffect', fromZoneId: handZoneId(state, owner.seatId), toZoneId: discardPile.id }, skillStep(owner, 'take', { target })];
    }
    // 'take': the card just discarded lies on top of the pile's log.
    const target = step.data?.['target'] as string;
    const moved = [...state.log].reverse().find((e): e is CardMovedEvent => e.kind === 'CardMovedEvent' && e.toZoneId === discardPile.id);
    const card = discardPile.cards.find((c) => c.instanceId === moved?.cardInstanceId);
    if (!card || !isLiving(state, owner.seatId) || !isLiving(state, target) || isShaCard(registry!, card.definitionId)) return [used(owner, 'sha', target)];
    const options = seatCardOptions(state, target, handZoneId(state, owner.seatId), { judgment: false });
    return options.length === 0 ? [] : [used(owner, 'took', target), choiceOf(state, owner, { verb: 'take', targetSeatId: target, options })];
  },
};

// Loyal Bravery (Zhou Cang, may): in his Play Phase, when the target's Shan card cancels his Sha, he may give that card to any seat
// but the target. Given to another seat, he may at once use a Sha from his hand on the same target (in range, not counted toward
// the limit), so this can repeat. A Shan with no card (Eight Trigrams) or a converted card gives nothing to hand on.
function dodgingShan(state: GameState, userSeatId: string, targetSeatId: string): CardInstance | undefined {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind !== 'CardPlayedEvent' || entry.seatId !== targetSeatId || entry.card.as !== 'shan') continue;
    const [card] = entry.card.physical;
    if (entry.inResponseTo?.seatId !== userSeatId || entry.card.physical.length !== 1 || card.definitionId !== 'shan') return undefined;
    return requireZoneOfKind(state.zones, 'discardPile').cards.find((c) => c.instanceId === card.instanceId);
  }
  return undefined;
}

export const loyalBravery: SkillDefinition = {
  id: 'loyal-bravery',
  triggers: [
    atStep(['sha-dodged'], {
      condition: (state, step, owner) =>
        owner.kind === 'general' && step.userSeatId === owner.seatId && state.phase === 'Play' && state.turn.ownerSeatId === owner.seatId && isLiving(state, owner.seatId) && !!dodgingShan(state, owner.seatId, step.target.seatId),
      effect: (state, step, owner) => {
        const general = owner as GeneralOwner;
        const passed = actedOn(step, owner);
        const card = dodgingShan(state, general.seatId, step.target.seatId)!;
        const seats = state.seats.filter((s) => !s.eliminated && s.id !== step.target.seatId).map((s) => s.id);
        const options = seatOptions(seats, (id) => [skillStep(general, 'give', { step: passed, to: id, cardId: card.instanceId })]);
        return [askAtStep(owner, 'loyal-bravery', step, [choiceOf(state, general, { verb: 'give', targetSeatId: step.target.seatId, options })])];
      },
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const passed = step.data?.['step'] as CardStep;
    const to = step.data?.['to'] as string;
    const cardId = step.data?.['cardId'] as string;
    const pile = requireZoneOfKind(state.zones, 'discardPile');
    if (!isLiving(state, to) || !pile.cards.some((c) => c.instanceId === cardId)) return [passed];
    const give: Effect[] = [used(owner, 'gave', to), { kind: 'MoveCardEffect', cardInstanceId: cardId, toZoneId: handZoneId(state, to), onlyFrom: pile.id }];
    const target = passed.target.seatId;
    const shas = handOf(state, owner.seatId).filter((c) => isShaCard(registry!, c.definitionId)).map((c) => c.instanceId);
    const again = to !== owner.seatId && shas.length > 0 && isLiving(state, target) && !shaFlag(state, owner.seatId, SHA_FLAGS.none) && shaTargetIds(state, owner.seatId, registry!).includes(target);
    if (!again) return [...give, passed];
    return [...give, selectionOf(state, owner, { of: 'cards', eligibleIds: shas, min: 1, max: 1, targetSeatId: target, then: { kind: 'use-card', targets: [passed.target], counted: false, free: true }, onCancel: [passed] })];
  },
};

// Keen Insight (Zhang Song, may): as his Play Phase begins he picks another seat holding a hand card; one of its hand cards, unseen,
// is shown. In that phase, each time he uses a card of the shown card's type, he may draw 1 card.
function insightType(state: GameState, seatId: string, registry: ContentRegistry): string | undefined {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'PhaseChangedEvent' && entry.seatId === seatId && entry.phase === 'Play') return undefined;
    if (entry.kind === 'CardShownEvent' && entry.abilityId === 'keen-insight') return registry.cards.get(entry.card.definitionId)?.category;
  }
  return undefined;
}

export const keenInsight: SkillDefinition = {
  id: 'keen-insight',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Play' && event.seatId === owner.seatId && isLiving(state, owner.seatId) && otherLivingSeatIds(state, owner.seatId).some((id) => handOf(state, id).length > 0),
      effect: (state, _event, owner) => [
        ask(owner, [selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, owner.seatId).filter((id) => handOf(state, id).length > 0), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'turn') }, onCancel: [] })]),
      ],
    }),
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) => {
        if (event.seatId !== owner.seatId || state.phase !== 'Play' || state.turn.ownerSeatId !== owner.seatId || !isLiving(state, owner.seatId) || (event.card.as === 'sha' && event.inResponseTo)) return false;
        const type = insightType(state, owner.seatId, registry!);
        return !!type && registry!.cards.get(event.card.as)?.category === type;
      },
      effect: (_state, _event, owner) => [ask(owner, [used(owner, 'drew'), draw(owner.seatId, 1)])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const processing = requireZoneOfKind(state.zones, 'processing');
    if (step.step === 'turn') {
      const target = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      if (!target || !isLiving(state, target) || handOf(state, target).length === 0) return [];
      return [{ kind: 'MoveRandomCardEffect', fromZoneId: handZoneId(state, target), toZoneId: processing.id }, skillStep(owner, 'show', { target })];
    }
    // 'show': the card lies in the processing zone; it is shown and goes back.
    const target = step.data?.['target'] as string;
    const moved = [...state.log].reverse().find((e): e is CardMovedEvent => e.kind === 'CardMovedEvent' && e.toZoneId === processing.id);
    const card = processing.cards.find((c) => c.instanceId === moved?.cardInstanceId);
    if (!card) return [];
    return [
      { kind: 'ShowCardEffect', seatId: target, cardInstanceId: card.instanceId, abilityId: owner.skillId },
      { kind: 'MoveCardEffect', cardInstanceId: card.instanceId, toZoneId: handZoneId(state, target), onlyFrom: processing.id },
    ];
  },
};

// Image Offering (Zhang Song, may): as another seat's Play Phase begins he may draw 2 cards, then give 2 cards (hand or equipment) to
// that seat. When that phase ends, if that seat has killed no one in it, he loses 1 HP.
const offeringFlag = (seatId: string) => `image-offering:${seatId}`;
function killedSinceItsPlay(state: GameState, seatId: string): boolean {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'PhaseChangedEvent' && entry.seatId === seatId && entry.phase === 'Play') return false;
    if (entry.kind === 'SeatEliminatedEvent' && entry.killerSeatId === seatId) return true;
  }
  return false;
}
// The offering seat's Play Phase is over: the next phase begins, or is passed over.
const playOver = (state: GameState, event: { seatId: string; phase: string }, ownerSeatId: string) =>
  event.phase !== 'Play' && event.seatId !== ownerSeatId && !!state.turn.flags?.[offeringFlag(event.seatId)] && isLiving(state, ownerSeatId);
const settle = (owner: GeneralOwner) => (state: GameState, event: { seatId: string }): Effect[] => [
  { kind: 'SetTurnFlagEffect', flag: offeringFlag(event.seatId), value: false },
  ...(killedSinceItsPlay(state, event.seatId) ? [] : [used(owner, 'lost', event.seatId), { kind: 'LoseHpEffect' as const, seatId: owner.seatId, amount: 1, abilityId: 'image-offering' }]),
];

export const imageOffering: SkillDefinition = {
  id: 'image-offering',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Play' && event.seatId !== owner.seatId && isLiving(state, owner.seatId) && isLiving(state, event.seatId),
      effect: (_state, event, owner) => [ask(owner, [skillStep(owner, 'draw', { to: event.seatId })], [], event.seatId)],
    }),
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => playOver(state, event, owner.seatId),
      effect: (state, event, owner) => settle(owner as GeneralOwner)(state, event),
    }),
    on<PhaseSkippedEvent>('after:PhaseSkippedEvent', {
      condition: (state, event, owner) => playOver(state, event, owner.seatId),
      effect: (state, event, owner) => settle(owner as GeneralOwner)(state, event),
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const to = step.data?.['to'] as string;
    if (step.step === 'draw') return [{ kind: 'SetTurnFlagEffect', flag: offeringFlag(to) }, draw(owner.seatId, 2), skillStep(owner, 'pick', { to })];
    if (step.step === 'pick') {
      const cards = ownCards(state, owner.seatId, true).map((c) => c.instanceId);
      const count = Math.min(2, cards.length);
      if (count === 0 || !isLiving(state, to)) return [];
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: cards, min: count, max: count, targetSeatId: to, then: { kind: 'skill-step', step: skillStep(owner, 'hand', { to }) } })];
    }
    // 'hand': the picked cards go to that seat.
    if (!isLiving(state, to)) return [];
    return ((step.data?.['picked'] as string[] | undefined) ?? []).map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: handZoneId(state, to) }));
  },
};

// Production (Chen Qun, active, Play Phase, any number of times): he discards 1 hand card of a type he has neither used nor
// discarded this turn, and picks a hurt seat (himself too), which judges. Black: it draws as many cards as HP it has lost and is
// barred from Production for the rest of the turn. Red: Chen Qun turns over.
function typesThisTurn(state: GameState, seatId: string, registry: ContentRegistry): Set<string> {
  const types = new Set<string>();
  const own = new Set(state.zones.filter((z) => z.ownerSeatId === seatId && (z.kind === 'hand' || z.kind === 'equip')).map((z) => z.id));
  const pile = requireZoneOfKind(state.zones, 'discardPile');
  const add = (definitionId: string) => {
    const category = registry.cards.get(definitionId)?.category;
    if (category) types.add(category);
  };
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'TurnAdvancedEvent') break;
    if (entry.kind === 'CardPlayedEvent' && entry.seatId === seatId) add(entry.card.as);
    if (entry.kind === 'CardMovedEvent' && own.has(entry.fromZoneId) && entry.toZoneId === pile.id && entry.card) add(entry.card.definitionId);
  }
  return types;
}
const productionFlag = (seatId: string) => `production:${seatId}`;
const newTypeCards = (state: GameState, seatId: string, registry: ContentRegistry) => {
  const used = typesThisTurn(state, seatId, registry);
  return handOf(state, seatId).filter((c) => !used.has(registry.cards.get(c.definitionId)?.category ?? ''));
};
const productionSeats = (state: GameState) => state.seats.filter((s) => !s.eliminated && isHurt(state, s.id) && !state.turn.flags?.[productionFlag(s.id)]).map((s) => s.id);
export const productionOutcome = (state: GameState, seatId: string, judged: CardInstance, registry: ContentRegistry): 'black' | 'red' =>
  colourFor(state, seatId, judged, registry) === 'black' ? 'black' : 'red';

export const production: SkillDefinition = {
  id: 'production',
  active: {
    canUse: (state, { seatId }, registry) => productionSeats(state).length > 0 && newTypeCards(state, seatId, registry).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, { of: 'cards', eligibleIds: newTypeCards(state, seatId, registry).map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'seat') }, onCancel: [] }),
    ],
  },
  onStep: (state, step) => {
    const { owner } = step;
    if (step.step === 'seat') {
      const card = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      const seats = productionSeats(state);
      if (!card || seats.length === 0) return [];
      return [choiceOf(state, owner, { verb: 'pick', options: seatOptions(seats, (id) => [skillStep(owner, 'judge', { card, target: id })]) })];
    }
    const card = step.data?.['card'] as string;
    const target = step.data?.['target'] as string;
    if (!isLiving(state, target)) return [];
    return [...discardMoves(state, [card]), { kind: 'JudgeEffect', seatId: target, reader: { kind: 'skill', owner } }];
  },
  onJudged: (state, { owner, judged, done }, registry) => {
    const target = (done as Extract<Effect, { kind: 'JudgmentDoneEffect' }>).judgment.seatId;
    if (productionOutcome(state, target, judged, registry) === 'red') {
      const faceDown = state.seats.find((s) => s.id === owner.seatId)?.faceDown;
      return [done, used(owner, 'red', target), { kind: faceDown ? 'TurnFaceUpEffect' : 'TurnFaceDownEffect', seatId: owner.seatId }];
    }
    const seat = state.seats.find((s) => s.id === target)!;
    return [done, used(owner, 'black', target), { kind: 'SetTurnFlagEffect', flag: productionFlag(target) }, draw(target, seat.maxCombinedHp - seat.combinedHp)];
  },
};

// Justice and Mercy (Chen Qun, may): when a seat turns over (either way) or becomes chained, he may let it draw 1 card.
const mercy = (seatId: string, state: GameState, owner: GeneralOwner): Effect[] => [ask(owner, [used(owner, 'drew', seatId), draw(seatId, 1)], [], seatId)];
export const justiceAndMercy: SkillDefinition = {
  id: 'justice-and-mercy',
  triggers: [
    on<SeatTurnedEvent>('after:SeatTurnedEvent', {
      condition: (state, event, owner) => isLiving(state, owner.seatId) && isLiving(state, event.seatId),
      effect: (state, event, owner) => mercy(event.seatId, state, owner as GeneralOwner),
    }),
    on<ChainToggledEvent>('after:ChainToggledEvent', {
      condition: (state, event, owner) => event.chained && isLiving(state, owner.seatId) && isLiving(state, event.seatId),
      effect: (state, event, owner) => mercy(event.seatId, state, owner as GeneralOwner),
    }),
  ],
};

// Enemy Foresight (Cao Zhen, may): each Shan he uses, and each Shan another seat uses in his turn, lets him put the top card of the
// Draw Pile face up on his General (his stash). As another seat's Play Phase begins he may discard 1 of them: that seat may use
// 1 Sha fewer this turn. His cards are discarded when he is eliminated.
const foresightCards = (state: GameState, seatId: string) => stashZoneOf(state, seatId)?.cards ?? [];
export const enemyForesight: SkillDefinition = {
  id: 'enemy-foresight',
  afterDeath: true,
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner) => event.card.as === 'shan' && isLiving(state, owner.seatId) && (event.seatId === owner.seatId || state.turn.ownerSeatId === owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [{ kind: 'RevealToProcessingEffect', count: 1 }, skillStep(owner, 'file')])],
    }),
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Play' && event.seatId !== owner.seatId && isLiving(state, owner.seatId) && isLiving(state, event.seatId) && foresightCards(state, owner.seatId).length > 0,
      effect: (state, event, owner) => [
        ask(owner, [choiceOf(state, owner, { verb: 'discard', targetSeatId: event.seatId, options: foresightCards(state, owner.seatId).map((card) => ({ id: card.instanceId, shows: { kind: 'card' as const, card }, effects: [skillStep(owner, 'bar', { card: card.instanceId, seat: event.seatId })] })) })], [], event.seatId),
      ],
    }),
    on<SeatEliminatedEvent>('after:SeatEliminatedEvent', {
      condition: (state, event, owner) => event.seatId === owner.seatId && foresightCards(state, owner.seatId).length > 0,
      effect: (state, _event, owner) => discardMoves(state, foresightCards(state, owner.seatId).map((c) => c.instanceId)),
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (step.step === 'file') {
      const processing = requireZoneOfKind(state.zones, 'processing');
      const turnedUp = [...state.log].reverse().find((e): e is CardsTurnedUpEvent => e.kind === 'CardsTurnedUpEvent');
      const card = turnedUp?.cards.find((c) => processing.cards.some((p) => p.instanceId === c.instanceId));
      if (!card) return [];
      return isLiving(state, owner.seatId) ? [used(owner, 'filed'), stashMove(state, owner.seatId, card.instanceId, processing.id)] : discardMoves(state, [card.instanceId]);
    }
    const seat = step.data?.['seat'] as string;
    return [...discardMoves(state, [step.data?.['card'] as string]), used(owner, 'barred', seat), { kind: 'SetTurnFlagEffect', flag: SHA_FLAGS.oneFewer }];
  },
};

// Ruin with Slander (Sun Luban, may, once per Play Phase): after she uses a Sha or a black non-delay Tool with exactly 1 target,
// she picks another seat that could also be its target. That seat gives her 1 card (hand or equipment) and becomes the card's
// user, or becomes one more target (the only choice with no card). Her Play Phase holds REWRITE_TARGETS_FLAG up, so the card
// resolves after this trigger.
const SLANDERED = 'ruin-with-slander-used';
export const ruinWithSlander: SkillDefinition = {
  id: 'ruin-with-slander',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Play' && event.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (): Effect[] => [{ kind: 'SetTurnFlagEffect', flag: REWRITE_TARGETS_FLAG }],
    }),
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) => {
        if (event.seatId !== owner.seatId || event.inResponseTo || state.phase !== 'Play' || state.turn.ownerSeatId !== owner.seatId || !isLiving(state, owner.seatId)) return false;
        if (!state.turn.flags?.[REWRITE_TARGETS_FLAG] || state.turn.abilityUses?.[SLANDERED]) return false;
        if (event.targets.length !== 1 || event.targets[0].kind !== 'seat') return false;
        if (event.card.as === 'sha') return true;
        const definition = registry.cards.get(event.card.as);
        return event.card.colour === 'black' && definition?.category === 'tool' && !definition.delayed && event.card.as !== 'coerce';
      },
      effect: (state, event, owner, registry) => {
        const current = (event.targets[0] as { seatId: string }).seatId;
        // Steal and Break need a seat with something to take.
        const needsCards = event.card.as === 'steal' || event.card.as === 'break';
        const more = otherLivingSeatIds(state, owner.seatId).filter(
          (id) => id !== current && !untargetableBy(state, id, event.card.as, registry, event.card.colour) && (!needsCards || seatCardOptions(state, id, handZoneId(state, owner.seatId)).length > 0)
        );
        if (more.length === 0) return [];
        return [ask(owner, [selectionOf(state, owner, { of: 'seats', eligibleIds: more, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'picked', { target: current }) }, onCancel: [] })])];
      },
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const chosen = step.data?.['chosen'] as string | undefined;
    if (step.step === 'picked') {
      const seat = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      if (!seat) return [];
      const target = step.data?.['target'] as string;
      const spent: Effect = { kind: 'IncrementEffect', scope: 'turn', key: SLANDERED, by: 1 };
      const join = skillStep(owner, 'join', { chosen: seat, target });
      if (ownCards(state, seat, true).length === 0) return [spent, join];
      return [
        spent,
        choiceOf(state, owner, {
          seatId: seat,
          verb: 'pick',
          targetSeatId: owner.seatId,
          options: [
            { id: 'slander-give', shows: { kind: 'label', text: 'Give 1 Card and Use It' }, effects: [skillStep(owner, 'give', { chosen: seat })] },
            { id: 'slander-target', shows: { kind: 'label', text: 'Be a Target Too' }, effects: [join] },
          ],
        }),
      ];
    }
    if (!chosen) return [];
    if (step.step === 'join') return [used(owner, 'joined', chosen), { kind: 'SetCardTargetsEffect', targets: [{ kind: 'seat', seatId: step.data?.['target'] as string }, { kind: 'seat', seatId: chosen }] }];
    if (step.step === 'give') {
      return [
        selectionOf(state, owner, { seatId: chosen, of: 'cards', eligibleIds: ownCards(state, chosen, true).map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'given', { chosen }) } }),
      ];
    }
    const cards = (step.data?.['picked'] as string[] | undefined) ?? [];
    if (cards.length === 0) return [];
    const hand = handZoneId(state, owner.seatId);
    return [
      ...cards.map((id): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: id, toZoneId: hand })),
      used(owner, 'passed', chosen),
      { kind: 'SetCardUserEffect', seatId: chosen },
    ];
  },
};

// Pride (Sun Luban, may): when she takes damage from a male seat, she may discard an Equipment card (hand or worn) to take 1
// less. Once per damage (`acted`), as the ask sends the damage back through the before-triggers.
type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;
const equipmentOf = (state: GameState, seatId: string, registry: ContentRegistry) => ownCards(state, seatId, true).filter((c) => registry.cards.get(c.definitionId)?.category === 'equipment');
export const pride: SkillDefinition = {
  id: 'pride',
  triggers: [
    on<DamageStep>('before:DamageEffect', {
      condition: (state, { damage, acted }, owner, registry) =>
        !(acted ?? []).includes(abilityKey(owner)) && damage.amount > 0 && damage.target.kind === 'seat' && damage.target.seatId === owner.seatId &&
        damage.source?.kind === 'seat' && seatGender(state, damage.source.seatId, registry) === 'male' && equipmentOf(state, owner.seatId, registry).length > 0,
      effect: (state, step, owner, registry) => {
        const sent: DamageStep = { ...step, acted: [...(step.acted ?? []), abilityKey(owner)] };
        const eligibleIds = equipmentOf(state, owner.seatId, registry).map((c) => c.instanceId);
        return [ask(owner, [selectionOf(state, owner, { of: 'cards', eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'shed', { damage: sent }) }, onCancel: [sent] })], [sent])];
      },
    }),
  ],
  onStep: (state, step) => {
    const sent = step.data?.['damage'] as DamageStep;
    const cards = (step.data?.['picked'] as string[] | undefined) ?? [];
    if (cards.length === 0) return [sent];
    const amount = sent.damage.amount - 1;
    return [...discardMoves(state, cards), used(step.owner, 'reduced'), ...(amount > 0 ? [{ ...sent, damage: { ...sent.damage, amount } }] : [])];
  },
};

// Reckless Abandon (Han Hao & Shi Huan, may): a black Basic card of theirs that is being discarded from their hand or equipment may
// be placed on another seat as Starvation instead, at any distance. One ask per card. The declined move is re-queued without the
// discard marker so it is not asked again.
type MoveStep = Extract<Effect, { kind: 'MoveCardEffect' }>;
const starvable = (state: GameState, ownerSeatId: string, registry: ContentRegistry) =>
  otherLivingSeatIds(state, ownerSeatId).filter((id) => !holdsDelayed(state, id, 'starvation') && !untargetableBy(state, id, 'starvation', registry, 'black'));
export const recklessAbandon: SkillDefinition = {
  id: 'reckless-abandon',
  triggers: [
    on<MoveStep>('before:MoveCardEffect', {
      condition: (state, move, owner, registry) => {
        if (!move.discard || move.toTop || !isLiving(state, owner.seatId) || state.zones.find((z) => z.id === move.toZoneId)?.kind !== 'discardPile') return false;
        const from = state.zones.find((z) => z.cards.some((c) => c.instanceId === move.cardInstanceId));
        if (!from || from.ownerSeatId !== owner.seatId || (from.kind !== 'hand' && from.kind !== 'equip')) return false;
        const card = from.cards.find((c) => c.instanceId === move.cardInstanceId)!;
        return registry.cards.get(card.definitionId)?.category === 'basic' && colourFor(state, owner.seatId, card, registry) === 'black' && starvable(state, owner.seatId, registry).length > 0;
      },
      effect: (state, move, owner, registry): Effect[] => {
        const { discard: _marked, ...plain } = move;
        return [
          ask(owner, [selectionOf(state, owner, { of: 'seats', eligibleIds: starvable(state, owner.seatId, registry), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'place', { card: move.cardInstanceId, move: plain }) }, onCancel: [plain] })], [plain]),
        ];
      },
    }),
  ],
  onStep: (state, step) => {
    const seat = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
    if (!seat) return [step.data?.['move'] as MoveStep];
    return [used(step.owner, 'placed', seat), ...placeInJudgmentArea(state, step.data?.['card'] as string, seat, 'starvation')];
  },
};

// Bold Strategy (Han Hao & Shi Huan, may): as the Judgment Phase of another seat in their attack range begins, they may discard 1
// card in its judgment area, which counts as using a Sha on that seat (no card, not counted against the limit). If that Sha deals
// no damage, they draw 1.
const BOLD_SHA: UsedCard = { as: 'sha', colour: 'none', physical: [] };
const judgmentCards = (state: GameState, seatId: string) => state.zones.find((z) => z.kind === 'judgment' && z.ownerSeatId === seatId)?.cards ?? [];
export const boldStrategy: SkillDefinition = {
  id: 'bold-strategy',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner, registry) =>
        event.phase === 'Judgment' && event.seatId !== owner.seatId && isLiving(state, owner.seatId) && isLiving(state, event.seatId) && judgmentCards(state, event.seatId).length > 0 &&
        seatDistance(state, owner.seatId, event.seatId, registry) <= attackRange(state, owner.seatId, registry) && !untargetableBy(state, event.seatId, 'sha', registry),
      effect: (state, event, owner) => [
        ask(owner, [choiceOf(state, owner, { verb: 'discard', targetSeatId: event.seatId, options: judgmentCards(state, event.seatId).map((card) => ({ id: card.instanceId, shows: { kind: 'card' as const, card }, effects: [skillStep(owner, 'strike', { card: card.instanceId, seat: event.seatId })] })) })], [], event.seatId),
      ],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const seat = step.data?.['seat'] as string;
    if (step.step === 'strike') {
      return [...discardMoves(state, [step.data?.['card'] as string]), used(owner, 'struck', seat), ...shaAt(state, registry, BOLD_SHA, owner.seatId, [{ kind: 'seat', seatId: seat }], 0), skillStep(owner, 'spoils', { seat, since: state.log.length })];
    }
    const hurt = state.log.slice(step.data?.['since'] as number).some((e) => e.kind === 'DamageDealtEvent' && e.damage.source?.kind === 'seat' && e.damage.source.seatId === owner.seatId && e.damage.cause?.card?.as === 'sha');
    return !hurt && isLiving(state, owner.seatId) ? [used(owner, 'drew'), draw(owner.seatId, 1)] : [];
  },
};

// Eavesdrop (Lady Cai, may): as another seat's turn ends, if it used no card targeting another seat in it, she draws 1 card or
// moves 1 of the cards it wears into her own empty slot. Cards with no chosen target (Barbarians, Arrows, Harvest) do not count.
function targetedOthers(state: GameState, seatId: string): boolean {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'PhaseChangedEvent' && entry.seatId === seatId && entry.phase === 'Start') break;
    if (entry.kind !== 'CardPlayedEvent' || entry.seatId !== seatId || (entry.card.as === 'sha' && entry.inResponseTo)) continue;
    if (entry.targets.some((t) => t.kind === 'seat' && t.seatId !== seatId)) return true;
  }
  return false;
}
const movableTo = (state: GameState, ownerSeatId: string, fromSeatId: string) => {
  const worn = (seatId: string) => state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? [];
  const taken = new Set(worn(ownerSeatId).map((c) => equipSlotOf(c.definitionId)));
  return worn(fromSeatId).filter((c) => !taken.has(equipSlotOf(c.definitionId)));
};
export const eavesdrop: SkillDefinition = {
  id: 'eavesdrop',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'End' && event.seatId !== owner.seatId && isLiving(state, owner.seatId) && isLiving(state, event.seatId) && !targetedOthers(state, event.seatId),
      effect: (_state, event, owner) => [ask(owner, [skillStep(owner, 'listen', { seat: event.seatId })], [], event.seatId)],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const seat = step.data?.['seat'] as string;
    const cards = movableTo(state, owner.seatId, seat);
    const drawOne: Effect[] = [used(owner, 'drew', seat), draw(owner.seatId, 1)];
    if (cards.length === 0) return drawOne;
    const mine = equipZoneId(state, owner.seatId);
    return [
      choiceOf(state, owner, {
        verb: 'pick',
        targetSeatId: seat,
        options: [
          ...cards.map((card) => ({ id: card.instanceId, shows: { kind: 'card' as const, card }, effects: [used(owner, 'moved', seat, card.instanceId), { kind: 'MoveCardEffect', cardInstanceId: card.instanceId, toZoneId: mine } as Effect] })),
          { id: 'eavesdrop-draw', shows: { kind: 'label' as const, text: 'Draw 1 Card' }, effects: drawOne },
        ],
      }),
    ];
  },
};

// Surrender (Lady Cai, limited, once per game, Play Phase): she gives every card she wears to another seat, X cards. That seat
// chooses: she recovers X HP, or it deals 1 damage to each of up to X seats in its attack range, picked by her.
const SURRENDER_MARK = 'surrender-used';
const wornIds = (state: GameState, seatId: string) => (state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? []).map((c) => c.instanceId);
const inRangeOf = (state: GameState, seatId: string, registry: ContentRegistry) => otherLivingSeatIds(state, seatId).filter((id) => seatDistance(state, seatId, id, registry) <= attackRange(state, seatId, registry));
export const surrender: SkillDefinition = {
  id: 'surrender',
  limited: true,
  active: {
    canUse: (state, { seatId }) => isLiving(state, seatId) && !state.seats.find((s) => s.id === seatId)?.marks?.[SURRENDER_MARK] && wornIds(state, seatId).length > 0 && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'give') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    if (step.step === 'give') {
      const receiver = picked[0];
      const cards = wornIds(state, owner.seatId);
      if (!receiver || cards.length === 0) return [];
      const hand = handZoneId(state, receiver);
      return [
        { kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key: SURRENDER_MARK, by: 1 },
        used(owner, 'gave', receiver),
        ...cards.map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: hand })),
        skillStep(owner, 'answer', { receiver, count: cards.length }),
      ];
    }
    const receiver = step.data?.['receiver'] as string;
    const count = step.data?.['count'] as number;
    if (step.step === 'answer') {
      if (!isLiving(state, receiver)) return [];
      const recover = heal(owner.seatId, count, receiver);
      if (inRangeOf(state, receiver, registry!).length === 0) return [recover];
      return [
        choiceOf(state, owner, {
          seatId: receiver,
          verb: 'pick',
          targetSeatId: owner.seatId,
          options: [
            { id: 'surrender-heal', shows: { kind: 'label', text: 'Let Lady Cai Recover HP' }, effects: [recover] },
            { id: 'surrender-damage', shows: { kind: 'label', text: 'Deal Damage for Lady Cai' }, effects: [skillStep(owner, 'aim', { receiver, count })] },
          ],
        }),
      ];
    }
    if (step.step === 'aim') {
      const eligibleIds = inRangeOf(state, receiver, registry!);
      return eligibleIds.length === 0 ? [] : [selectionOf(state, owner, { of: 'seats', eligibleIds, min: 1, max: Math.min(count, eligibleIds.length), then: { kind: 'skill-step', step: skillStep(owner, 'harm', { receiver }) } })];
    }
    // 'harm': the picked seats are damaged in turn order, from the receiver.
    const from = state.seats.findIndex((s) => s.id === receiver);
    return [...state.seats.slice(from), ...state.seats.slice(0, from)]
      .filter((s) => !s.eliminated && picked.includes(s.id))
      .map((s): Effect => ({ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: receiver }, target: { kind: 'seat', seatId: s.id }, amount: 1, nature: 'normal', cause: { skillId: owner.skillId } } }));
  },
};

// Distant Charge (Wu Yi, compulsory): on his turn each card he has used brings the other seats 1 closer. Once every one of them is
// at distance 1, for the rest of the turn their Armor is off and his Sha may take 1 more target.
function usedThisTurn(state: GameState, seatId: string): number {
  let uses = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'PhaseChangedEvent' && entry.phase === 'Start') break;
    if (entry.kind === 'CardPlayedEvent' && entry.seatId === seatId && !(entry.card.as === 'sha' && entry.inResponseTo)) uses++;
  }
  return uses;
}
// Sets the turn's flags the first time the charge is complete.
const charge = (state: GameState, owner: GeneralOwner, registry: ContentRegistry): Effect[] => {
  if (state.turn.ownerSeatId !== owner.seatId || !isLiving(state, owner.seatId) || shaFlag(state, owner.seatId, SHA_FLAGS.extraTarget)) return [];
  const others = otherLivingSeatIds(state, owner.seatId);
  if (others.length === 0 || others.some((id) => seatDistance(state, owner.seatId, id, registry) > 1)) return [];
  return [used(owner, 'charged'), { kind: 'SetTurnFlagEffect', flag: SHA_FLAGS.extraTarget }, ...others.map((id): Effect => ({ kind: 'SetTurnFlagEffect', flag: ARMOR_OFF(id) }))];
};
export const distantCharge: SkillDefinition = {
  id: 'distant-charge',
  compulsory: true,
  modifiers: { distanceToOthersFrom: (state, seatId) => (state.turn.ownerSeatId === seatId ? -usedThisTurn(state, seatId) : 0) },
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId,
      effect: (state, _event, owner, registry) => charge(state, owner, registry),
    }),
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner) => event.seatId === owner.seatId && state.turn.ownerSeatId === owner.seatId,
      effect: (state, _event, owner, registry) => charge(state, owner, registry),
    }),
    on<SeatEliminatedEvent>('after:SeatEliminatedEvent', {
      condition: (state, _event, owner) => state.turn.ownerSeatId === owner.seatId,
      effect: (state, _event, owner, registry) => charge(state, owner, registry),
    }),
  ],
};

export const OKF_2014_GENERALS: GeneralSkillSet[] = [{ id: 'gu-yong', skills: [cautiousAction, upholdUnity] }, { id: 'wu-yi', skills: [distantCharge] }, { id: 'lady-cai', skills: [eavesdrop, surrender] }, { id: 'han-hao-shi-huan', skills: [recklessAbandon, boldStrategy] }, { id: 'sun-luban', skills: [ruinWithSlander, pride] }, { id: 'cao-zhen', skills: [enemyForesight] }, { id: 'chen-qun', skills: [production, justiceAndMercy] }, { id: 'zhang-song', skills: [keenInsight, imageOffering] }, { id: 'zhou-cang', skills: [loyalBravery] }, { id: 'zhu-huan', skills: [lure] }, { id: 'ju-shou', skills: [progressiveStrategy, arrowOfTheNorth] }];
