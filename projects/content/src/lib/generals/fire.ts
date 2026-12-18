import type { CardInstance, CardMovedEvent, ContentRegistry, DamageDealtEvent, Effect, GameState, GeneralOwner, PhaseChangedEvent, SkillDefinition } from 'engine';
import { livingSeatOrderFrom, requireZoneOfKind } from 'engine';
import type { GeneralSkillSet } from './types';
import { attackRange, handOf, seatDistance } from '../shared/queries';
import { competeStart, competeStep } from '../shared/compete';
import { colourFor, suitOf } from '../shared/suits';
import { abilityKey, actedOn, askAtStep, atStep } from '../shared/steps';
import { seatCardOptions } from '../shared/choices';
import { SHA_FLAGS } from '../shared/shaRules';
import { horsemanship } from './shu';
import { eightTrigramsJudged, eightTrigramsTrigger } from '../cards/equipment/eight-trigrams';
import { ask, atDrawPhase, choiceOf, discardMoves, draw, equipZoneId, handZoneId, hpOf, isHurt, isLiving, on, otherLivingSeatIds, ownCards, seatOptions, selectionOf, skillDamage, skillStep, used } from '../shared/skills';

// The Fire Generals' skills (stage 9 spec, "Rule text"). Every skill acts for
// the `owner` the engine passes in: the same General can sit at two seats in
// tests, so a skill must never find "its" seat by searching for its id.

const picked = (step: { data?: Record<string, unknown> }) => (step.data?.['picked'] as string[] | undefined) ?? [];

// The Weapons a seat holds or wears.
const weaponsOf = (state: GameState, seatId: string, registry: ContentRegistry) =>
  ownCards(state, seatId, true).filter((c) => registry.cards.get(c.definitionId)?.equipSlot === 'weapon');

// Other living seats within `seatId`'s attack range, in seat order.
const inRangeOf = (state: GameState, seatId: string, registry: ContentRegistry) =>
  otherLivingSeatIds(state, seatId).filter((id) => seatDistance(state, seatId, id, registry) <= attackRange(state, seatId, registry));

// 1 damage from `sourceSeatId` to `targetSeatId`, caused by `skillId`.
const damageFrom = (sourceSeatId: string, targetSeatId: string, skillId: string): Effect => ({
  kind: 'DamageEffect',
  damage: { source: { kind: 'seat', seatId: sourceSeatId }, target: { kind: 'seat', seatId: targetSeatId }, amount: 1, nature: 'normal', cause: { skillId } },
});

// Assault (active, once per turn): discard a Weapon (hand or worn) or lose 1
// HP; then deal 1 damage to a seat within your attack range, measured after
// the discard. Losing HP to dying: the dying round comes first. It opens with
// a cancellable pick: a Weapon to discard, or none to lose 1 HP.
export const assault: SkillDefinition = {
  id: 'assault',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }, registry) => isLiving(state, seatId) && inRangeOf(state, seatId, registry).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, {
        of: 'cards', eligibleIds: weaponsOf(state, seatId, registry).map((c) => c.instanceId), min: 0, max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'paid') }, onCancel: [],
      }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'paid') {
      const weapon = picked(step);
      const pay: Effect[] = weapon.length > 0
        ? [...discardMoves(state, weapon), used(owner, 'paid-weapon')]
        : [{ kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: owner.skillId }, used(owner, 'paid-hp')];
      return [...pay, skillStep(owner, 'strike')];
    }
    // 'strike'
    const seats = inRangeOf(state, owner.seatId, registry);
    if (!isLiving(state, owner.seatId) || seats.length === 0) return [];
    return [choiceOf(state, owner, { verb: 'pick', options: seatOptions(seats, (id) => [used(owner, 'struck', id), skillDamage(owner, id)]) })];
  },
};

// Seats with more HP than `seatId` and a hand card to compete with.
const stronger = (state: GameState, seatId: string) =>
  otherLivingSeatIds(state, seatId).filter((id) => hpOf(state, id) > hpOf(state, seatId) && handOf(state, id).length > 0);

