import type { CardInstance, CardPlayedEvent, GeneralOwner, PhaseChangedEvent, SkillDefinition, UsedCard } from 'engine';
import { abilityUseKey, drawPileTop, isInPlay, sameAbilityOwner, skillsInPlay } from 'engine';
import type { ContentRegistry, GameState } from 'engine';
import { colourFor, suitOf } from '../shared/suits';
import { isStrengthened } from '../shared/strengthened';
import type { GeneralSkillSet } from './types';
import { CardStep, actedOn, askAtStep, atStep } from '../shared/steps';
import { handOf, isShaCard } from '../shared/queries';
import { isRecast } from '../cards/chains';
import { cancelsCardsOnOwner } from '../shared/cancel';
import { lordAnswerStep, lordAnswerTrigger } from '../shared/lordAnswer';
import { ask, draw, heal, on, otherLivingSeatIds, reasonOf, selectionOf, skillStep, used } from '../shared/skills';

// The Shu base Generals' skills (General Skills spec, "Shu"). Every skill acts
// for the `owner` the engine passes in, never by searching for its General.

const red = (card: CardInstance, state: GameState, seatId: string, registry: ContentRegistry) => colourFor(state, seatId, card, registry) === 'red';

// Roar (compulsory): there is no limit on how many Sha you play. Strengthened: your Sha also ignores armor.
export const roar: SkillDefinition = { id: 'roar', compulsory: true, strongerVersion: true, modifiers: { shaLimit: Number.POSITIVE_INFINITY, ignoresArmorWhen: isStrengthened } };

// Horsemanship (compulsory): your distance to every other seat is 1 smaller, never below 1.
// Attack range is unchanged.
export const horsemanship: SkillDefinition = { id: 'horsemanship', compulsory: true, modifiers: { distanceToOthers: -1 } };

// Empty City (compulsory): while you have no hand cards, Sha and Duel can't target you. `cancels`
// (Kingdom Wars): they can, and are cancelled for you instead (used, but with no effect on you).
const EMPTY_CITY_CARDS = ['sha', 'duel'];
export function makeEmptyCity(cancels: boolean): SkillDefinition {
  return cancels
    ? {
        id: 'empty-city',
        compulsory: true,
        triggers: cancelsCardsOnOwner((state, card, _userSeatId, ownerSeatId) => EMPTY_CITY_CARDS.includes(card.as) && handOf(state, ownerSeatId).length === 0),
      }
    : { id: 'empty-city', compulsory: true, modifiers: { untargetableWithEmptyHandBy: EMPTY_CITY_CARDS } };
}
export const emptyCity = makeEmptyCity(false);

// Wondrous Talent (compulsory): your Tools ignore distance (Steal, Starvation).
export const wondrousTalent: SkillDefinition = { id: 'wondrous-talent', compulsory: true, modifiers: { toolsIgnoreDistance: true } };

// Fighting Saint (conversion, play and respond): any red hand card as a Sha.
// An equipped card stays equipped. Strengthened: any hand card.
export const fightingSaint: SkillDefinition = {
  id: 'fighting-saint',
  strongerVersion: true,
  conversions: [{ id: 'fighting-saint', as: 'sha', cards: 1, accepts: (c, state, seatId, registry) => red(c, state, seatId, registry) || isStrengthened(state, seatId, registry), when: 'both' }],
};

// Dragon Courage (conversion, play and respond): a Shan as a Sha, and a Sha as a Shan. Strengthened: each time, you draw 1
// card (compulsory), before the card made resolves.
export const dragonCourage: SkillDefinition = {
  id: 'dragon-courage',
  strongerVersion: true,
  conversions: [
    { id: 'shan-as-sha', as: 'sha', cards: 1, accepts: (c) => c.definitionId === 'shan', when: 'both' },
    { id: 'sha-as-shan', as: 'shan', cards: 1, accepts: (c, _state, _seatId, registry) => isShaCard(registry, c.definitionId), when: 'respond' },
  ],
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) => !!event.card.via && sameAbilityOwner(event.card.via.owner, owner) && isStrengthened(state, owner.seatId, registry),
      effect: (_state, _event, owner) => [used(owner), draw(owner.seatId, 1)],
    }),
  ],
};

