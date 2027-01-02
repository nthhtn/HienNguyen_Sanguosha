import type { CardPlayedEvent, ChoiceOption, ContentRegistry, Effect, GameState, GeneralOwner, PhaseChangedEvent, SkillDefinition, UsedCard } from 'engine';
import { abilityUseKey, isChained, livingSeatOrderFrom, skillsInPlay } from 'engine';
import { canBeChained } from '../shared/abilities';
import { cardFromEach } from '../shared/cardFromEach';
import { colourFor } from '../shared/suits';
import { braveSpirit } from './forest';
import { makeStubborn } from './mountain';
import { braveGesture, makeArmedConsorts, makeHumility, makeReconsider } from './wu';
import { SHA_MOVED_STEP, shaBarsReveals, shaData } from '../cards/sha';
import { SHA_AIMED_STEP } from '../shared/cancel';
import { shiftStep } from '../shared/compete';
import { withFormationCall } from '../shared/formation';
import { besiegersOf, isOfOwnersKingdom } from '../shared/kingdom';
import { distanceOneFlag, handOf, lastUseOf } from '../shared/queries';
import { actedOn, askAtStep, atStep } from '../shared/steps';
import { ask, choiceOf, discardMoves, draw, hpOf, isLiving, on, otherLivingSeatIds, ownCards, selectionOf, skillStep, used } from '../shared/skills';

// Close Combat (may): when he uses a Sha he may add one more target, who must be within physical distance 1
// of him and a legal Sha target (so within his attack range, weapon included). The Sha's target pick reads
// the modifier; he picks one or two targets.
const closeCombat: SkillDefinition = { id: 'kingdomWars:close-combat', modifiers: { extraShaTargets: 1 } };

// Swift and Deadly (active, once per Play Phase): he discards a card from his hand or equipment area and
// picks another living seat; his distance to that seat counts as 1 until the end of the turn. Only his
// distance to it changes. Nothing is discarded unless a seat is picked.
const swiftAndDeadly: SkillDefinition = {
  id: 'kingdomWars:swift-and-deadly',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => ownCards(state, seatId, true).length > 0 && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'cards', eligibleIds: ownCards(state, seatId, true).map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'discarded') }, onCancel: [] }),
    ],
  },
  onStep: (state, step) => {
    const { owner } = step;
    const data = step.data ?? {};
    const seats = otherLivingSeatIds(state, owner.seatId);
    if (step.step === 'discarded') {
      const card = (data['picked'] as string[])[0];
      return seats.length === 0 ? [] : [selectionOf(state, owner, { of: 'seats', eligibleIds: seats, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'chosen', { card }) }, onCancel: [] })];
    }
    const target = (data['picked'] as string[])[0];
    const card = data['card'] as string;
    if (!isLiving(state, target) || !ownCards(state, owner.seatId, true).some((c) => c.instanceId === card)) return [];
    return [...discardMoves(state, [card]), { kind: 'SetTurnFlagEffect', flag: distanceOneFlag(owner.seatId, target) }, used(owner, 'used', target)];
  },
};

// Noble Candour (active, once per Play Phase): he shows another player his whole hand. Then he looks at theirs and may
// discard a black card of it, or at their face-down Generals: he chooses when there is something to see in both. Each look
// is a secret choice opened by a step of its own, so no face ever waits in the queue; the others learn only which it was.
type CandourLook = 'hand' | 'generals';
const faceDownSlots = (state: GameState, seatId: string) => {
  const generals = state.seats.find((s) => s.id === seatId)?.generals;
  return (['main', 'deputy'] as const).filter((slot) => generals?.[slot] && !generals[slot]!.revealed);
};
const candourLooks = (state: GameState, seatId: string): CandourLook[] => [
  ...(handOf(state, seatId).length > 0 ? (['hand'] as const) : []),
  ...(faceDownSlots(state, seatId).length > 0 ? (['generals'] as const) : []),
];
const CANDOUR_LABELS: Record<CandourLook, string> = { hand: 'Look at Their Hand', generals: 'Look at Their Generals' };
const DONE: ChoiceOption = { id: 'done', shows: { kind: 'label', text: 'Done' }, effects: [] };

