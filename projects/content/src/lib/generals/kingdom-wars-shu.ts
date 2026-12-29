import type { CardMovedEvent, ContentRegistry, GameState, GeneralOwner, HealEvent, PhaseChangedEvent, PhaseEndingEvent, SkillDefinition } from 'engine';
import { makeNirvana, ofColour } from './fire';
import { makeIntenseEdge } from './forest';
import { makeAstrology, makeEmptyCity, makeGatheringWisdom, makeKindness } from './shu';
import { formationMates, withFormationCall } from '../shared/formation';
import { exposedKingdom, isOfOwnersKingdom, ownKingdom } from '../shared/kingdom';
import { damageDealtInPlayPhase, playPhaseSkipped } from '../shared/playPhase';
import { handOf } from '../shared/queries';
import { ask, choiceOf, discardMoves, draw, equipZoneId, handZoneId, heal, hpOf, isLastMoveOfStep, isLiving, on, seatOptions, skillStep, used } from '../shared/skills';
import { isInPlay } from 'engine';

// Prudence (may): whenever she regains HP, once per point regained, she may pick another seat of her
// Kingdom to draw 1 card. Only exposed seats count (a hidden seat has no Kingdom, so is never picked);
// an Ambitionist is a Kingdom of one, so there is nobody to pick. With no one to pick she is not asked.
// A hidden General's skill reveals it on Use, so her Kingdom for the ask is her true one: the seat's own
// once it has one, else her General's. The picks are other living seats exposed in that Kingdom.
function kingdomMates(state: GameState, owner: GeneralOwner, registry: ContentRegistry): string[] {
  const own = ownKingdom(state, owner, registry);
  if (!own) return [];
  return state.seats.filter((x) => x.id !== owner.seatId && isInPlay(x) && exposedKingdom(state, x.id) === own).map((x) => x.id);
}

const prudence: SkillDefinition = {
  id: 'kingdomWars:prudence',
  triggers: [
    on<HealEvent>('after:HealEvent', {
      condition: (state, event, owner, registry) => event.target.kind === 'seat' && event.target.seatId === owner.seatId && isLiving(state, owner.seatId) && kingdomMates(state, owner, registry).length > 0,
      effect: (_state, event, owner) => Array.from({ length: event.amount }, () => ask(owner, [skillStep(owner, 'pick')])),
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const mates = isLiving(state, owner.seatId) ? kingdomMates(state, owner, registry) : [];
    if (mates.length === 0) return [];
    return [choiceOf(state, owner, { verb: 'pick', options: seatOptions(mates, (seatId) => [used(owner, 'used', seatId), draw(seatId, 1)]) })];
  },
};

// Divine Wisdom (may): at the start of her turn she may discard all her hand cards; if she discarded at
// least as many as her current HP, she regains 1 HP. With an empty hand she is not asked.
const divineWisdom: SkillDefinition = {
  id: 'kingdomWars:divine-wisdom',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId && handOf(state, owner.seatId).length > 0,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'discard')])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const cards = handOf(state, owner.seatId).map((c) => c.instanceId);
    if (!isLiving(state, owner.seatId) || cards.length === 0) return [];
    return [used(owner), ...discardMoves(state, cards), ...(cards.length >= hpOf(state, owner.seatId) ? [heal(owner.seatId)] : [])];
  },
};

// Heaven's Cover (Main General only, formation skill): in the turn of a player of his formation, his own included, a black
// hand card may be used as Wuxie. Read for each card, so it ends with the row.
const HEAVENS_COVER_ID = 'kingdomWars:heavens-cover';
const isBlack = ofColour('black');
const inFormationsTurn = (state: GameState, seatId: string): boolean => {
  const mates = formationMates(state, seatId);
  return mates.length > 0 && [seatId, ...mates].includes(state.turn.ownerSeatId);
};