// Gathering Wisdom (may): when you play a non-delayed Tool (an answering Wuxie
// included), you may draw 1 card, before the Tool takes effect. A Chains
// Recast is not a use. Kingdom Wars (allowConverted false) also skips a Tool that
// was converted from other cards (a conversion `via`, or a physical card that
// is not the Tool itself).
const isConverted = (card: UsedCard): boolean => !!card.via || card.physical.some((p) => p.definitionId !== card.as);

export const makeGatheringWisdom = (allowConverted = true): SkillDefinition => ({
  id: 'gathering-wisdom',
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (_state, event, owner, registry) => {
        const definition = registry.cards.get(event.card.as);
        return event.seatId === owner.seatId && definition?.category === 'tool' && !definition.delayed && !isRecast(event) && (allowConverted || !isConverted(event.card));
      },
      effect: (_state, _event, owner) => [ask(owner, [draw(owner.seatId, 1)])],
    }),
  ],
});

export const gatheringWisdom: SkillDefinition = makeGatheringWisdom(true);

// Iron Cavalry (may): after you target a seat with a Sha, you may judge. On
// red, that seat can't play a Shan against this Sha (Eight Trigrams included).
// A red judgment (as the owner counts suits) makes the Sha unblockable. Strengthened: any suit but spade.
export const ironCavalryOutcome = (state: GameState, ownerSeatId: string, judged: CardInstance, registry: ContentRegistry): 'unblockable' | 'none' =>
  colourFor(state, ownerSeatId, judged, registry) === 'red' || (suitOf(state, ownerSeatId, judged, registry) !== 'spade' && isStrengthened(state, ownerSeatId, registry)) ? 'unblockable' : 'none';

export const ironCavalry: SkillDefinition = {
  id: 'iron-cavalry',
  strongerVersion: true,
  triggers: [
    atStep(['sha-targeted'], {
      condition: (_state, step, owner) => owner.kind === 'general' && step.userSeatId === owner.seatId,
      effect: (_state, step, owner) => {
        const passed = actedOn(step, owner);
        const judge = { kind: 'JudgeEffect' as const, seatId: owner.seatId, reader: { kind: 'skill' as const, owner: owner as GeneralOwner }, data: { step: passed }, otherwise: [passed] };
        return [askAtStep(owner, 'iron-cavalry', step, [judge])];
      },
    }),
  ],
  onJudged: (state, { owner, judged, data, done }, registry) => {
    const step = data?.['step'] as CardStep;
    if (ironCavalryOutcome(state, owner.seatId, judged, registry) !== 'unblockable') return [done, step];
    return [done, used(owner, 'unblockable', step.target.seatId), { ...step, data: { ...step.data, unblockable: true } }];
  },
};

// Astrology (may): in your Start Phase you may look at the top X cards of the
// draw pile (X = living seats, at most 5) and put each back on top or at the
// bottom, in any order. `full` (Kingdom Wars): the seat's other General's, while both are face up, always looks at 5.
const MOST_LOOKED_AT = 5;

// Of a seat's several, the one that acts: a face-up General's before a face-down one's, then the Main General's. Every
// one of them reads this as the phase starts, so the seat is asked once, and using a face-up one says nothing of the other.
function actingLook(state: GameState, seatId: string, registry: ContentRegistry) {
  const looks = skillsInPlay(state, seatId, registry).filter((s) => s.skill.modifiers?.turnStartLook);
  return looks.find((s) => !s.needsReveal) ?? looks[0];
}

