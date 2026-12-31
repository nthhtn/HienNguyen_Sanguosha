import type { CardInstance, CardMovedEvent, ContentRegistry, DamageDealtEvent, Effect, GameState, GeneralOwner, PhaseChangedEvent, PhaseEndingEvent, SeatEliminatedEvent, SeatGenerals, SkillDefinition, TurnAdvancedEvent, UsedCard } from 'engine';
import { allRevealed, discardOwed, endFlagOf, generalSlots, hasDeputyGeneral, requireZoneOfKind, slotSilenced, isInPlay } from 'engine';
import { cancelWaiting, mayCancelOnlyTarget, stillWaiting } from '../shared/cancel';
import type { OnlyTargetUse } from '../shared/cancel';
import { cardFromEach } from '../shared/cardFromEach';
import { holdsAnyCard, seatCardOptions } from '../shared/choices';
import { stashMove, stashZoneOf, turnedUpCard } from '../shared/farm';
import { withFormationCall } from '../shared/formation';
import { besiegersOf, exposedGroup, exposedKingdom, exposedKingdomCounts, groupOnReveal, isOfOwnersKingdom, ownGroup, sameKingdomSeatIds } from '../shared/kingdom';
import { abilityKey, actedOn, atStep } from '../shared/steps';
import { playPhaseSkipped } from '../shared/playPhase';
import { handOf, killedInTurnBefore, targetedByCardOfDamage } from '../shared/queries';
import { equipSlotOf } from '../cards/equipment';
import { SHA_MOVED_STEP } from '../cards/sha';
import { isShaDamage, untargetableBy } from '../shared/abilities';
import { competeStart, competeStep } from '../shared/compete';
import { removeGeneral } from '../shared/removal';
import { afterSurvivedDamage } from '../shared/survivedDamage';
import { makeCollapse, makeCurtain, makeUpheaval } from './forest';
import { makeEclipseTheMoon, sowDiscord } from './qun';
import { makeLightningStrike } from './wind';
import { horsemanship } from './shu';
import { BARE_THE_CHEST_FLAG } from './wei';
import { killedByLivingOther } from './mountain';
import { ask, atDrawPhase, choiceOf, discardMoves, draw, equipZoneId, handZoneId, hpOf, isLastMoveOfStep, isLiving, on, otherLivingSeatIds, ownCards, seatOptions, selectionOf, skillDamage, skillStep, used } from '../shared/skills';

// Sorrow (compulsory): when a seat kills her, her player (she is out: afterDeath) chooses the killer's
// Main or Deputy General, and that General loses all its skills for the rest of the game; the other
// keeps its. The options are just Main and Deputy, whether or not the killer's Generals are revealed:
// they name no General and reveal none. A General that already lost its skills is not offered.
// (Identity Heartbroken silences the whole seat.)
const SLOT_LABELS = { main: 'Main General', deputy: 'Deputy General' } as const;
const sorrow: SkillDefinition = {
  id: 'kingdomWars:sorrow',
  compulsory: true,
  afterDeath: true,
  triggers: [
    on<SeatEliminatedEvent>('after:SeatEliminatedEvent', {
      condition: (state, event, owner) => {
        const killer = killedByLivingOther(state, event, owner) ? state.seats.find((s) => s.id === event.killerSeatId) : undefined;
        return !!killer?.generals && (['main', 'deputy'] as const).some((slot) => !slotSilenced(killer, slot));
      },
      effect: (state, event, owner) => {
        const killerId = event.killerSeatId!;
        const killer = state.seats.find((s) => s.id === killerId)!;
        const options = (['main', 'deputy'] as const)
          .filter((slot) => !slotSilenced(killer, slot))
          .map((slot) => ({
            id: slot,
            shows: { kind: 'label' as const, text: SLOT_LABELS[slot] },
            effects: [used(owner, `silenced-${slot}`, killerId), { kind: 'SilenceSeatEffect' as const, seatId: killerId, slot }],
          }));
        return [choiceOf(state, owner, { verb: 'pick', secret: true, targetSeatId: killerId, options })];
      },
    }),
  ],
};

// Insanity Axe (may): after his Sha damages a seat (not damage passed along a chain, nor damage from a
// Duel or a skill), once per damage he may pick a card in that seat's equipment area and either move it into
// his own equipment area or discard it. If his matching slot is full, a move replaces it: his old card there
// is discarded first. Asked only while the seat is still living and wears a card.
// A hidden Pan Feng's trigger is wrapped in the engine's reveal ask (withReveal), which then is the one
// ask: its Use reveals her and goes straight to the pick (`revealAsked`). That ask is queued behind any
// dying round too; a before-trigger drops it if by then the victim is out or wears nothing, so she is
// never asked to reveal for nothing.
const wornOf = (state: GameState, seatId: string): CardInstance[] => state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? [];
const axeVictimValid = (state: GameState, victim: string): boolean => isLiving(state, victim) && wornOf(state, victim).length > 0;
type AskStep = Extract<Effect, { kind: 'AskUseEffect' }>;
type SkillStep = Extract<Effect, { kind: 'SkillStepEffect' }>;
const generalHidden = (state: GameState, owner: GeneralOwner): boolean =>
  !state.seats.find((s) => s.id === owner.seatId)?.generals?.[owner.slot]?.revealed;

