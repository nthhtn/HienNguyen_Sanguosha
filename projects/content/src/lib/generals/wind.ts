import type { AbilityUsedEvent, CardInstance, CardPlayedEvent, CardsTurnedUpEvent, ContentRegistry, DamageDealtEvent, Effect, GameState, GeneralOwner, HealEvent, PendingResponse, PhaseChangedEvent, SeatEliminatedEvent, SkillDefinition, Target, UsedCard } from 'engine';
import { livingSeatOrderFrom, isInPlay } from 'engine';
import { drawPileTop, endFlagOf, getLegalActions, pileZoneOf, requireZoneOfKind, skipFlagOf, usedCardFrom } from 'engine';
import { suitOf } from '../shared/suits';
import { isStrengthened } from '../shared/strengthened';
import { blackCards, judgmentChangeAsk, nextToChange } from '../shared/judgments';
import type { GeneralSkillSet } from './types';
import { attackRange, handOf, playsAsOf, seatDistance } from '../shared/queries';
import { untargetableBy } from '../shared/abilities';
import { abilityKey, actedOn, askAtStep, atStep } from '../shared/steps';
import { ask, atDrawPhase, choiceOf, discardMoves, draw, equipZoneId, handZoneId, heal, hpOf, isLiving, on, otherLivingSeatIds, seatOptions, selectionOf, skillStep, used } from '../shared/skills';

// The Wind Generals' skills (stage 8 spec, "Rule text"). Every skill acts for
// the `owner` the engine passes in: the same General can sit at two seats in
// tests, so a skill must never find "its" seat by searching for its id.

// Entrench (may): at the start of your End Phase, you may turn your seat face
// down and draw 3 cards.
export const entrench: SkillDefinition = {
  id: 'entrench',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (_state, event, owner) => event.phase === 'End' && event.seatId === owner.seatId,
      effect: (_state, _event, owner) => [ask(owner, [{ kind: 'TurnFaceDownEffect', seatId: owner.seatId }, draw(owner.seatId, 3)])],
    }),
  ],
};

// Godspeed's Sha: no physical card, outside the Sha limit.
export const GODSPEED_SHA: UsedCard = { as: 'sha', colour: 'none', physical: [] };

// The seats a Sha of `seatId` may target, ignoring distance.
const anyShaTarget = (state: GameState, seatId: string, registry: ContentRegistry) =>
  otherLivingSeatIds(state, seatId).filter((id) => !untargetableBy(state, id, 'sha', registry));

// The Equipment cards `seatId` holds or wears.
const equipmentOf = (state: GameState, seatId: string, registry: ContentRegistry) => [
  ...handOf(state, seatId).filter((c) => registry.cards.get(c.definitionId)?.category === 'equipment'),
  ...(state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? []),
];

// Godspeed (may; each option at most once per turn): skip your Judgment and
// Draw Phases (asked as the turn starts, since the Judgment Phase judges on
// entry), or skip your Play Phase and discard an Equipment card (asked as it
// begins). Either way you use a Sha on any seat a Sha may target, ignoring
// distance.
export const godspeed: SkillDefinition = {
  id: 'godspeed',
  skipsPlayPhase: true,
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner, registry) => event.phase === 'Start' && event.seatId === owner.seatId && anyShaTarget(state, owner.seatId, registry).length > 0,
      effect: (_state, _event, owner) => [
        ask(owner, [{ kind: 'SetTurnFlagEffect', flag: skipFlagOf('Judgment') }, { kind: 'SetTurnFlagEffect', flag: skipFlagOf('Draw') }, skillStep(owner, 'sha')]),
      ],
    }),
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner, registry) =>
        event.phase === 'Play' && event.seatId === owner.seatId && equipmentOf(state, owner.seatId, registry).length > 0 && anyShaTarget(state, owner.seatId, registry).length > 0,
      effect: (state, _event, owner, registry) => [
        ask(owner, [
          selectionOf(state, owner, {
            of: 'cards', eligibleIds: equipmentOf(state, owner.seatId, registry).map((c) => c.instanceId), min: 1, max: 1,
            then: { kind: 'skill-step', step: skillStep(owner, 'discarded') }, onCancel: [],
          }),
        ]),
      ],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'discarded') {
      // The Play Phase ends once the Sha is done (endFlagOf).
      return [...discardMoves(state, (step.data?.['picked'] as string[]) ?? []), { kind: 'SetTurnFlagEffect', flag: endFlagOf('Play') }, skillStep(owner, 'sha')];
    }
    const targets = anyShaTarget(state, owner.seatId, registry);
    const shaAt = (seatId: string): Effect[] => [{ kind: 'UseCardEffect', seatId: owner.seatId, card: GODSPEED_SHA, targets: [{ kind: 'seat', seatId }] }];
    return targets.length > 0 && isLiving(state, owner.seatId) ? [choiceOf(state, owner, { verb: 'pick', options: seatOptions(targets, shaAt) })] : [];
  },
};

