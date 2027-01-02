import { NO_TOOLS_FLAG } from './cardFlags';
import { barredColours, handCardBarred, suitReadWith, unbarredCards } from './barredCards';
import { AbilityOwner, CardInstance, EquipmentOwner, GameState, GeneralOwner, PendingChoice, PendingResponse, Target } from '../domain/types';
import { Action } from '../pipeline/actions';
import { answersAs } from '../domain/usedCard';
import { ContentRegistry, Conversion, PlayOptionsContext, SkillDefinition, TargetPick, WornActive } from '../registry/types';
import { abilityUseKeyFor, skillAffordable, skillsInPlay } from '../skills/generalSkills';
import { sameValue } from './offered';
import { decisionPending, getActingSeatIds, getActiveSeatId, ownSkillChoice } from './activeSeat';
import { awaitsAcknowledgement } from './judgmentWait';
import { getLegalGeneralChoices } from './generalSelection';
import { discardOwed } from './phaseSequence';
import { isAway } from '../domain/away';
import { isInPlay } from '../domain/inPlay';
import { playableCards, usableHandCards } from './usableCards';
import { allianceGiftPick } from './allianceGift';
import { canBecomeLord } from './lord';

export function getLegalTargets(state: GameState, seatId: string): Target[] {
  return state.seats
    .filter((s) => s.id !== seatId && isInPlay(s))
    .map((s) => ({ kind: 'seat', seatId: s.id }));
}

function chooseOptions(choice: PendingChoice, seatId: string): Action[] {
  return choice.options.filter((o) => !o.disabled).map((o) => ({ kind: 'ChooseOptionAction' as const, seatId, choiceId: choice.id, optionId: o.id }));
}

// The hand limit reads skills, so the Discard Phase needs the content registry.
function requireRegistry(registry: ContentRegistry | undefined): ContentRegistry {
  if (!registry) throw new Error('getLegalActions needs the content registry during the Discard Phase');
  return registry;
}

// Whether `card` may not be used as itself: its colour is barred (handCardBarred), or one of the seat's abilities bars it.
export function cardBarredAsSelf(state: GameState, seatId: string, card: CardInstance, registry: ContentRegistry): boolean {
  return handCardBarred(state, seatId, card, registry) || onlyAsAnother(state, seatId, card, registry);
}

// Whether the suit of `card` (as the seat reads it) is one the seat may only use as another card (War God's hearts), and it does
// not already play as that card.
function onlyAsAnother(state: GameState, seatId: string, card: CardInstance, registry: ContentRegistry): boolean {
  const skills = skillsInPlay(state, seatId, registry).map(({ skill }) => skill);
  for (const skill of skills) {
    const conditional = skill.modifiers?.cardOnlyAs?.(state, seatId, card);
    if (conditional && (registry.cards.get(card.definitionId)?.playsAs ?? card.definitionId) !== conditional) return true;
    const only = skill.modifiers?.suitsOnlyAs;
    if (!only) continue;
    const suit = suitReadWith(skills, card);
    const as = only[suit];
    if (as && (registry.cards.get(card.definitionId)?.playsAs ?? card.definitionId) !== as) return true;
  }
  return false;
}

// Whether `card` may not be played at `targets` as itself. A Recast is no use of the card, so a barred colour leaves it open.
export function playBarred(state: GameState, seatId: string, card: CardInstance, targets: readonly Target[], registry: ContentRegistry): boolean {
  const recast = targets.length === 0 && !!registry.cards.get(card.definitionId)?.recastable;
  return onlyAsAnother(state, seatId, card, registry) || (!recast && handCardBarred(state, seatId, card, registry));
}

export function getLegalActions(state: GameState, seatId: string, registry?: ContentRegistry): Action[] {
  const actions = legalActionsOf(state, seatId, registry);
  // NO_TOOLS_FLAG: the turn owner may not use a Tool this turn, played, answered (Wuxie) or converted into one.
  if (!registry || state.turn.ownerSeatId !== seatId || !state.turn.flags?.[NO_TOOLS_FLAG]) return actions;
  const isTool = (definitionId: string) => registry.cards.get(registry.cards.get(definitionId)?.playsAs ?? definitionId)?.category === 'tool';
  const definitionOfCard = (cardInstanceId: string) => state.zones.flatMap((z) => z.cards).find((c) => c.instanceId === cardInstanceId)?.definitionId;
  const asTool = (action: Action): boolean => {
    if (action.kind === 'PlayCardAction' || action.kind === 'RespondAction') {
      const id = definitionOfCard(action.cardInstanceId);
      return !!id && isTool(id);
    }
    if (action.kind === 'UseConversionAction') {
      const owned = conversionsOf(state, seatId, registry).find((o) => o.conversion.id === action.via.conversionId && sameAbilityOwner(o.owner, action.via.owner));
      return !!owned && isTool(owned.conversion.as);
    }
    return false;
  };
  return actions.filter((a) => !asTool(a));
}

