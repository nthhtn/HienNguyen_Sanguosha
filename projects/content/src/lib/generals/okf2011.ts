import type { CardInstance, CardMovedEvent, CardUse, UsedCard, ContentRegistry, DamageDealtEvent, Effect, GameState, HpLostEvent, SeatEliminatedEvent, SkillDefinition } from 'engine';
import { drawPileTop, requireZoneOfKind, isInPlay } from 'engine';
import { abilityKey } from '../shared/steps';
import type { GeneralSkillSet } from './types';
import { stopsSha } from '../shared/armor';
import { ask, choiceOf, discardMoves, lastMoveBetween, skillDamage, draw, equipZoneId, heal, isHurt, ownCards, handZoneId, isLastMoveOfStep, isLiving, on, otherLivingSeatIds, reasonOf, selectionOf, seatOptions, skillStep, used } from '../shared/skills';
import { killedByLivingOther } from './mountain';
import { lastOfInstance } from './wu';
import { shaAt } from '../cards/sha';
import { WINE_FLAG } from '../cards/wine';
import { untargetableBy } from '../shared/abilities';
import { inAttackRange, isShaCard, seatDistance } from '../shared/queries';
import { cancelsCardsOnOwner } from '../shared/cancel';
import { competeStart, competeStep } from '../shared/compete';
import { SHA_FLAGS, ambushFlagOf } from '../shared/queries';
import { handOf, rescuePlayedFor } from '../shared/queries';
import { seatCardOptions } from '../shared/choices';
import { suitOf } from '../shared/suits';

// The OKF 2011 Generals' skills (OKF 2011 Cao Zhi rules spec). Every skill acts for the `owner` the engine passes
// in: the same General can sit at two seats in tests, so a skill must never find "its" seat by searching for its id.

const damagedSeatId = (event: DamageDealtEvent) => (event.damage.target.kind === 'seat' ? event.damage.target.seatId : null);
const isFaceDown = (state: GameState, seatId: string) => !!state.seats.find((s) => s.id === seatId)?.faceDown;

// The seat that judged `card`, from the log: the judgment shown for it, or the judgment a changer replaced it in.
function judgeOf(state: GameState, card: CardInstance): string | null {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'JudgmentEvent' && entry.card.instanceId === card.instanceId) return entry.seatId;
    if (entry.kind === 'JudgmentChangedEvent' && (entry.card.instanceId === card.instanceId || entry.replaced.instanceId === card.instanceId)) return entry.judgedSeatId;
  }
  return null;
}

// The club cards of the discard that has just ended, which Fallen Bloom may take: the unbroken run of cards moved to
// the discard pile at the end of the log, that are still in it and were not Cao Zhi's, a used card's or a Compete's.
// A used card goes from the hand to the pile right behind its CardPlayedEvent, a Compete's cards right behind their
// CardShownEvents; neither is a discard (a Recast is a play, so it is a used card too). A judgment card counts for
// the seat that judged. This is the log reading Kingdom Wars Comity uses: the engine gives a move no reason.
function bloomCards(state: GameState, ownerSeatId: string): string[] {
  const pile = requireZoneOfKind(state.zones, 'discardPile');
  const run: CardMovedEvent[] = [];
  let i = state.log.length - 1;
  for (; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'CardMovedEvent' && entry.toZoneId === pile.id) run.unshift(entry);
    else break;
  }
  const notDiscards = new Set<string>();
  for (; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'CardShownEvent') notDiscards.add(entry.card.instanceId);
    else {
      if (entry.kind === 'CardPlayedEvent') entry.card.physical.forEach((c) => notDiscards.add(c.instanceId));
      break;
    }
  }
  return run
    .filter((event) => {
      if (event.card?.suit !== 'club' || notDiscards.has(event.cardInstanceId) || !pile.cards.some((c) => c.instanceId === event.cardInstanceId)) return false;
      const from = state.zones.find((z) => z.id === event.fromZoneId);
      if (from?.kind === 'processing') {
        const judge = judgeOf(state, event.card);
        return judge !== null && judge !== ownerSeatId;
      }
      return from?.ownerSeatId !== undefined && from.ownerSeatId !== ownerSeatId;
    })
    .map((event) => event.cardInstanceId);
}

// Fallen Bloom (may): when another character's club card goes to the discard pile (discarded, or flipped as a
// judgment, or from a dead seat), he may take it into his hand. One ask per instance, taking every club card of it.
export const fallenBloom: SkillDefinition = {
  id: 'fallen-bloom',
  triggers: [
    on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (state, event, owner) => {
        if (!isLiving(state, owner.seatId) || !isLastMoveOfStep(state, event)) return false;
        // A run of discards queued as separate effects goes on while the next one is another move to the pile.
        const pileId = requireZoneOfKind(state.zones, 'discardPile').id;
        const next = state.resolutionQueue?.[0];
        if (next?.kind === 'MoveCardEffect' && next.toZoneId === pileId) return false;
        return bloomCards(state, owner.seatId).length > 0;
      },
      effect: (state, _event, owner): Effect[] => {
        const pileId = requireZoneOfKind(state.zones, 'discardPile').id;
        const hand = handZoneId(state, owner.seatId);
        const take: Effect[] = bloomCards(state, owner.seatId).map((cardInstanceId) => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: hand, onlyFrom: pileId }));
        return [ask(owner, [used(owner), ...take])];
      },
    }),
  ],
};