// Strong Bow (may): in your turn, after your Sha targets a seat whose hand size
// is at least your HP, or at most your attack range, you may make it
// unblockable. Strengthened: your attack range is also 1 more, which the condition reads.
export const strongBow: SkillDefinition = {
  id: 'strong-bow',
  strongerVersion: true,
  modifiers: { attackRangeBonusTo: (state, ownerSeatId, seatId, registry) => (seatId === ownerSeatId && isStrengthened(state, ownerSeatId, registry) ? 1 : 0) },
  triggers: [
    atStep(['sha-targeted'], {
      condition: (state, step, owner, registry) => {
        if (owner.kind !== 'general' || step.userSeatId !== owner.seatId || state.turn.ownerSeatId !== owner.seatId) return false;
        const cards = handOf(state, step.target.seatId).length;
        return cards >= hpOf(state, owner.seatId) || cards <= attackRange(state, owner.seatId, registry);
      },
      effect: (_state, step, owner) => {
        const passed = actedOn(step, owner);
        return [askAtStep(owner, 'strong-bow', step, [used(owner as GeneralOwner, 'unblockable', step.target.seatId), { ...passed, data: { ...passed.data, unblockable: true } }])];
      },
    }),
  ],
};

// Violent Spirit (compulsory): after you deal damage to another seat at
// distance 1 (mounts and distance skills count; attack range does not), you
// recover 1 HP per point dealt. Measured after the damage.
export const violentSpirit: SkillDefinition = {
  id: 'violent-spirit',
  compulsory: true,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner, registry) => {
        const { source, target, amount } = event.damage;
        return (
          source?.kind === 'seat' && source.seatId === owner.seatId && target.seatId !== owner.seatId && amount > 0 &&
          seatDistance(state, owner.seatId, target.seatId, registry) <= 1
        );
      },
      effect: (_state, event, owner) => [used(owner), heal(owner.seatId, event.damage.amount)],
    }),
  ],
};

type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;
type Dying = Extract<Effect, { kind: 'DyingEffect' }>;

// Her hand cards that count as hearts, as if her own General were face up: Fantasy reveals it when used, and Beauty (on the
// same General) then counts her spades as hearts. A hidden General's modifiers are off, so reading the suit as the table
// stands would hide that spade from a Fantasy she can use.
const heartsIn = (state: GameState, owner: GeneralOwner, registry: ContentRegistry) => {
  const faceUp: GameState = {
    ...state,
    seats: state.seats.map((seat) => (seat.id === owner.seatId && seat.generals ? { ...seat, generals: { ...seat.generals, [owner.slot]: { ...seat.generals[owner.slot], revealed: true } } } : seat)),
  };
  return handOf(state, owner.seatId).filter((c) => suitOf(faceUp, owner.seatId, c, registry) === 'heart');
};