// Rouse the Tiger (active, once per turn): compete with a seat with more HP
// than you. Win: pick a seat within its attack range (not itself); it deals 1
// damage to that seat. Lose: it deals 1 damage to you.
export const rouseTheTiger: SkillDefinition = {
  id: 'rouse-the-tiger',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => handOf(state, seatId).length > 0 && stronger(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: stronger(state, seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'chosen') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const competing = competeStep(state, step, registry);
    if (competing) return competing;
    const { owner } = step;
    if (step.step === 'chosen') return competeStart(state, owner, picked(step)[0], 'result');
    // 'result'
    const target = step.data?.['target'] as string;
    if (!isLiving(state, target)) return [];
    if (!step.data?.['won']) return isLiving(state, owner.seatId) ? [damageFrom(target, owner.seatId, owner.skillId)] : [];
    const victims = inRangeOf(state, target, registry);
    if (victims.length === 0) return [];
    return [choiceOf(state, owner, { verb: 'pick', targetSeatId: target, options: seatOptions(victims, (id) => [damageFrom(target, id, owner.skillId)]) })];
  },
};

// One Eternal Loyalty ask, with `left` points of damage still to answer.
// Don't still asks for the next point.
const loyaltyAsk = (owner: GeneralOwner, left: number): Effect => ask(owner, [skillStep(owner, 'pick', { left })], left > 1 ? [loyaltyAsk(owner, left - 1)] : []);

// Eternal Loyalty (may, per point of damage you take): pick any living seat,
// you included; it draws until it holds as many hand cards as its max HP. Identity
// has no cap; the Kingdom Wars variant never raises the hand above `handCap`.
export const makeEternalLoyalty = (handCap = Infinity): SkillDefinition => ({
  id: 'eternal-loyalty',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) =>
        event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && event.damage.amount > 0 && isLiving(state, owner.seatId),
      effect: (_state, event, owner) => [loyaltyAsk(owner, event.damage.amount)],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const left = (step.data?.['left'] as number | undefined) ?? 1;
    const living = [...state.seats].filter((s) => !s.eliminated).sort((a, b) => a.index - b.index);
    const drawUp = (id: string): Effect[] => {
      const seat = state.seats.find((s) => s.id === id)!;
      const short = Math.max(0, Math.min(seat.maxCombinedHp, handCap) - handOf(state, id).length);
      return [used(owner, 'drew-up', id), ...(short > 0 ? [draw(id, short)] : []), ...(left > 1 ? [loyaltyAsk(owner, left - 1)] : [])];
    };
    return [choiceOf(state, owner, { verb: 'pick', options: seatOptions(living.map((s) => s.id), drawUp) })];
  },
});

export const eternalLoyalty: SkillDefinition = makeEternalLoyalty();

type Dying = Extract<Effect, { kind: 'DyingEffect' }>;

// Club hand cards (as the seat's suits count).
const clubsIn = (state: GameState, seatId: string, registry: ContentRegistry) => handOf(state, seatId).filter((c) => suitOf(state, seatId, c, registry) === 'club');

// Shackle (conversion, play; and active, any number of times): use a club hand
// card as Chains, or recast it: discard a club hand card, then draw 1.
export const shackle: SkillDefinition = {
  id: 'shackle',
  conversions: [{ id: 'shackle-chains', as: 'chains', cards: 1, accepts: (c, state, seatId, registry) => suitOf(state, seatId, c, registry) === 'club', when: 'play' }],
  active: {
    canUse: (state, { seatId }, registry) => clubsIn(state, seatId, registry).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, {
        of: 'cards', eligibleIds: clubsIn(state, seatId, registry).map((c) => c.instanceId), min: 1, max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'recast') }, onCancel: [],
      }),
    ],
  },
  onStep: (state, step) => [...discardMoves(state, picked(step)), used(step.owner, 'recast'), draw(step.owner.seatId, 1)],
};

// The seat mark that records Nirvana's one use.
const NIRVANA_MARK = 'nirvana-used';