// Wine Poems. Face up, he may turn face down to use Wine with no card: in his Play Phase (Wine's turn limit applies) or
// in his own dying round (the rescue Wine). Taking damage while face down, he may turn face up once it resolves.
export const winePoems: SkillDefinition = {
  id: 'wine-poems',
  conversions: [
    {
      id: 'wine-poems',
      as: 'wine',
      cards: 0,
      when: 'both',
      payable: (state, seatId) => isLiving(state, seatId) && !isFaceDown(state, seatId),
      cost: (_state, seatId): Effect[] => [{ kind: 'TurnFaceDownEffect', seatId }],
    },
  ],
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => damagedSeatId(event) === owner.seatId && isLiving(state, owner.seatId) && isFaceDown(state, owner.seatId),
      effect: (_state, _event, owner): Effect[] => [ask(owner, [used(owner), { kind: 'TurnFaceUpEffect', seatId: owner.seatId }])],
    }),
  ],
};

const wearsArmor = (state: GameState, seatId: string, registry: ContentRegistry): boolean =>
  (state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? []).some((c) => registry.cards.get(c.definitionId)?.equipSlot === 'armor');

// Heavy Resolve (compulsory): while his armor slot is empty, a black Sha has no effect on him. It acts at the Sha's
// armor step, as Black Shield does; unlike armor it is not turned off by an attacker's Black Pommel. A Sha with no
// colour still hits.
export const heavyResolve: SkillDefinition = {
  id: 'heavy-resolve',
  compulsory: true,
  triggers: [stopsSha('heavy-resolve', (card) => card.colour === 'black', { armor: false, when: (state, seatId, registry) => !wearsArmor(state, seatId, registry) })],
};

type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;

// Unfeeling (compulsory): every damage her seat deals is applied as the target losing that much HP. Rewriting the
// effect ahead of its application means nothing records damage: it has no nature (so no chain), reaches no
// damage reaction, and the dying round it may cause names no killer (so no kill reward or penalty).
export const unfeeling: SkillDefinition = {
  id: 'unfeeling',
  compulsory: true,
  triggers: [
    on<DamageStep>('before:DamageEffect', {
      condition: (_state, { damage }, owner) => damage.source?.kind === 'seat' && damage.source.seatId === owner.seatId && damage.target.kind === 'seat' && damage.amount > 0,
      effect: (_state, { damage }, owner): Effect[] => [
        { kind: 'LoseHpEffect', seatId: (damage.target as { seatId: string }).seatId, amount: damage.amount, abilityId: owner.skillId },
      ],
    }),
  ],
};

// The cards `seatId` is short of her lost HP (0 when her hand is at least as large).
function shortOfLostHp(state: GameState, seatId: string): number {
  const seat = state.seats.find((s) => s.id === seatId);
  return seat ? Math.max(0, seat.maxCombinedHp - seat.combinedHp - handOf(state, seatId).length) : 0;
}

// Whether `event` is the last card to leave `seatId`'s hand in its instance: one effect moving several cards, or
// moves queued right behind it, ask once (as Continuation's lastOfInstance does for the equipment area).
function lastLeavingHand(state: GameState, event: CardMovedEvent, seatId: string): boolean {
  const hand = handZoneId(state, seatId);
  const at = state.log.lastIndexOf(event);
  if (at >= 0 && state.log.slice(at + 1).some((e) => e.kind === 'CardMovedEvent' && e.fromZoneId === hand && e.toZoneId !== hand)) return false;
  const inHand = handOf(state, seatId);
  for (const item of state.resolutionQueue ?? []) {
    if (item.kind !== 'MoveCardEffect') break;
    if (item.toZoneId !== hand && inHand.some((c) => c.instanceId === item.cardInstanceId)) return false;
  }
  return true;
}

// Mourning (may): when her hand is smaller than her lost HP, she may draw up to her lost HP. Asked once per instance
// of cards leaving her hand, and when damage or plain HP loss makes her lost HP outgrow her hand. Not in her own
// Discard Phase. A used Peach leaves her hand before it heals, so it is asked at the lower HP.
export const mourning: SkillDefinition = {
  id: 'mourning',
  triggers: [
    on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (state, event, owner) => event.fromZoneId === handZoneId(state, owner.seatId) && event.toZoneId !== event.fromZoneId && mourningDue(state, owner.seatId) && lastLeavingHand(state, event, owner.seatId),
      effect: (state, _event, owner): Effect[] => [ask(owner, [used(owner), draw(owner.seatId, shortOfLostHp(state, owner.seatId))])],
    }),
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => damagedSeatId(event) === owner.seatId && mourningDue(state, owner.seatId),
      effect: (state, _event, owner): Effect[] => [ask(owner, [used(owner), draw(owner.seatId, shortOfLostHp(state, owner.seatId))])],
    }),
    on<HpLostEvent>('after:HpLostEvent', {
      condition: (state, event, owner) => event.seatId === owner.seatId && mourningDue(state, owner.seatId),
      effect: (state, _event, owner): Effect[] => [ask(owner, [used(owner), draw(owner.seatId, shortOfLostHp(state, owner.seatId))])],
    }),
  ],
};