const insanityAxe: SkillDefinition = {
  id: 'kingdomWars:insanity-axe',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const { damage } = event;
        return isShaDamage(damage) &&
        damage.source?.kind === 'seat' && damage.source.seatId === owner.seatId &&
        damage.target.kind === 'seat' && damage.target.seatId !== owner.seatId &&
        isLiving(state, owner.seatId) && isLiving(state, damage.target.seatId) && wornOf(state, damage.target.seatId).length > 0;
      },
      effect: (state, event, owner) => {
        const victim = (event.damage.target as { seatId: string }).seatId;
        return [skillStep(owner, 'ask', { victim, ...(generalHidden(state, owner) ? { revealAsked: true } : {}) })];
      },
    }),
    // The reveal ask wrapping a hidden Pan Feng's step: dropped when the victim no longer qualifies.
    on<AskStep>('before:AskUseEffect', {
      condition: (state, ask, owner) => {
        if (ask.owner.kind !== 'general' || ask.owner.seatId !== owner.seatId || ask.owner.slot !== owner.slot || ask.abilityId !== owner.skillId) return false;
        const step = ask.effects.find((e): e is SkillStep => e.kind === 'SkillStepEffect' && e.step === 'ask');
        return !!step && !axeVictimValid(state, step.data?.['victim'] as string);
      },
      effect: () => [],
    }),
  ],
  // 'pick': which of the victim's worn cards; 'handle': move it or discard it.
  onStep: (state, step) => {
    const { owner } = step;
    const victim = step.data?.['victim'] as string;
    if (!isLiving(state, owner.seatId)) return [];
    // 'ask': runs once the damage and any dying round are over; a victim that died (its cards gone) is not asked.
    // After the reveal ask (`revealAsked`) she has already said Use: straight to the pick.
    if (step.step === 'ask') {
      if (!axeVictimValid(state, victim)) return [];
      const pick = skillStep(owner, 'pick', { victim });
      return step.data?.['revealAsked'] ? [pick] : [ask(owner, [pick], [], victim)];
    }
    if (step.step === 'pick') {
      const worn = wornOf(state, victim);
      if (!axeVictimValid(state, victim)) return [];
      return [
        choiceOf(state, owner, {
          verb: 'pick',
          targetSeatId: victim,
          options: worn.map((c) => ({ id: c.instanceId, shows: { kind: 'card' as const, card: c }, effects: [skillStep(owner, 'handle', { victim, cardId: c.instanceId })] })),
        }),
      ];
    }
    const cardId = step.data?.['cardId'] as string;
    const card = wornOf(state, victim).find((c) => c.instanceId === cardId);
    if (!card) return [];
    const discardPileId = requireZoneOfKind(state.zones, 'discardPile').id;
    const slot = equipSlotOf(card.definitionId);
    const old = slot ? wornOf(state, owner.seatId).find((c) => equipSlotOf(c.definitionId) === slot) : undefined;
    const move: Effect[] = [
      ...(old ? [{ kind: 'MoveCardEffect' as const, cardInstanceId: old.instanceId, toZoneId: discardPileId }] : []),
      { kind: 'MoveCardEffect', cardInstanceId: cardId, toZoneId: equipZoneId(state, owner.seatId) },
    ];
    return [
      choiceOf(state, owner, {
        verb: 'pick',
        targetSeatId: victim,
        options: [
          { id: 'move-card', shows: { kind: 'label', text: 'Move It to Your Equipment Area' }, effects: [used(owner, 'used', victim, cardId), ...move] },
          { id: 'discard-card', shows: { kind: 'label', text: 'Discard It' }, effects: [used(owner, 'used', victim, cardId), { kind: 'MoveCardEffect', cardInstanceId: cardId, toZoneId: discardPileId }] },
        ],
      }),
    ];
  },
};

// Deathly Counsel (may): whenever he loses his last hand card, however it happens, he may discard 1
// card of another seat, from its hand or equipment area (not its judgment area). Not asked when no other
// living seat has such a card. Once per loss: a whole hand taken in one step asks once (isLastMoveOfStep).
const discardableSeats = (state: GameState, seatId: string): string[] =>
  otherLivingSeatIds(state, seatId).filter((id) => seatCardOptions(state, id, '', { judgment: false }).length > 0);

const deathlyCounsel: SkillDefinition = {
  id: 'kingdomWars:deathly-counsel',
  triggers: [
    on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (state, event, owner) =>
        event.fromZoneId === handZoneId(state, owner.seatId) && event.toZoneId !== event.fromZoneId && handOf(state, owner.seatId).length === 0 &&
        isLastMoveOfStep(state, event) && isLiving(state, owner.seatId) && discardableSeats(state, owner.seatId).length > 0,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'pick')])],
    }),
  ],
  // 'pick': which seat; 'card': which of its cards.
  onStep: (state, step) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    if (step.step === 'pick') {
      const seats = discardableSeats(state, owner.seatId);
      return seats.length === 0 ? [] : [choiceOf(state, owner, { verb: 'pick', options: seatOptions(seats, (seatId) => [skillStep(owner, 'card', { seatId })]) })];
    }
    const seatId = step.data?.['seatId'] as string;
    if (!isLiving(state, seatId)) return [];
    const options = seatCardOptions(state, seatId, requireZoneOfKind(state.zones, 'discardPile').id, { judgment: false });
    if (options.length === 0) return [];
    return [
      choiceOf(state, owner, { verb: 'discard', targetSeatId: seatId, options: options.map((o) => ({ ...o, effects: [used(owner, 'used', seatId), ...o.effects] })) }),
    ];
  },
};

// With the Tide (compulsory): when another seat enters dying and the damage source is a seat of his
// Kingdom (himself included), he draws 1. When another seat of his Kingdom dies, he loses 1 HP. Kingdoms
// are exposed ones (a source with both Generals hidden is in none, unless it is he himself, who reveals on
// use; a death reveals the seat first).
// His own Kingdom is the seat's, else his General's (a hidden General's compulsory skill asks to reveal).
// The draw comes as the seat enters dying, ahead of the rescue asks (a drawn Peach can save it): a
// before-trigger on the entering DyingEffect, once per entry (`acted`), that draws and lets it go on.
type Dying = Extract<Effect, { kind: 'DyingEffect' }>;
const withTheTide: SkillDefinition = {
  id: 'kingdomWars:with-the-tide',
  compulsory: true,
  triggers: [
    on<Dying>('before:DyingEffect', {
      condition: (state, dying, owner, registry) => {
        if (dying.entering !== true || dying.seatId === owner.seatId || !dying.killerSeatId || (dying.acted ?? []).includes(abilityKey(owner))) return false;
        const seat = state.seats.find((s) => s.id === dying.seatId);
        if (!seat || !isInPlay(seat) || seat.combinedHp > 0) return false;
        const own = ownGroup(state, owner, registry);
        return !!own && isLiving(state, owner.seatId) && (dying.killerSeatId === owner.seatId || exposedGroup(state, dying.killerSeatId) === own);
      },
      effect: (_state, dying, owner) => [used(owner), draw(owner.seatId, 1), { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] }],
    }),
    on<SeatEliminatedEvent>('after:SeatEliminatedEvent', {
      condition: (state, event, owner, registry) => {
        const own = ownGroup(state, owner, registry);
        return !!own && isLiving(state, owner.seatId) && event.seatId !== owner.seatId && exposedGroup(state, event.seatId) === own;
      },
      effect: (_state, _event, owner) => [used(owner), { kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: owner.skillId }],
    }),
  ],
};

