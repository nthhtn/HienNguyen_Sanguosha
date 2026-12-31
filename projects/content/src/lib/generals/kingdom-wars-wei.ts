import type { CardInstance, ChoiceOption, ContentRegistry, DamageDealtEvent, Effect, GameState, GeneralOwner, PhaseChangedEvent, SkillDefinition, TurnAdvancedEvent } from 'engine';
import { drawPileTop, handLimitLoweredKey, livingSeatOrderFrom, requireZoneOfKind, isInPlay } from 'engine';
import { makeEternalLoyalty } from './fire';
import { BARE_THE_CHEST_FLAG, riverGoddessOutcome } from './wei';
import { seatCardOptions } from '../shared/choices';
import { freeSlotSeats } from '../shared/equipment';
import { stashMove, stashZoneOf } from '../shared/farm';
import { formationMates, withFormationCall } from '../shared/formation';
import { isOfOwnersKingdom } from '../shared/kingdom';
import { abilityAppliedInTurnBefore, discardedInTurnBefore, handOf, seatDistance } from '../shared/queries';
import { ask, askDroppedWhen, atDrawPhase, choiceOf, discardMoves, draw, equipZoneId, handZoneId, isLiving, on, ownCards, reasonOf, seatOptions, selectionOf, skillDamage, skillStep, used } from '../shared/skills';
import { afterSurvivedDamage } from '../shared/survivedDamage';

// Bequeathed Strategy (may): after each 1 damage he suffers he may look at the top 2 cards of the draw
// pile (he does not draw them), give one to any player (himself included), then give the remaining one
// to any player (the same player allowed). Both picks are secret choices: only he sees the cards, and the
// log says only that he used it. The cards stay in the pile until given.
const BEQUEATHED_ID = 'kingdomWars:bequeathed-strategy';
const topOfPile = (state: GameState, count: number) => requireZoneOfKind(state.zones, 'drawPile').cards.slice(0, count);

// Who gets `cardId`: each living seat; giving it queues the card's move, then `after`.
function giveTo(state: GameState, owner: GeneralOwner, card: CardInstance, after: Effect[]): Effect {
  const cardId = card.instanceId;
  const living = state.seats.filter(isInPlay).map((s) => s.id);
  return choiceOf(state, owner, {
    verb: 'pick',
    secret: true,
    // Each option carries the card, so only he (the chooser) sees which card he is giving.
    options: seatOptions(living, (seatId) => [{ kind: 'MoveCardEffect', cardInstanceId: cardId, toZoneId: handZoneId(state, seatId), onlyFrom: requireZoneOfKind(state.zones, 'drawPile').id }, ...after]).map((o) => ({ ...o, card })),
  });
}

const bequeathedStrategy: SkillDefinition = {
  id: BEQUEATHED_ID,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (_state, event, owner) => event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && event.damage.amount > 0,
      effect: (_state, event, owner) => Array.from({ length: event.damage.amount }, () => ask(owner, [used(owner), skillStep(owner, 'look')])),
    }),
  ],
  // 'look': the top cards, to give one; 'rest': the one left, after the first was given.
  onStep: (state, step) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    if (step.step === 'rest') {
      const rest = requireZoneOfKind(state.zones, 'drawPile').cards.find((c) => c.instanceId === step.data?.['card']);
      return rest ? [giveTo(state, owner, rest, [])] : [];
    }
    const [first, second] = topOfPile(state, 2);
    if (!first) return [];
    if (!second) return [giveTo(state, owner, first, [])];
    const options: ChoiceOption[] = [first, second].map((c, i) => ({
      id: c.instanceId,
      shows: { kind: 'card', card: c },
      effects: [giveTo(state, owner, c, [skillStep(owner, 'rest', { card: [first, second][1 - i].instanceId })])],
    }));
    return [choiceOf(state, owner, { verb: 'pick', secret: true, options })];
  },
};