// Nirvana (may, once per game): when you would enter the dying round, discard
// every card you have (hand, equipment, judgment area), draw 3, recover to 3 HP
// (at most your max HP) and turn face up. You don't enter the dying round.
// Kingdom Wars Resurrection (`clearChained`): the seat also stops being Chained.
export const makeNirvana = (clearChained: boolean): SkillDefinition => ({
  id: 'nirvana',
  limited: true,
  triggers: [
    on<Dying>('before:DyingEffect', {
      condition: (state, dying, owner) =>
        dying.entering === true &&
        dying.seatId === owner.seatId &&
        !(dying.acted ?? []).includes(abilityKey(owner)) &&
        !state.seats.find((s) => s.id === owner.seatId)?.marks?.[NIRVANA_MARK],
      effect: (_state, dying, owner) => {
        const passed: Dying = { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] };
        return [ask(owner, [{ kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key: NIRVANA_MARK, by: 1 }, skillStep(owner, 'reborn')], [passed])];
      },
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const seat = state.seats.find((s) => s.id === owner.seatId)!;
    const all = state.zones.filter((z) => z.ownerSeatId === owner.seatId && ['hand', 'equip', 'judgment'].includes(z.kind)).flatMap((z) => z.cards.map((c) => c.instanceId));
    const to = Math.min(3, seat.maxCombinedHp);
    return [
      used(owner, 'reborn'),
      ...discardMoves(state, all),
      draw(owner.seatId, 3),
      ...(to > seat.combinedHp ? [{ kind: 'HealEffect' as const, target: { kind: 'seat' as const, seatId: owner.seatId }, amount: to - seat.combinedHp }] : []),
      { kind: 'TurnFaceUpEffect', seatId: owner.seatId },
      ...(clearChained ? [{ kind: 'SetChainedEffect' as const, seatId: owner.seatId, chained: false }] : []),
    ];
  },
});

export const nirvana: SkillDefinition = makeNirvana(false);

// Whether the seat wears armour.
const wearsArmour = (state: GameState, seatId: string, registry: ContentRegistry) =>
  (state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? []).some((c) => registry.cards.get(c.definitionId)?.equipSlot === 'armor');

// Eight Arrays (compulsory): while you wear no armour, you have Eight Trigrams'
// ability (shared with the card, Black Pommel included).
export const eightArrays: SkillDefinition = {
  id: 'eight-arrays',
  compulsory: true,
  triggers: [
    eightTrigramsTrigger(
      'eight-arrays',
      (_state, owner) => (owner.kind === 'general' ? { kind: 'skill', owner } : null),
      (state, owner, registry) => !wearsArmour(state, owner.seatId, registry)
    ),
  ],
  onJudged: (state, { owner, judged, data, done }, registry) => eightTrigramsJudged(state, owner, 'eight-arrays', judged, data, done, registry),
};

// Accepts hand cards of one colour (as the holder's suits count).
const ofColour = (colour: 'red' | 'black') => (card: CardInstance, state: GameState, seatId: string, registry: ContentRegistry) => colourFor(state, seatId, card, registry) === colour;

// Fire Strategy: a red hand card may be played as Blaze.
export const fireStrategy: SkillDefinition = { id: 'fire-strategy', conversions: [{ id: 'fire-strategy', as: 'blaze', cards: 1, accepts: ofColour('red'), when: 'play' }] };

// See Through: a black hand card may be used as Wuxie.
export const seeThrough: SkillDefinition = { id: 'see-through', conversions: [{ id: 'see-through', as: 'wuxie', cards: 1, accepts: ofColour('black'), when: 'respond' }] };

// Other living seats holding a hand card to compete with.
const competable = (state: GameState, seatId: string) => otherLivingSeatIds(state, seatId).filter((id) => handOf(state, id).length > 0);

// Heaven's Justice (active, once per turn): compete with any seat. Win: this
// turn, one more Sha, Sha ignore distance and may take one more target. Lose:
// no Sha this turn.
export const heavensJustice: SkillDefinition = {
  id: 'heavens-justice',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => handOf(state, seatId).length > 0 && competable(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: competable(state, seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'chosen') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const competing = competeStep(state, step, registry);
    if (competing) return competing;
    const { owner } = step;
    if (step.step === 'chosen') return competeStart(state, owner, picked(step)[0], 'result');
    // 'result'
    const flags = step.data?.['won'] ? [SHA_FLAGS.extraPlay, SHA_FLAGS.anyDistance, SHA_FLAGS.extraTarget] : [SHA_FLAGS.none];
    return flags.map((flag): Effect => ({ kind: 'SetTurnFlagEffect', flag }));
  },
};

// Sudden Attack (may): after a seat dodges your Sha (Shan or Eight Trigrams),
// you may discard one of its cards: a face-down hand card or a worn one.
export const suddenAttack: SkillDefinition = {
  id: 'sudden-attack',
  triggers: [
    atStep(['sha-dodged'], {
      condition: (state, step, owner) => owner.kind === 'general' && step.userSeatId === owner.seatId && isLiving(state, step.target.seatId) && ownCards(state, step.target.seatId, true).length > 0,
      effect: (state, step, owner) => {
        const general = owner as GeneralOwner;
        const target = step.target.seatId;
        const options = seatCardOptions(state, target, requireZoneOfKind(state.zones, 'discardPile').id, { judgment: false });
        return [askAtStep(owner, 'sudden-attack', step, [used(general, 'discarded', target), choiceOf(state, general, { verb: 'discard', targetSeatId: target, options }), actedOn(step, owner)])];
      },
    }),
  ],
};

// The turn flags recording Dueling Heroes' judged colour.
const DUEL_FLAG = { red: 'dueling-heroes-red', black: 'dueling-heroes-black' } as const;

// The colour Dueling Heroes judged this turn, for the turn owner only.
const judgedColour = (state: GameState, seatId: string): 'red' | 'black' | null => {
  if (state.turn.ownerSeatId !== seatId) return null;
  if (state.turn.flags?.[DUEL_FLAG.red]) return 'red';
  return state.turn.flags?.[DUEL_FLAG.black] ? 'black' : null;
};

// Dueling Heroes (may): at your Draw Phase, instead of drawing, judge and take
// the judgment card. For the rest of the turn, a hand card of the other colour
// may be played as Duel.
// The judged card's colour (as the owner counts suits): the other colour may be played as Duel.
export const duelingHeroesOutcome = (state: GameState, ownerSeatId: string, judged: CardInstance, registry: ContentRegistry): 'red' | 'black' =>
  colourFor(state, ownerSeatId, judged, registry) === 'red' ? 'red' : 'black';

export const duelingHeroes: SkillDefinition = {
  id: 'dueling-heroes',
  triggers: [
    atDrawPhase({
      condition: (_state, draw) => draw.count > 0,
      use: (_state, _passed, owner) => [{ kind: 'JudgeEffect', seatId: owner.seatId, reader: { kind: 'skill', owner } }],
    }),
  ],
  onJudged: (state, { owner, judged, done }, registry) => {
    const colour = duelingHeroesOutcome(state, owner.seatId, judged, registry);
    const keep: Effect = { kind: 'MoveCardEffect', cardInstanceId: judged.instanceId, toZoneId: handZoneId(state, owner.seatId), onlyFrom: requireZoneOfKind(state.zones, 'processing').id };
    return [keep, done, used(owner, `judged-${colour}`), { kind: 'SetTurnFlagEffect', flag: DUEL_FLAG[colour] }];
  },
  conversions: [
    {
      id: 'dueling-heroes',
      as: 'duel',
      cards: 1,
      when: 'play',
      accepts: (card, state, seatId, registry) => {
        const judged = judgedColour(state, seatId);
        const colour = colourFor(state, seatId, card, registry);
        return judged !== null && colour !== judged;
      },
    },
  ],
};

// Random Strike: 2 hand cards of one suit may be played as Hail of Arrows.
export const randomStrike: SkillDefinition = { id: 'random-strike', conversions: [{ id: 'random-strike', as: 'hail-of-arrows', cards: 2, sameSuit: true, when: 'play' }] };

// Bloodline (Lord skill, inert unless he is the Lord): the hand limit rises by 2 for every other living seat.
export const bloodline: SkillDefinition = {
  id: 'bloodline',
  lord: true,
  compulsory: true,
  modifiers: { handLimitBonus: (state, seatId) => 2 * otherLivingSeatIds(state, seatId).length },
};

// ── God Zhou Yu: Qin Music, Searing Flame ───────────────────────────────────

// How many cards `seatId` discarded from its hand in its latest Discard Phase, read from the log.
export function discardedInDiscardPhase(state: GameState, seatId: string): number {
  const hand = state.seats.find((s) => s.id === seatId)?.hand.zoneId;
  const discardPile = requireZoneOfKind(state.zones, 'discardPile').id;
  let count = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if (e.kind === 'PhaseChangedEvent' && (e as PhaseChangedEvent).phase === 'Discard' && (e as PhaseChangedEvent).seatId === seatId) return count;
    // The Discard Phase was skipped: this turn's log reaches back to its Play Phase (or an earlier turn) with no Discard Phase.
    if (e.kind === 'TurnAdvancedEvent' || (e.kind === 'PhaseChangedEvent' && (e as PhaseChangedEvent).phase === 'Play' && (e as PhaseChangedEvent).seatId === seatId)) return 0;
    if (e.kind === 'CardMovedEvent' && (e as CardMovedEvent).fromZoneId === hand && (e as CardMovedEvent).toZoneId === discardPile) count += 1;
  }
  return count;
}

