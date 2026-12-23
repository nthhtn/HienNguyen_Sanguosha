import { applyEffect } from './effects';
import { GameState } from '../domain/types';

function table(): GameState {
  return {
    seats: [{
      id: 'a', index: 0, kingdom: 'Wei' as const, eliminated: false, combinedHp: 1, maxCombinedHp: 8, chained: true as const, faceDown: true as const,
      generals: { main: { generalDefinitionId: 'g', revealed: true }, deputy: null },
      hand: { zoneId: 'a:hand' }, equipped: { zoneId: 'a:equip' }, judgment: { zoneId: 'a:judgment' },
    }],
    players: [], turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] }, phase: 'Play',
    zones: [], pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  } as unknown as GameState;
}

describe('ResetHpEffect', () => {
  it('sets max HP and HP silently and clears chain and face-down', () => {
    const { state, events } = applyEffect(table(), { kind: 'ResetHpEffect', seatId: 'a', maxHp: 4, hp: 4 });
    const seat = state.seats[0];
    expect([seat.maxCombinedHp, seat.combinedHp]).toEqual([4, 4]);
    expect(seat.chained).toBeUndefined();
    expect(seat.faceDown).toBeUndefined();
    expect(events).toEqual([]);
    expect(state.log).toEqual([]);
  });
});

describe('TransformSeatEffect', () => {
  it('resets max HP and HP as ResetHpEffect does and logs only one public SeatTransformedEvent', () => {
    const { state, events } = applyEffect(table(), { kind: 'TransformSeatEffect', seatId: 'a', maxHp: 4, hp: 4 });
    const seat = state.seats[0];
    expect([seat.maxCombinedHp, seat.combinedHp]).toEqual([4, 4]);
    expect(seat.chained).toBeUndefined();
    expect(seat.faceDown).toBeUndefined();
    expect(events).toEqual([{ kind: 'SeatTransformedEvent', seatId: 'a', maxHp: 4, hp: 4 }]);
    expect(state.log).toEqual(events);
  });
});