// Goddess Luo (may): at the start of her turn she may judge. On a black card she may judge again, or stop;
// a red card ends it and is discarded. The black cards wait out of play until the process ends, then she
// acquires them all; if she is out by then they are discarded. (Identity puts each black card in her hand at once.)
//
// Where the black cards wait: each judgment's `done` sends its card from `processing` to the discard pile,
// and Heaven's Envy reads cards still in `processing`, so a card cannot wait there. It waits in her seat's
// stash pile instead: no hand, equipment or judgment zone, so no use, response, Devil or Demonic Talent pick
// and no Dismantle or Steal can reach it, and Guozhan's elimination discards the stash with her other
// zones. `held` (the judgment's data) lists the ids she holds, so a Deng Ai partner's Farms in the same stash
// are left alone. (With Deng Ai as her partner, Military Farm's distance bonus counts the stash, held cards
// included, for the length of the process; nothing in her Start Phase measures distance. Swift Raid and Grain
// Supply read the same pile, but never see a held card: the first is for the Play Phase, and no damage falls
// between two of her judgments.)
const GODDESS_LUO_ID = 'kingdomWars:goddess-luo';
const heldOf = (data: Record<string, unknown> | undefined): string[] => (data?.['held'] as string[] | undefined) ?? [];
const goddessLuoEnd = (owner: GeneralOwner, held: string[]): Effect => skillStep(owner, 'end', { held });
// The chain is over without a red card (a stop, no card left, or her death): the judgment popup waits to be closed, then she takes the cards.
const chainEnded: Effect = { kind: 'JudgmentChainEndedEffect' };
// One more judgment; with no card left to judge, the process ends.
const goddessLuoJudge = (owner: GeneralOwner, held: string[]): Effect => ({
  kind: 'JudgeEffect', seatId: owner.seatId, reader: { kind: 'skill', owner }, data: { held }, otherwise: [chainEnded, goddessLuoEnd(owner, held)],
});

const goddessLuo: SkillDefinition = {
  id: GODDESS_LUO_ID,
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      // A table with no stash pile has nowhere to hold the black cards: no ask.
      condition: (state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId && !!stashZoneOf(state, owner.seatId),
      // Don't at this first ask: nothing happens.
      effect: (_state, _event, owner) => [ask(owner, [goddessLuoJudge(owner, [])])],
    }),
  ],
  // Her judgments share one popup: a black final card goes on without a close, a red one ends it.
  chainsJudgment: (state, { owner, judged }, registry) => riverGoddessOutcome(state, owner.seatId, judged, registry) === 'again',
  onJudged: (state, { owner, judged, data, done }, registry) => {
    const held = heldOf(data);
    if (riverGoddessOutcome(state, owner.seatId, judged, registry) === 'ends') return [done, goddessLuoEnd(owner, held)];
    const now = [...held, judged.instanceId];
    // Out of processing before `done`, so `done` leaves it be; then judge again, or stop and acquire.
    return [stashMove(state, owner.seatId, judged.instanceId, requireZoneOfKind(state.zones, 'processing').id), done, ask(owner, [goddessLuoJudge(owner, now)], [chainEnded, goddessLuoEnd(owner, now)])];
  },
  // 'end': every held card still in the stash goes to her hand, or to the discard pile if she is out.
  onStep: (state, step) => {
    const { owner } = step;
    const stash = stashZoneOf(state, owner.seatId);
    if (!stash) return [];
    const to = isLiving(state, owner.seatId) ? handZoneId(state, owner.seatId) : requireZoneOfKind(state.zones, 'discardPile').id;
    return heldOf(step.data).map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: to, onlyFrom: stash.id }));
  },
};

// Dauntless (may): at the end of another seat's turn she may discard a Basic card from her hand. That
// seat then discards an Equipment card from its hand or equipment area, or takes 1 damage from her. A
// seat with no Equipment card takes the damage without a choice. With no Basic hand card she is not asked.
const DAUNTLESS_ID = 'kingdomWars:dauntless';
const basicsOf = (state: GameState, seatId: string, registry: ContentRegistry) => handOf(state, seatId).filter((c) => registry.cards.get(c.definitionId)?.category === 'basic');
const equipmentOf = (state: GameState, seatId: string, registry: ContentRegistry) => ownCards(state, seatId, true).filter((c) => registry.cards.get(c.definitionId)?.category === 'equipment');

const dauntless: SkillDefinition = {
  id: DAUNTLESS_ID,
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner, registry) =>
        event.phase === 'End' && event.seatId !== owner.seatId && state.turn.ownerSeatId === event.seatId && isLiving(state, event.seatId) && isLiving(state, owner.seatId) && basicsOf(state, owner.seatId, registry).length > 0,
      effect: (_state, event, owner) => [ask(owner, [skillStep(owner, 'discard', { victim: event.seatId })], [], event.seatId)],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const victim = step.data?.['victim'] as string;
    // 'paid': the victim's chosen Equipment card goes.
    if (step.step === 'paid') return discardMoves(state, (step.data?.['picked'] as string[]) ?? []);
    if (step.step === 'discard') {
      const eligible = basicsOf(state, owner.seatId, registry).map((c) => c.instanceId);
      if (!isLiving(state, owner.seatId) || !isLiving(state, victim) || eligible.length === 0) return [];
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: eligible, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'discarded', { victim }) }, onCancel: [], targetSeatId: victim })];
    }
    // 'discarded': her card goes; then the victim discards an Equipment card or takes the damage.
    const mine = (step.data?.['picked'] as string[]) ?? [];
    const hit = skillDamage(owner, victim);
    if (!isLiving(state, victim)) return [used(owner, 'used', victim), ...discardMoves(state, mine)];
    const gear = equipmentOf(state, victim, registry).map((c) => c.instanceId);
    const then = gear.length === 0
      ? [hit]
      : [selectionOf(state, owner, { of: 'cards', eligibleIds: gear, min: 1, max: 1, seatId: victim, targetSeatId: victim, then: { kind: 'skill-step', step: skillStep(owner, 'paid', { victim }) }, onCancel: [hit] })];
    return [used(owner, 'used', victim), ...discardMoves(state, mine), ...then];
  },
};