const heavensCover = withFormationCall(
  {
    id: HEAVENS_COVER_ID,
    slotOnly: 'main',
    conversions: [
      { id: HEAVENS_COVER_ID, as: 'wuxie', cards: 1, when: 'respond', accepts: (card, state, seatId, registry) => inFormationsTurn(state, seatId) && isBlack(card, state, seatId, registry) },
    ],
  },
  'row'
);

// Inherited Will (Deputy General only, half an HP): he has Star Gazing. If his Main General has it too only one acts (see
// makeAstrology), and the Main General's always looks at 5 cards while both are face up.
const inheritedWill: SkillDefinition = { ...makeAstrology('kingdomWars:inherited-will', { full: true }), slotOnly: 'deputy', halfHpCost: true };

// Quiet Growth (may): as his Play Phase ends, if he dealt no damage in it, he may draw 2, which count toward his hand limit. A
// phase cut short (Threaten Emperor) ends too; one he skipped as it began (Decentralization) gives nothing.
const quietGrowth: SkillDefinition = {
  id: 'kingdomWars:quiet-growth',
  triggers: [
    on<PhaseEndingEvent>('after:PhaseEndingEvent', {
      condition: (state, event, owner, registry) =>
        event.phase === 'Play' && event.seatId === owner.seatId && isLiving(state, owner.seatId) &&
        damageDealtInPlayPhase(state, owner.seatId) === 0 && !playPhaseSkipped(state, owner.seatId, registry),
      effect: (_state, _event, owner) => [ask(owner, [used(owner), draw(owner.seatId, 2)])],
    }),
  ],
};

// Keep the Realm (may): after a player of his Kingdom, himself included, loses their last hand card outside their own turn,
// however it happens, he may have them draw 1. A whole hand lost in one step asks once (isLastMoveOfStep).
const handOwnerId = (state: GameState, zoneId: string): string | undefined => state.seats.find((x) => x.hand.zoneId === zoneId)?.id;

const keepTheRealm: SkillDefinition = {
  id: 'kingdomWars:keep-the-realm',
  triggers: [
    on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (state, event, owner, registry) => {
        const seatId = handOwnerId(state, event.fromZoneId);
        return (
          !!seatId && event.toZoneId !== event.fromZoneId && seatId !== state.turn.ownerSeatId && handOf(state, seatId).length === 0 && isLastMoveOfStep(state, event) &&
          isLiving(state, seatId) && isLiving(state, owner.seatId) && isOfOwnersKingdom(state, owner, seatId, registry)
        );
      },
      effect: (state, event, owner) => {
        const seatId = handOwnerId(state, event.fromZoneId)!;
        return [ask(owner, [skillStep(owner, 'draw', { seatId })], [], seatId)];
      },
    }),
  ],
  // 'draw': checked again, as his reveal may have made him an Ambitionist.
  onStep: (state, step, registry) => {
    const { owner } = step;
    const seatId = step.data?.['seatId'] as string;
    return isLiving(state, seatId) && isOfOwnersKingdom(state, owner, seatId, registry) ? [used(owner, 'used', seatId), draw(seatId, 1)] : [];
  },
};

// Reign of Zhangwu (compulsory), about one weapon:
// - When it enters the discard pile, or another player's equipment, from anywhere he takes it into his hand, ahead of any other
//   skill that wants the card. One lying or worn there when he gets the skill stays until it moves again.
// - When it leaves his hand and equipment, whatever moves it, it is shown and goes to the bottom of the draw pile instead
//   (lostCard), and he draws 2. What the move was for still happens.
// Both wait as steps, so a death in between, or a card that has moved on, leaves nothing to do.
// Both are read off logged moves. A turn ended at once (EndTurnEffect) sweeps cards into the pile unlogged, but only an Identity
// skill does that, and he plays in Kingdom Wars only.
const ZHANGWU_WEAPON = 'dragon-phoenix';

