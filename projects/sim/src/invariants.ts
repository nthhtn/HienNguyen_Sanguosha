import { awaitsAcknowledgement, decisionPending as isDecisionPending, getActiveSeatId, generalSlots, getLegalActions, isAway, ownSkillChoice, phaseWaitsForPlayer, printedGeneralId } from 'engine';
import type { ContentRegistry, GameState, GeneralInstance } from 'engine';
import { buildContentRegistry } from 'content';

// Whether a skill kept `seatId` alive below 1 HP since its HP last dropped
// (Refusing Death logs outcome 'stays-alive').
function keptAlive(state: GameState, seatId: string): boolean {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if (e.kind === 'AbilityUsedEvent' && e.owner.seatId === seatId && e.outcome === 'stays-alive') return true;
    if ((e.kind === 'DamageDealtEvent' && e.damage.target.seatId === seatId) || (e.kind === 'HpLostEvent' && e.seatId === seatId)) return false;
  }
  return false;
}

// Whether the game's end cut `seatId`'s rescue round short: after its last HP
// loss its dying event was logged, or it revealed a General (Refusing Death's
// reveal comes before the dying event, and that reveal can end the game).
function rescueCutShort(state: GameState, seatId: string): boolean {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if ((e.kind === 'SeatDyingEvent' || e.kind === 'GeneralRevealedEvent') && e.seatId === seatId) return true;
    if ((e.kind === 'DamageDealtEvent' && e.damage.target.seatId === seatId) || (e.kind === 'HpLostEvent' && e.seatId === seatId)) return false;
  }
  return false;
}

// The most cards that may lie under a Treasure (Wooden Ox).
const MAX_UNDER_TREASURE = 5;

// Where the cards lie. Unlike the rest of checkInvariants, this holds at every step of a game, so a run may call it
// after each action. The slot checks need the registry.
export function checkCardPlacement(state: GameState, registry?: ContentRegistry): string[] {
  const violations: string[] = [];

  // Card conservation (partial): a CardInstance is a unique physical card, so
  // its instanceId must appear exactly once across the whole game state. A
  // duplicate means a card was copied — either into two zones at once, or twice
  // within a single zone. A card silently *vanishing* is not detectable from a
  // single GameState (checkInvariants receives no before/after pair and no deck
  // size to compare against); the engine guards that case directly instead, by
  // making moveCard/drawTop throw on an unknown destination zone.
  const zoneIdsByInstanceId = new Map<string, string[]>();
  for (const zone of state.zones) {
    const seenInThisZone = new Set<string>();
    for (const card of zone.cards) {
      if (seenInThisZone.has(card.instanceId)) {
        violations.push(`Zone ${zone.id} contains card instance ${card.instanceId} more than once`);
      }
      seenInThisZone.add(card.instanceId);
      const zonesHolding = zoneIdsByInstanceId.get(card.instanceId);
      if (zonesHolding) zonesHolding.push(zone.id);
      else zoneIdsByInstanceId.set(card.instanceId, [zone.id]);
    }
  }
  for (const [instanceId, zoneIds] of zoneIdsByInstanceId) {
    const distinctZoneIds = [...new Set(zoneIds)];
    if (distinctZoneIds.length > 1) {
      violations.push(`Card instance ${instanceId} is in more than one zone at once: ${distinctZoneIds.join(', ')}`);
    }
  }

  if (registry) {
    for (const zone of state.zones.filter((z) => z.kind === 'equip')) {
      const seen = new Set<string>();
      for (const card of zone.cards) {
        const slot = registry.cards.get(card.definitionId)?.equipSlot;
        if (!slot) continue;
        if (seen.has(slot)) violations.push(`Equip zone ${zone.id} holds two ${slot} cards`);
        seen.add(slot);
      }
    }
  }

  // Cards under a Treasure: no more than it holds, and none unless the seat wears the card that puts them there: one with an
  // ability to start (Wooden Ox, not Jade Seal). They leave right after it, but a skill may ask in between (Warrior
  // Lady), so cards whose move is queued are fine, and so is a finished game, which drops what was still queued.
  const leaving = new Set((state.resolutionQueue ?? []).flatMap((item) => (item.kind === 'MoveCardEffect' ? [item.cardInstanceId] : [])));
  for (const seat of state.seats) {
    const under = state.zones.find((z) => z.id === seat.underTreasure?.zoneId)?.cards ?? [];
    if (under.length > MAX_UNDER_TREASURE) violations.push(`Seat ${seat.id} has ${under.length} cards under its Treasure, over the limit of ${MAX_UNDER_TREASURE}`);
    const left = under.filter((c) => !leaving.has(c.instanceId)).length;
    if (!registry || state.result || left === 0) continue;
    const worn = state.zones.find((z) => z.id === seat.equipped.zoneId)?.cards ?? [];
    if (!worn.some((c) => registry.cards.get(c.definitionId)?.wornActive)) {
      violations.push(`Seat ${seat.id} has ${left} card(s) under a Treasure it does not wear`);
    }
  }
  return violations;
}