function legalActionsOf(state: GameState, seatId: string, registry?: ContentRegistry): Action[] {
  if (state.result) return [];

  // An unknown seat, or one out of play (eliminated or retreating), can never act, whether or not it happens to
  // be named as the turn owner or as a pending response's responder; but such a
  // seat makes a choice its own skill opened (ownSkillChoice: an afterDeath skill asks its player).
  const actingSeat = state.seats.find((s) => s.id === seatId);
  if (!actingSeat) return [];
  if (!isInPlay(actingSeat)) {
    const choice = state.pendingChoice;
    return choice?.seatId === seatId && ownSkillChoice(choice) && !awaitsAcknowledgement(state.judgmentView) && state.phase !== 'GeneralSelection' ? chooseOptions(choice, seatId) : [];
  }

  if (state.phase === 'GeneralSelection') {
    if (!getActingSeatIds(state).includes(seatId)) return [];
    // Pairing candidates needs each general's kingdom, which lives in content.
    if (!registry) throw new Error('getLegalActions needs the content registry during GeneralSelection');
    return getLegalGeneralChoices(state, seatId, registry);
  }

  // A judgment waiting to be acknowledged: one action, for the seat that acts on it.
  if (awaitsAcknowledgement(state.judgmentView)) {
    return getActiveSeatId(state) === seatId ? [{ kind: 'AcknowledgeJudgmentAction', seatId }] : [];
  }

  if (state.pendingChoice) {
    const choice = state.pendingChoice;
    if (choice.seatId !== seatId) return [];
    return chooseOptions(choice, seatId);
  }

  if (state.pendingSelection) {
    const selection = state.pendingSelection;
    if (selection.seatId !== seatId) return [];
    // A template: the seat fills in the picked ids (validateSelection checks them).
    const actions: Action[] = [{ kind: 'SelectAction', seatId, selectionId: selection.id, ids: [] }];
    if (selection.onCancel) actions.push({ kind: 'CancelSelectionAction', seatId, selectionId: selection.id });
    return actions;
  }

  if (state.pendingArrangement) {
    const arrangement = state.pendingArrangement;
    if (arrangement.seatId !== seatId) return [];
    // A template: the seat fills in top, bottom and taken (validateArrangement checks them).
    return [{ kind: 'ArrangeCardsAction', seatId, arrangementId: arrangement.id, top: [], bottom: [], ...(arrangement.take !== undefined ? { taken: [] } : {}) }];
  }

  if (state.pendingResponse) {
    const pending = state.pendingResponse;
    if (pending.respondingSeatId !== seatId) return [];
    const actions: Action[] = [];
    if (pending.allowedActionKinds.includes('PassAction')) {
      actions.push({ kind: 'PassAction', seatId, pendingResponseId: pending.id });
    }
    if (pending.allowedActionKinds.includes('RespondAction')) {
      for (const card of playableCards(state, seatId, pending)) {
        if ((!pending.allowedCardIds || answersAs(card.definitionId, pending.allowedCardIds, registry)) && answerConditionMet(state, pending, seatId, card.definitionId, registry) && !(registry && cardBarredAsSelf(state, seatId, card, registry))) {
          actions.push({
            kind: 'RespondAction',
            seatId,
            pendingResponseId: pending.id,
            cardInstanceId: card.instanceId,
          });
        }
      }
    }
    if (registry) actions.push(...conversionActions(state, seatId, registry));
    return actions;
  }

  if (state.turn.ownerSeatId !== seatId) return [];

  // Over the hand limit in the Discard phase: discarding is the only move.
  if (state.phase === 'Discard' && discardOwed(state, seatId, requireRegistry(registry)) > 0) {
    const handZone = state.zones.find((z) => z.id === actingSeat.hand.zoneId);
    return (handZone?.cards ?? []).map((card) => ({ kind: 'DiscardCardAction' as const, seatId, cardInstanceId: card.instanceId }));
  }

  // The Start window: confirm which hidden Generals to reveal (none is allowed), then Start begins. The plain template
  // comes first (a timeout takes it), then the one that makes the Main General the Lord.
  if (state.phase === 'Start' && state.turn.startWindow) {
    const reveal: Action = { kind: 'ConfirmRevealsAction', seatId, slots: [] };
    return registry && canBecomeLord(state, seatId, registry) ? [reveal, { ...reveal, slots: ['main'], asLord: true }] : [reveal];
  }

  // Besides the Start window and a Discard over the limit (above), only the Play phase waits for the turn owner; every other phase passes on its own.
  if (state.phase !== 'Play' || state.turn.playPhaseOver) return [];
  const actions: Action[] = [{ kind: 'EndPhaseAction', seatId }];
  for (const card of playableCards(state, seatId)) {
    if (registry && cardBarredAsSelf(state, seatId, card, registry)) {
      if (!playBarred(state, seatId, card, [], registry) && untargetedAllowed(state, seatId, card.instanceId, card.definitionId, registry)) {
        actions.push({ kind: 'PlayCardAction', seatId, cardInstanceId: card.instanceId, targets: [] });
      }
      continue;
    }
    // Several targets allowed now: one template carrying the pick, and the
    // card's no-target play beside it when it has one (Chains' Recast).
    const pick = targetPickFor(state, seatId, card.instanceId, card.definitionId, registry);
    if (pick) {
      actions.push({ kind: 'PlayCardAction', seatId, cardInstanceId: card.instanceId, targets: [], pickTargets: pick });
      if (untargetedAllowed(state, seatId, card.instanceId, card.definitionId, registry)) actions.push({ kind: 'PlayCardAction', seatId, cardInstanceId: card.instanceId, targets: [] });
      continue;
    }
    for (const targets of legalTargetListsFor(state, seatId, card.instanceId, card.definitionId, registry)) {
      actions.push({ kind: 'PlayCardAction', seatId, cardInstanceId: card.instanceId, targets });
    }
  }
  if (registry) {
    actions.push(...conversionActions(state, seatId, registry), ...activeSkillActions(state, seatId, registry));
    const gift = allianceGiftPick(state, seatId, registry);
    // A template: the seat fills in the cards and the receiver (validateAllianceGift checks them).
    if (gift) actions.push({ kind: 'GiveAllianceCardsAction', seatId, cardInstanceIds: [], toSeatId: '', pick: gift });
  }
  return actions;
}