const nobleCandour: SkillDefinition = {
  id: 'kingdomWars:noble-candour',
  active: {
    canUse: (state, { seatId, owner }) =>
      !state.turn.phaseUses?.[abilityUseKey(owner)] && handOf(state, seatId).length > 0 && otherLivingSeatIds(state, seatId).some((id) => candourLooks(state, id).length > 0),
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, {
        of: 'seats',
        eligibleIds: otherLivingSeatIds(state, seatId).filter((id) => candourLooks(state, id).length > 0),
        min: 1,
        max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'picked') },
        onCancel: [],
      }),
    ],
  },
  // 'picked' counts the use, 'show' opens his hand to the player, 'choose' asks what he looks at; 'hand' and 'generals' are the looks.
  onStep: (state, step, registry) => {
    const { owner } = step;
    const target = (step.data?.['target'] as string | undefined) ?? (step.data?.['picked'] as string[])[0];
    if (!isLiving(state, target)) return [];
    const next = (name: string) => skillStep(owner, name, { target });
    switch (step.step) {
      case 'picked':
        return [{ kind: 'IncrementEffect', scope: 'phase', key: abilityUseKey(owner), by: 1 }, next('show')];
      case 'show': {
        const cards = handOf(state, owner.seatId).map((card): ChoiceOption => ({ id: card.instanceId, shows: { kind: 'card', card }, effects: [] }));
        return [choiceOf(state, owner, { seatId: target, verb: 'pick', targetSeatId: target, secret: true, look: true, options: [...cards, DONE] }), next('choose')];
      }
      case 'choose': {
        const look = (what: CandourLook): Effect[] => [used(owner, `looked-${what}`, target), next(what)];
        const looks = candourLooks(state, target);
        if (looks.length < 2) return looks.flatMap(look);
        // Secret, as the outcome tells everyone which it was.
        const options = looks.map((what): ChoiceOption => ({ id: `look-${what}`, shows: { kind: 'label', text: CANDOUR_LABELS[what] }, effects: look(what) }));
        return [choiceOf(state, owner, { verb: 'pick', targetSeatId: target, secret: true, options })];
      }
      case 'hand': {
        const cards = handOf(state, target).map((card): ChoiceOption => {
          const shown = { id: card.instanceId, shows: { kind: 'card' as const, card } };
          return colourFor(state, target, card, registry) === 'black'
            ? { ...shown, effects: [used(owner, 'discarded', target), ...discardMoves(state, [card.instanceId])] }
            : { ...shown, disabled: true, effects: [] };
        });
        // Done as `decline`: what a timeout picks (defaultActionsFor), so it never discards.
        return [choiceOf(state, owner, { verb: 'pick', targetSeatId: target, secret: true, options: [...cards, { ...DONE, id: 'decline' }] })];
      }
      case 'generals': {
        const generals = state.seats.find((s) => s.id === target)!.generals!;
        const shown = faceDownSlots(state, target).map((slot): ChoiceOption => ({ id: slot, shows: { kind: 'general', generalId: generals[slot]!.generalDefinitionId }, effects: [] }));
        return [choiceOf(state, owner, { verb: 'pick', targetSeatId: target, secret: true, look: true, options: [...shown, DONE] })];
      }
      default:
        throw new Error(`Noble Candour has no step ${step.step}`);
    }
  },
};

// Soaring Birds (formation skill): while he besieges a player, a Sha of either besieger at that player needs two Shan.
const soaringBirds = withFormationCall(
  {
    id: 'kingdomWars:soaring-birds',
    modifiers: {
      doubleShanFor: (state, ownerSeatId, attackerSeatId, targetSeatId) => {
        const besiegers = besiegersOf(state, targetSeatId);
        return !!besiegers && besiegers.includes(ownerSeatId) && besiegers.includes(attackerSeatId);
      },
    },
  },
  'siege'
);

// Decoy Walls (may): when a player of his Kingdom, himself included, becomes the target of a Sha, he may have them draw 1,
// then they must discard 1 from hand or equipment, before their Armor and the Shan. Asked for each target on its own, and
// for the new target of a moved Sha. The Sha waits in the queue behind these steps, marked as having had his say.
const decoyWalls: SkillDefinition = {
  id: 'kingdomWars:decoy-walls',
  triggers: [
    atStep(['sha-targeted', SHA_MOVED_STEP], {
      condition: (state, step, owner, registry) => owner.kind === 'general' && isOfOwnersKingdom(state, owner, step.target.seatId, registry),
      effect: (_state, step, owner) => [askAtStep(owner, 'kingdomWars:decoy-walls', step, [skillStep(owner as GeneralOwner, 'draw', { target: step.target.seatId }), actedOn(step, owner)])],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'discarded') return discardMoves(state, step.data?.['picked'] as string[]);
    const target = step.data?.['target'] as string;
    if (!isLiving(state, target)) return [];
    // 'draw': checked again, as his reveal may have made him an Ambitionist.
    if (step.step === 'draw') return isOfOwnersKingdom(state, owner, target, registry) ? [used(owner, 'used', target), draw(target, 1), skillStep(owner, 'discard', { target })] : [];
    const cards = ownCards(state, target, true).map((c) => c.instanceId);
    if (cards.length === 0) return [];
    return [selectionOf(state, owner, { of: 'cards', seatId: target, eligibleIds: cards, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'discarded') } })];
  },
};

