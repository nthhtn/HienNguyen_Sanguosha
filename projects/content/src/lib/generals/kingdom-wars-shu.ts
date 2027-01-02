import type { CardInstance, CardMovedEvent, ContentRegistry, Effect, GameState, GeneralOwner, GeneralRemovedEvent, GeneralRevealedEvent, HealEvent, PhaseChangedEvent, PhaseEndingEvent, SkillDefinition } from 'engine';
import { makeNirvana, ofColour } from './fire';
import { makeIntenseEdge } from './forest';
import { makeAstrology, makeEmptyCity, makeGatheringWisdom, makeKindness } from './shu';
import { formationMates, withFormationCall } from '../shared/formation';
import { exposedGroup, exposedKingdom, isOfOwnersKingdom, ownKingdom } from '../shared/kingdom';
import { damageDealtInPlayPhase, isFirstUseOfPlayPhase, playPhaseSkipped } from '../shared/playPhase';
import { handOf, seatDistance } from '../shared/queries';
import { removeGeneral } from '../shared/removal';
import { ask, choiceOf, discardMoves, draw, equipZoneId, handZoneId, heal, hpOf, isHurt, isLastMoveOfStep, isLiving, on, otherLivingSeatIds, seatOptions, selectionOf, skillStep, used } from '../shared/skills';
import { abilityKey } from '../shared/steps';
import type { CardStep } from '../shared/steps';
import { colourFor } from '../shared/suits';
import { canBeRemoved, colourBarredFlag, heldSkills, isInPlay, livingSeatOrderFrom, requireZoneOfKind, skillsInPlay } from 'engine';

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
export const bestowedCommand: SkillDefinition = { id: 'kingdomWars:bestowed-command', lordSkill: true, compulsory: true, modifiers: { strengthensKingdom: true } };

// Stirring Edict (may, once per game): as he enters dying, before anyone is asked for a Peach, he draws until he holds as many
// cards as his max HP, recovers to 2 HP (healing stops at his max HP), loses Bestowed Command and gains the Kingdom Wars Benevolence.
// It waits behind the other skills of the same moment (`afterSkills`), so none of them loses its say to it. The dying step then
// goes on, and finds him saved. A seat mark records the one use; Don't leaves it for the next time he enters dying.
type Dying = Extract<Effect, { kind: 'DyingEffect' }>;
const STIRRING_EDICT_MARK = 'stirring-edict-used';
const EDICT_HP = 2;

export const stirringEdict: SkillDefinition = {
  id: 'kingdomWars:stirring-edict',
  limited: true,
  usedMark: STIRRING_EDICT_MARK,
  triggers: [
    {
      ...on<Dying>('before:DyingEffect', {
        condition: (state, dying, owner) =>
          dying.entering === true && dying.seatId === owner.seatId && !(dying.acted ?? []).includes(abilityKey(owner)) && hpOf(state, owner.seatId) <= 0 &&
          !state.seats.find((s) => s.id === owner.seatId)?.marks?.[STIRRING_EDICT_MARK],
        effect: (_state, dying, owner) => {
          const passed: Dying = { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] };
          return [ask(owner, [{ kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key: STIRRING_EDICT_MARK, by: 1 }, skillStep(owner, 'refill'), passed], [passed])];
        },
      }),
      afterSkills: true,
    },
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const { seatId, slot } = owner;
    const seat = state.seats.find((s) => s.id === seatId)!;
    const missing = seat.maxCombinedHp - handOf(state, seatId).length;
    const command = heldSkills(state, seatId, registry).filter((s) => s.skill.id === bestowedCommand.id);
    return [
      used(owner),
      ...(missing > 0 ? [draw(seatId, missing)] : []),
      heal(seatId, EDICT_HP - seat.combinedHp),
      ...command.map((held): Effect => ({ kind: 'LoseSkillEffect', seatId, slot: held.owner.slot, skillId: held.skill.id })),
      { kind: 'GainSkillEffect', seatId, slot, skillId: 'kingdomWars:benevolence' },
    ];
  },
};

// The colour Sneak Attack's judgment bars, as its owner's skills read the card.
export const sneakAttackColour = (state: GameState, seatId: string, judged: CardInstance, registry: ContentRegistry): 'red' | 'black' => colourFor(state, seatId, judged, registry);