// Fantasy (may): when damage would be dealt to you, you may discard a heart
// card to move it onto another living seat (same source, amount and cause).
// After it is dealt, that seat draws as many cards as it is missing HP.
export const fantasy: SkillDefinition = {
  id: 'fantasy',
  triggers: [
    on<DamageStep>('before:DamageEffect', {
      condition: (state, step, owner, registry) =>
        step.damage.target.seatId === owner.seatId && step.damage.amount > 0 && !(step.acted ?? []).includes(abilityKey(owner)) &&
        heartsIn(state, owner, registry).length > 0 && otherLivingSeatIds(state, owner.seatId).length > 0,
      effect: (state, step, owner, registry) => {
        const passed: DamageStep = { ...step, acted: [...(step.acted ?? []), abilityKey(owner)] };
        const pick = selectionOf(state, owner, {
          of: 'cards', eligibleIds: heartsIn(state, owner, registry).map((c) => c.instanceId), min: 1, max: 1,
          then: { kind: 'skill-step', step: skillStep(owner, 'discarded', { damage: passed }) }, onCancel: [passed],
        });
        return [ask(owner, [pick], [passed])];
      },
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const damage = step.data?.['damage'] as DamageStep;
    if (step.step === 'discarded') return [...discardMoves(state, (step.data?.['picked'] as string[]) ?? []), skillStep(owner, 'move', { damage })];
    if (step.step === 'move') {
      const moveTo = (seatId: string): Effect[] => [used(owner, 'moved-damage', seatId), { ...damage, damage: { ...damage.damage, target: { kind: 'seat', seatId } } }, skillStep(owner, 'draw', { seatId })];
      return [choiceOf(state, owner, { verb: 'pick', options: seatOptions(otherLivingSeatIds(state, owner.seatId), moveTo) })];
    }
    // 'draw': the seat that took it draws as many cards as it is missing HP.
    const seatId = step.data?.['seatId'] as string;
    const seat = state.seats.find((s) => s.id === seatId);
    const missing = seat && isInPlay(seat) ? seat.maxCombinedHp - Math.max(seat.combinedHp, 0) : 0;
    return missing > 0 ? [draw(seatId, missing)] : [];
  },
};

// Beauty (compulsory): your spades count as hearts (suitOf).
export const beauty: SkillDefinition = { id: 'beauty', compulsory: true, modifiers: { suitAs: { spade: 'heart' } } };

// Whether a card is left to turn up: in the draw pile, or the discard pile to shuffle in.
const cardsLeftToTurn = (state: GameState) =>
  drawPileTop(state, 1).length > 0 || requireZoneOfKind(state.zones, 'discardPile').cards.length > 0;

// One Refusing Death card: asked, then turned up under the General and checked.
const refusingAsk = (owner: GeneralOwner, dying: Dying, left: number): Effect => ask(owner, [skillStep(owner, 'turn', { dying, left })], [dying]);

// Refusing Death (may): when you would enter the dying round, you may turn the
// top card of the draw pile face up under your General, and again for each
// further point the drop took below 1. A rank already there: the dying round
// goes ahead. Otherwise you stay alive below 0 HP. Each time you recover HP,
// you may discard one of those cards.
export const refusingDeath: SkillDefinition = {
  id: 'refusing-death',
  keepsCards: 'pile',
  triggers: [
    on<Dying>('before:DyingEffect', {
      condition: (state, dying, owner) =>
        dying.entering === true && dying.seatId === owner.seatId && !(dying.acted ?? []).includes(abilityKey(owner)) && !!pileZoneOf(state, owner.seatId) && cardsLeftToTurn(state),
      effect: (_state, dying, owner) => [refusingAsk(owner, { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] }, Math.max(1, dying.pointsBelowOne ?? 1))],
    }),
    on<HealEvent>('after:HealEvent', {
      condition: (state, event, owner) => event.target.seatId === owner.seatId && isLiving(state, owner.seatId) && (pileZoneOf(state, owner.seatId)?.cards.length ?? 0) > 0,
      effect: (state, _event, owner) => [
        ask(owner, [
          selectionOf(state, owner, { of: 'cards', eligibleIds: pileZoneOf(state, owner.seatId)!.cards.map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'discard' }, onCancel: [] }),
        ]),
      ],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const dying = step.data?.['dying'] as Dying;
    const left = step.data?.['left'] as number;
    const pile = pileZoneOf(state, owner.seatId);
    if (step.step === 'turn') {
      // Turned up through processing, so an empty draw pile is refilled from the discard pile first.
      if (!pile || !cardsLeftToTurn(state)) return [dying];
      return [{ kind: 'RevealToProcessingEffect', count: 1 }, skillStep(owner, 'place', { dying, left })];
    }
    if (step.step === 'place') {
      const turned = [...state.log].reverse().find((e): e is CardsTurnedUpEvent => e.kind === 'CardsTurnedUpEvent')?.cards[0];
      const inProcessing = turned && requireZoneOfKind(state.zones, 'processing').cards.some((c) => c.instanceId === turned.instanceId);
      if (!turned || !inProcessing || !pile) return [dying];
      return [{ kind: 'MoveCardEffect', cardInstanceId: turned.instanceId, toZoneId: pile.id }, skillStep(owner, 'check', { dying, left, cardInstanceId: turned.instanceId })];
    }
    // 'check': a matching rank sends him to the dying round.
    const turned = pile?.cards.find((c) => c.instanceId === step.data?.['cardInstanceId']);
    if (!turned || pile!.cards.some((c) => c.instanceId !== turned.instanceId && c.rank === turned.rank)) return [used(owner, 'matched'), dying];
    return left > 1 ? [refusingAsk(owner, dying, left - 1)] : [used(owner, 'stays-alive')];
  },
};

type Shown = Extract<Effect, { kind: 'JudgmentShownEffect' }>;

// Lightning Strike (may): after you play or use a Shan, you may pick any
// living seat. It judges: on a spade it takes 2 thunder damage with no source (so it
// passes along a chain, as the Lightning card's strike does).
// A spade on a seat that is still living deals it 2 thunder damage (as that seat counts suits).
export const lightningStrikeOutcome = (state: GameState, seatId: string, judged: CardInstance, registry: ContentRegistry): 'damage' | 'none' =>
  suitOf(state, seatId, judged, registry) === 'spade' && isLiving(state, seatId) ? 'damage' : 'none';

// Kingdom Wars Lightning Strike (`allowSelf` false): the seat he picks is another seat, never himself.
export const makeLightningStrike = (allowSelf: boolean): SkillDefinition => ({
  id: 'lightning-strike',
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (_state, event, owner) => event.seatId === owner.seatId && event.card.as === 'shan',
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'pick')])],
    }),
    // A worn card's judgment that counts as his Shan (Eight Trigrams) is using one too.
    on<AbilityUsedEvent>('after:AbilityUsedEvent', {
      condition: (_state, event, owner) => event.owner.seatId === owner.seatId && event.outcome === 'counts-as-shan',
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'pick')])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const living = state.seats.filter((s) => isInPlay(s) && (allowSelf || s.id !== owner.seatId)).sort((a, b) => a.index - b.index).map((s) => s.id);
    const judge = (seatId: string): Effect[] => [{ kind: 'JudgeEffect', seatId, reader: { kind: 'skill', owner } }];
    return [choiceOf(state, owner, { verb: 'pick', options: seatOptions(living, judge) })];
  },
  onJudged: (state, { owner, seatId, judged, done }, registry) =>
    lightningStrikeOutcome(state, seatId, judged, registry) === 'damage'
      ? [done, { kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId }, amount: 2, nature: 'thunder', cause: { skillId: owner.skillId } } }]
      : [done],
});