type UseSkill = Extract<Action, { kind: 'UseSkillAction' }>;

// What `seatId` may use on purpose now: in its own Play Phase with nothing
// pending, each skill whose canUse holds and whose uses this turn are under its
// limit (a hidden General's too: using one reveals it), then its worn cards'.
export function activeSkillActions(state: GameState, seatId: string, registry: ContentRegistry): UseSkill[] {
  if (state.phase !== 'Play' || state.turn.ownerSeatId !== seatId) return [];
  if (decisionPending(state)) return [];
  const usable = ({ owner, skill }: { owner: GeneralOwner; skill: SkillDefinition }) => {
    const active = skill.active;
    if (!active) return false;
    const uses = state.turn.abilityUses?.[abilityUseKeyFor(owner, seatId)] ?? 0;
    return (active.usesPerTurn === undefined || uses < active.usesPerTurn) && skillAffordable(state, owner) && active.canUse(state, { seatId, owner }, registry);
  };
  const own = skillsInPlay(state, seatId, registry).filter((s) => !s.skill.active?.forOthers && usable(s));
  // Other seats' skills they hold for others (a Lord skill is in play only while its holder is the Lord).
  const foreign = state.seats
    .filter((s) => s.id !== seatId && isInPlay(s))
    .flatMap((s) => skillsInPlay(state, s.id, registry).filter((p) => p.skill.active?.forOthers && usable(p)));
  const worn = usableWornAbilities(state, seatId, registry);
  return [...own, ...foreign, ...worn].map(({ owner }): UseSkill => ({ kind: 'UseSkillAction', seatId, owner }));
}

