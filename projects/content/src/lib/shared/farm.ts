import type { CardInstance, CardsTurnedUpEvent, CardZone, Effect, GameState } from 'engine';
import { requireZoneOfKind } from 'engine';

// A seat's stash pile, if its table has one (Deng Ai's Farms and Yu Ji's Illusions lie there).
export function stashZoneOf(state: GameState, seatId: string): CardZone | undefined {
  const seat = state.seats.find((s) => s.id === seatId);
  return seat?.stash && state.zones.find((z) => z.id === seat.stash!.zoneId);
}

// Each card in the stash is one Farm.
export const farmCount = (state: GameState, seatId: string): number => stashZoneOf(state, seatId)?.cards.length ?? 0;

// Moves `cardInstanceId` into the seat's stash (only if it still lies in `onlyFrom`).
export function stashMove(state: GameState, seatId: string, cardInstanceId: string, onlyFrom?: string): Effect {
  const zone = stashZoneOf(state, seatId);
  if (!zone) throw new Error(`Seat ${seatId} has no stash`);
  return { kind: 'MoveCardEffect', cardInstanceId, toZoneId: zone.id, ...(onlyFrom ? { onlyFrom } : {}) };
}

// The card a RevealToProcessingEffect has just turned up, while it is still there.
export function turnedUpCard(state: GameState): CardInstance | undefined {
  const waiting = requireZoneOfKind(state.zones, 'processing').cards;
  const turnedUp = [...state.log].reverse().find((e): e is CardsTurnedUpEvent => e.kind === 'CardsTurnedUpEvent');
  return turnedUp?.cards.find((c) => waiting.some((p) => p.instanceId === c.instanceId));
}