export const lightningStrike: SkillDefinition = makeLightningStrike(true);

// Dark Magic (may): when any seat's judgment card is turned up, before it takes
// effect, you may replace it with a black card from your hand or equipment;
// the old card goes into your hand. Ordered with Devil (shared/judgments.ts).
export const darkMagic: SkillDefinition = {
  id: 'dark-magic',
  triggers: [
    on<Shown>('before:JudgmentShownEffect', {
      condition: (state, shown, owner, registry) => nextToChange(state, shown, owner, registry) && blackCards(state, owner.seatId, registry).length > 0,
      effect: (state, shown, owner, registry) => [judgmentChangeAsk(state, shown, owner, blackCards(state, owner.seatId, registry).map((c) => c.instanceId), handZoneId(state, owner.seatId))],
    }),
  ],
};

// Amber Sky (Lord skill, other seats use it): in its own Play Phase, once per turn, another seat gives Zhang
// Jiao a Shan or a Lightning from its hand. Any Force; the Lord himself never is offered it.
const AMBER_SKY_CARDS = ['shan', 'lightning'];
const amberCards = (state: GameState, seatId: string) => handOf(state, seatId).filter((c) => AMBER_SKY_CARDS.includes(c.definitionId));
export const amberSky: SkillDefinition = {
  id: 'amber-sky',
  lord: true,
  active: {
    forOthers: true,
    usesPerTurn: 1,
    canUse: (state, { seatId, owner }) => seatId !== owner.seatId && isLiving(state, owner.seatId) && amberCards(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, {
        seatId,
        clock: 'giveCard',
        of: 'cards',
        eligibleIds: amberCards(state, seatId).map((c) => c.instanceId),
        min: 1,
        max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'give') },
        onCancel: [],
      }),
    ],
  },
  // The picked card goes into the Lord's hand, if he is still in the game.
  onStep: (state, step) => {
    const card = (step.data?.['picked'] as string[] | undefined)?.[0];
    if (!card || !isLiving(state, step.owner.seatId)) return [];
    return [{ kind: 'MoveCardEffect', cardInstanceId: card, toZoneId: handZoneId(state, step.owner.seatId) }];
  },
};