// What holds of every Lord General (Kingdom Wars), at every step of a game: he stays face up; while he lives no living seat
// is an Ambitionist of his Kingdom, and once he is dead no living seat plays for it, but for a change still queued (the
// kill penalty may ask something first) and a finished game, which drops what was still queued.
export function checkLords(state: GameState): string[] {
  const violations: string[] = [];
  const changing = new Set((state.resolutionQueue ?? []).flatMap((item) => (item.kind === 'SetAllegianceEffect' ? [item.seatId] : [])));
  for (const lord of state.seats.filter((s) => s.generals?.main.lord)) {
    if (!lord.generals!.main.revealed) violations.push(`The Lord ${lord.id} is face down`);
    if (state.result) continue;
    for (const seat of state.seats.filter((s) => s.kingdom === lord.kingdom && !s.eliminated && !changing.has(s.id))) {
      if (!lord.eliminated && seat.allegiance === 'ambitionist') violations.push(`Seat ${seat.id} is an Ambitionist while the Lord of ${lord.kingdom} lives`);
      if (lord.eliminated && seat.allegiance === 'kingdom') violations.push(`Seat ${seat.id} plays for ${lord.kingdom} after its Lord died`);
    }
  }
  return violations;
}

// A Soldier and a removed General go together, and a Soldier is face up and no Lord.
function checkSoldier(seatId: string, general: GeneralInstance, registry: ContentRegistry): string[] {
  const { generalDefinitionId: id, removed, revealed, lord } = general;
  if (!registry.generals.get(id)?.soldier) return removed ? [`Seat ${seatId} has ${removed} removed under ${id}, which is no Soldier`] : [];
  return [
    ...(removed ? [] : [`The Soldier of ${seatId} replaced no General`]),
    ...(revealed ? [] : [`The Soldier of ${seatId} is face down`]),
    ...(lord ? [`The Soldier of ${seatId} is marked as the Lord`] : []),
  ];
}