// Qin Music (may): at the end of your Discard Phase, if you discarded 2 or more cards in it, every living seat, you included,
// recovers 1 HP or every one loses 1 HP, as you choose.
export const qinMusic: SkillDefinition = {
  id: 'qin-music',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) =>
        event.phase === 'End' && event.seatId === owner.seatId && state.turn.ownerSeatId === owner.seatId && isLiving(state, owner.seatId) && discardedInDiscardPhase(state, owner.seatId) >= 2,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'pick')])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const order = livingSeatOrderFrom(state, owner.seatId);
    return [
      choiceOf(state, owner, {
        verb: 'pick',
        options: [
          {
            id: 'recover',
            shows: { kind: 'label', text: 'Everyone Recovers 1 HP' },
            effects: [used(owner, 'recovered'), ...order.filter((id) => isHurt(state, id)).map((id): Effect => ({ kind: 'HealEffect', target: { kind: 'seat', seatId: id }, amount: 1 }))],
          },
          {
            id: 'lose',
            shows: { kind: 'label', text: 'Everyone Loses 1 HP' },
            effects: [used(owner, 'lost'), ...order.map((id): Effect => ({ kind: 'LoseHpEffect', seatId: id, amount: 1, abilityId: owner.skillId }))],
          },
        ],
      }),
    ];
  },
};