// The cards Yu Ji may name: every Basic card and non-delayed Tool.
export const BEWILDER_CARDS = ['sha', 'shan', 'peach', 'wine', 'duel', 'draw-two', 'barbarians', 'hail-of-arrows', 'peach-garden', 'steal', 'break', 'harvest', 'coerce', 'wuxie'];

// A Bewilder claim on its way: what was named, at whom, the face-down card,
// the window it answers (set aside meanwhile), and the doubt round so far.
interface Claim {
  as: string;
  conversionId: string;
  targets: Target[];
  cardInstanceId: string;
  window?: PendingResponse;
  order: string[];
  next: number;
  doubters: string[];
}

// What follows a claim that failed to answer its window, once the card is gone:
// the window comes back only if the seat can still answer it; otherwise the
// guarded effect resolves exactly as a Pass would have.
function afterFailedClaim(state: GameState, claim: Claim, discardedId: string, registry: ContentRegistry): Effect[] {
  const window = claim.window;
  if (!window) return [];
  const without: GameState = {
    ...state,
    zones: state.zones.map((z) => ({ ...z, cards: z.cards.filter((c) => c.instanceId !== discardedId) })),
    pendingResponse: window,
  };
  const canAnswer = getLegalActions(without, window.respondingSeatId, registry).some((a) => a.kind !== 'PassAction');
  return canAnswer ? [{ kind: 'OpenResponseEffect', pendingResponse: window }] : [window.context.effect];
}