// Swift Raid (Main General only, half an HP): a Farm may be used as Steal. Its distance counts that Farm, which
// leaves only as the card is used.
const SWIFT_RAID_ID = 'kingdomWars:swift-raid';
const swiftRaid: SkillDefinition = {
  id: SWIFT_RAID_ID,
  slotOnly: 'main',
  halfHpCost: true,
  conversions: [{ id: SWIFT_RAID_ID, as: 'steal', cards: 1, from: 'stash', when: 'play' }],
};

// Grain Supply (Deputy General only, may): after a player of his Kingdom, himself included, takes damage and
// survives, once per damage, he may give them one of his Farms, which goes to their hand. With no Farm he is not asked.
const farmsOf = (state: GameState, seatId: string): CardInstance[] => stashZoneOf(state, seatId)?.cards ?? [];
const canSupply = (state: GameState, seatId: string, owner: GeneralOwner, registry: ContentRegistry): boolean =>
  farmsOf(state, owner.seatId).length > 0 && isOfOwnersKingdom(state, owner, seatId, registry);

const grainSupply: SkillDefinition = {
  id: 'kingdomWars:grain-supply',
  slotOnly: 'deputy',
  triggers: afterSurvivedDamage({ step: 'farm', condition: canSupply }),
  // 'farm': which one. Checked again, as his reveal may have made him an Ambitionist.
  onStep: (state, step, registry) => {
    const { owner } = step;
    const seatId = step.data?.['seatId'] as string;
    if (!isLiving(state, owner.seatId) || !isLiving(state, seatId) || !canSupply(state, seatId, owner, registry)) return [];
    const onlyFrom = stashZoneOf(state, owner.seatId)!.id;
    const options = farmsOf(state, owner.seatId).map((card): ChoiceOption => ({
      id: card.instanceId,
      shows: { kind: 'card', card },
      effects: [used(owner, 'gave-farm', seatId), { kind: 'MoveCardEffect', cardInstanceId: card.instanceId, toZoneId: handZoneId(state, seatId), onlyFrom }],
    }));
    return [choiceOf(state, owner, { verb: 'pick', targetSeatId: seatId, options })];
  },
};

// Guardian Aid (may): in his End Phase he may put an Equipment card, from his hand or worn, into the free slot of any
// player, himself included. Then he may discard a card, unseen from the hand or worn, of a player at distance 1 from
// the receiver, himself included but not the receiver. With no Equipment that fits anywhere he is not asked.
const placeableEquipment = (state: GameState, seatId: string, registry: ContentRegistry) =>
  equipmentOf(state, seatId, registry).filter((c) => freeSlotSeats(state, seatId, c, registry, { withOwner: true }).length > 0);