// Celebrity (compulsory): damage to him from a seat with at least one hidden General is reduced by 1, to
// a minimum of 0. Damage with no source is not reduced; neither is damage from a seat whose Generals are
// both revealed (or that has not chosen Generals). Once per damage (`acted`), as an ask later in the
// chain sends the damage back through the before-triggers.
type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;
const celebrity: SkillDefinition = {
  id: 'kingdomWars:celebrity',
  compulsory: true,
  triggers: [
    on<DamageStep>('before:DamageEffect', {
      condition: (state, { damage, acted }, owner) => {
        if ((acted ?? []).includes(abilityKey(owner)) || damage.amount <= 0) return false;
        if (damage.target.kind !== 'seat' || damage.target.seatId !== owner.seatId || damage.source?.kind !== 'seat') return false;
        const { seatId } = damage.source;
        const source = state.seats.find((s) => s.id === seatId);
        return !!source?.generals && !allRevealed(source.generals);
      },
      // Reduced to 0 there is no damage at all: the step is dropped (no DamageDealtEvent, no after-damage
      // trigger, no chain), only the log line stays.
      effect: (_state, step, owner) => {
        const log = used(owner, 'used', (step.damage.source as { seatId: string }).seatId);
        const amount = step.damage.amount - 1;
        return amount <= 0 ? [log] : [{ ...step, damage: { ...step.damage, amount }, acted: [...(step.acted ?? []), abilityKey(owner)] }, log];
      },
    }),
  ],
};

// Comity (may): cards he discards or loses from his hand or equipment area on their way to the discard
// pile may be given to another living seat instead, who takes them into hand. One ask per instance (one
// effect, or one Discard Phase, however many cards). Cards he used go from his hand to the pile at once,
// behind their CardPlayedEvent, and are left out (see discardedRun). The cards are given back from the pile right after the last move of
// the run (`onlyFrom` leaves any card that has since gone elsewhere alone), so no discard path needs to
// know about the skill: the Discard Phase, a skill cost, Dismantle, a replaced Equipment card.
type MoveStep = Extract<Effect, { kind: 'MoveCardEffect' }>;
type AskUse = Extract<Effect, { kind: 'AskUseEffect' }>;
const ownCardZones = (state: GameState, seatId: string): string[] => [handZoneId(state, seatId), equipZoneId(state, seatId)];
// A card his own skill put in the draw pile instead (`insteadOf`) was discarded too, but is not in the pile to be given.
const isOwnDiscard = (event: { kind: string }, state: GameState, seatId: string, pileId: string): event is CardMovedEvent =>
  event.kind === 'CardMovedEvent' && ((event as CardMovedEvent).insteadOf ?? (event as CardMovedEvent).toZoneId) === pileId && ownCardZones(state, seatId).includes((event as CardMovedEvent).fromZoneId);

// The cards of the instance that has just ended: the unbroken run of his discards at the end of the log
// that are still in the pile. A card he uses leaves his hand for the pile at once, right behind its
// CardPlayedEvent, so the cards that event names are left out: using a card is not discarding it.
// So is a card cancelled before it did anything (cancelledAsUsed), which goes there only then.
// Another skill's taking of one of them at once does not end the run (takenAtOnce).
const discardedRun = (state: GameState, seatId: string): string[] => {
  const pile = requireZoneOfKind(state.zones, 'discardPile');
  const run: string[] = [];
  let i = state.log.length - 1;
  for (; i >= 0; i--) {
    if (takenAtOnce(state, i, seatId, pile.id)) i -= 2;
    if (!isOwnDiscard(state.log[i], state, seatId, pile.id)) break;
    const { cardInstanceId } = state.log[i] as CardMovedEvent;
    if (pile.cards.some((c) => c.instanceId === cardInstanceId)) run.unshift(cardInstanceId);
  }
  const before = state.log[i];
  const usedIds = before?.kind === 'CardPlayedEvent' ? before.card.physical.map((c) => c.instanceId) : [];
  return run.filter((id) => !usedIds.includes(id) && !cancelledAsUsed(state, id));
};

// Whether log entry `at` is a skill taking a card back from the pile right behind the discards of his that put it there, with
// nothing between but the line that names the skill (a compulsory skill that goes first: Reign of Zhangwu).
function takenAtOnce(state: GameState, at: number, seatId: string, pileId: string): boolean {
  const taken = state.log[at];
  if (taken?.kind !== 'CardMovedEvent' || taken.fromZoneId !== pileId || state.log[at - 1]?.kind !== 'AbilityUsedEvent') return false;
  for (let i = at - 2; i >= 0 && isOwnDiscard(state.log[i], state, seatId, pileId); i--) {
    if ((state.log[i] as CardMovedEvent).cardInstanceId === taken.cardInstanceId) return true;
  }
  return false;
}

// Whether the last move of `cardInstanceId` took it to the pile as a card he used that was cancelled: since its CardPlayedEvent
// it has moved once only, and an ability has logged that it cancelled that card.
function cancelledAsUsed(state: GameState, cardInstanceId: string): boolean {
  const { log } = state;
  let moves = 0;
  let cancelled: string | undefined;
  for (let i = log.length - 1; i >= 0 && moves <= 1; i--) {
    const e = log[i];
    if (e.kind === 'CardMovedEvent' && e.cardInstanceId === cardInstanceId) moves++;
    else if (e.kind === 'AbilityUsedEvent' && e.outcome === 'cancelled') cancelled ??= e.cardId;
    else if (e.kind === 'CardPlayedEvent' && e.card.physical.some((c) => c.instanceId === cardInstanceId)) return cancelled === e.card.as;
  }
  return false;
}