// Sneak Attack (may): in his Start Phase he may judge. Then, from the distances as they are now, he must pick a seat at
// distance 1, if there is one: until the turn ends it cannot use or play hand cards of the result's colour (handCardBarred).
// The bar is the turn's, so it goes on if he dies or is removed.
const sneakAttack: SkillDefinition = {
  id: 'kingdomWars:sneak-attack',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (_state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId,
      effect: (_state, _event, owner) => [ask(owner, [{ kind: 'JudgeEffect', seatId: owner.seatId, reader: { kind: 'skill', owner } }])],
    }),
  ],
  onJudged: (state, { owner, judged, done }, registry) => [done, skillStep(owner, 'pick', { colour: sneakAttackColour(state, owner.seatId, judged, registry) })],
  onStep: (state, { owner, step, data }, registry) => {
    const colour = data?.['colour'] as 'red' | 'black';
    if (step === 'pick') {
      const near = isLiving(state, owner.seatId) ? otherLivingSeatIds(state, owner.seatId).filter((id) => seatDistance(state, owner.seatId, id, registry!) === 1) : [];
      if (near.length === 0) return [];
      return [selectionOf(state, owner, { of: 'seats', eligibleIds: near, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'picked', { colour }) } })];
    }
    return ((data?.['picked'] as string[] | undefined) ?? []).flatMap((id): Effect[] => [
      used(owner, `${colour}-barred`, id),
      { kind: 'SetTurnFlagEffect', flag: colourBarredFlag(id, colour) },
    ]);
  },
};

// Gentlewoman (may): after she is revealed, each time and however it came (not by her death), draw 2 cards. After she is removed,
// recover 1 HP. The second acts once she is gone (`afterRemoval`), so its effects are direct ones: a step of hers would be dropped.
const gentlewoman: SkillDefinition = {
  id: 'kingdomWars:gentlewoman',
  afterRemoval: true,
  triggers: [
    on<GeneralRevealedEvent>('after:GeneralRevealedEvent', {
      condition: (state, event, owner) => !event.onDeath && event.seatId === owner.seatId && event.slot === owner.slot && isLiving(state, owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [used(owner), draw(owner.seatId, 2)])],
    }),
    on<GeneralRemovedEvent>('after:GeneralRemovedEvent', {
      condition: (state, event, owner) => event.seatId === owner.seatId && event.slot === owner.slot && isHurt(state, owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [used(owner), heal(owner.seatId)])],
    }),
  ],
};

// Save the Heir: in her Play Phase, she may pick a player, herself too. She is removed, they gain Bold Resolve, held by the
// player and not by a General, and another player draws 2 cards. Face down, she is revealed first, and Gentlewoman's draw comes
// before the pick, which can no longer be cancelled. All of it is direct effects, as her steps are dropped once she is gone.
const heirSelection = (state: GameState, owner: GeneralOwner, onCancel?: Effect[]): Effect =>
  selectionOf(state, owner, { of: 'seats', eligibleIds: livingSeatOrderFrom(state, owner.seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'picked') }, ...(onCancel ? { onCancel } : {}) });
const generalIn = (state: GameState, { seatId, slot }: GeneralOwner) => state.seats.find((s) => s.id === seatId)?.generals?.[slot];

const saveTheHeir: SkillDefinition = {
  id: 'kingdomWars:save-the-heir',
  active: {
    canUse: (state, { owner }) => canBeRemoved(generalIn(state, owner)),
    start: (state, { owner }) => (generalIn(state, owner)?.revealed ? [heirSelection(state, owner, [])] : [skillStep(owner, 'pick')]),
  },
  onStep: (state, { owner, step, data }) => {
    if (!isLiving(state, owner.seatId) || !canBeRemoved(generalIn(state, owner))) return [];
    if (step === 'pick') return [heirSelection(state, owner)];
    const [target] = data?.['picked'] as string[];
    return [
      ...removeGeneral(state, owner.seatId, owner.slot, owner.skillId),
      { kind: 'GainSkillEffect', seatId: target, slot: 'main', skillId: boldResolve.id, ofPlayer: true },
      ...(target === owner.seatId ? [] : [draw(target, 2)]),
    ];
  },
};