const mourningDue = (state: GameState, seatId: string): boolean =>
  isLiving(state, seatId) && !(state.phase === 'Discard' && state.turn.ownerSeatId === seatId) && shortOfLostHp(state, seatId) > 0;

type HealStep = Extract<Effect, { kind: 'HealEffect' }>;

// The seat that heals `ownerSeatId` through `effect`, when it is another seat: the one named on the effect, or for
// a Peach played in his dying round (which carries no source) the seat that played it, read from the log as
// Rescued does.
function healerOf(state: GameState, effect: HealStep, ownerSeatId: string): string | null {
  const healer = effect.source ?? rescuePlayedFor(state, ownerSeatId)?.seatId ?? null;
  return healer !== null && healer !== ownerSeatId && isLiving(state, healer) ? healer : null;
}

// The HP `effect` would really give him: capped at his maximum.
function recoveredBy(state: GameState, effect: HealStep, seatId: string): number {
  const seat = state.seats.find((s) => s.id === seatId);
  return seat ? Math.max(0, Math.min(effect.amount, seat.maxCombinedHp - seat.combinedHp)) : 0;
}

// Grudge (compulsory). Damage to him: the seat that dealt it, when it is another seat, gives him a heart card
// from its hand or loses 1 HP (plain HP loss, so it triggers no damage reaction), once per damage instance; with no
// heart card it just loses the HP. A dying round the damage caused settles first, and if he dies nothing is asked.
// Healing him: another seat that heals him draws 1 card per HP he really recovers.
export const grudge: SkillDefinition = {
  id: 'grudge',
  compulsory: true,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const source = event.damage.source;
        return damagedSeatId(event) === owner.seatId && isLiving(state, owner.seatId) && source?.kind === 'seat' && source.seatId !== owner.seatId && isLiving(state, source.seatId);
      },
      // The ask is a step: it is worked out when it runs, after any dying round, and only if he is still alive.
      effect: (_state, event, owner): Effect[] => [skillStep(owner, 'owed', { damager: (event.damage.source as { seatId: string }).seatId })],
    }),
    on<HealStep>('before:HealEffect', {
      condition: (state, effect, owner) => effect.target.kind === 'seat' && effect.target.seatId === owner.seatId && healerOf(state, effect, owner.seatId) !== null && recoveredBy(state, effect, owner.seatId) > 0,
      effect: (state, effect, owner): Effect[] => {
        const healer = healerOf(state, effect, owner.seatId)!;
        return [effect, used(owner, 'drew', healer), draw(healer, recoveredBy(state, effect, owner.seatId))];
      },
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const damager = step.data?.['damager'] as string;
    if (!isLiving(state, owner.seatId) || !isLiving(state, damager)) return [];
    const lose: Effect[] = [used(owner, 'lost-hp', damager), { kind: 'LoseHpEffect', seatId: damager, amount: 1, abilityId: owner.skillId }];
    const hearts = handOf(state, damager).filter((c) => suitOf(state, damager, c, registry) === 'heart');
    if (hearts.length === 0) return lose;
    const to = handZoneId(state, owner.seatId);
    return [
      choiceOf(state, owner, {
        verb: 'give',
        seatId: damager,
        targetSeatId: owner.seatId,
        options: [
          ...hearts.map((card) => ({ id: card.instanceId, shows: { kind: 'card' as const, card }, effects: [used(owner, 'gave', damager, card.instanceId), { kind: 'MoveCardEffect' as const, cardInstanceId: card.instanceId, toZoneId: to }] })),
          { id: 'lose-hp', shows: { kind: 'label' as const, text: 'Lose 1 HP' }, effects: lose },
        ],
      }),
    ];
  },
};

const heartsOf = (state: GameState, seatId: string, registry: ContentRegistry): CardInstance[] => handOf(state, seatId).filter((c) => suitOf(state, seatId, c, registry) === 'heart');

// The card that the take just moved into `ownerSeatId`'s hand from `victimId`'s hand or worn cards; none if it went to the
// draw pile instead (SkillDefinition.lostCard).
function takenFrom(state: GameState, ownerSeatId: string, victimId: string): string | undefined {
  const to = handZoneId(state, ownerSeatId);
  const from = new Set(state.zones.filter((z) => z.ownerSeatId === victimId && (z.kind === 'hand' || z.kind === 'equip')).map((z) => z.id));
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'CardMovedEvent' && (entry.insteadOf ?? entry.toZoneId) === to && from.has(entry.fromZoneId)) return entry.insteadOf ? undefined : entry.cardInstanceId;
  }
  return undefined;
}

