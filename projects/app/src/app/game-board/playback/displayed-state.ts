import { CardInstance, EngineEvent, GameState, GeneralInstance, Seat, SeatGenerals, generalSlots, isFaceUpZone } from 'engine';

type FoldDefinition<E extends EngineEvent> = (state: GameState, event: E, target: GameState) => GameState;

// Applies one logged event's recorded facts to the board's displayed state. No rules: a fold changes only what
// its event says changed. `target` is the latest visible state, the source of card faces and General identities.
export const FOLDS: { [K in EngineEvent['kind']]?: FoldDefinition<Extract<EngineEvent, { kind: K }>> } = {
  DamageDealtEvent: (state, e) => changeHp(state, e.damage.target.seatId, -e.damage.amount),
  HpLostEvent: (state, e) => changeHp(state, e.seatId, -e.amount),
  HealEvent: (state, e) => changeHp(state, e.target.seatId, e.amount),
  MaxHpReducedEvent: (state, e) =>
    updateSeat(state, e.seatId, (s) => ({ ...s, maxCombinedHp: e.maxHp, combinedHp: Math.min(s.combinedHp, e.maxHp) })),
  MaxHpGrantedEvent: (state, e) =>
    updateSeat(state, e.seatId, (s) => ({ ...s, maxCombinedHp: e.maxHp, combinedHp: s.combinedHp + e.amount })),
  // The role shows on the board when its beat plays: copied from the latest state, where it is public by now.
  RoleRevealedEvent: (state, e, target) => {
    const revealed = target.seats.find((s) => s.id === e.seatId);
    return revealed?.role === undefined ? state : updateSeat(state, e.seatId, (s) => ({ ...s, role: revealed.role, roleRevealed: true as const }));
  },
  CardMovedEvent: (state, e, target) => moveCard(state, e.cardInstanceId, e.fromZoneId, e.toZoneId, faceIn(e.toZoneId, e.cardInstanceId, state, target, e.card)),
  CardsDrawnEvent: (state, e, target) => {
    const handZoneId = state.seats.find((s) => s.id === e.seatId)?.hand.zoneId;
    if (!handZoneId) return state;
    return e.cardInstanceIds.reduce((s, id) => moveCard(s, id, 'drawPile', handZoneId, faceIn(handZoneId, id, s, target)), state);
  },
  SeatEliminatedEvent: (state, e) => updateSeat(state, e.seatId, (s) => ({ ...s, eliminated: true })),
  // Retreat and Regroup change a seat's status and HP with no event of their own for each part (the chain and face-down
  // clear silently, HP resets): the seat's status is copied from the latest state when the event plays.
  SeatRetreatedEvent: (state, e, target) => copySeatStatus(state, e.seatId, target),
  SeatRegroupedEvent: (state, e, target) => copySeatStatus(state, e.seatId, target),
  // A new form (Hulao Gate's flip): HP and max HP as the event says, chain and face-down cleared, and the seat's marks and
  // gained skills, which change silently with it, copied from the latest state, so the form shows at this beat.
  SeatTransformedEvent: (state, e, target) => {
    const latest = target.seats.find((s) => s.id === e.seatId);
    return updateSeat(state, e.seatId, (s) => {
      const { chained: _chained, faceDown: _faceDown, marks: _marks, gainedSkills: _gained, ...rest } = s;
      return { ...rest, combinedHp: e.hp, maxCombinedHp: e.maxHp, ...(latest?.marks ? { marks: latest.marks } : {}), ...(latest?.gainedSkills ? { gainedSkills: latest.gainedSkills } : {}) };
    });
  },
  // A Lord's reveal also shows his Kingdom, which he is never outside of, and adds what replacing the General gave in HP.
  GeneralRevealedEvent: (state, e, target) => {
    const shown = copyGenerals(state, e.seatId, target, e.slot);
    if (!e.lord) return shown;
    const { hpChange = 0 } = e;
    return updateSeat(shown, e.seatId, (s) => ({
      ...s, kingdom: kingdomIn(target, s), allegiance: s.allegiance ?? 'kingdom', maxCombinedHp: s.maxCombinedHp + hpChange, combinedHp: s.combinedHp + hpChange,
    }));
  },
  GeneralHiddenEvent: (state, e, target) => copyGenerals(state, e.seatId, target),
  // The Soldier takes the removed General's place at this beat, and only there.
  GeneralRemovedEvent: (state, e, target) => {
    const soldier = target.seats.find((s) => s.id === e.seatId)?.generals?.[e.slot];
    return soldier === undefined ? state : updateSeat(state, e.seatId, (s) => (s.generals ? { ...s, generals: { ...s.generals, [e.slot]: soldier } } : s));
  },
  // The Kingdom comes with it, as a seat first shown moments before still reads hidden here.
  AllegianceChangedEvent: (state, e, target) => updateSeat(state, e.seatId, (s) => ({ ...s, kingdom: kingdomIn(target, s), allegiance: e.allegiance })),
  SkillLostEvent: (state, { seatId, slot, skillId }) =>
    updateSeat(state, seatId, ({ gainedSkills, ...s }) => {
      const kept = gainedSkills?.filter((g) => g.slot !== slot || g.skillId !== skillId);
      return { ...s, ...(kept?.length ? { gainedSkills: kept } : {}), lostSkills: [...(s.lostSkills ?? []), { slot, skillId }] };
    }),
  // Lured away (Lure Tiger) until the turn ends: a new turn has no one away.
  SeatAwayEvent: (state, e) => ({ ...state, turn: { ...state.turn, away: [...(state.turn.away ?? []), e.seatId] } }),
  TurnAdvancedEvent: (state, e) => {
    const { away: _away, ...turn } = state.turn;
    return { ...state, turn: { ...turn, ownerSeatId: e.seatId } };
  },
  PhaseChangedEvent: (state, e) => ({ ...state, phase: e.phase }),
};