// The key a worn card's uses are counted under in Turn.phaseUses: by card id, so a second copy shares the limit.
export function wornUseKey(seatId: string, definitionId: string): string {
  return `${seatId}/worn/${definitionId}`;
}

// The cards `seatId` wears whose ability it may use now, in zone order. Only activeSkillActions' checks of
// the moment (phase, turn, nothing pending) are left to the caller.
export function usableWornAbilities(state: GameState, seatId: string, registry: ContentRegistry): { owner: EquipmentOwner; definitionId: string; ability: WornActive }[] {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat || !isInPlay(seat)) return [];
  const worn = state.zones.find((z) => z.id === seat.equipped.zoneId)?.cards ?? [];
  return worn.flatMap(({ instanceId, definitionId }) => {
    const ability = registry.cards.get(definitionId)?.wornActive;
    if (!ability || (state.turn.phaseUses?.[wornUseKey(seatId, definitionId)] ?? 0) >= ability.usesPerPlayPhase) return [];
    const owner: EquipmentOwner = { kind: 'equipment', seatId, cardInstanceId: instanceId };
    return ability.canUse(state, { seatId, owner }, registry) ? [{ owner, definitionId, ability }] : [];
  });
}

// The card's own rule when it has one; legacy offers otherwise. `via` is set
// when asked for a conversion.
export function legalTargetListsFor(
  state: GameState,
  seatId: string,
  cardInstanceId: string,
  definitionId: string,
  registry?: ContentRegistry,
  via?: PlayOptionsContext['via']
): Target[][] {
  const definition = registry?.cards.get(definitionId);
  if (registry && definition?.legalPlayTargets) {
    return definition.legalPlayTargets(state, { seatId, cardInstanceId, ...(via ? { via } : {}) }, registry);
  }
  return [[], ...getLegalTargets(state, seatId).map((t) => [t])];
}

// The card's pick of several targets, when it may take more than one now.
export function targetPickFor(
  state: GameState,
  seatId: string,
  cardInstanceId: string,
  definitionId: string,
  registry?: ContentRegistry,
  via?: PlayOptionsContext['via']
): TargetPick | null {
  if (!registry) return null;
  const pick = registry.cards.get(definitionId)?.targetPick?.(state, { seatId, cardInstanceId, ...(via ? { via } : {}) }, registry);
  return pick && pick.max > 1 ? pick : null;
}

// Whether a card that offers a pick also offers a play with no target
// (its legalPlayTargets lists []): Chains' Recast beside its pick of seats.
function untargetedAllowed(state: GameState, seatId: string, cardInstanceId: string, definitionId: string, registry?: ContentRegistry, via?: PlayOptionsContext['via']): boolean {
  return legalTargetListsFor(state, seatId, cardInstanceId, definitionId, registry, via).some((t) => t.length === 0);
}

// Whether `targets` fit `pick`: distinct seats, all listed, between min and max, and within its cap.
export function fitsPick(pick: TargetPick, targets: Target[]): boolean {
  const ids = targets.map((t) => (t.kind === 'seat' ? t.seatId : ''));
  return new Set(ids).size === ids.length && ids.length >= pick.min && ids.length <= pick.max && ids.every((id) => pick.eligibleIds.includes(id)) && withinCap(pick, ids) && withinGroups(pick, ids);
}

const withinCap = (pick: TargetPick, ids: string[]) => !pick.capped || ids.filter((id) => pick.capped!.ids.includes(id)).length <= pick.capped.max;

// Whether no more seats repeat a group than the pick lets. Within a group the first place goes to a far seat, so that near
// ones use up the repeats only they may take. A pick that fits still fits with a seat removed, so a picker can go seat by seat.
const withinGroups = ({ groups }: TargetPick, ids: string[]): boolean => {
  if (!groups) return true;
  let far = 0;
  let near = 0;
  for (const group of new Set(ids.map((id) => groups.of[id]))) {
    const members = ids.filter((id) => groups.of[id] === group);
    const farRepeats = Math.max(0, members.filter((id) => groups.far?.ids.includes(id)).length - 1);
    far += farRepeats;
    near += members.length - 1 - farRepeats;
  }
  return far + near <= groups.extra && far <= (groups.far?.extra ?? groups.extra);
};