// Dazzle (active, once per turn, Play Phase). He gives another seat a heart card from his hand; he must then take
// a card of that seat (a hand card at random, or a worn one) and give it to any seat except that one, or keep it.
export const dazzle: SkillDefinition = {
  id: 'dazzle',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }, registry) => heartsOf(state, seatId, registry!).length > 0 && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, { of: 'cards', eligibleIds: heartsOf(state, seatId, registry!).map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'picked') }, onCancel: [] }),
    ],
  },
  onStep: (state, step) => {
    const { owner } = step;
    if (step.step === 'picked') {
      const card = (step.data?.['picked'] as string[] | undefined)?.[0];
      const others = otherLivingSeatIds(state, owner.seatId);
      if (!card || others.length === 0 || !handOf(state, owner.seatId).some((c) => c.instanceId === card)) return [];
      return [
        choiceOf(state, owner, {
          verb: 'give',
          options: seatOptions(others, (id) => [used(owner, 'gave', id, card), { kind: 'MoveCardEffect', cardInstanceId: card, toZoneId: handZoneId(state, id) }, skillStep(owner, 'take', { victim: id })]),
        }),
      ];
    }
    const victim = step.data?.['victim'] as string;
    if (step.step === 'take') {
      if (!isLiving(state, victim)) return [];
      const options = seatCardOptions(state, victim, handZoneId(state, owner.seatId), { judgment: false }).map((o) => ({ ...o, effects: [...o.effects, skillStep(owner, 'give', { victim })] }));
      return options.length > 0 ? [choiceOf(state, owner, { verb: 'take', targetSeatId: victim, options })] : [];
    }
    // The taken card goes to any seat but its old owner (keeping it is giving it to himself).
    const card = takenFrom(state, owner.seatId, victim);
    if (!card || !handOf(state, owner.seatId).some((c) => c.instanceId === card)) return [];
    const givees = [owner.seatId, ...otherLivingSeatIds(state, owner.seatId).filter((id) => id !== victim)];
    return [
      choiceOf(state, owner, {
        verb: 'give',
        options: seatOptions(givees, (id) => (id === owner.seatId ? [] : [{ kind: 'MoveCardEffect', cardInstanceId: card, toZoneId: handZoneId(state, id) }])),
      }),
    ];
  },
};

// Winning Hearts (active, once per turn, Play Phase). With more hand cards than his maximum HP he looks at the top 3 cards
// of the draw pile and may take each heart among them (shown to everyone); the rest go back on top in any order he picks
// (top only). The use is spent even when no heart is there. No reshuffle: a short pile shows what it holds.
const LOOK = 3;
export const winningHearts: SkillDefinition = {
  id: 'winning-hearts',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => {
      const seat = state.seats.find((s) => s.id === seatId);
      return !!seat && handOf(state, seatId).length > seat.maxCombinedHp && drawPileTop(state, 1).length > 0;
    },
    start: (state, { owner }) => [skillStep(owner, 'look')],
  },
  onStep: (state, step) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    const data = step.data ?? {};
    // First visit: the cards looked at, top first. Later visits carry them, with the hearts still to be decided.
    const looked = (data['looked'] as string[] | undefined) ?? drawPileTop(state, LOOK).map((c) => c.instanceId);
    const pile = drawPileTop(state, Math.max(looked.length, 1) + LOOK);
    const inPile = (id: string) => pile.find((c) => c.instanceId === id);
    let hearts = (data['hearts'] as string[] | undefined) ?? looked.filter((id) => inPile(id)?.suit === 'heart');
    const taken = (data['taken'] as string[] | undefined) ?? [];
    const decided = data['decided'] as string | undefined;
    if (decided) hearts = hearts.filter((id) => id !== decided);
    const card = hearts.length > 0 ? inPile(hearts[0]!) : undefined;
    if (card) {
      const rest = { looked, hearts: hearts.slice(1), taken: [...taken] };
      return [
        choiceOf(state, owner, {
          verb: 'take',
          options: [
            { id: 'take', shows: { kind: 'card' as const, card }, effects: [{ kind: 'ShowCardEffect' as const, seatId: owner.seatId, cardInstanceId: card.instanceId, abilityId: owner.skillId }, { kind: 'MoveCardEffect' as const, cardInstanceId: card.instanceId, toZoneId: handZoneId(state, owner.seatId) }, skillStep(owner, 'look', { ...rest, taken: [...taken, card.instanceId] })] },
            { id: 'leave', shows: { kind: 'decline' as const }, effects: [skillStep(owner, 'look', rest)] },
          ],
        }),
      ];
    }
    // Every heart decided: what is still on top goes back, in an order he picks (nothing to pick among fewer than two).
    const back = looked.filter((id) => inPile(id) && !taken.includes(id));
    if (back.length < 2) return [];
    return [{ kind: 'OpenArrangementEffect', arrangement: { id: `winning-hearts-${owner.seatId}-${state.log.length}`, seatId: owner.seatId, reason: reasonOf(owner), cardInstanceIds: back, topOnly: true } }];
  },
};

// Bottomless Tears (compulsory, after he is out): the seat that killed him discards its whole hand and all its
// equipment (the Judgment slot stays). It acts before the Identity kill reward (the mode's reward triggers wait for
// the skills), so a Rebel's killer discards everything and then draws its 3 cards.
const heldCards = (state: GameState, seatId: string): { hand: string; worn: string } => {
  const seat = state.seats.find((s) => s.id === seatId)!;
  return { hand: seat.hand.zoneId, worn: seat.equipped.zoneId };
};
export const bottomlessTears: SkillDefinition = {
  id: 'bottomless-tears',
  compulsory: true,
  afterDeath: true,
  triggers: [
    on<SeatEliminatedEvent>('after:SeatEliminatedEvent', {
      condition: (state, event, owner) => {
        if (!killedByLivingOther(state, event, owner)) return false;
        const { hand, worn } = heldCards(state, event.killerSeatId!);
        return [hand, worn].some((id) => (state.zones.find((z) => z.id === id)?.cards.length ?? 0) > 0);
      },
      effect: (state, event, owner) => {
        const { hand, worn } = heldCards(state, event.killerSeatId!);
        return [used(owner, 'discarded-all', event.killerSeatId), { kind: 'DiscardZoneEffect', zoneId: hand }, { kind: 'DiscardZoneEffect', zoneId: worn }];
      },
    }),
  ],
};