// Shared Shackles (active, once per Play Phase): he chains another player who can be chained, then he is chained too, unless
// something refuses it. Chained already, he stays so.
const chainable = (state: GameState, seatId: string, registry: ContentRegistry) => otherLivingSeatIds(state, seatId).filter((id) => canBeChained(state, id, registry));
const sharedShackles: SkillDefinition = {
  id: 'kingdomWars:shared-shackles',
  active: {
    canUse: (state, { seatId, owner }, registry) => !state.turn.phaseUses?.[abilityUseKey(owner)] && chainable(state, seatId, registry).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: chainable(state, seatId, registry), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'picked') }, onCancel: [] }),
    ],
  },
  onStep: (_state, { owner, data }) => {
    const [target] = data?.['picked'] as string[];
    return [
      { kind: 'IncrementEffect', scope: 'phase', key: abilityUseKey(owner), by: 1 },
      { kind: 'SetChainedEffect', seatId: target, chained: true },
      { kind: 'SetChainedEffect', seatId: owner.seatId, chained: true },
    ];
  },
};

// Fight to the Death (may): in his End Phase, if he is chained, he discards 1 card of every chained player, in turn order from
// him: his own from hand or worn, another's an unseen hand card or a worn one. 'start' fixes who they are, 'discard' goes
// round them; one who is out or no longer chained when their turn comes is skipped.
const chainedInOrder = (state: GameState, seatId: string) => livingSeatOrderFrom(state, seatId).filter((id) => isChained(state, id));
const canFight = (state: GameState, seatId: string) => isChained(state, seatId) && chainedInOrder(state, seatId).some((id) => ownCards(state, id, true).length > 0);
const fightToTheDeath: SkillDefinition = {
  id: 'kingdomWars:fight-to-the-death',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'End' && event.seatId === owner.seatId && canFight(state, owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'start')])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (step.step === 'start') return canFight(state, owner.seatId) ? [used(owner), skillStep(owner, 'discard', { queue: chainedInOrder(state, owner.seatId) })] : [];
    // Losing his own card may have killed him.
    if (!isLiving(state, owner.seatId)) return [];
    const queue = (step.data?.['queue'] as string[]).filter((id) => isChained(state, id));
    return cardFromEach(state, step, queue, { verb: 'discard', judgment: false }) ?? [];
  },
};

// Passion (may): when he uses a Duel or a red Sha, or becomes a target of one, he draws 1. Once per card, asked as soon as it is
// used, before anyone answers. Two Sha name him later than that, so they are asked about where they are aimed: one used as an
// answer (Coerce), whose use names no target, and one moved to him, if he had no part in it yet.
const passionate = (card: UsedCard) => card.as === 'duel' || (card.as === 'sha' && card.colour === 'red');
const isUserOrTarget = (use: CardPlayedEvent | undefined, seatId: string) => !!use && (use.seatId === seatId || use.targets.some((t) => t.seatId === seatId));
const isHidden = (state: GameState, owner: GeneralOwner) => !state.seats.find((s) => s.id === owner.seatId)?.generals?.[owner.slot]?.revealed;
const passion: SkillDefinition = {
  id: 'kingdomWars:passion',
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      // A target that the Sha bars from revealing (Green Dragon Blade) can't reveal him for it.
      condition: (state, event, owner, registry) =>
        !event.inResponseTo && passionate(event.card) && isUserOrTarget(event, owner.seatId) && !(event.card.as === 'sha' && event.seatId !== owner.seatId && isHidden(state, owner) && shaBarsReveals(state, registry, event.seatId)),
      effect: (_state, _event, owner) => [ask(owner, [used(owner, 'drew'), draw(owner.seatId, 1)])],
    }),
    atStep([SHA_AIMED_STEP, SHA_MOVED_STEP], {
      condition: (state, step, owner) => {
        if (owner.kind !== 'general' || !passionate(step.card)) return false;
        const use = lastUseOf(state, step.card, step.userSeatId);
        if (step.step === SHA_MOVED_STEP) return step.target.seatId === owner.seatId && !isUserOrTarget(use, owner.seatId);
        // Aimed for the first time, by a use that named no target.
        return !shaData(step).then && use?.targets.length === 0 && (step.target.seatId === owner.seatId || (!!use.inResponseTo && use.seatId === owner.seatId));
      },
      effect: (_state, step, owner) => {
        const general = owner as GeneralOwner;
        return [askAtStep(general, general.skillId, step, [used(general, 'drew'), draw(general.seatId, 1), actedOn(step, general)], null)];
      },
    }),
  ],
};

// Eagle's Flight (may): once both Compete cards are shown, he may raise or lower the number of his by 3 for that Compete,
// between 1 and 13. The shared Compete asks him and compares the changed numbers (shared/compete.ts).
const EAGLES_SHIFT = 3;
const eaglesFlight: SkillDefinition = { id: 'kingdomWars:eagles-flight', modifiers: { competeShift: EAGLES_SHIFT }, onStep: (state, step) => shiftStep(state, step, EAGLES_SHIFT) };

