import type { CardInstance, GameState, PendingResponse } from '../domain/types';

// The cards of other hands `seatId` may use as its own now (Turn.borrowed): those still held where they were shown.
export function borrowedCards(state: GameState, seatId: string): CardInstance[] {
  return (state.turn.borrowed ?? [])
    .filter((b) => b.seatId === seatId)
    .flatMap((b) => {
      const zoneId = state.seats.find((s) => s.id === b.ownerSeatId)?.hand.zoneId;
      return state.zones.find((z) => z.id === zoneId)?.cards.filter((c) => c.instanceId === b.cardInstanceId) ?? [];
    });
}

// A borrowed card may answer only a window that *uses* a card: the Shan against a Sha, Coerce's Sha, a rescue.
export function usesACard(pending: PendingResponse): boolean {
  // A Sha's Shan window names its card only as the reason; Coerce's and the rescue name it otherwise.
  const shaHit = pending.reason?.kind === 'card-effect' && pending.reason.card.as === 'sha';
  return pending.context.effect.kind === 'DyingEffect' || shaHit || pending.sourceCard?.definitionId === 'coerce';
}