// Speechless (compulsory): a non-delay Tool another seat aims at him has no effect on him, and a non-delay Tool he uses
// has no effect on any other seat. Each target of a Tool is checked on its own (Peach Garden heals only him when he
// plays it), the card is used and wasted for that target, as with the Kingdom Wars cancelling skills. Negate targets no
// one and delayed Tools are placed, not aimed, so neither is touched.
type ToolOnTarget = Extract<Effect, { kind: 'ToolOnTargetEffect' }>;
const isNonDelayTool = (registry: ContentRegistry, cardId: string) => {
  const def = registry.cards.get(cardId);
  return def?.category === 'tool' && !def.delayed;
};
// Whether a Tool by `userSeatId` at `targetSeatId` is cancelled by the Speechless of `ownerSeatId`.
const speechlessStops = (registry: ContentRegistry, cardId: string, userSeatId: string, targetSeatId: string, ownerSeatId: string) =>
  isNonDelayTool(registry, cardId) && userSeatId !== targetSeatId && (targetSeatId === ownerSeatId || userSeatId === ownerSeatId);
export const speechless: SkillDefinition = {
  id: 'speechless',
  compulsory: true,
  triggers: [
    {
      ...on<ToolOnTarget>('before:ToolOnTargetEffect', {
        condition: (_state, effect, owner, registry) => effect.target.kind === 'seat' && speechlessStops(registry!, effect.tool.as, effect.userSeatId, effect.target.seatId, owner.seatId),
        effect: (_state, effect, owner) => [used(owner, 'no-effect', effect.userSeatId, effect.tool.as)],
      }),
      // Read by bots only: neither aim a Tool at him nor waste his own.
      stops: (_state: GameState, use: CardUse, ownerSeatId: string, registry: ContentRegistry) => speechlessStops(registry, use.card.as, use.userSeatId, use.targetSeatId, ownerSeatId),
    },
  ],
};

// Recommendation (active, once per turn, Play Phase): he discards 1 to 3 of his cards (hand or worn) and picks another
// seat, which draws as many; 3 cards of one type (Basic, Tool or Equipment) also recover 1 HP for him if he is hurt.
const cardTypeOf = (registry: ContentRegistry, card: CardInstance) => registry.cards.get(card.definitionId)?.category;
export const recommendation: SkillDefinition = {
  id: 'recommendation',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => ownCards(state, seatId, true).length > 0 && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, {
        of: 'cards', eligibleIds: ownCards(state, seatId, true).map((c) => c.instanceId), min: 1, max: 3,
        then: { kind: 'skill-step', step: skillStep(owner, 'picked') }, onCancel: [],
      }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    if (step.step === 'picked') {
      const own = new Set(ownCards(state, owner.seatId, true).map((c) => c.instanceId));
      const cards = picked.filter((id) => own.has(id));
      const others = otherLivingSeatIds(state, owner.seatId);
      if (cards.length === 0 || cards.length !== picked.length || others.length === 0) return [];
      const same = cards.length === 3 && new Set(ownCards(state, owner.seatId, true).filter((c) => cards.includes(c.instanceId)).map((c) => cardTypeOf(registry!, c))).size === 1;
      return [
        choiceOf(state, owner, {
          verb: 'give',
          options: seatOptions(others, (id) => [
            used(owner, 'recommended', id),
            ...discardMoves(state, cards),
            draw(id, cards.length),
            ...(same ? [skillStep(owner, 'heal')] : []),
          ]),
        }),
      ];
    }
    // 'heal': three cards of one type, only when he is hurt.
    return isLiving(state, owner.seatId) && isHurt(state, owner.seatId) ? [heal(owner.seatId)] : [];
  },
};

// Whirlwind (may): each time he loses equipment (once per instance), he picks one: a Sha at any other seat with no Sha
// card (not played, so not counted toward his one Sha a turn; Wine still boosts it in his own turn), or 1 damage to a seat
// at distance 1 or less. A Sha cannot be aimed at a seat that is untargetable for it.
const WHIRLWIND_SHA: UsedCard = { as: 'sha', colour: 'none', physical: [] };
const whirlwindShaTargets = (state: GameState, ownerSeatId: string, registry: ContentRegistry) =>
  otherLivingSeatIds(state, ownerSeatId).filter((id) => !untargetableBy(state, id, 'sha', registry));
const whirlwindDamageTargets = (state: GameState, ownerSeatId: string, registry: ContentRegistry) =>
  otherLivingSeatIds(state, ownerSeatId).filter((id) => seatDistance(state, ownerSeatId, id, registry) <= 1);