// Whether `id` may join the seats already `chosen` for `pick`: a picker offers only such seats.
export function pickAllows(pick: TargetPick, chosen: string[], id: string): boolean {
  return pick.eligibleIds.includes(id) && !chosen.includes(id) && chosen.length < pick.max && withinCap(pick, [...chosen, id]) && withinGroups(pick, [...chosen, id]);
}

// Whether a card may be played at `targets` now: within its pick when it may
// take several targets, else one of its legal target lists.
export function targetsAllowed(
  state: GameState,
  seatId: string,
  cardInstanceId: string,
  definitionId: string,
  targets: Target[],
  registry?: ContentRegistry,
  via?: PlayOptionsContext['via']
): boolean {
  const pick = targetPickFor(state, seatId, cardInstanceId, definitionId, registry, via);
  if (pick) return fitsPick(pick, targets) || (targets.length === 0 && untargetedAllowed(state, seatId, cardInstanceId, definitionId, registry, via));
  return legalTargetListsFor(state, seatId, cardInstanceId, definitionId, registry, via).some((t) => sameValue(t, targets));
}

// What a conversion tells a card's targetPick about the cards it takes. From hand cards only: it takes nothing else, and, while the
// seat has cards under a Treasure, its real hand alone holds enough cards it accepts.
export function conversionVia(conversion: Conversion, state: GameState, seatId: string, registry: ContentRegistry): NonNullable<PlayOptionsContext['via']> {
  const cards = cardsNeeded(conversion, state, seatId);
  const under = underTreasureIds(state, seatId);
  const fromHandOnly =
    (conversion.from === undefined || conversion.from === 'hand') &&
    (under.size === 0 || acceptedOf(usableHandCards(state, seatId).filter((c) => !under.has(c.instanceId)), state, seatId, conversion, registry).length >= cards);
  return { cards, fromHandOnly, ...(conversion.ignoresRange ? { ignoresRange: true as const } : {}) };
}

function underTreasureIds(state: GameState, seatId: string): Set<string> {
  const zoneId = state.seats.find((s) => s.id === seatId)?.underTreasure?.zoneId;
  return new Set(state.zones.find((z) => z.id === zoneId)?.cards.map((c) => c.instanceId) ?? []);
}

// How many cards `seatId` must give for `conversion` now.
export function cardsNeeded(conversion: Conversion, state: GameState, seatId: string): number {
  return typeof conversion.cards === 'function' ? conversion.cards(state, seatId) : conversion.cards;
}

type UseConversion = Extract<Action, { kind: 'UseConversionAction' }>;

export interface OwnedConversion {
  owner: AbilityOwner;
  // The ability's id: the skill's id, or the worn card's definition id.
  abilityId: string;
  conversion: Conversion;
  // A hidden General's: using it reveals the General.
  needsReveal?: boolean;
}

export function sameAbilityOwner(a: AbilityOwner, b: AbilityOwner): boolean {
  if (a.kind === 'equipment' && b.kind === 'equipment') return a.seatId === b.seatId && a.cardInstanceId === b.cardInstanceId;
  if (a.kind === 'general' && b.kind === 'general') return a.seatId === b.seatId && a.slot === b.slot && a.skillId === b.skillId;
  return false;
}

// Every conversion `seatId` has: its Generals' skills in play (Main, then
// Deputy), then the cards it wears, in zone order.
export function conversionsOf(state: GameState, seatId: string, registry: ContentRegistry): OwnedConversion[] {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat || !isInPlay(seat) || isAway(state, seatId)) return []; // away from the table: no card at all
  const fromSkills = skillsInPlay(state, seatId, registry).flatMap(({ owner, skill, needsReveal }) =>
    (skill.conversions ?? []).map((conversion): OwnedConversion => ({ owner, abilityId: skill.id, conversion, ...(needsReveal ? { needsReveal } : {}) }))
  );
  const worn = state.zones.find((z) => z.id === seat.equipped.zoneId)?.cards ?? [];
  const fromCards = worn.flatMap((card) =>
    (registry.cards.get(card.definitionId)?.abilities?.conversions ?? []).map((conversion): OwnedConversion => ({
      owner: { kind: 'equipment', seatId, cardInstanceId: card.instanceId },
      abilityId: card.definitionId,
      conversion,
    }))
  );
  return [...fromSkills, ...fromCards];
}

