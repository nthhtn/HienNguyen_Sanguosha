import { CardInstance, GameState } from '../domain/types';
import { usableHandCards } from './usableCards';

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