const lastMoveOf = (state: GameState, cardInstanceId: string): CardMovedEvent | undefined => {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const event = state.log[i];
    if (event.kind === 'CardMovedEvent' && event.cardInstanceId === cardInstanceId) return event;
  }
  return undefined;
};

const comity: SkillDefinition = {
  id: 'kingdomWars:comity',
  triggers: [
    on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (state, event, owner, registry) => {
        const pileId = requireZoneOfKind(state.zones, 'discardPile').id;
        if (!isOwnDiscard(event, state, owner.seatId, pileId) || !isLiving(state, owner.seatId) || otherLivingSeatIds(state, owner.seatId).length === 0) return false;
        // One effect can move several cards in one step (DiscardZoneEffect): only its last event asks.
        if (!isLastMoveOfStep(state, event)) return false;
        // What a skill does for a card it kept from the pile comes before the next discard and ends the run: ask now.
        if (event.insteadOf) return discardedRun(state, owner.seatId).length > 0;
        // The run goes on while the next effect in the queue is another such discard.
        const next = state.resolutionQueue?.[0] as MoveStep | undefined;
        if (next?.kind === 'MoveCardEffect' && next.toZoneId === pileId && ownCardZones(state, owner.seatId).some((z) => state.zones.find((x) => x.id === z)?.cards.some((c) => c.instanceId === next.cardInstanceId))) return false;
        // The Discard Phase discards one card per action: ask after the last one owed.
        if (state.phase === 'Discard' && state.turn.ownerSeatId === owner.seatId && discardOwed(state, owner.seatId, registry!) > 0) return false;
        return discardedRun(state, owner.seatId).length > 0;
      },
      effect: (state, _event, owner) => [ask(owner, [skillStep(owner, 'pick', { cardIds: discardedRun(state, owner.seatId) })])],
    }),
    // His own ask, once a skill that goes first has taken every card it is about: there is nothing to ask.
    on<AskUse>('before:AskUseEffect', {
      condition: (state, asked, owner) => {
        const [step] = asked.effects;
        if (asked.owner.kind !== 'general' || abilityKey(asked.owner) !== abilityKey(owner) || step?.kind !== 'SkillStepEffect') return false;
        const { id: pileId } = requireZoneOfKind(state.zones, 'discardPile');
        const cardIds = (step.data?.['cardIds'] as string[] | undefined) ?? [];
        return cardIds.length > 0 && cardIds.every((id) => lastMoveOf(state, id)?.fromZoneId === pileId);
      },
      effect: () => [],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    const pile = requireZoneOfKind(state.zones, 'discardPile');
    const cardIds = ((step.data?.['cardIds'] as string[]) ?? []).filter((id) => pile.cards.some((c) => c.instanceId === id));
    const others = otherLivingSeatIds(state, owner.seatId);
    if (cardIds.length === 0 || others.length === 0) return [];
    return [
      choiceOf(state, owner, {
        verb: 'give',
        options: seatOptions(others, (seatId) => [
          used(owner, 'used', seatId),
          ...cardIds.map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: handZoneId(state, seatId), onlyFrom: pile.id })),
        ]),
      }),
    ];
  },
};

// The seat mark that records Call of Valour's one use.
const CALL_OF_VALOUR_MARK = 'call-of-valour-used';

// Call of Valour (active, Play Phase, once per game): every living exposed seat of his Kingdom, himself
// first, draws 3. Then, if his Kingdom has the fewest exposed seats of the Kingdoms in play (a tie
// included), he regains 1 HP (nothing at full HP). His Kingdom is his own once the skill has revealed him.
const callOfValour: SkillDefinition = {
  id: 'kingdomWars:call-of-valour',
  limited: true,
  active: {
    canUse: (state, { seatId }, registry) =>
      isLiving(state, seatId) && !state.seats.find((s) => s.id === seatId)?.marks?.[CALL_OF_VALOUR_MARK] &&
      !!ownGroup(state, { kind: 'general', seatId, slot: 'main', skillId: 'kingdomWars:call-of-valour' }, registry),
    start: (_state, { seatId, owner }) => [
      { kind: 'IncrementEffect', scope: 'seat', seatId, key: CALL_OF_VALOUR_MARK, by: 1 },
      skillStep(owner, 'resolve'),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const own = isLiving(state, owner.seatId) ? ownGroup(state, owner, registry) : null;
    if (!own) return [];
    const counts = exposedKingdomCounts(state);
    const smallest = (counts.get(own) ?? 0) <= Math.min(...counts.values());
    const seat = state.seats.find((s) => s.id === owner.seatId)!;
    return [
      used(owner),
      ...sameKingdomSeatIds(state, owner.seatId).map((seatId) => draw(seatId, 3)),
      ...(smallest && seat.combinedHp < seat.maxCombinedHp ? [{ kind: 'HealEffect' as const, target: { kind: 'seat' as const, seatId: owner.seatId }, amount: 1 }] : []),
    ];
  },
};

// Double Edged's Sha: viewed as used, so no card at all (colourless: Black Shield does not stop it).
const DOUBLE_EDGED_SHA: UsedCard = { as: 'sha', colour: 'none', physical: [] };

// Other living seats holding a hand card to compete with.
const competable = (state: GameState, seatId: string) => otherLivingSeatIds(state, seatId).filter((id) => handOf(state, id).length > 0);

// The seats Double Edged's Sha may go at: the loser, or another living seat exposed in the loser's Kingdom
// (a hidden loser has none), never Ji Ling himself, and only seats a Sha may target. Distance is ignored.
const doubleEdgedTargets = (state: GameState, ownerId: string, loser: string, registry: ContentRegistry): string[] => {
  const kingdom = exposedKingdom(state, loser);
  const others = kingdom === null ? [] : otherLivingSeatIds(state, loser).filter((id) => exposedKingdom(state, id) === kingdom);
  return [...(isLiving(state, loser) ? [loser] : []), ...others].filter((id) => id !== ownerId && !untargetableBy(state, id, 'sha', registry, 'none'));
};

// Double Edged (may): at the start of his Play Phase he competes with another seat holding a hand card.
// A win: it is viewed as him using Sha on the loser or on another seat of the loser's Kingdom, with no
// range limit; a full Sha (Shan, Armor, chains), but no card, outside his Sha limit and no Wine (`free`,
// as UseCardEffect gives an uncounted use). Not winning (a tie included): his Play Phase ends.
const doubleEdged: SkillDefinition = {
  id: 'kingdomWars:double-edged',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) =>
        event.phase === 'Play' && event.seatId === owner.seatId && isLiving(state, owner.seatId) && handOf(state, owner.seatId).length > 0 && competable(state, owner.seatId).length > 0,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'pick')])],
    }),
  ],
  // 'pick': whom to compete with; 'chosen': compete; 'result': the Sha, or the Play Phase ends; 'sha': the Sha at the picked seat.
  onStep: (state, step, registry) => {
    const competing = competeStep(state, step, registry);
    if (competing) return competing;
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    if (step.step === 'pick') {
      const seats = handOf(state, owner.seatId).length > 0 ? competable(state, owner.seatId) : [];
      if (seats.length === 0) return [];
      return [selectionOf(state, owner, { of: 'seats', eligibleIds: seats, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'chosen') }, onCancel: [] })];
    }
    if (step.step === 'chosen') return competeStart(state, owner, ((step.data?.['picked'] as string[]) ?? [])[0], 'result');
    const shaAt = (seatId: string): Effect[] => [{ kind: 'UseCardEffect', seatId: owner.seatId, card: DOUBLE_EDGED_SHA, targets: [{ kind: 'seat', seatId }] }];
    if (step.step === 'result') {
      if (!step.data?.['won']) return [{ kind: 'SetTurnFlagEffect', flag: endFlagOf('Play') }];
      const loser = step.data?.['target'] as string;
      const targets = doubleEdgedTargets(state, owner.seatId, loser, registry);
      if (targets.length === 0) return [];
      if (targets.length === 1) return shaAt(targets[0]);
      return [choiceOf(state, owner, { verb: 'pick', targetSeatId: loser, options: seatOptions(targets, shaAt) })];
    }
    return [];
  },
};