const FLAME_MARK = 'searing-flame-used';
const SUIT_ORDER: CardInstance['suit'][] = ['spade', 'heart', 'club', 'diamond'];

// The cards of `seatId`'s hand and equipment area, with each one's suit as the seat reads it.
const flameCards = (state: GameState, seatId: string, registry: ContentRegistry) =>
  ownCards(state, seatId, true).map((card) => ({ card, suit: suitOf(state, seatId, card, registry) }));
// Whether the seat holds a card of every suit, to pay for a stacked flame.
const canPayFlame = (state: GameState, seatId: string, registry: ContentRegistry) => {
  const suits = new Set(flameCards(state, seatId, registry).map((c) => c.suit));
  return SUIT_ORDER.every((s) => suits.has(s));
};

// Searing Flame (active, once per game): distribute up to 3 units of fire damage among the living seats. If a seat gets 2 or
// more, first discard one card of each suit and lose 3 HP (he can stack only while he can pay), then the flame is dealt.
export const searingFlame: SkillDefinition = {
  id: 'searing-flame',
  limited: true,
  active: {
    canUse: (state, { seatId }) => !state.seats.find((s) => s.id === seatId)?.marks?.[FLAME_MARK],
    start: (_state, { seatId, owner }) => [{ kind: 'IncrementEffect', scope: 'seat', seatId, key: FLAME_MARK, by: 1 }, skillStep(owner, 'give', { alloc: {}, left: 3 })],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const data = step.data ?? {};
    const alloc = (data['alloc'] as Record<string, number> | undefined) ?? {};
    const total = Object.values(alloc).reduce((a, b) => a + b, 0);
    switch (step.step) {
      case 'give': {
        const left = (data['left'] as number | undefined) ?? 0;
        if (left <= 0) return [skillStep(owner, 'pay', { alloc })];
        const payable = canPayFlame(state, owner.seatId, registry);
        const options = livingSeatOrderFrom(state, owner.seatId)
          .filter((id) => !alloc[id] || payable)
          .map((id) => ({ id, shows: { kind: 'seat' as const, seatId: id }, effects: [skillStep(owner, 'give', { alloc: { ...alloc, [id]: (alloc[id] ?? 0) + 1 }, left: left - 1 })] }));
        const done = total > 0 ? [{ id: 'done', shows: { kind: 'label' as const, text: 'Done' }, effects: [skillStep(owner, 'pay', { alloc })] }] : [];
        return [choiceOf(state, owner, { verb: 'pick', options: [...options, ...done] })];
      }
      case 'pay': {
        if (!Object.values(alloc).some((n) => n >= 2)) return [skillStep(owner, 'deal', { alloc })];
        const queue = (data['queue'] as CardInstance['suit'][] | undefined) ?? SUIT_ORDER;
        if (queue.length === 0) return [{ kind: 'LoseHpEffect', seatId: owner.seatId, amount: 3, abilityId: owner.skillId }, skillStep(owner, 'deal', { alloc })];
        const ofSuit = flameCards(state, owner.seatId, registry).filter((c) => c.suit === queue[0]).map((c) => c.card);
        const next = skillStep(owner, 'pay', { alloc, queue: queue.slice(1) });
        if (ofSuit.length <= 1) return [...discardMoves(state, ofSuit.map((c) => c.instanceId)), next];
        return [choiceOf(state, owner, { verb: 'discard', options: ofSuit.map((c) => ({ id: c.instanceId, shows: { kind: 'card' as const, card: c }, effects: [...discardMoves(state, [c.instanceId]), next] })) })];
      }
      default: {
        if (!isLiving(state, owner.seatId)) return [];
        const flame = (id: string): Effect => {
          const hit = skillDamage(owner, id);
          return hit.kind === 'DamageEffect' ? { ...hit, damage: { ...hit.damage, nature: 'fire' } } : hit;
        };
        return [used(owner, 'dealt'), ...livingSeatOrderFrom(state, owner.seatId).flatMap((id) => Array.from({ length: alloc[id] ?? 0 }, () => flame(id)))];
      }
    }
  },
};

