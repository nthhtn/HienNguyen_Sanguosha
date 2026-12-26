import { applyEffect } from '../pipeline/effects';
import { usableHandCards } from '../rules/usableCards';
import { isAway } from './away';
import type { CardInstance, GameState } from './types';

const card = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'sha', suit: 'spade', rank: 7 });
const state = (away?: string[]): GameState =>
  ({
    seats: ['a', 'b', 'c'].map((id, index) => ({ id, index, eliminated: id === 'c', hand: { zoneId: `${id}:hand` } })),
    zones: [{ id: 'a:hand', kind: 'hand', ownerSeatId: 'a', cards: [] }, { id: 'b:hand', kind: 'hand', ownerSeatId: 'b', cards: [card('h1')] }],
    turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [], ...(away ? { away } : {}) },
    log: [],
  }) as unknown as GameState;

describe('a seat away from the table', () => {
  it('is named by SetAwayEffect, once, and logged', () => {
    expect(isAway(state(), 'b')).toBe(false);
    const { state: next, events } = applyEffect(state(), { kind: 'SetAwayEffect', seatId: 'b' });
    expect(next.turn.away).toEqual(['b']);
    expect(isAway(next, 'b')).toBe(true);
    expect(isAway(next, 'a')).toBe(false);
    expect(events).toEqual([{ kind: 'SeatAwayEvent', seatId: 'b' }]);
    expect(next.log).toEqual(events);
    expect(applyEffect(next, { kind: 'SetAwayEffect', seatId: 'b' })).toEqual({ state: next, events: [] });
  });

  it('is never a seat out of play', () => {
    const s = state();
    expect(applyEffect(s, { kind: 'SetAwayEffect', seatId: 'c' })).toEqual({ state: s, events: [] });
  });

  it('can use none of its cards, which stay in its hand', () => {
    const s = state(['b']);
    expect(usableHandCards(s, 'b')).toEqual([]);
    expect(s.zones[1].cards).toHaveLength(1);
  });
});