export const whirlwind: SkillDefinition = {
  id: 'whirlwind',
  triggers: [
    on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (state, event, owner, registry) =>
        isLiving(state, owner.seatId) &&
        event.fromZoneId === equipZoneId(state, owner.seatId) &&
        event.toZoneId !== event.fromZoneId &&
        lastOfInstance(state, event, owner.seatId) &&
        (whirlwindShaTargets(state, owner.seatId, registry!).length > 0 || whirlwindDamageTargets(state, owner.seatId, registry!).length > 0),
      effect: (state, _event, owner, registry) => [
        choiceOf(state, owner, {
          verb: 'pick',
          options: [
            ...(whirlwindShaTargets(state, owner.seatId, registry!).length > 0 ? [{ id: 'whirlwind-attack', shows: { kind: 'label' as const, text: 'Attack Someone' }, effects: [skillStep(owner, 'attack')] }] : []),
            ...(whirlwindDamageTargets(state, owner.seatId, registry!).length > 0 ? [{ id: 'whirlwind-damage', shows: { kind: 'label' as const, text: 'Deal 1 Damage' }, effects: [skillStep(owner, 'damage')] }] : []),
            { id: 'decline', shows: { kind: 'decline' as const }, effects: [] },
          ],
        }),
      ],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    if (step.step === 'attack') {
      const targets = whirlwindShaTargets(state, owner.seatId, registry);
      const boosted = state.turn.ownerSeatId === owner.seatId && !!state.turn.flags?.[WINE_FLAG];
      const spend: Effect[] = boosted ? [{ kind: 'SetTurnFlagEffect', flag: WINE_FLAG, value: false }] : [];
      return targets.length === 0 ? [] : [choiceOf(state, owner, { verb: 'pick', options: seatOptions(targets, (id) => [used(owner, 'attacked', id), ...spend, ...shaAt(state, registry, WHIRLWIND_SHA, owner.seatId, [{ kind: 'seat', seatId: id }], boosted ? 1 : 0)]) })];
    }
    const targets = whirlwindDamageTargets(state, owner.seatId, registry);
    return targets.length === 0 ? [] : [choiceOf(state, owner, { verb: 'pick', options: seatOptions(targets, (id) => [used(owner, 'struck', id), skillDamage(owner, id)]) })];
  },
};

// Broken Arms (may): when his Sha damages a seat (any Sha of his: played, converted or made by a skill; each seat of a
// chain on its own), he may make it turn over (either way) and it draws as many cards as its HP after the damage, at
// most 5. Like Grudge's damage half the offer is a step, so it waits for a dying round and is skipped if the seat dies.
const BROKEN_ARMS_MAX = 5;
export const brokenArms: SkillDefinition = {
  id: 'broken-arms',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) =>
        isLiving(state, owner.seatId) &&
        event.damage.source?.kind === 'seat' && event.damage.source.seatId === owner.seatId &&
        event.damage.target.kind === 'seat' && event.damage.target.seatId !== owner.seatId &&
        event.damage.amount > 0 && event.damage.cause?.card?.as === 'sha',
      effect: (_state, event, owner) => [skillStep(owner, 'offer', { target: damagedSeatId(event)! })],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const target = step.data?.['target'] as string;
    const seat = state.seats.find((s) => s.id === target);
    if (!isLiving(state, owner.seatId) || !seat || !isInPlay(seat) || seat.combinedHp < 1) return [];
    const turn: Effect = seat.faceDown ? { kind: 'TurnFaceUpEffect', seatId: target } : { kind: 'TurnFaceDownEffect', seatId: target };
    return [ask(owner, [used(owner, 'flipped', target), turn, draw(target, Math.min(BROKEN_ARMS_MAX, seat.combinedHp))], [], target)];
  },
};

// Exposure (active, once per turn, Play Phase): while she is hurt she picks two living seats (herself too) whose equipment
// counts differ by less than her missing HP, and they swap all their equipment. The cards go through the processing zone
// so that none replaces another and each seat's loss is one instance (Armed Consorts, Whirlwind).
const equipCountOf = (state: GameState, seatId: string) => state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards.length ?? 0;
const missingOf = (state: GameState, seatId: string) => {
  const seat = state.seats.find((s) => s.id === seatId);
  return seat ? seat.maxCombinedHp - seat.combinedHp : 0;
};
const swapPartners = (state: GameState, ownerSeatId: string, first: string) =>
  state.seats.filter((s) => isInPlay(s) && s.id !== first && Math.abs(equipCountOf(state, first) - equipCountOf(state, s.id)) < missingOf(state, ownerSeatId)).map((s) => s.id);
const swappable = (state: GameState, ownerSeatId: string) => state.seats.filter((s) => isInPlay(s) && swapPartners(state, ownerSeatId, s.id).length > 0).map((s) => s.id);
export const exposure: SkillDefinition = {
  id: 'exposure',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => swappable(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: swappable(state, seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'first') }, onCancel: [] }),
    ],
  },
  onStep: (state, step) => {
    const { owner } = step;
    const first = (step.data?.['picked'] as string[] | undefined)?.[0];
    if (!first || !isLiving(state, first)) return [];
    const partners = swapPartners(state, owner.seatId, first);
    if (partners.length === 0) return [];
    const cardsOf = (seatId: string) => (state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? []).map((c) => c.instanceId);
    const processing = requireZoneOfKind(state.zones, 'processing').id;
    return [
      choiceOf(state, owner, {
        verb: 'pick',
        targetSeatId: first,
        options: seatOptions(partners, (second) => [
          used(owner, 'swapped', second),
          ...cardsOf(first).map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: processing })),
          ...cardsOf(second).map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: equipZoneId(state, first) })),
          ...cardsOf(first).map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: equipZoneId(state, second) })),
        ]),
      }),
    ];
  },
};