// ── God Zhuge Liang: Seven Stars, Fierce Wind, Heavy Fog ────────────────────

type StarDamage = Extract<Effect, { kind: 'DamageEffect' }>;

// The cards in `seatId`'s secret Stars zone.
const starsOf = (state: GameState, seatId: string): CardInstance[] => {
  const zoneId = state.seats.find((s) => s.id === seatId)?.stars?.zoneId;
  return state.zones.find((z) => z.id === zoneId)?.cards ?? [];
};
const starsZoneId = (state: GameState, seatId: string) => state.seats.find((s) => s.id === seatId)!.stars!.zoneId;
const markOf = (state: GameState, seatId: string, key: string) => state.seats.find((s) => s.id === seatId)?.marks?.[key] ?? 0;

// Seven Stars: as the game begins (the first Start Phase), draw 7 and file 7 of your cards face down as Stars (only you see them). After your
// Draw Phase you may exchange any number of hand cards for as many Stars.
export const sevenStars: SkillDefinition = {
  id: 'seven-stars',
  triggers: [
    // The beginning of the game: the first Start Phase, before any seat acts. (Filing while Generals are still being chosen would block the other seats' choices.)
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Start' && isLiving(state, owner.seatId) && starsOf(state, owner.seatId).length === 0 && !markOf(state, owner.seatId, 'stars-filed'),
      effect: (_state, _event, owner) => [{ kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key: 'stars-filed', by: 1 }, draw(owner.seatId, 7), skillStep(owner, 'file')],
    }),
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) =>
        event.phase === 'Play' && event.seatId === owner.seatId && state.turn.ownerSeatId === owner.seatId && isLiving(state, owner.seatId) && starsOf(state, owner.seatId).length > 0 && handOf(state, owner.seatId).length > 0,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'swap-hand')])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const data = step.data ?? {};
    const hand = handOf(state, owner.seatId);
    const stars = starsOf(state, owner.seatId);
    switch (step.step) {
      case 'file': {
        const need = Math.min(7, hand.length);
        if (need === 0) return [];
        return [selectionOf(state, owner, { of: 'cards', eligibleIds: hand.map((c) => c.instanceId), min: need, max: need, then: { kind: 'skill-step', step: skillStep(owner, 'filed') } })];
      }
      case 'filed':
        return [...picked(step).map((id): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: id, toZoneId: starsZoneId(state, owner.seatId), onlyFrom: handZoneId(state, owner.seatId) })), used(owner, 'filed')];
      case 'swap-hand':
        return [selectionOf(state, owner, { of: 'cards', eligibleIds: hand.map((c) => c.instanceId), min: 1, max: Math.min(hand.length, stars.length), then: { kind: 'skill-step', step: skillStep(owner, 'swap-stars') }, onCancel: [] })];
      case 'swap-stars': {
        const mine = picked(step);
        return [selectionOf(state, owner, { of: 'cards', eligibleIds: stars.map((c) => c.instanceId), min: mine.length, max: mine.length, then: { kind: 'skill-step', step: skillStep(owner, 'swapped', { mine }) }, onCancel: [] })];
      }
      default: {
        const mine = (data['mine'] as string[] | undefined) ?? [];
        return [
          used(owner, 'swapped'),
          ...mine.map((id): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: id, toZoneId: starsZoneId(state, owner.seatId), onlyFrom: handZoneId(state, owner.seatId) })),
          ...picked(step).map((id): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: id, toZoneId: handZoneId(state, owner.seatId), onlyFrom: starsZoneId(state, owner.seatId) })),
        ];
      }
    }
  },
};

