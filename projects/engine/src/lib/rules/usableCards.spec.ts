import { CardInstance, GameState, PendingResponse } from '../domain/types';
import { playableCards, usableHandCards } from './usableCards';

const card = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'sha', suit: 'spade', rank: 7 });

// Only what the helper reads: one seat and its zones.
function state(underTreasure?: { zoneId: string }): GameState {
  return {
    turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] },
    seats: [{ id: 'a', hand: { zoneId: 'a:hand' }, ...(underTreasure ? { underTreasure } : {}) }],
    zones: [
      { id: 'a:treasure', kind: 'pile', ownerSeatId: 'a', secret: true, cards: [card('u1'), card('u2')] },
      { id: 'a:hand', kind: 'hand', ownerSeatId: 'a', cards: [card('h1'), card('h2')] },
    ],
  } as unknown as GameState;
}

const idsOf = (cards: CardInstance[]) => cards.map((c) => c.instanceId);

describe('usableHandCards', () => {
  it('lists the hand in order, then the pile under a Treasure', () => {
    expect(idsOf(usableHandCards(state({ zoneId: 'a:treasure' }), 'a'))).toEqual(['h1', 'h2', 'u1', 'u2']);
  });

  it('is the hand alone for a seat with no pile', () => {
    expect(idsOf(usableHandCards(state(), 'a'))).toEqual(['h1', 'h2']);
  });

  it('is empty for an unknown seat', () => {
    expect(usableHandCards(state(), 'nobody')).toEqual([]);
  });
});

// Seat a may use the card b1 of seat b's hand (Trap), and wears a Treasure with cards under it.
describe('playableCards', () => {
  const borrowing = (away = false): GameState => {
    const base = state({ zoneId: 'a:treasure' });
    return {
      ...base,
      turn: { ...base.turn, borrowed: [{ seatId: 'a', ownerSeatId: 'b', cardInstanceId: 'b1' }], ...(away ? { away: ['a'] } : {}) },
      seats: [...base.seats, { id: 'b', hand: { zoneId: 'b:hand' } }],
      zones: [...base.zones, { id: 'b:hand', kind: 'hand', ownerSeatId: 'b', cards: [card('b1'), card('b2')] }],
    } as unknown as GameState;
  };
  const window = (kind: string) => ({ context: { effect: { kind } } }) as unknown as PendingResponse;

  it('lists the hand, the cards under the Treasure, then the borrowed ones', () => {
    expect(idsOf(playableCards(borrowing(), 'a'))).toEqual(['h1', 'h2', 'u1', 'u2', 'b1']);
  });

  it('answers with a borrowed card only where a card is used', () => {
    expect(idsOf(playableCards(borrowing(), 'a', window('DyingEffect')))).toEqual(['h1', 'h2', 'u1', 'u2', 'b1']);
    expect(idsOf(playableCards(borrowing(), 'a', window('CardStepEffect')))).toEqual(['h1', 'h2', 'u1', 'u2']);
  });

  it('keeps a borrowed card out of what a conversion may use', () => {
    expect(idsOf(usableHandCards(borrowing(), 'a'))).toEqual(['h1', 'h2', 'u1', 'u2']);
  });

  it('is empty for a seat away from the table', () => {
    expect(playableCards(borrowing(true), 'a')).toEqual([]);
  });
});