// Femme Fatale: in her Play Phase, while this General is hidden, she may expose it at no other cost (an
// active skill that does nothing: using a hidden General's skill reveals it). While it is exposed (and keeps
// its skills), no other seat may expose a General in her turn, by any means (blocksOtherReveals, Task 3's
// engine block); a death's reveal still happens, and her own seat is never blocked.
const femmeFatale: SkillDefinition = {
  id: 'kingdomWars:femme-fatale',
  blocksOtherReveals: true,
  active: {
    canUse: (state, { seatId, owner }) => state.seats.find((s) => s.id === seatId)?.generals?.[owner.slot]?.revealed === false,
    start: () => [],
  },
};

// Impetus for Conflicts: in her Play Phase, any number of times, she discards an Equipment card (hand or
// worn) and picks another living seat with both Generals exposed, then one of its Generals, never a Lord (named: both
// are exposed), which is hidden again. The use counts once the card is picked (Cancel there undoes it);
// the discard and the hiding happen at the last pick, once the card is still hers and the seat still fits.
// The hidden General can be exposed again by the normal reveal conditions. The pick is a secret choice:
// its log line would otherwise name a General that is hidden from then on.
const equipmentOf = (state: GameState, seatId: string, registry: ContentRegistry) =>
  ownCards(state, seatId, true).filter((c) => registry.cards.get(c.definitionId)?.category === 'equipment');
// The shown Generals that can be turned face down: any but a Lord or a Soldier.
const hideableSlots = (generals: SeatGenerals) => generalSlots(generals).filter((slot) => generals[slot]!.revealed && !generals[slot]!.lord && !generals[slot]!.removed);
const fullyExposedOthers = (state: GameState, seatId: string) =>
  otherLivingSeatIds(state, seatId).filter((id) => {
    const generals = state.seats.find((s) => s.id === id)?.generals;
    return !!generals && allRevealed(generals) && hideableSlots(generals).length > 0;
  });

const impetusForConflicts: SkillDefinition = {
  id: 'kingdomWars:impetus-for-conflicts',
  active: {
    canUse: (state, { seatId }, registry) => equipmentOf(state, seatId, registry).length > 0 && fullyExposedOthers(state, seatId).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, {
        of: 'cards', eligibleIds: equipmentOf(state, seatId, registry).map((c) => c.instanceId), min: 1, max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'discarded') }, onCancel: [],
      }),
    ],
  },
  // 'discarded': which seat; 'chosen': which of its Generals; 'hide': discard the card and hide it.
  onStep: (state, step, registry) => {
    const { owner } = step;
    const data = step.data ?? {};
    if (!isLiving(state, owner.seatId)) return [];
    if (step.step === 'discarded') {
      const cardId = (data['picked'] as string[])[0];
      const seats = fullyExposedOthers(state, owner.seatId);
      return seats.length === 0 ? [] : [selectionOf(state, owner, { of: 'seats', eligibleIds: seats, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'chosen', { cardId }) }, onCancel: [] })];
    }
    const cardId = data['cardId'] as string;
    const target = step.step === 'chosen' ? (data['picked'] as string[])[0] : (data['target'] as string);
    const generals = state.seats.find((s) => s.id === target)?.generals;
    if (!fullyExposedOthers(state, owner.seatId).includes(target) || !generals || !equipmentOf(state, owner.seatId, registry).some((c) => c.instanceId === cardId)) return [];
    if (step.step === 'chosen') {
      return [
        choiceOf(state, owner, {
          verb: 'pick',
          secret: true,
          targetSeatId: target,
          options: hideableSlots(generals).map((slot) => ({
            id: slot,
            shows: { kind: 'general' as const, generalId: generals[slot]!.generalDefinitionId },
            effects: [skillStep(owner, 'hide', { cardId, target, slot })],
          })),
        }),
      ];
    }
    const slot = data['slot'] as 'main' | 'deputy';
    return [...discardMoves(state, [cardId]), used(owner, 'used', target), { kind: 'HideGeneralEffect', seatId: target, slot }];
  },
};