// Bold Resolve, which Save the Heir gives: when a Sha used by a player of the holder's Kingdom in their own Play Phase is done and
// in the discard pile, and it was the first card they used in that phase, they may take it back. The user is the holder, or both
// show the same Kingdom: a hidden one is never read, as the ask would tell the table. Only what is shown once the Sha is resolved
// counts, as the user may reveal a General during it; so any holder in play marks the Sha, by the skill and not by its owner, and
// two holders ask once. The ask waits behind everything the Sha does, to all its targets.
const sharesKingdom = (state: GameState, holderId: string, userId: string): boolean => {
  const group = exposedGroup(state, userId);
  return holderId === userId || (group !== null && exposedGroup(state, holderId) === group);
};
const actedSkills = (step: CardStep) => (step.data?.['acted'] as string[] | undefined) ?? [];

const boldResolve: SkillDefinition = {
  id: 'kingdomWars:bold-resolve',
  triggers: [
    on<CardStep>('before:CardStepEffect', {
      condition: (state, step, owner) =>
        step.step === 'sha-use' && step.card.physical.length > 0 && !actedSkills(step).includes(owner.skillId) &&
        state.phase === 'Play' && state.turn.ownerSeatId === step.userSeatId &&
        isFirstUseOfPlayPhase(state, step.userSeatId, step.card),
      // One effect stands in for the step: a second one would go before the steps this Sha leads to.
      effect: (_state, step, owner) => [skillStep(owner, 'use', { sha: { ...step, data: { ...step.data, acted: [...actedSkills(step), owner.skillId] } } })],
    }),
  ],
  onStep: (state, { owner, step, data }, registry) => {
    const sha = data?.['sha'] as CardStep;
    if (step === 'use') return [sha, skillStep(owner, 'resolved', { sha })];
    const { userSeatId, card } = sha;
    if (!isLiving(state, userSeatId)) return [];
    // The holder now: another one of that Kingdom does as well, when the first has died.
    const holder = livingSeatOrderFrom(state, userSeatId)
      .filter((id) => sharesKingdom(state, id, userSeatId))
      .flatMap((id) => skillsInPlay(state, id, registry!).filter((held) => held.skill.id === boldResolve.id))[0]?.owner;
    const discardPile = requireZoneOfKind(state.zones, 'discardPile');
    const back = card.physical.filter((c) => discardPile.cards.some((d) => d.instanceId === c.instanceId));
    if (!holder || back.length === 0) return [];
    return [
      choiceOf(state, holder, {
        verb: 'use',
        seatId: userSeatId,
        targetSeatId: userSeatId,
        cardId: card.physical.length === 1 ? card.physical[0].definitionId : card.as,
        options: [
          {
            id: 'use',
            shows: { kind: 'use' },
            effects: [
              used(holder, 'took-back', userSeatId),
              ...back.map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, userSeatId), onlyFrom: discardPile.id })),
            ],
          },
          { id: 'decline', shows: { kind: 'decline' }, effects: [] },
        ],
      }),
    ];
  },
};

// The skills of this file that no General prints: they are gained in play (gainedSkills.ts).
export const KINGDOM_WARS_SHU_GAINED_SKILLS: readonly SkillDefinition[] = [boldResolve];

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
  // Reign of Zhangwu, Bestowed Command, Stirring Edict: Lord Liu Bei is new to Kingdom Wars (Identity has no such General).
  'lord-liu-bei': { 章武: reignOfZhangwu, 授钺: bestowedCommand, 激诏: stirringEdict },
  // Resurrection: also clears the Chained state (Identity's Nirvana only turns face up).
  'pang-tong': { 涅槃: { ...makeNirvana(true), id: 'kingdomWars:resurrection' } },
  // Empty City: with no hand cards he can be chosen by Slash and Duel, which are cancelled for him (Identity: can't be chosen).
  'zhuge-liang': { 空城: { ...makeEmptyCity(true), id: 'kingdomWars:empty-city' } },
  // Heaven's Cover, Inherited Will: they replace Identity's awakened Follow the Master. Instigate is unchanged (cleared wording).
  'jiang-wei': { 天覆: heavensCover, 遗志: inheritedWill },
  // Quiet Growth, Keep the Realm: Jiang Wan and Fei Yi are new to Kingdom Wars (Identity has no such General).
  'jiang-wan-and-fei-yi': { 生息: quietGrowth, 守成: keepTheRealm },
  // Sneak Attack: it bars a colour (Identity's cuts max HP). Horsemanship is unchanged (cleared wording).
  'ma-dai': { 潜袭: sneakAttack },
  // Gentlewoman, Save the Heir: Lady Mi is new to Kingdom Wars (Identity has no such General).
  'mi-fu-ren': { 闺秀: gentlewoman, 存嗣: saveTheHeir },
};