// Amend (may): when a seat enters the Brink of Death (before the Peach round, once per dying instance) she may reveal
// one hand card of that seat: a random one, or her own pick when it is she. Not Basic: it is discarded and the seat
// recovers 1 HP (her heal, not a Peach). Basic: the seat keeps it. The dying round then goes on as usual.
type Dying = Extract<Effect, { kind: 'DyingEffect' }>;
export const amend: SkillDefinition = {
  id: 'amend',
  triggers: [
    on<Dying>('before:DyingEffect', {
      condition: (state, dying, owner) =>
        dying.entering === true && !(dying.acted ?? []).includes(abilityKey(owner)) && isLiving(state, owner.seatId) && handOf(state, dying.seatId).length > 0,
      effect: (_state, dying, owner) => {
        const passed: Dying = { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] };
        return [ask(owner, [skillStep(owner, 'reveal', { dying: passed })], [passed], dying.seatId)];
      },
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const passed = step.data?.['dying'] as Dying;
    const seatId = passed.seatId;
    const hand = handZoneId(state, seatId);
    const processing = requireZoneOfKind(state.zones, 'processing').id;
    if (step.step === 'reveal') {
      const cards = handOf(state, seatId);
      if (cards.length === 0) return [passed];
      if (seatId === owner.seatId) {
        return [selectionOf(state, owner, { of: 'cards', eligibleIds: cards.map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'chosen', { dying: passed }) }, onCancel: [skillStep(owner, 'chosen', { dying: passed, none: true })] })];
      }
      return [{ kind: 'MoveRandomCardEffect', fromZoneId: hand, toZoneId: processing }, skillStep(owner, 'show', { dying: passed })];
    }
    if (step.step === 'chosen') {
      const picked = (step.data?.['picked'] as string[] | undefined)?.[0];
      if (!picked || !handOf(state, seatId).some((c) => c.instanceId === picked)) return [passed];
      return [{ kind: 'MoveCardEffect', cardInstanceId: picked, toZoneId: processing }, skillStep(owner, 'show', { dying: passed })];
    }
    // 'show': the card now lies in the processing zone.
    const cardId = lastMoveBetween(state, hand, processing);
    const card = cardId ? requireZoneOfKind(state.zones, 'processing').cards.find((c) => c.instanceId === cardId) : undefined;
    if (!card) return [passed];
    const show: Effect = { kind: 'ShowCardEffect', seatId, cardInstanceId: card.instanceId, abilityId: owner.skillId };
    if (registry.cards.get(card.definitionId)?.category === 'basic') return [show, { kind: 'MoveCardEffect', cardInstanceId: card.instanceId, toZoneId: hand }, passed];
    return [show, ...discardMoves(state, [card.instanceId]), ...(isLiving(state, seatId) ? [heal(seatId, 1, owner.seatId)] : []), passed];
  },
};

// Brilliant Scheme (active, once per turn, Play Phase): he gives another seat a Sha or an equipment card (hand or worn),
// then names a seat in that seat's attack range (a Sha can target it); the receiver picks: a Sha at the named seat
// without using a card (it keeps the given card, and the Sha is not played), or draw 1 card. No seat in range: the
// receiver draws 1 card.
const WORN_OR_HAND = (state: GameState, seatId: string) => ownCards(state, seatId, true);
const giveable = (state: GameState, seatId: string, registry: ContentRegistry) =>
  WORN_OR_HAND(state, seatId).filter((c) => isShaCard(registry, c.definitionId) || registry.cards.get(c.definitionId)?.category === 'equipment');
const schemeTargets = (state: GameState, receiver: string, registry: ContentRegistry) =>
  state.seats
    .filter((s) => isInPlay(s) && s.id !== receiver && inAttackRange(state, receiver, s.id, registry) && !untargetableBy(state, s.id, 'sha', registry))
    .map((s) => s.id);