// Thousand Illusions (may, twice over). After a player of his Kingdom, himself included, takes damage and survives, he may put the
// top card of the draw pile face up on his General (his stash) as an Illusion, or discard it when its suit is there already: one
// of each suit, at most 4. When such a player is the only target of a Basic or Tool card, whoever used it, he may discard an
// Illusion: the card has been used and has no effect. The Illusions are discarded with his other cards when he is eliminated.
const illusionsOf = (state: GameState, seatId: string) => stashZoneOf(state, seatId)?.cards ?? [];

const thousandIllusions: SkillDefinition = {
  id: 'kingdomWars:thousand-illusions',
  keepsCards: 'stash',
  triggers: [
    ...afterSurvivedDamage({ step: 'store', condition: (state, seatId, owner, registry) => !!stashZoneOf(state, owner.seatId) && isOfOwnersKingdom(state, owner, seatId, registry) }),
    ...mayCancelOnlyTarget({ step: 'cancel', applies: (state, target, owner, registry) => illusionsOf(state, owner.seatId).length > 0 && isLiving(state, target) && isOfOwnersKingdom(state, owner, target, registry) }),
  ],
  // 'store' turns the top card up, 'file' puts it away; 'cancel' asks which Illusion goes. 'store' and 'cancel' check his Kingdom
  // again, as his reveal may have made him an Ambitionist.
  onStep: (state, step, registry) => {
    const { owner } = step;
    const me = owner.seatId;
    const data = step.data ?? {};
    if (step.step === 'file') {
      const card = turnedUpCard(state);
      if (!card) return [];
      if (!isLiving(state, me)) return discardMoves(state, [card.instanceId]);
      return illusionsOf(state, me).some((c) => c.suit === card.suit)
        ? [used(owner, 'repeated-suit'), ...discardMoves(state, [card.instanceId])]
        : [used(owner, 'stored-illusion'), stashMove(state, me, card.instanceId, requireZoneOfKind(state.zones, 'processing').id)];
    }
    if (!isLiving(state, me)) return [];
    if (step.step === 'store') return isOfOwnersKingdom(state, owner, data['seatId'] as string, registry) ? [{ kind: 'RevealToProcessingEffect', count: 1 }, skillStep(owner, 'file')] : [];
    const use = data as unknown as OnlyTargetUse;
    const illusions = illusionsOf(state, me);
    if (illusions.length === 0 || !isOfOwnersKingdom(state, owner, use.target, registry) || !stillWaiting(state, use)) return [];
    const spend = (cardInstanceId: string): Effect[] => [used(owner, 'cancelled', use.target, use.card.as), ...discardMoves(state, [cardInstanceId]), ...cancelWaiting(state, use, registry)];
    if (illusions.length === 1) return spend(illusions[0].instanceId);
    return [choiceOf(state, owner, { verb: 'discard', options: illusions.map((card) => ({ id: card.instanceId, shows: { kind: 'card' as const, card }, effects: spend(card.instanceId) })) })];
  },
};

// Poisoned Wine (may): as another player's Play Phase starts she may discard a hand card. They count as using Wine, with no card:
// It is their Wine of the turn even if they had one, or may use no Basic card, as an effect asks no rule. Then she deals them 1
// damage, whether or not the Wine was cancelled.
const POISONED_WINE = 'kingdomWars:poisoned-wine';
const POISON: UsedCard = { as: 'wine', colour: 'none', physical: [] };
// Whether she can poison `target`: she lives with her General's skills and a hand card, and the target lives.
const canPoison = (state: GameState, { seatId, slot }: GeneralOwner, target: string) => {
  const her = state.seats.find((s) => s.id === seatId)!;
  return isLiving(state, seatId) && !slotSilenced(her, slot) && isLiving(state, target) && handOf(state, seatId).length > 0;
};

const poisonedWine: SkillDefinition = {
  id: POISONED_WINE,
  triggers: [
    // Behind the skills of the phase's owner, who may skip the phase as it begins: a skipped Play Phase never started.
    {
      ...on<PhaseChangedEvent>('after:PhaseChangedEvent', {
        condition: (state, event, owner) => event.phase === 'Play' && event.seatId !== owner.seatId && canPoison(state, owner, event.seatId),
        effect: (_state, event, owner) => [ask(owner, [skillStep(owner, 'pick', { target: event.seatId })], [], event.seatId)],
      }),
      afterSkills: true,
    },
    // Her ask, when its turn comes: dropped if the phase was skipped meanwhile, or there is nothing to discard or nobody to poison.
    on<AskUse>('before:AskUseEffect', {
      condition: (state, asked, owner, registry) =>
        asked.abilityId === POISONED_WINE && asked.owner.seatId === owner.seatId && (!canPoison(state, owner, asked.targetSeatId!) || playPhaseSkipped(state, asked.targetSeatId!, registry)),
      effect: () => [],
    }),
  ],
  // 'pick': the card; 'discarded': it goes, and the Wine and the damage follow.
  onStep: (state, step) => {
    const { owner } = step;
    const target = step.data?.['target'] as string;
    if (!canPoison(state, owner, target)) return [];
    if (step.step === 'pick') {
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: handOf(state, owner.seatId).map((c) => c.instanceId), min: 1, max: 1, targetSeatId: target, then: { kind: 'skill-step', step: skillStep(owner, 'discarded', { target }) }, onCancel: [] })];
    }
    return [
      ...discardMoves(state, step.data?.['picked'] as string[]),
      used(owner, 'used', target),
      { kind: 'UseCardEffect', seatId: target, card: POISON, targets: [], counted: true },
      skillDamage(owner, target),
    ];
  },
};

