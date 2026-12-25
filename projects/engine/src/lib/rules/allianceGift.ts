import { Action } from '../pipeline/actions';
import { GameState } from '../domain/types';
import { isInPlay } from '../domain/inPlay';
import { AllianceGiftPick, ContentRegistry } from '../registry/types';
import { decisionPending } from './activeSeat';

export type GiveAllianceCards = Extract<Action, { kind: 'GiveAllianceCardsAction' }>;

// The key a seat's gifts are counted under in Turn.phaseUses. Without the word 'alliance': a skill has that id, and views
// hide a face-down General's skill ids inside keys.
export function allianceGiftKey(seatId: string): string {
  return `${seatId}/marked-gift`;
}

// The gift of marked cards `seatId` may make now: in its own Play Phase with nothing pending, under the rule's limit, with a
// marked card in its hand and someone to give it to. Cards under a Treasure are used as hand cards but are not in the hand.
export function allianceGiftPick(state: GameState, seatId: string, registry: ContentRegistry): AllianceGiftPick | null {
  const rule = registry.allianceGift;
  if (!rule || state.result || state.phase !== 'Play' || state.turn.ownerSeatId !== seatId || decisionPending(state)) return null;
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat || !isInPlay(seat) || (state.turn.phaseUses?.[allianceGiftKey(seatId)] ?? 0) >= rule.usesPerPlayPhase) return null;
  const hand = state.zones.find((z) => z.id === seat.hand.zoneId)?.cards ?? [];
  const cardIds = hand.filter((c) => c.alliance).map((c) => c.instanceId);
  if (cardIds.length === 0) return null;
  const receivers = rule.receivers(state, seatId, registry);
  return receivers.length > 0 ? { cardIds, max: Math.min(rule.maxCards, cardIds.length), receivers } : null;
}

// What is wrong with a gift, or null. Reads the rule afresh and never the action's own `pick`: a remote player sends that.
export function validateAllianceGift(state: GameState, action: GiveAllianceCards, registry: ContentRegistry): string | null {
  const pick = allianceGiftPick(state, action.seatId, registry);
  if (!pick) return 'no gift is open to it';
  const ids: unknown = action.cardInstanceIds;
  if (!Array.isArray(ids)) return 'the cards are not a list';
  if (ids.length < 1 || ids.length > pick.max) return `it gives 1 to ${pick.max} cards`;
  if (new Set(ids).size !== ids.length) return 'a card is named twice';
  if (!ids.every((id) => pick.cardIds.includes(id))) return 'a card is not a marked card in its hand';
  return pick.receivers.some((r) => r.seatId === action.toSeatId) ? null : 'that seat can’t receive them';
}