export function checkInvariants(state: GameState, registry?: ContentRegistry): string[] {
  const violations: string[] = [];

  for (const seat of state.seats) {
    // At 0 HP or below a seat is dying until its rescue round ends: it may
    // only be living while that round is still asking, or (finished game only)
    // when the game's end cut the opened round short. A retreating seat (Hulao Gate) is out of play, not living:
    // it stays at its HP until it regroups.
    if (seat.retreat) continue;
    const rescuePending = state.pendingResponse?.reason?.kind === 'dying' && state.pendingResponse.reason.seatId === seat.id;
    if (!seat.eliminated && seat.combinedHp <= 0 && !rescuePending && !keptAlive(state, seat.id) && !(state.result && rescueCutShort(state, seat.id))) {
      violations.push(`Seat ${seat.id} is living at ${seat.combinedHp} HP with no rescue round pending`);
    }
  }

  violations.push(...checkLords(state));

  // No Kingdom holds more seats than half the table (Ambitionists hold none), unless it has had a Lord.
  const cap = Math.floor(state.seats.length / 2);
  for (const kingdom of ['Wei', 'Shu', 'Wu', 'Qun'] as const) {
    if (state.seats.some((s) => s.generals?.main.lord && s.kingdom === kingdom)) continue;
    const held = state.seats.filter((s) => s.allegiance === 'kingdom' && s.kingdom === kingdom).length;
    if (held > cap) violations.push(`${kingdom} holds ${held} seats, over the cap of ${cap}`);
  }

  // A judgment on show (the judgmentNotice rule): gone when the game is over, and while it waits for an
  // acknowledgement some living seat can give it.
  if (state.judgmentView) {
    if (state.result) {
      violations.push('A finished game still has a judgment view');
    } else if (awaitsAcknowledgement(state.judgmentView)) {
      const acting = getActiveSeatId(state);
      if (!acting || !getLegalActions(state, acting, registry).some((a) => a.kind === 'AcknowledgeJudgmentAction')) {
        violations.push('A settled judgment has no seat able to acknowledge it');
      }
    }
  }

  if (state.pendingResponse) {
    const seat = state.seats.find((s) => s.id === state.pendingResponse!.respondingSeatId);
    if (!seat) {
      violations.push(`pendingResponse references unknown seat ${state.pendingResponse.respondingSeatId}`);
    } else if (seat.eliminated) {
      violations.push(`pendingResponse references eliminated seat ${seat.id}`);
    }
  }

  if (state.pendingChoice) {
    const seat = state.seats.find((s) => s.id === state.pendingChoice!.seatId);
    if (!seat) violations.push(`pendingChoice references unknown seat ${state.pendingChoice.seatId}`);
    // An eliminated seat may be asked only by its own skill (an afterDeath skill asks its player: Kingdom Wars Sorrow).
    else if (seat.eliminated && !ownSkillChoice(state.pendingChoice)) violations.push(`pendingChoice references eliminated seat ${seat.id}`);
  }

  if (state.pendingSelection) {
    const seat = state.seats.find((s) => s.id === state.pendingSelection!.seatId);
    if (!seat) violations.push(`pendingSelection references unknown seat ${state.pendingSelection.seatId}`);
    else if (seat.eliminated) violations.push(`pendingSelection references eliminated seat ${seat.id}`);
  }
  if (state.pendingArrangement) {
    const seat = state.seats.find((s) => s.id === state.pendingArrangement!.seatId);
    if (!seat) violations.push(`pendingArrangement references unknown seat ${state.pendingArrangement.seatId}`);
    else if (seat.eliminated) violations.push(`pendingArrangement references eliminated seat ${seat.id}`);
  }

  violations.push(...checkCardPlacement(state, registry));

  if (state.phase !== 'GeneralSelection') {
    if (state.generalSelection !== null) {
      violations.push('generalSelection is still set after the GeneralSelection phase ended');
    }
    for (const seat of state.seats) {
      if (!seat.generals) violations.push(`Seat ${seat.id} has no generals after general selection`);
    }
  }

  const holderByGeneralId = new Map<string, string>();
  for (const seat of state.seats) {
    if (!seat.generals) continue;
    for (const slot of generalSlots(seat.generals)) {
      const general = seat.generals[slot]!;
      // A removed General still belongs to its seat. Soldiers are shared: any number of seats hold the same one.
      const printedId = printedGeneralId(general);
      const other = holderByGeneralId.get(printedId);
      if (other) violations.push(`General ${printedId} is held by both ${other} and ${seat.id}`);
      holderByGeneralId.set(printedId, seat.id);
      if (!registry) continue;
      for (const id of new Set([general.generalDefinitionId, printedId])) {
        const kingdom = registry.generals.get(id)?.kingdom;
        if (kingdom !== seat.kingdom) violations.push(`Seat ${seat.id} (${seat.kingdom}) holds ${id} of kingdom ${kingdom ?? 'unknown'}`);
      }
      violations.push(...checkSoldier(seat.id, general, registry));
    }
  }

  // An eliminated seat's cards are discarded (once the game is over, whatever
  // was still queued is dropped, so this holds only while it runs).
  if (!state.result) {
    for (const zone of state.zones) {
      const owner = state.seats.find((s) => s.id === zone.ownerSeatId);
      if (owner?.eliminated && zone.cards.length > 0) {
        violations.push(`Eliminated seat ${owner.id} still holds ${zone.cards.length} card(s) in ${zone.id}`);
      }
    }
  }

  // A retreating seat (Hulao Gate) holds no hand, equipment or judgment cards: Retreat discards them all at once.
  for (const zone of state.zones.filter((z) => z.kind === 'hand' || z.kind === 'equip' || z.kind === 'judgment')) {
    const owner = state.seats.find((s) => s.id === zone.ownerSeatId);
    if (owner?.retreat && zone.cards.length > 0) {
      violations.push(`Retreating seat ${owner.id} still holds ${zone.cards.length} card(s) in ${zone.id}`);
    }
  }

  // A seat never holds two of the same delayed Tool (Capture, Lightning, Starvation).
  for (const zone of state.zones.filter((z) => z.kind === 'judgment')) {
    const seen = new Set<string>();
    for (const card of zone.cards) {
      if (seen.has(card.definitionId)) violations.push(`Judgment zone ${zone.id} holds two ${card.definitionId} cards`);
      seen.add(card.definitionId);
    }
  }

  if (state.result) {
    const allIds = new Set(state.seats.map((s) => s.id));
    const seen = new Set<string>();
    for (const id of [...state.result.winningSeatIds, ...state.result.losingSeatIds]) {
      if (!allIds.has(id)) violations.push(`GameResult references unknown seat ${id}`);
      if (seen.has(id)) violations.push(`GameResult lists seat ${id} more than once`);
      seen.add(id);
    }
  }

  if (registry) violations.push(...checkCompulsoryWhileHidden(state, registry));
  return violations;
}