export function foldEvent(state: GameState, event: EngineEvent, target: GameState): GameState {
  // The table is keyed by kind, so the entry always matches this event.
  const fold = FOLDS[event.kind] as FoldDefinition<EngineEvent> | undefined;
  return fold ? fold(state, event, target) : state;
}

function updateSeat(state: GameState, seatId: string, change: (seat: Seat) => Seat): GameState {
  if (!state.seats.some((s) => s.id === seatId)) return state;
  return { ...state, seats: state.seats.map((s) => (s.id === seatId ? change(s) : s)) };
}

const changeHp = (state: GameState, seatId: string, delta: number): GameState =>
  updateSeat(state, seatId, (s) => ({ ...s, combinedHp: s.combinedHp + delta }));

// The seat's Kingdom in the latest state.
const kingdomIn = (target: GameState, seat: Seat): Seat['kingdom'] => target.seats.find((s) => s.id === seat.id)?.kingdom ?? seat.kingdom;

// The seat's Generals as the latest state has them. A General removed there but not yet on the board stays until his own
// GeneralRemovedEvent plays: `revealedSlot` turns him face up.
const copyGenerals = (state: GameState, seatId: string, target: GameState, revealedSlot?: 'main' | 'deputy'): GameState => {
  const latest = target.seats.find((s) => s.id === seatId)?.generals;
  if (!latest) return state;
  return updateSeat(state, seatId, (s) => {
    const generals: SeatGenerals = { ...latest };
    for (const slot of generalSlots(latest)) {
      const removed = latest[slot]?.removed;
      const shown: GeneralInstance | undefined = s.generals?.[slot];
      if (!removed || !shown || shown.removed) continue;
      generals[slot] = slot === revealedSlot ? { ...shown, generalDefinitionId: removed, revealed: true } : shown;
    }
    return { ...s, generals };
  });
};

const copySeatStatus = (state: GameState, seatId: string, target: GameState): GameState => {
  const latest = target.seats.find((s) => s.id === seatId);
  if (!latest) return state;
  return updateSeat(state, seatId, (s) => {
    const { retreat: _old, chained: _chained, faceDown: _faceDown, ...rest } = s;
    return { ...rest, combinedHp: latest.combinedHp, maxCombinedHp: latest.maxCombinedHp, ...(latest.retreat ? { retreat: latest.retreat } : {}), ...(latest.chained ? { chained: latest.chained } : {}), ...(latest.faceDown ? { faceDown: latest.faceDown } : {}) };
  });
};

const masked = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'hidden', suit: 'spade', rank: 0 });
const isShown = (card: CardInstance | undefined): card is CardInstance => !!card && card.definitionId !== 'hidden';

// The face a card shows on landing in `zoneId`, masked like a redacted hidden card unless the viewer may see it there:
// in a face-up zone, the face the target shows (wherever the card is by then) or the event carries; in a hidden zone
// (a hand, the Draw Pile, a secret pile), only where the target shows it face up, the event carries it (a secret
// pile's owner), or in the viewer's own hand. A card public now must not show in a hand or pile the viewer could
// not see into when it was there.
function faceIn(zoneId: string, instanceId: string, state: GameState, target: GameState, fromEvent?: CardInstance): CardInstance {
  const zone = state.zones.find((z) => z.id === zoneId) ?? target.zones.find((z) => z.id === zoneId);
  const shown = target.zones.flatMap((z) => z.cards).find((c) => c.instanceId === instanceId);
  if (zone && isFaceUpZone(zone)) return (isShown(shown) ? shown : undefined) ?? (isShown(fromEvent) ? fromEvent : undefined) ?? masked(instanceId);
  const there = target.zones.find((z) => z.id === zoneId);
  const inPlace = there?.cards.find((c) => c.instanceId === instanceId);
  if (isShown(inPlace)) return inPlace;
  // An event names a card entering a hidden zone only to the owner of a secret pile, or to all when it was shown on its way.
  if (isShown(fromEvent)) return fromEvent;
  // A hand the target shows face-up cards in is the viewer's own: a card that passed through it was seen there.
  const ownHand = there?.kind === 'hand' && there.cards.some(isShown);
  return ownHand && isShown(shown) ? shown : masked(instanceId);
}

function moveCard(state: GameState, instanceId: string, fromZoneId: string, toZoneId: string, face: CardInstance): GameState {
  if (fromZoneId === toZoneId || !state.zones.some((z) => z.id === fromZoneId) || !state.zones.some((z) => z.id === toZoneId)) return state;
  return {
    ...state,
    zones: state.zones.map((z) => {
      if (z.id === fromZoneId) return { ...z, cards: z.cards.filter((c) => c.instanceId !== instanceId) };
      if (z.id === toZoneId) return { ...z, cards: [...z.cards.filter((c) => c.instanceId !== instanceId), face] };
      return z;
    }),
  };
}