// Bewilder (in your Play Phase, and to answer a window): you pick a hand card
// face down and name a Basic or non-delayed Tool card you could use now. Each
// other living seat, in turn order, believes or doubts. Then the card is shown:
// nobody doubted, it takes effect as named; doubted and a lie, each doubter
// draws 1 and it is discarded; doubted and true, each doubter loses 1 HP, and it
// takes effect only if it is a heart.
export const bewilder: SkillDefinition = {
  id: 'bewilder',
  conversions: BEWILDER_CARDS.map((as) => ({ id: `bewilder-${as}`, as, cards: 1 as const, when: 'both' as const, deferred: true as const })),
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'deferred') {
      const data = step.data as { as: string; conversionId: string; targets: Target[]; picked: string[]; window?: PendingResponse };
      const claim: Claim = {
        as: data.as, conversionId: data.conversionId, targets: data.targets, cardInstanceId: data.picked[0],
        ...(data.window ? { window: data.window } : {}), order: otherLivingSeatIds(state, owner.seatId), next: 0, doubters: [],
      };
      return [skillStep(owner, 'ask', { claim })];
    }
    const claim = step.data?.['claim'] as Claim;
    if (step.step === 'ask') {
      let i = claim.next;
      while (i < claim.order.length && !isLiving(state, claim.order[i])) i++;
      if (i >= claim.order.length) return [skillStep(owner, 'reveal', { claim })];
      const seatId = claim.order[i];
      const after = (doubters: string[]) => [skillStep(owner, 'ask', { claim: { ...claim, next: i + 1, doubters } })];
      return [
        choiceOf(state, owner, {
          seatId, verb: 'pick', cardId: claim.as,
          options: [
            { id: 'believe', shows: { kind: 'label', text: 'Believe' }, effects: after(claim.doubters) },
            { id: 'doubt', shows: { kind: 'label', text: 'Doubt' }, effects: after([...claim.doubters, seatId]) },
          ],
        }),
      ];
    }
    if (step.step === 'use') {
      // A target that died meanwhile drops out; with none left, the card is discarded.
      const card = handOf(state, owner.seatId).find((c) => c.instanceId === claim.cardInstanceId);
      const reopenAfter: Effect[] = claim.window ? [{ kind: 'OpenResponseEffect', pendingResponse: claim.window }] : [];
      if (!card) return reopenAfter;
      const targets = claim.targets.filter((t) => isLiving(state, t.seatId));
      if (claim.targets.length > 0 && targets.length === 0) return [...discardMoves(state, [card.instanceId]), ...reopenAfter];
      return [{
        kind: 'UseCardEffect', seatId: owner.seatId,
        card: usedCardFrom([card], claim.as, { owner, abilityId: owner.skillId, conversionId: claim.conversionId }),
        targets, counted: !claim.window, ...(claim.window ? { answering: claim.window } : {}),
      }];
    }
    // 'reveal'
    const reopen: Effect[] = claim.window ? [{ kind: 'OpenResponseEffect', pendingResponse: claim.window }] : [];
    const picked = handOf(state, owner.seatId).find((c) => c.instanceId === claim.cardInstanceId);
    if (!picked) return reopen;
    const show: Effect = { kind: 'ShowCardEffect', seatId: owner.seatId, cardInstanceId: picked.instanceId, abilityId: owner.skillId };
    const useIt: Effect = {
      kind: 'UseCardEffect', seatId: owner.seatId,
      card: usedCardFrom([picked], claim.as, { owner, abilityId: owner.skillId, conversionId: claim.conversionId }),
      targets: claim.targets, counted: !claim.window, ...(claim.window ? { answering: claim.window } : {}),
    };
    const discard = [...discardMoves(state, [picked.instanceId]), ...afterFailedClaim(state, claim, picked.instanceId, registry)];
    if (claim.doubters.length === 0) return [show, used(owner, 'claim-believed', undefined, claim.as), useIt];
    if (playsAsOf(registry, picked.definitionId) !== claim.as) return [show, used(owner, 'claim-false', undefined, claim.as), ...claim.doubters.map((id) => draw(id, 1)), ...discard];
    const losses: Effect[] = claim.doubters.map((seatId) => ({ kind: 'LoseHpEffect', seatId, amount: 1, abilityId: owner.skillId }));
    // A heart still takes effect, once the doubters' HP loss (and any dying round) is over.
    return [show, used(owner, 'claim-true', undefined, claim.as), ...losses, ...(suitOf(state, owner.seatId, picked, registry) === 'heart' ? [skillStep(owner, 'use', { claim })] : discard)];
  },
};

// ── God Lu Meng: Study, Strike at the Heart ─────────────────────────────────

const STUDY_SUITS: CardInstance['suit'][] = ['spade', 'heart', 'club', 'diamond'];