// A hidden General never fires a compulsory skill: in log order, every
// AbilityUsedEvent of a compulsory General skill comes while that General is
// revealed: after its reveal and before any hiding (or it was revealed before
// the log began, as in a built state).
export function checkCompulsoryWhileHidden(state: GameState, registry: ContentRegistry): string[] {
  const slotKey = (seatId: string, slot: 'main' | 'deputy') => `${seatId}/${slot}`;
  const revealedByEvent = new Set(state.log.flatMap((e) => (e.kind === 'GeneralRevealedEvent' ? [slotKey(e.seatId, e.slot)] : [])));
  const revealed = new Set(
    state.seats.flatMap((s) =>
      (['main', 'deputy'] as const).filter((slot) => s.generals?.[slot]?.revealed && !revealedByEvent.has(slotKey(s.id, slot))).map((slot) => slotKey(s.id, slot))
    )
  );
  const violations: string[] = [];
  for (const event of state.log) {
    if (event.kind === 'GeneralRevealedEvent') revealed.add(slotKey(event.seatId, event.slot));
    if (event.kind === 'GeneralHiddenEvent') revealed.delete(slotKey(event.seatId, event.slot));
    if (event.kind !== 'AbilityUsedEvent' || event.owner.kind !== 'general') continue;
    const { seatId, slot, skillId } = event.owner;
    // The log may run on to a removal: the skill was the General's who stood there before.
    const general = state.seats.find((s) => s.id === seatId)?.generals?.[slot];
    const generalId = general && printedGeneralId(general);
    const skill = generalId ? registry.generals.get(generalId)?.skills.find((s) => s.id === skillId) : undefined;
    if (skill?.compulsory && !revealed.has(slotKey(seatId, slot))) violations.push(`${seatId}'s hidden ${generalId} fired its compulsory ${skillId}`);
  }
  return violations;
}

// Between actions the engine must only ever rest where someone has to decide.
// `registry` reads skills that change the hand limit; the full content registry unless a run gives its own.
let fullRegistry: ContentRegistry | undefined;
export function checkRestingState(state: GameState, registry: ContentRegistry = (fullRegistry ??= buildContentRegistry())): string[] {
  const decisionPending = isDecisionPending(state);
  const queued = state.resolutionQueue?.length ?? 0;
  if (!state.result && !decisionPending && queued > 0) {
    return [`Game is resting with ${queued} item(s) still queued and no decision pending`];
  }
  // A lured seat (Lure Tiger) uses no card, so none is ever offered to it.
  const acting = state.result || !state.turn.away ? null : getActiveSeatId(state);
  if (acting && isAway(state, acting) && getLegalActions(state, acting, registry).some((a) => a.kind === 'PlayCardAction' || a.kind === 'RespondAction' || a.kind === 'UseConversionAction')) {
    return [`Seat ${acting} is away from the table and is offered a card to use`];
  }
  // A reveal block (Green Dragon Blade) ends with the Sha that set it.
  if (!state.result && !decisionPending && state.turn.revealBlocks) {
    return [`Game is resting with ${state.turn.revealBlocks.length} reveal block(s) left`];
  }
  // The Play Phase's end (Turn.playPhaseOver) is left as soon as its skills are resolved.
  if (!state.result && state.turn.playPhaseOver && (state.phase !== 'Play' || !decisionPending)) {
    return [`Game is resting in ${state.phase} with the Play Phase still marked over`];
  }
  if (state.result || decisionPending || state.phase === 'GeneralSelection' || phaseWaitsForPlayer(state, registry)) {
    return [];
  }
  return [
    `Game is resting in ${state.turn.ownerSeatId}'s ${state.phase} phase (turn ${state.turn.turnNumber}) with no decision to make`,
  ];
}