// Fallen Soul (Deputy only, half an HP less): in his Start Phase, at exactly 1 HP, he has Brave Gesture and Brave Spirit this
// turn. One that a face-up General of his has is not given again; one that only his face-down Main General has is, so
// that the log shows the same gains whoever that is. The copy does nothing beside it (skillsInPlay), and others may still infer
// him from an ask that does not come. Brave Spirit then takes part in this same Start Phase.
const fallenSoul: SkillDefinition = {
  id: 'kingdomWars:fallen-soul',
  slotOnly: 'deputy',
  halfHpCost: true,
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId && state.turn.ownerSeatId === owner.seatId && hpOf(state, owner.seatId) === 1,
      effect: (_state, event, owner) => [skillStep(owner, 'start', { event })],
    }),
  ],
  onStep: (state, { owner, data }, registry) => {
    // His reveal may have changed his HP.
    if (!isLiving(state, owner.seatId) || hpOf(state, owner.seatId) !== 1) return [];
    const shown = skillsInPlay(state, owner.seatId, registry).filter((s) => !s.needsReveal).map((s) => s.skill.id);
    const gains = [braveGesture.id, braveSpirit.id].filter((id) => !shown.includes(id));
    if (gains.length === 0) return [];
    const event = data?.['event'] as PhaseChangedEvent;
    return [
      used(owner),
      ...gains.map((skillId): Effect => ({ kind: 'GrantTurnSkillEffect', seatId: owner.seatId, slot: owner.slot, skillId })),
      ...(gains.includes(braveSpirit.id) ? [{ kind: 'FireSkillTriggersEffect' as const, owner: { ...owner, skillId: braveSpirit.id }, point: 'after:PhaseChangedEvent' as const, subject: event }] : []),
    ];
  },
};

// Kingdom Wars Wu skills whose rules differ from Identity's, by General id then the Chinese skill name.
// Each variant's id is `kingdomWars:` plus the id of the Kingdom Wars English skill name.
export const KINGDOM_WARS_WU_VARIANTS: Readonly<Record<string, Readonly<Record<string, SkillDefinition>>>> = {
  // Balance of Power: discards at most the seat's combined max HP in cards (Identity: any number).
  'sun-quan': {
    制衡: {
      ...makeReconsider((state, seatId) => state.seats.find((s) => s.id === seatId)?.maxCombinedHp ?? 0),
      id: 'kingdomWars:balance-of-power',
    },
  },
  // Warrior Lady: a may skill, asked once per instance of cards leaving her equipment (Identity: compulsory, per card).
  'sun-shangxiang': {
    枭姬: { ...makeArmedConsorts('per-instance-may'), id: 'kingdomWars:warrior-lady' },
  },
  // Humility: he can be chosen by Steal and Capture, which are cancelled for him (Identity: can't be chosen).
  // Scrutinize (conversion, play, no per-turn limit): a red hand card as an Amass; it replaces Linked Camps, which is
  // not a Kingdom Wars skill. Amass's own rules apply unchanged.
  'lu-xun': {
    谦逊: { ...makeHumility(true), id: 'kingdomWars:humility' },
    度勢: {
      id: 'kingdomWars:scrutinize',
      conversions: [
        { id: 'scrutinize-amass', as: 'amass', cards: 1, accepts: (c, state, seatId, registry) => colourFor(state, seatId, c, registry) === 'red', when: 'play' },
      ],
    },
  },
  // Stabilization: works with exactly 1 discarded card too (Identity: 2 or more).
  'zhang-zhao-and-zhang-hong': { 固政: { ...makeStubborn(1), id: 'kingdomWars:stabilization' } },
  // Close Combat and Swift and Deadly: Ding Feng is new to Kingdom Wars (Identity has no such General).
  'ding-feng': { 短兵: closeCombat, 奋迅: swiftAndDeadly },
  // Noble Candour, Soaring Birds: Jiang Qin is new to Kingdom Wars (Identity has no such General).
  'jiang-qin': { 尚义: nobleCandour, 鸟翔: soaringBirds },
  // Decoy Walls: Identity's Xu Sheng has another skill.
  'xu-sheng': { 疑城: decoyWalls },
  // Shared Shackles, Fight to the Death: Chen Wu and Dong Xi are new to Kingdom Wars (Identity has no such General).
  'chen-wu-and-dong-xi': { 断绁: sharedShackles, 奋命: fightToTheDeath },
  // Passion, Eagle's Flight, Fallen Soul: Identity's Sun Ce has other skills; its Passion is compulsory and counts other cards.
  'sun-ce': { 激昂: passion, 鹰扬: eaglesFlight, 魂殇: fallenSoul },
};