// Palace Revolt (may): after any player's turn ends, before anything of the next one, she may draw 3 if she killed anyone in it.
// Always 3, however many. A kill made while she was hidden is hers too.
const palaceRevolt: SkillDefinition = {
  id: 'kingdomWars:palace-revolt',
  triggers: [
    on<TurnAdvancedEvent>('after:TurnAdvancedEvent', {
      condition: (state, event, owner) => isLiving(state, owner.seatId) && killedInTurnBefore(state, event, owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [used(owner), draw(owner.seatId, 3)])],
    }),
  ],
};

// Extortion (may): in his Draw Phase, at 1 HP or with no hand cards, instead of drawing he takes 1 card from every other player
// who has one, allies too, in turn order: an unseen hand card, a worn one or one in the Judgment slot. 'start' checks again, as
// his reveal may have healed him or given him a card: then he draws after all.
const canExtort = (state: GameState, seatId: string) =>
  (hpOf(state, seatId) === 1 || handOf(state, seatId).length === 0) && otherLivingSeatIds(state, seatId).some((id) => holdsAnyCard(state, id));
const extortion: SkillDefinition = {
  id: 'kingdomWars:extortion',
  triggers: [
    atDrawPhase({
      // Not once Bare the Chest has cut this draw: its 1 fewer card must be drawn (as Raid).
      condition: (state, _draw, owner) => canExtort(state, owner.seatId) && !state.turn.flags?.[BARE_THE_CHEST_FLAG],
      use: (_state, passed, owner) => [skillStep(owner, 'start', { draw: passed })],
    }),
  ],
  onStep: (state, step) => {
    const { owner, data } = step;
    if (!isLiving(state, owner.seatId)) return [];
    if (step.step === 'start') {
      return canExtort(state, owner.seatId) ? [used(owner), skillStep(owner, 'take', { queue: otherLivingSeatIds(state, owner.seatId) })] : [data!['draw'] as Effect];
    }
    return cardFromEach(state, step, data!['queue'] as string[], { verb: 'take', judgment: true }) ?? [];
  },
};

// Collapse, which Brutality gives and no General prints: his price is due while somebody living has less HP than he has.
const COLLAPSE_ID = 'kingdomWars:collapse';
const kingdomWarsCollapse = makeCollapse(COLLAPSE_ID, (state, seatId) => otherLivingSeatIds(state, seatId).some((id) => hpOf(state, id) < hpOf(state, seatId)), { rechecks: true });

// Brutality (Main General only, compulsory): as his Play Phase ends, if he is face up and has a Deputy General, that one is
// removed, and he gains 3 max HP, 3 HP and Collapse. He must be face up already, so it never asks to reveal him. A phase cut
// short ends too; one skipped as it began does not.
const brutality: SkillDefinition = {
  id: 'kingdomWars:brutality',
  slotOnly: 'main',
  compulsory: true,
  triggers: [
    on<PhaseEndingEvent>('after:PhaseEndingEvent', {
      condition: (state, event, owner, registry) => {
        const generals = state.seats.find((s) => s.id === owner.seatId)?.generals;
        return (
          event.phase === 'Play' && event.seatId === owner.seatId && isLiving(state, owner.seatId) &&
          !!generals?.[owner.slot]?.revealed && hasDeputyGeneral(generals) && !playPhaseSkipped(state, owner.seatId, registry)
        );
      },
      effect: (state, _event, owner) => [
        used(owner),
        ...removeGeneral(state, owner.seatId, 'deputy', owner.skillId),
        { kind: 'GrantMaxHpEffect', seatId: owner.seatId, amount: 3 },
        skillStep(owner, 'gain'),
      ],
    }),
  ],
  // 'gain': a step, not a direct effect, as losing Zhou Tai's cards may have killed him, and the dead gain nothing.
  onStep: (state, { owner }) => (isLiving(state, owner.seatId) ? [{ kind: 'GainSkillEffect', seatId: owner.seatId, slot: owner.slot, skillId: COLLAPSE_ID }] : []),
};

// Pierce the Heart (may): when his Sha or Duel, used in his own Play Phase, is about to damage the player it was used on, he may
// prevent all of that damage. That player shows another Kingdom (an Ambitionist does too) and has a Deputy General. They choose:
// discard all their worn cards, then lose 1 HP; or remove the Deputy. With nothing worn the Deputy goes at once.
// Face down, he counts as what his reveal would make him, so he never pierces his own Kingdom.
// `beforeSkills`: decided before any skill or worn card of the target lowers or moves the damage.
const pierceable = (state: GameState, { damage }: DamageStep, owner: GeneralOwner, registry: ContentRegistry): boolean => {
  if (damage.target.kind !== 'seat' || damage.target.seatId === owner.seatId || !isLiving(state, damage.target.seatId)) return false;
  const group = exposedGroup(state, damage.target.seatId);
  return group !== null && group !== groupOnReveal(state, owner, registry) && hasDeputyGeneral(state.seats.find((s) => s.id === (damage.target as { seatId: string }).seatId)!.generals!);
};
const pierceTheHeart: SkillDefinition = {
  id: 'kingdomWars:pierce-the-heart',
  triggers: [
    {
      ...on<DamageStep>('before:DamageEffect', {
        condition: (state, step, owner, registry) => {
          const { damage, acted } = step;
          return (
            !(acted ?? []).includes(abilityKey(owner)) && damage.source?.kind === 'seat' && damage.source.seatId === owner.seatId && damage.amount > 0 &&
            state.phase === 'Play' && state.turn.ownerSeatId === owner.seatId && ['sha', 'duel'].includes(damage.cause?.card?.as ?? '') &&
            targetedByCardOfDamage(state, damage) && pierceable(state, step, owner, registry)
          );
        },
        effect: (_state, step, owner) => {
          const passed = { ...step, acted: [...(step.acted ?? []), abilityKey(owner)] };
          return [ask(owner, [skillStep(owner, 'pierce', { damage: passed })], [passed], (step.damage.target as { seatId: string }).seatId)];
        },
      }),
      beforeSkills: true,
    },
  ],
  // 'pierce': the target is checked again, as his reveal may have changed the table. No longer one to pierce, it takes the damage.
  onStep: (state, { owner, data }, registry) => {
    const passed = data?.['damage'] as DamageStep;
    const { seatId } = passed.damage.target as { seatId: string };
    if (!isLiving(state, seatId)) return [];
    if (!pierceable(state, passed, owner, registry)) return [passed];
    const removal = removeGeneral(state, seatId, 'deputy', owner.skillId);
    const worn = wornOf(state, seatId).map((c) => c.instanceId);
    if (worn.length === 0) return [used(owner, 'used', seatId), ...removal];
    const options = [
      { id: 'pierced-discard', shows: { kind: 'label' as const, text: 'Discard All Equipment and Lose 1 HP' }, effects: [...discardMoves(state, worn), { kind: 'LoseHpEffect' as const, seatId, amount: 1, abilityId: owner.skillId }] },
      { id: 'pierced-remove', shows: { kind: 'label' as const, text: 'Remove the Deputy General' }, effects: removal },
    ];
    return [used(owner, 'used', seatId), choiceOf(state, owner, { seatId, verb: 'pick', options, targetSeatId: seatId })];
  },
};

