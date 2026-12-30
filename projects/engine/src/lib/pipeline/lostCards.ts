import type { CardZone, GameEvent, GameState } from '../domain/types';
import type { ContentRegistry } from '../registry/types';
import { findZoneByKind, moveCard, recordCountsAs, requireZoneOfKind } from '../cards/zones';
import { skillsInPlay } from '../skills/generalSkills';
import type { Effect } from './effects';
import type { CardMovedEvent, EngineEvent } from './events';

interface Step {
  state: GameState;
  events: GameEvent[];
}

const isOwnZone = (zone: CardZone | undefined): zone is CardZone & { ownerSeatId: string } => (zone?.kind === 'hand' || zone?.kind === 'equip') && !!zone.ownerSeatId;

// A step (`before` to `applied`) with every card its keeper lost in it (SkillDefinition.lostCard) at the bottom of the
// draw pile, and the event of its move, in `applied` and in the log, saying so. Read off the moves the step logged, so
// it holds for every effect, those that move several cards or a card on the way included. Who keeps what is read after
// the step: a seat it took out of play keeps nothing. `applied` itself when no card was kept.
export function withLostCards(before: GameState, applied: Step, registry: ContentRegistry): Step {
  let { state } = applied;
  let changed: Map<GameEvent, CardMovedEvent> | undefined;
  for (const event of applied.events as EngineEvent[]) {
    if (event.kind !== 'CardMovedEvent') continue;
    const from = before.zones.find((z) => z.id === event.fromZoneId);
    if (!isOwnZone(from)) continue;
    const to = state.zones.find((z) => z.id === event.toZoneId);
    if (!to || (isOwnZone(to) && to.ownerSeatId === from.ownerSeatId)) continue;
    const kept = skillsInPlay(state, from.ownerSeatId, registry).flatMap(({ skill, needsReveal }) => (skill.lostCard && !needsReveal ? [skill.lostCard.definitionId] : []));
    const card = kept.length > 0 ? to.cards.find((c) => c.instanceId === event.cardInstanceId) : undefined;
    if (!card || !kept.includes(card.definitionId)) continue;
    const drawPileId = requireZoneOfKind(state.zones, 'drawPile').id;
    state = { ...state, zones: recordCountsAs(moveCard(state.zones, card.instanceId, drawPileId), to.id, drawPileId, card) };
    (changed ??= new Map()).set(event, { ...event, toZoneId: drawPileId, card, insteadOf: event.toZoneId });
  }
  if (!changed) return applied;
  const said = (events: readonly GameEvent[]): GameEvent[] => events.map((e) => changed.get(e) ?? e);
  return { state: { ...state, log: said(state.log) as GameState['log'] }, events: said(applied.events) };
}

// Whether `effect` still names a card where it was heading before its keeper's skill put it at the bottom of the draw
// pile. An effect that takes it out of the draw pile on purpose says so (`onlyFrom`).
export function namesLostCard(state: GameState, effect: Effect): boolean {
  if (effect.kind !== 'MoveCardEffect' || effect.onlyFrom) return false;
  if (!findZoneByKind(state.zones, 'drawPile')?.cards.some((c) => c.instanceId === effect.cardInstanceId)) return false;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const event = state.log[i];
    if (event.kind === 'CardMovedEvent' && event.cardInstanceId === effect.cardInstanceId) return event.insteadOf !== undefined;
  }
  return false;
}