const WIND_KEY = (ownerSeatId: string) => `fierce-wind:${ownerSeatId}`;
const FOG_KEY = (ownerSeatId: string) => `heavy-fog:${ownerSeatId}`;

// Removes `key`'s mark from every seat that has it.
const clearMarks = (state: GameState, key: string): Effect[] =>
  state.seats.filter((s) => (s.marks?.[key] ?? 0) > 0).map((s): Effect => ({ kind: 'IncrementEffect', scope: 'seat', seatId: s.id, key, by: -(s.marks?.[key] ?? 0) }));

const atEndOfTurn = (state: GameState, event: PhaseChangedEvent, owner: GeneralOwner) =>
  event.phase === 'End' && event.seatId === owner.seatId && state.turn.ownerSeatId === owner.seatId && isLiving(state, owner.seatId) && starsOf(state, owner.seatId).length > 0;

// Fierce Wind (may): at the end of your turn, discard 1 Star and choose a seat: every fire damage it takes is 1 more until the
// start of your next turn.
export const fierceWind: SkillDefinition = {
  id: 'fierce-wind',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: atEndOfTurn,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'star')])],
    }),
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId && state.seats.some((s) => (s.marks?.[WIND_KEY(owner.seatId)] ?? 0) > 0),
      effect: (state, _event, owner) => clearMarks(state, WIND_KEY(owner.seatId)),
    }),
    on<StarDamage>('before:DamageEffect', {
      condition: (state, step, owner) =>
        !(step.acted ?? []).includes(abilityKey(owner)) && step.damage.nature === 'fire' && step.damage.target.kind === 'seat' && markOf(state, step.damage.target.seatId, WIND_KEY(owner.seatId)) > 0,
      effect: (_state, step, owner) => [
        {
          ...step,
          damage: { ...step.damage, amount: step.damage.amount + 1, ...(step.damage.base !== undefined ? { base: step.damage.base + 1 } : {}) },
          acted: [...(step.acted ?? []), abilityKey(owner)],
        },
      ],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const stars = starsOf(state, owner.seatId);
    if (step.step === 'star') {
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: stars.map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'seat') }, onCancel: [] })];
    }
    const star = picked(step)[0];
    if (step.step === 'seat') {
      return [choiceOf(state, owner, { verb: 'pick', options: seatOptions(livingSeatOrderFrom(state, owner.seatId), (id) => [skillStep(owner, 'mark', { star, target: id })]) })];
    }
    const target = step.data?.['target'] as string;
    const starId = step.data?.['star'] as string;
    return [used(owner, 'marked', target), ...discardMoves(state, [starId]), { kind: 'IncrementEffect', scope: 'seat', seatId: target, key: WIND_KEY(owner.seatId), by: 1 }];
  },
};