// The cards `seatId` could use for `conversion`: its hand and the cards under its Treasure, then its worn
// equipment when the conversion allows (or only its stash), that the conversion accepts.
export function conversionCards(state: GameState, seatId: string, conversion: Conversion, registry: ContentRegistry): CardInstance[] {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat) return [];
  const cardsIn = (zoneId: string) => state.zones.find((z) => z.id === zoneId)?.cards ?? [];
  const pool =
    conversion.from === 'stash'
      ? cardsIn(seat.stash?.zoneId ?? '')
      : [...usableHandCards(state, seatId), ...(conversion.from === 'hand-and-equipment' ? cardsIn(seat.equipped.zoneId) : [])];
  return acceptedOf(pool, state, seatId, conversion, registry);
}

// Those of `cards` the conversion may still use while a colour of the seat's hand cards is barred.
function withoutBarred(cards: CardInstance[], state: GameState, seatId: string, conversion: Conversion, registry: ContentRegistry): CardInstance[] {
  return barredColours(state, seatId).length > 0 ? unbarredCards(state, seatId, cards, cardsNeeded(conversion, state, seatId), !!conversion.sameSuit, registry) : cards;
}

// Those of `pool` the conversion takes.
function acceptedOf(pool: CardInstance[], state: GameState, seatId: string, conversion: Conversion, registry: ContentRegistry): CardInstance[] {
  const taken = conversion.accepts ? pool.filter((c) => conversion.accepts!(c, state, seatId, registry)) : pool;
  const accepted = withoutBarred(taken, state, seatId, conversion, registry);
  if (!conversion.sameSuit) return accepted;
  // Same suit: only suits with enough accepted cards (the printed suit).
  return accepted.filter((c) => accepted.filter((o) => o.suit === c.suit).length >= cardsNeeded(conversion, state, seatId));
}

// The cards `seatId` may use for `conversion` in a play at `targets`: those
// whose leaving still leaves the targets legal (a worn horse or Crossbow the
// play needs can't be the card used). A card of the stash is read in its place:
// the targets are chosen before it leaves, so what it does there still counts.
export function playConversionCards(state: GameState, seatId: string, conversion: Conversion, targets: Target[], registry: ContentRegistry): CardInstance[] {
  const handVia = conversionVia(conversion, state, seatId, registry);
  const under = underTreasureIds(state, seatId);
  const wornIds = new Set(state.zones.find((z) => z.id === state.seats.find((s) => s.id === seatId)?.equipped.zoneId)?.cards.map((c) => c.instanceId) ?? []);
  const usable = conversionCards(state, seatId, conversion, registry).filter((card) => {
    // A card from under a Treasure is no hand card: it never earns a "last hand card" bonus.
    const via = under.has(card.instanceId) ? { ...handVia, fromHandOnly: false } : handVia;
    const pick = targetPickFor(state, seatId, '', conversion.as, registry, via);
    // A hand card for a pick of several: the pick is read with the hand as it
    // is (Sky Scorcher's "last hand cards"); a worn card must not be needed.
    if (pick && !wornIds.has(card.instanceId) && targets.length > 0) return fitsPick(pick, targets);
    const without: GameState = conversion.from === 'stash' ? state : { ...state, zones: state.zones.map((z) => ({ ...z, cards: z.cards.filter((c) => c.instanceId !== card.instanceId) })) };
    if (pick) return targetsAllowed(without, seatId, '', conversion.as, targets, registry, via);
    return legalTargetListsFor(without, seatId, '', conversion.as, registry, via).some((t) => sameValue(t, targets));
  });
  // A card left out here may have been the one that frees a barred one.
  return withoutBarred(usable, state, seatId, conversion, registry);
}

// Whether `owned` can be used now: enough cards, and not barred by whose turn it is.
function usableNow(state: GameState, seatId: string, owned: OwnedConversion, registry: ContentRegistry): boolean {
  if (owned.conversion.outsideOwnTurnOnly && state.turn.ownerSeatId === seatId) return false;
  if (owned.conversion.payable && !owned.conversion.payable(state, seatId, registry)) return false;
  return conversionCards(state, seatId, owned.conversion, registry).length >= cardsNeeded(owned.conversion, state, seatId);
}