// Whether the seat's other General, face up, makes the look in `slot` always take the most cards.
const isFullLook = (state: GameState, { seatId, slot }: GeneralOwner, registry: ContentRegistry) =>
  skillsInPlay(state, seatId, registry).some((s) => s.owner.slot !== slot && !s.needsReveal && s.skill.modifiers?.fullTurnStartLook);

export const makeAstrology = (id: string, { full = false }: { full?: boolean } = {}): SkillDefinition => ({
  id,
  modifiers: { turnStartLook: true, ...(full ? { fullTurnStartLook: true } : {}) },
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner, registry) => {
        if (event.phase !== 'Start' || event.seatId !== owner.seatId || drawPileTop(state, 1).length === 0) return false;
        const acting = actingLook(state, owner.seatId, registry)?.owner;
        return acting?.slot === owner.slot && acting.skillId === owner.skillId;
      },
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'look')])],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const living = state.seats.filter(isInPlay).length;
    const cards = drawPileTop(state, isFullLook(state, owner, registry) ? MOST_LOOKED_AT : Math.min(MOST_LOOKED_AT, living));
    if (cards.length === 0) return [];
    return [{
      kind: 'OpenArrangementEffect',
      arrangement: { id: `${id}-${owner.seatId}-${state.log.length}`, seatId: owner.seatId, reason: reasonOf(owner), cardInstanceIds: cards.map((c) => c.instanceId) },
    }];
  },
});

export const astrology: SkillDefinition = makeAstrology('astrology');

const givenKey = (owner: GeneralOwner) => `${abilityUseKey(owner)}/given`;
const healedKey = (owner: GeneralOwner) => `${abilityUseKey(owner)}/healed`;

// Kindness (active, any number of times): in your Play Phase you may give any
// of your hand cards to another seat. Once per turn, when the total given this
// turn first reaches `threshold` or more, you recover 1 HP. Identity's threshold is 2;
// the Kingdom Wars Benevolence variant uses 3.
export const makeKindness = (threshold: number): SkillDefinition => ({
  id: 'kindness',
  active: {
    canUse: (state, { seatId }) => handOf(state, seatId).length > 0 && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }) => {
      const hand = handOf(state, seatId).map((c) => c.instanceId);
      return [
        selectionOf(state, owner, {
          of: 'cards', eligibleIds: hand, min: 1, max: hand.length,
          then: { kind: 'give', toSeatIds: otherLivingSeatIds(state, seatId), tally: givenKey(owner), then: [skillStep(owner, 'heal')] },
          onCancel: [],
        }),
      ];
    },
  },
  onStep: (state, step) => {
    const uses = state.turn.abilityUses ?? {};
    if ((uses[givenKey(step.owner)] ?? 0) < threshold || uses[healedKey(step.owner)]) return [];
    return [{ kind: 'IncrementEffect', scope: 'turn', key: healedKey(step.owner), by: 1 }, heal(step.owner.seatId)];
  },
});

export const kindness: SkillDefinition = makeKindness(2);

// Fierce General (Lord skill): when Liu Bei needs a Sha, the other Shu seats that hold one may provide it, in turn order.
export const fierceGeneral: SkillDefinition = {
  id: 'fierce-general',
  lord: true,
  triggers: [lordAnswerTrigger({ cardId: 'sha', force: 'Shu' })],
  onStep: lordAnswerStep({ cardId: 'sha', force: 'Shu' }),
};

export const SHU_GENERALS: GeneralSkillSet[] = [
  { id: 'guan-yu', skills: [fightingSaint] },
  { id: 'huang-yueying', skills: [gatheringWisdom, wondrousTalent] },
  { id: 'liu-bei', skills: [kindness, fierceGeneral] },
  { id: 'ma-chao', skills: [horsemanship, ironCavalry] },
  { id: 'zhang-fei', skills: [roar] },
  { id: 'zhao-yun', skills: [dragonCourage] },
  { id: 'zhuge-liang', skills: [astrology, emptyCity] },
];