export const reignOfZhangwu: SkillDefinition = {
  id: 'kingdomWars:reign-of-zhangwu',
  compulsory: true,
  lostCard: { definitionId: ZHANGWU_WEAPON, to: 'drawPileBottom' },
  triggers: [
    {
      ...on<CardMovedEvent>('after:CardMovedEvent', {
        condition: (state, event, owner) => {
          if (event.card?.definitionId !== ZHANGWU_WEAPON) return false;
          const to = state.zones.find((z) => z.id === event.toZoneId);
          return to?.kind === 'discardPile' || (to?.kind === 'equip' && to.ownerSeatId !== owner.seatId);
        },
        effect: (_state, event, owner) => [skillStep(owner, 'take', { cardId: event.cardInstanceId, from: event.toZoneId })],
      }),
      beforeSkills: true,
    },
    {
      ...on<CardMovedEvent>('after:CardMovedEvent', {
        condition: (state, event, owner) =>
          !!event.insteadOf && event.card?.definitionId === ZHANGWU_WEAPON && [handZoneId(state, owner.seatId), equipZoneId(state, owner.seatId)].includes(event.fromZoneId),
        effect: (_state, _event, owner) => [skillStep(owner, 'draw')],
      }),
      beforeSkills: true,
    },
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    if (step.step === 'draw') return [used(owner), draw(owner.seatId, 2)];
    const { cardId, from } = step.data as { cardId: string; from: string };
    const stillThere = state.zones.some((z) => z.id === from && z.cards.some((c) => c.instanceId === cardId));
    return stillThere ? [used(owner), { kind: 'MoveCardEffect', cardInstanceId: cardId, toZoneId: handZoneId(state, owner.seatId), onlyFrom: from }] : [];
  },
};

// Bestowed Command (Lord skill, compulsory): while its owner lives and has it, every living player showing his Kingdom, himself
// included, uses the stronger version of the skills that have one (the Five Tigers Banner). Those skills read it themselves.
export const bestowedCommand: SkillDefinition = { id: 'kingdomWars:bestowed-command', compulsory: true, modifiers: { strengthensKingdom: true } };

// Kingdom Wars Shu skills whose rules differ from Identity's, by General id then the Chinese skill name.
// Each variant's id is `kingdomWars:` plus the id of the Kingdom Wars English skill name.
export const KINGDOM_WARS_SHU_VARIANTS: Readonly<Record<string, Readonly<Record<string, SkillDefinition>>>> = {
  // Benevolence: heals at 3 cards given in the turn (Identity: 2).
  'liu-bei': { 仁德: { ...makeKindness(3), id: 'kingdomWars:benevolence' } },
  // Prudence, Divine Wisdom: Gan Fu Ren is new to Kingdom Wars (Identity has no such General).
  'gan-fu-ren': { 淑慎: prudence, 神智: divineWisdom },
  // Assembling Wisdom: no draw for a Tool converted from other cards. Genius is unchanged (cleared wording).
  'huang-yueying': { 集智: { ...makeGatheringWisdom(false), id: 'kingdomWars:assembling-wisdom' } },
  // Fearsome Blade: only when the damaged seat is one the Slash was aimed at.
  'zhu-rong': { 烈刃: { ...makeIntenseEdge(true), id: 'kingdomWars:fearsome-blade' } },
  // Resurrection: also clears the Chained state (Identity's Nirvana only turns face up).
  'pang-tong': { 涅槃: { ...makeNirvana(true), id: 'kingdomWars:resurrection' } },
  // Empty City: with no hand cards he can be chosen by Slash and Duel, which are cancelled for him (Identity: can't be chosen).
  'zhuge-liang': { 空城: { ...makeEmptyCity(true), id: 'kingdomWars:empty-city' } },
  // Heaven's Cover, Inherited Will: they replace Identity's awakened Follow the Master. Instigate is unchanged (cleared wording).
  'jiang-wei': { 天覆: heavensCover, 遗志: inheritedWill },
  // Quiet Growth, Keep the Realm: Jiang Wan and Fei Yi are new to Kingdom Wars (Identity has no such General).
  'jiang-wan-and-fei-yi': { 生息: quietGrowth, 守成: keepTheRealm },
};