// Heavy Fog (may): at the end of your turn, discard 1 Star for each seat you choose: they take no damage but lightning damage until
// the start of your next turn.
export const heavyFog: SkillDefinition = {
  id: 'heavy-fog',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: atEndOfTurn,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'seats')])],
    }),
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId && state.seats.some((s) => (s.marks?.[FOG_KEY(owner.seatId)] ?? 0) > 0),
      effect: (state, _event, owner) => clearMarks(state, FOG_KEY(owner.seatId)),
    }),
    on<StarDamage>('before:DamageEffect', {
      condition: (state, step, owner) =>
        step.damage.nature !== 'thunder' && step.damage.target.kind === 'seat' && markOf(state, step.damage.target.seatId, FOG_KEY(owner.seatId)) > 0,
      effect: (_state, step, owner) => [used(owner, 'fogged', step.damage.target.kind === 'seat' ? step.damage.target.seatId : undefined)],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const stars = starsOf(state, owner.seatId);
    if (step.step === 'seats') {
      return [selectionOf(state, owner, { of: 'seats', eligibleIds: livingSeatOrderFrom(state, owner.seatId), min: 1, max: Math.min(stars.length, livingSeatOrderFrom(state, owner.seatId).length), then: { kind: 'skill-step', step: skillStep(owner, 'stars') }, onCancel: [] })];
    }
    if (step.step === 'stars') {
      const seats = picked(step);
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: stars.map((c) => c.instanceId), min: seats.length, max: seats.length, then: { kind: 'skill-step', step: skillStep(owner, 'fog', { seats }) }, onCancel: [] })];
    }
    const seats = (step.data?.['seats'] as string[] | undefined) ?? [];
    return [...seats.map((id): Effect => used(owner, 'fogged', id)), ...discardMoves(state, picked(step)), ...seats.map((id): Effect => ({ kind: 'IncrementEffect', scope: 'seat', seatId: id, key: FOG_KEY(owner.seatId), by: 1 }))];
  },
};

export const FIRE_GENERALS: GeneralSkillSet[] = [
  { id: 'dian-wei', skills: [assault] },
  { id: 'xun-yu', skills: [rouseTheTiger, eternalLoyalty] },
  { id: 'pang-tong', skills: [shackle, nirvana] },
  { id: 'fire-zhuge-liang', skills: [eightArrays, fireStrategy, seeThrough] },
  { id: 'taishi-ci', skills: [heavensJustice] },
  { id: 'pang-de', skills: [horsemanship, suddenAttack] },
  { id: 'yan-liang-and-wen-chou', skills: [duelingHeroes] },
  { id: 'yuan-shao', skills: [randomStrike, bloodline] },
  { id: 'god-zhou-yu', skills: [qinMusic, searingFlame] },
  { id: 'god-zhuge-liang', skills: [sevenStars, fierceWind, heavyFog] },
];