// The conversions `seatId` could answer with, in a window that allows
// `allowedCardIds` (absent: any card). `revealedOnly`: leave out a hidden
// General's, for deciding whom to ask at all (being asked would give it away).
export function answeringConversions(
  state: GameState,
  seatId: string,
  allowedCardIds: string[] | undefined,
  registry: ContentRegistry,
  { revealedOnly = false }: { revealedOnly?: boolean } = {}
): OwnedConversion[] {
  return conversionsOf(state, seatId, registry).filter(
    (o) =>
      (!revealedOnly || !o.needsReveal) &&
      o.conversion.when !== 'play' &&
      (!allowedCardIds || allowedCardIds.includes(o.conversion.as)) &&
      usableNow(state, seatId, o, registry)
  );
}

// The conversions `seatId` may use now. In its Play Phase: one per legal target
// list of the card made. Answering a window that allows the card made: one
// each. Either way the seat must hold enough cards the conversion accepts, and
// a conversion only for outside its owner's turn isn't offered on that turn.
export function conversionActions(state: GameState, seatId: string, registry: ContentRegistry): UseConversion[] {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat || state.pendingChoice || state.pendingSelection || state.pendingArrangement) return [];
  const via = (o: OwnedConversion) => ({ owner: o.owner, conversionId: o.conversion.id });
  const pending = state.pendingResponse;
  if (pending) {
    if (pending.respondingSeatId !== seatId || !pending.allowedActionKinds.includes('RespondAction')) return [];
    return answeringConversions(state, seatId, pending.allowedCardIds, registry).filter((o) => answerConditionMet(state, pending, seatId, o.conversion.as, registry)).map((o): UseConversion => ({
      kind: 'UseConversionAction', seatId, via: via(o), targets: [], pendingResponseId: pending.id,
    }));
  }
  if (state.phase !== 'Play' || state.turn.ownerSeatId !== seatId) return [];
  return conversionsOf(state, seatId, registry)
    .filter((o) => o.conversion.when !== 'respond' && usableNow(state, seatId, o, registry))
    .flatMap((o): UseConversion[] => {
      const enoughAt = (targets: Target[]) => playConversionCards(state, seatId, o.conversion, targets, registry).length >= cardsNeeded(o.conversion, state, seatId);
      // Several targets allowed now: one template carrying the pick.
      const playVia = conversionVia(o.conversion, state, seatId, registry);
      const pick = targetPickFor(state, seatId, '', o.conversion.as, registry, playVia);
      if (pick) {
        const any = pick.eligibleIds.some((id) => enoughAt([{ kind: 'seat', seatId: id }]));
        const template: UseConversion[] = any ? [{ kind: 'UseConversionAction', seatId, via: via(o), targets: [], pickTargets: pick }] : [];
        // Beside the pick, the card's no-target use when it offers one.
        const untargeted: UseConversion[] = untargetedAllowed(state, seatId, '', o.conversion.as, registry, playVia) && enoughAt([]) ? [{ kind: 'UseConversionAction', seatId, via: via(o), targets: [] }] : [];
        return [...template, ...untargeted];
      }
      return legalTargetListsFor(state, seatId, '', o.conversion.as, registry, playVia)
        .filter(enoughAt)
        .map((targets): UseConversion => ({ kind: 'UseConversionAction', seatId, via: via(o), targets }));
    });
}

/** The hidden Generals of the seat, Main first: what the Start window offers to reveal. */
export function hiddenSlots(state: GameState, seatId: string): Array<'main' | 'deputy'> {
  const generals = state.seats.find((s) => s.id === seatId)?.generals;
  if (!generals) return [];
  return (['main', 'deputy'] as const).filter((slot) => generals[slot]?.revealed === false);
}

// Whether a card of `definitionId` (or what it plays as) may answer `pending`
// for `seatId` under its own answerCondition, if it has one. Without the
// registry no condition is known, so any card allowed by id may answer.
export function answerConditionMet(state: GameState, pending: PendingResponse, seatId: string, definitionId: string, registry?: ContentRegistry): boolean {
  const definition = registry?.cards.get(definitionId);
  if (definition?.answerCondition && !definition.answerCondition(state, pending, seatId, registry!)) return false;
  const playsAs = definition?.playsAs ? registry!.cards.get(definition.playsAs) : undefined;
  return !playsAs?.answerCondition || playsAs.answerCondition(state, pending, seatId, registry!);
}