// Arrowhead (formation skill): while he is one of the 2 besiegers of a player, a Sha either of them uses on that player, or that
// is moved to them, makes them discard 1 worn card of their choice, before the armor and the Shan. Nothing worn: nothing happens.
// Its own outcome, as 'used' of a formation skill is its call.
const arrowhead: SkillDefinition = withFormationCall(
  {
    id: 'kingdomWars:arrowhead',
    triggers: [
      atStep(['sha-targeted', SHA_MOVED_STEP], {
        condition: (state, step, owner) => {
          const besiegers = besiegersOf(state, step.target.seatId);
          return !!besiegers && besiegers.includes(owner.seatId) && besiegers.includes(step.userSeatId) && wornOf(state, step.target.seatId).length > 0;
        },
        effect: (_state, step, owner) => [used(owner as GeneralOwner, 'must-discard-equipment', step.target.seatId), skillStep(owner as GeneralOwner, 'strip', { target: step.target.seatId }), actedOn(step, owner)],
      }),
    ],
    onStep: (state, { owner, step, data }) => {
      if (step === 'discarded') return discardMoves(state, data?.['picked'] as string[]);
      const target = data?.['target'] as string;
      const worn = isLiving(state, target) ? wornOf(state, target).map((c) => c.instanceId) : [];
      if (worn.length === 0) return [];
      return [selectionOf(state, owner, { of: 'cards', seatId: target, eligibleIds: worn, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'discarded') } })];
    },
  },
  'siege'
);

// The skills of this file that no General prints: they are gained in play (gainedSkills.ts).
export const KINGDOM_WARS_QUN_GAINED_SKILLS: readonly SkillDefinition[] = [kingdomWarsCollapse];

// Kingdom Wars Qun skills whose rules differ from Identity's, by General id then the Chinese skill name.
// Each variant's id is `kingdomWars:` plus the id of the Kingdom Wars English skill name.
export const KINGDOM_WARS_QUN_VARIANTS: Readonly<Record<string, Readonly<Record<string, SkillDefinition>>>> = {
  'diao-chan': {
    // Seed of Animosity: the Duel it makes cannot be answered by Wuxie or Wuxie Kingdom.
    离间: { ...sowDiscord, id: 'kingdomWars:seed-of-animosity' },
    // Envious Moon: asked whether to draw 1 at the start of the End Phase (Identity: compulsory).
    闭月: { ...makeEclipseTheMoon(true), id: 'kingdomWars:envious-moon' },
  },
  // Lightning Strike: the seat he picks is another seat (Identity: any living seat, himself included).
  'zhang-jiao': { 雷击: { ...makeLightningStrike(false), id: 'kingdomWars:lightning-strike' } },
  // Sorrow: the killer loses one General's skills, Main or Deputy as her player chooses (Identity: the whole seat).
  'cai-wenji': { 断肠: sorrow },
  // Insanity Axe: Pan Feng is new to Kingdom Wars (Identity has no such General).
  'pan-feng': { 狂斧: insanityAxe },
  // Deathly Counsel, With the Tide: Tian Feng is new to Kingdom Wars (Identity has no such General).
  'tian-feng': { 死谏: deathlyCounsel, 随势: withTheTide },
  // Celebrity, Comity: Kong Rong is new to Kingdom Wars (Identity has no such General).
  'kong-rong': { 名士: celebrity, 礼让: comity },
  // Horsemanship, Call of Valour: Ma Teng is new to Kingdom Wars (Identity has no such General); his Horsemanship is Ma Chao's.
  // Double Edged: Ji Ling is new to Kingdom Wars (Identity has no such General).
  'ji-ling': { 双刃: doubleEdged },
  'ma-teng': { 马术: { ...horsemanship, id: 'kingdomWars:horsemanship' }, 雄异: callOfValour },
  // Behind the Curtain: he can be chosen by black Tools, which are cancelled for him (Identity: can't be chosen).
  // Descend into Chaos: each seat must pick among the nearest seats (Identity: any seat in its attack range).
  'jia-xu': { 帷幕: { ...makeCurtain(true), id: 'kingdomWars:behind-the-curtain' }, 乱武: { ...makeUpheaval(true), id: 'kingdomWars:descend-into-chaos' } },
  // Femme Fatale, Impetus for Conflicts: Zou Shi is new to Kingdom Wars (Identity has no such General).
  'zou-shi': { 祸水: femmeFatale, 倾城: impetusForConflicts },
  // Thousand Illusions: Identity's Yu Ji has another skill.
  'yu-ji': { 千幻: thousandIllusions },
  // Poisoned Wine, Palace Revolt: Empress He is new to Kingdom Wars (Identity has no such General).
  'empress-he': { 鸩毒: poisonedWine, 戚乱: palaceRevolt },
  // Extortion, Brutality: Identity's Dong Zhuo has other skills.
  'dong-zhuo': { 横征: extortion, 暴凌: brutality },
  // Pierce the Heart, Arrowhead: Zhang Ren is new to Kingdom Wars (Identity has no such General).
  'zhang-ren': { 穿心: pierceTheHeart, 锋矢: arrowhead },
};