export const brilliantScheme: SkillDefinition = {
  id: 'brilliant-scheme',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }, registry) => giveable(state, seatId, registry!).length > 0 && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, { of: 'cards', eligibleIds: giveable(state, seatId, registry!).map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'card') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    if (step.step === 'card') {
      const card = (step.data?.['picked'] as string[] | undefined)?.[0];
      const others = otherLivingSeatIds(state, owner.seatId);
      if (!card || others.length === 0 || !giveable(state, owner.seatId, registry).some((c) => c.instanceId === card)) return [];
      return [selectionOf(state, owner, { of: 'seats', eligibleIds: others, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'recipient', { card }) }, onCancel: [] })];
    }
    const card = step.data?.['card'] as string;
    if (step.step === 'recipient') {
      const receiver = (step.data?.['picked'] as string[] | undefined)?.[0];
      if (!receiver || !isLiving(state, receiver) || !ownCards(state, owner.seatId, true).some((c) => c.instanceId === card)) return [];
      const give: Effect = { kind: 'MoveCardEffect', cardInstanceId: card, toZoneId: handZoneId(state, receiver) };
      // The state is as it is before the card moves: a seat that is in range now stays so (the card is in a hand or worn).
      const targets = schemeTargets(state, receiver, registry);
      if (targets.length === 0) return [used(owner, 'gave', receiver, card), give, draw(receiver, 1)];
      return [used(owner, 'gave', receiver, card), give, choiceOf(state, owner, { verb: 'pick', targetSeatId: receiver, options: seatOptions(targets, (target) => [skillStep(owner, 'offer', { receiver, target })]) })];
    }
    // 'offer': the receiver, knowing the named seat, attacks it or draws.
    const receiver = step.data?.['receiver'] as string;
    const target = step.data?.['target'] as string;
    if (!isLiving(state, receiver)) return [];
    if (!isLiving(state, target)) return [draw(receiver, 1)];
    return [
      choiceOf(state, owner, {
        verb: 'pick',
        seatId: receiver,
        options: [
          { id: target, shows: { kind: 'seat' as const, seatId: target }, effects: [used(owner, 'attacked', target), ...shaAt(state, registry, SCHEME_SHA, receiver, [{ kind: 'seat', seatId: target }])] },
          { id: 'scheme-draw', shows: { kind: 'label' as const, text: 'Draw 1 Card' }, effects: [draw(receiver, 1)] },
        ],
      }),
    ];
  },
};
const SCHEME_SHA: UsedCard = { as: 'sha', colour: 'none', physical: [] };

// Delayed Wisdom (compulsory): when he is damaged outside his own turn, a turn flag lasts to the end of that turn;
// while it does, a Sha or a non-delay Tool another seat uses on him has no effect (used and wasted).
const delayedWisdomFlag = (seatId: string) => `delayed-wisdom:${seatId}`;
export const delayedWisdom: SkillDefinition = {
  id: 'delayed-wisdom',
  compulsory: true,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => event.damage.amount > 0 && damagedSeatId(event) === owner.seatId && isLiving(state, owner.seatId) && state.turn.ownerSeatId !== owner.seatId && !state.turn.flags?.[delayedWisdomFlag(owner.seatId)],
      effect: (_state, _event, owner) => [{ kind: 'SetTurnFlagEffect', flag: delayedWisdomFlag(owner.seatId) }],
    }),
    ...cancelsCardsOnOwner((state, card, _userSeatId, ownerSeatId, registry) => !!state.turn.flags?.[delayedWisdomFlag(ownerSeatId)] && (card.as === 'sha' || isNonDelayTool(registry, card.as))),
  ],
};

// Ambush (active, once per turn, Play Phase): compete with another seat. Win: for the rest of the turn his Sha at that
// opponent ignore its armor and distance and are not counted toward his one Sha a turn (a turn flag naming the opponent,
// read by the Sha rules); Sha at other seats are as usual. Loss or tie: no Sha played as an attack this turn (answers
// are still allowed).
const ambushable = (state: GameState, seatId: string) => otherLivingSeatIds(state, seatId).filter((id) => handOf(state, id).length > 0);
export const ambush: SkillDefinition = {
  id: 'ambush',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => handOf(state, seatId).length > 0 && ambushable(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: ambushable(state, seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'chosen') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const competing = competeStep(state, step, registry);
    if (competing) return competing;
    const { owner } = step;
    if (step.step === 'chosen') return competeStart(state, owner, (step.data?.['picked'] as string[])[0]!, 'result');
    // 'result'
    const target = step.data?.['target'] as string;
    return [{ kind: 'SetTurnFlagEffect', flag: step.data?.['won'] ? ambushFlagOf(owner.seatId, target) : SHA_FLAGS.none }];
  },
};

// Forbid Drink (compulsory): each of his Wine cards counts as a Sha (played or answering), and he cannot use Wine as
// Wine (no boost, no rescue of himself): `cannotUseAsSelf` is read by the Wine card's own checks.
export const forbidDrink: SkillDefinition = {
  id: 'forbid-drink',
  compulsory: true,
  modifiers: { cannotUseAsSelf: ['wine'] },
  conversions: [{ id: 'wine-as-sha', as: 'sha', cards: 1, accepts: (c) => c.definitionId === 'wine', when: 'both' }],
};

export const OKF_2011_GENERALS: GeneralSkillSet[] = [{ id: 'cao-zhi', skills: [fallenBloom, winePoems] }, { id: 'yu-jin', skills: [heavyResolve] }, { id: 'zhang-chunhua', skills: [unfeeling, mourning] }, { id: 'fa-zheng', skills: [grudge, dazzle] }, { id: 'ma-su', skills: [winningHearts, bottomlessTears] }, { id: 'xu-shu', skills: [speechless, recommendation] }, { id: 'ling-tong', skills: [whirlwind] }, { id: 'xu-sheng', skills: [brokenArms] }, { id: 'wu-guotai', skills: [exposure, amend] }, { id: 'chen-gong', skills: [brilliantScheme, delayedWisdom] }, { id: 'gao-shun', skills: [ambush, forbidDrink] }];