// Study (may): in your Draw Phase, instead of drawing, flip the top 5 cards of the Draw Pile. You pick one card of each suit among
// them into your hand (a suit with one card is taken as it is); the rest are discarded.
export const study: SkillDefinition = {
  id: 'study',
  triggers: [
    atDrawPhase({
      condition: (_state, draw) => draw.count > 0,
      use: (_state, _passed, owner) => [{ kind: 'RevealToProcessingEffect', count: 5 }, skillStep(owner, 'pick')],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const processing = requireZoneOfKind(state.zones, 'processing');
    const turnedUp = [...state.log].reverse().find((e): e is CardsTurnedUpEvent => e.kind === 'CardsTurnedUpEvent');
    const here = new Set(processing.cards.map((c) => c.instanceId));
    const revealed = (turnedUp?.cards ?? []).filter((c) => here.has(c.instanceId));
    const queue = (step.data?.['queue'] as CardInstance['suit'][] | undefined) ?? STUDY_SUITS.filter((s) => revealed.some((c) => c.suit === s));
    const toHand = (c: CardInstance): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, owner.seatId), onlyFrom: processing.id });
    for (let i = 0; i < queue.length; i++) {
      const ofSuit = revealed.filter((c) => c.suit === queue[i]);
      if (ofSuit.length === 0) continue;
      const next = skillStep(owner, 'pick', { queue: queue.slice(i + 1) });
      if (ofSuit.length === 1) return [toHand(ofSuit[0]), next];
      return [choiceOf(state, owner, { verb: 'take', options: ofSuit.map((c) => ({ id: c.instanceId, shows: { kind: 'card' as const, card: c }, effects: [toHand(c), next] })) })];
    }
    return [used(owner, 'studied'), ...discardMoves(state, revealed.map((c) => c.instanceId))];
  },
};

// Strike at the Heart (active, once per turn): choose another seat with hand cards. You see its whole hand and may pick a heart card
// from it, which is shown to all; you then discard it or put it on top of the Draw Pile. With no heart, you only look.
export const strikeAtTheHeart: SkillDefinition = {
  id: 'strike-at-the-heart',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => otherLivingSeatIds(state, seatId).some((id) => handOf(state, id).length > 0),
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, {
        of: 'seats',
        eligibleIds: otherLivingSeatIds(state, seatId).filter((id) => handOf(state, id).length > 0),
        min: 1,
        max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'look') },
        onCancel: [],
      }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'look') {
      const target = ((step.data?.['picked'] as string[]) ?? [])[0];
      if (!target || !isLiving(state, target)) return [];
      const heartOptions = handOf(state, target).map((c) => {
        const heart = suitOf(state, target, c, registry) === 'heart';
        return {
          id: c.instanceId,
          shows: { kind: 'card' as const, card: c },
          ...(heart ? {} : { disabled: true as const }),
          effects: heart ? [{ kind: 'ShowCardEffect' as const, seatId: target, cardInstanceId: c.instanceId }, skillStep(owner, 'then', { target, card: c.instanceId })] : [],
        };
      });
      const done = { id: 'done', shows: { kind: 'label' as const, text: 'Done' }, effects: [used(owner, 'looked', target)] };
      return [choiceOf(state, owner, { verb: 'pick', options: [...heartOptions, done], targetSeatId: target, secret: true })];
    }
    const target = step.data?.['target'] as string;
    const cardId = step.data?.['card'] as string;
    const held = handOf(state, target).some((c) => c.instanceId === cardId);
    if (!held) return [];
    const drawPileId = requireZoneOfKind(state.zones, 'drawPile').id;
    return [
      choiceOf(state, owner, {
        verb: 'pick',
        targetSeatId: target,
        options: [
          { id: 'discard', shows: { kind: 'label', text: 'Discard It' }, effects: [used(owner, 'discarded', target, cardId), ...discardMoves(state, [cardId])] },
          { id: 'top', shows: { kind: 'label', text: 'Put It on the Draw Pile' }, effects: [used(owner, 'topped', target, cardId), { kind: 'MoveCardEffect', cardInstanceId: cardId, toZoneId: drawPileId, toTop: true }] },
        ],
      }),
    ];
  },
};