const guardianAid: SkillDefinition = {
  id: 'kingdomWars:guardian-aid',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner, registry) =>
        event.phase === 'End' && event.seatId === owner.seatId && isLiving(state, owner.seatId) && placeableEquipment(state, owner.seatId, registry).length > 0,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'card')])],
    }),
  ],
  // 'card' asks for the Equipment, 'receiver' who takes it, 'place' moves it; 'whose' asks who loses a card, 'discard'
  // which one, and 'discard-own' discards the card he picked of his own.
  onStep: (state, step, registry) => {
    const { owner } = step;
    const me = owner.seatId;
    if (!isLiving(state, me)) return [];
    const [picked] = (step.data?.['picked'] as string[] | undefined) ?? [];
    const pick = (of: 'cards' | 'seats', eligibleIds: string[], next: string, data?: Record<string, unknown>, mayCancel = true): Effect[] =>
      eligibleIds.length === 0 ? [] : [selectionOf(state, owner, { of, eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, next, data) }, ...(mayCancel ? { onCancel: [] } : {}) })];
    switch (step.step) {
      case 'card':
        return pick('cards', placeableEquipment(state, me, registry).map((c) => c.instanceId), 'receiver');
      case 'receiver': {
        const card = ownCards(state, me, true).find((c) => c.instanceId === picked);
        return card ? pick('seats', freeSlotSeats(state, me, card, registry, { withOwner: true }), 'place', { card: picked }) : [];
      }
      case 'place': {
        const card = step.data?.['card'] as string;
        return [used(owner, 'placed', picked, card), { kind: 'MoveCardEffect', cardInstanceId: card, toZoneId: equipZoneId(state, picked) }, skillStep(owner, 'whose', { receiver: picked })];
      }
      // Its own step, so the distance is read with the Equipment in place.
      case 'whose': {
        const receiver = step.data?.['receiver'] as string;
        const near = livingSeatOrderFrom(state, me).filter((id) => id !== receiver && seatDistance(state, receiver, id, registry) === 1 && ownCards(state, id, true).length > 0);
        return pick('seats', near, 'discard');
      }
      case 'discard': {
        if (picked === me) return pick('cards', ownCards(state, me, true).map((c) => c.instanceId), 'discard-own', {}, false);
        const options = seatCardOptions(state, picked, requireZoneOfKind(state.zones, 'discardPile').id, { judgment: false });
        return [choiceOf(state, owner, { verb: 'discard', targetSeatId: picked, options: options.map((o) => ({ ...o, effects: [used(owner, 'discarded', picked), ...o.effects] })) })];
      }
      case 'discard-own':
        return [used(owner, 'discarded', me), ...discardMoves(state, [picked])];
      default:
        throw new Error(`Guardian Aid has no step ${step.step}`);
    }
  },
};

// Crane Wing (formation skill): everyone's distance to the others in his formation is 1 more.
const craneWing = withFormationCall(
  {
    id: 'kingdomWars:crane-wing',
    modifiers: { distanceTo: (state, ownerSeatId, from, to) => (from !== to && formationMates(state, ownerSeatId).includes(to) ? 1 : 0) },
  },
  'row'
);

// Quiet Respect (may): in his Draw Phase, instead of drawing, he looks at the top 4 cards of the draw pile (at all of them when
// there are fewer), takes 2 into his hand and puts the rest at the bottom in the order he likes. Only he sees them; the log says
// how many he took. With an empty pile he is not asked. As he does not draw, what adds to the draw adds nothing.
const QUIET_RESPECT_ID = 'kingdomWars:quiet-respect';
const LOOKED_AT = 4;
const TAKEN = 2;

const quietRespect: SkillDefinition = {
  id: QUIET_RESPECT_ID,
  triggers: [
    atDrawPhase({
      // Not once Bare the Chest has cut this draw: its 1 fewer card must be drawn (as Raid).
      condition: (state) => drawPileTop(state, 1).length > 0 && !state.turn.flags?.[BARE_THE_CHEST_FLAG],
      use: (_state, passed, owner) => [skillStep(owner, 'look', { draw: passed })],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    const cards = drawPileTop(state, LOOKED_AT);
    // His reveal may have led to the last cards being drawn: then he draws after all.
    if (cards.length === 0) return [step.data!['draw'] as Effect];
    return [{
      kind: 'OpenArrangementEffect',
      arrangement: {
        id: `${QUIET_RESPECT_ID}-${owner.seatId}-${state.log.length}`, seatId: owner.seatId, reason: reasonOf(owner), cardInstanceIds: cards.map((c) => c.instanceId), take: Math.min(TAKEN, cards.length),
      },
    }];
  },
};

// Forget Grudges (may): for each 1 damage he deals to another player or takes from one, if that player is alive, both draw 1
// card. Asked once per point, after any rescue; the asks still waiting are dropped once either of the two is out.
const FORGET_GRUDGES_ID = 'kingdomWars:forget-grudges';
const bothLive = (state: GameState, owner: GeneralOwner, other: string): boolean => isLiving(state, owner.seatId) && isLiving(state, other);
// The other player in damage he deals or takes; null for damage without a source, to himself from himself, or between others.
const otherInDamage = ({ damage }: DamageDealtEvent, me: string): string | null => {
  const from = damage.source?.kind === 'seat' ? damage.source.seatId : null;
  const to = damage.target.seatId;
  if (!from || from === to || damage.amount <= 0) return null;
  return from === me ? to : to === me ? from : null;
};

const forgetGrudges: SkillDefinition = {
  id: FORGET_GRUDGES_ID,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const other = otherInDamage(event, owner.seatId);
        return !!other && bothLive(state, owner, other);
      },
      effect: (_state, event, owner) => {
        const other = otherInDamage(event, owner.seatId)!;
        return Array.from({ length: event.damage.amount }, () => ask(owner, [skillStep(owner, 'draw', { other })], [], other));
      },
    }),
    askDroppedWhen('draw', (state, asked, owner) => !bothLive(state, owner, asked.targetSeatId!)),
  ],
  onStep: (state, step) => {
    const other = step.data?.['other'] as string;
    return bothLive(state, step.owner, other) ? [draw(step.owner.seatId, 1), draw(other, 1)] : [];
  },
};

// Bar the River (may): each time he takes 1 damage, he may lower the hand limit of the player whose turn it is by 1 until the
// turn ends; his own turn counts. Asked once per point, after any rescue; not once either of the two is out. When a turn he used
// it in ends and its player discarded no card in the Discard Phase (it was skipped, they died: none), he draws 1 card, once
// however often he used it. The draw is part of the use, so he is not asked: a General turned face down, silenced or removed
// by then does not draw.
const BAR_THE_RIVER_ID = 'kingdomWars:bar-the-river';
const LIMIT_LOWERED = 'hand-limit-lowered';
const isRevealed = (state: GameState, { seatId, slot }: GeneralOwner): boolean => !!state.seats.find((s) => s.id === seatId)?.generals?.[slot]?.revealed;

const barTheRiver: SkillDefinition = {
  id: BAR_THE_RIVER_ID,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, { damage }, owner) => damage.target.seatId === owner.seatId && damage.amount > 0 && bothLive(state, owner, state.turn.ownerSeatId),
      effect: (state, { damage }, owner) => {
        const player = state.turn.ownerSeatId;
        return Array.from({ length: damage.amount }, () => ask(owner, [skillStep(owner, 'lower', { player })], [], player));
      },
    }),
    askDroppedWhen('lower', (state, asked, owner) => !bothLive(state, owner, asked.targetSeatId!)),
    on<TurnAdvancedEvent>('after:TurnAdvancedEvent', {
      condition: (state, began, owner) =>
        isLiving(state, owner.seatId) && isRevealed(state, owner) && abilityAppliedInTurnBefore(state, began, owner.seatId, owner.skillId, LIMIT_LOWERED) && !discardedInTurnBefore(state, began),
      effect: (_state, _began, owner) => [used(owner, 'drew'), draw(owner.seatId, 1)],
    }),
  ],
  onStep: (state, step) => {
    const player = step.data?.['player'] as string;
    if (!bothLive(state, step.owner, player)) return [];
    return [used(step.owner, LIMIT_LOWERED, player), { kind: 'IncrementEffect', scope: 'turn', key: handLimitLoweredKey(player), by: 1 }];
  },
};

// Kingdom Wars Wei skills whose rules differ from Identity's, by General id then the Chinese skill name.
// Each variant's id is `kingdomWars:` plus the id of the Kingdom Wars English skill name.
export const KINGDOM_WARS_WEI_VARIANTS: Readonly<Record<string, Readonly<Record<string, SkillDefinition>>>> = {
  // Eternal Loyalty: the picked seat's hand is raised to at most 5 cards (Identity: its max HP, however high).
  'xun-yu': { 节命: { ...makeEternalLoyalty(5), id: 'kingdomWars:eternal-loyalty' } },
  // Bequeathed Strategy: view the top 2 cards then give them (Identity: draw 2 then give any of them).
  'guo-jia': { 遗计: bequeathedStrategy },
  // Goddess Luo: the black cards wait out of play until the judging ends (Identity: each to her hand at once).
  'zhen-ji': { 洛神: goddessLuo },
  // Dauntless: Yue Jin is new to Kingdom Wars (Identity has no such General).
  'yue-jin': { 骁果: dauntless },
  // Swift Raid, Grain Supply: they replace Identity's awakened Strategic Pass. Military Farm is unchanged (cleared wording).
  'deng-ai': { 急袭: swiftRaid, 资粮: grainSupply },
  // Guardian Aid, Crane Wing: Cao Hong is new to Kingdom Wars (Identity has no such General).
  'cao-hong': { 护援: guardianAid, 鹤翼: craneWing },
  // Quiet Respect, Forget Grudges: Li Dian is new to Kingdom Wars (Identity has no such General).
  'li-dian': { 恂恂: quietRespect, 忘隙: forgetGrudges },
  // Bar the River: Zang Ba is new to Kingdom Wars (Identity has no such General).
  'zang-ba': { 横江: barTheRiver },
};