// ── God Guan Yu: War God, Fighting Soul ─────────────────────────────────────

// War God (compulsory): every heart card in your hand is a Sha, and can't be used as itself. A Sha made from one has no range limit.
export const warGod: SkillDefinition = {
  id: 'war-god',
  compulsory: true,
  modifiers: { suitsOnlyAs: { heart: 'sha' } },
  conversions: [
    {
      id: 'war-god',
      as: 'sha',
      cards: 1,
      when: 'both',
      ignoresRange: true,
      accepts: (card, state, seatId, registry) => suitOf(state, seatId, card, registry) === 'heart',
    },
  ],
};

const NIGHTMARE = 'nightmare';
const nightmaresOf = (state: GameState, seatId: string) => state.seats.find((s) => s.id === seatId)?.marks?.[NIGHTMARE] ?? 0;

// Whether a Fighting Soul judgment card saves its seat: a Peach or a Peach Garden.
export const fightingSoulOutcome = (judged: CardInstance): 'saved' | 'dies' => (['peach', 'peach-garden'].includes(judged.definitionId) ? 'saved' : 'dies');

// Fighting Soul (compulsory): damage to you gives its source a Nightmare Token for each unit. When you die, the living seat with the most
// tokens (you choose among a tie) flips a judgment: unless it is a Peach or Peach Garden, that seat dies at once.
export const fightingSoul: SkillDefinition = {
  id: 'fighting-soul',
  compulsory: true,
  afterDeath: true,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const source = event.damage.source;
        return event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && event.damage.amount > 0 && !!source && source.kind === 'seat' && source.seatId !== owner.seatId && isLiving(state, source.seatId);
      },
      effect: (_state, event, owner) => {
        const source = (event.damage.source as { seatId: string }).seatId;
        return [used(owner, 'marked', source), { kind: 'IncrementEffect', scope: 'seat', seatId: source, key: NIGHTMARE, by: event.damage.amount }];
      },
    }),
    on<SeatEliminatedEvent>('after:SeatEliminatedEvent', {
      condition: (state, event, owner) => event.seatId === owner.seatId && state.seats.some((s) => isInPlay(s) && nightmaresOf(state, s.id) > 0),
      effect: (state, _event, owner) => {
        const living = livingSeatOrderFrom(state, owner.seatId).filter((id) => id !== owner.seatId);
        const most = Math.max(0, ...living.map((id) => nightmaresOf(state, id)));
        const leaders = living.filter((id) => nightmaresOf(state, id) === most);
        const judge = (seatId: string): Effect => ({ kind: 'JudgeEffect', seatId, reader: { kind: 'skill', owner } });
        if (leaders.length === 1) return [judge(leaders[0])];
        return [choiceOf(state, owner, { verb: 'pick', options: seatOptions(leaders, (id) => [judge(id)]) })];
      },
    }),
  ],
  // The judgment closes as usual; unless it is a Peach or Peach Garden, the judged seat dies at once (no dying round).
  onJudged: (_state, { owner, seatId, judged, done }) =>
    fightingSoulOutcome(judged) === 'dies' ? [used(owner, 'struck', seatId), { kind: 'EliminateSeatEffect', seatId }, done] : [done],
};

export const WIND_GENERALS: GeneralSkillSet[] = [
  { id: 'cao-ren', skills: [entrench] },
  { id: 'xiahou-yuan', skills: [godspeed] },
  { id: 'huang-zhong', skills: [strongBow] },
  { id: 'wei-yan', skills: [violentSpirit] },
  { id: 'xiao-qiao', skills: [fantasy, beauty] },
  { id: 'zhou-tai', skills: [refusingDeath] },
  { id: 'zhang-jiao', skills: [lightningStrike, darkMagic, amberSky] },
  { id: 'yu-ji', skills: [bewilder] },
  { id: 'god-lu-meng', skills: [study, strikeAtTheHeart] },
  { id: 'god-guan-yu', skills: [warGod, fightingSoul] },
];
