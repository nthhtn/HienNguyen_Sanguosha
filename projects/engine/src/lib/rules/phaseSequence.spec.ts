import { advancePhaseOrTurn, discardOwed, EXTRA_PLAY_FLAG, IN_EXTRA_PLAY_FLAG, phaseWaitsForPlayer, PHASE_ORDER, skipFlagOf } from './phaseSequence';
import type { ContentRegistry } from '../registry/types';

const registry = { cards: new Map(), generals: new Map() } as unknown as ContentRegistry;
import { GameState, Seat } from '../domain/types';
import { createRng } from '../rng/rng';

function seat(id: string, index: number, eliminated = false): Seat {
  return {
    id, index, kingdom: 'Wei',
    generals: { main: { generalDefinitionId: 'g1', revealed: false }, deputy: { generalDefinitionId: 'g2', revealed: false } },
    combinedHp: 5, maxCombinedHp: 5,
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, eliminated,
  };
}

function state(phase: GameState['phase'], turn: GameState['turn'], seats: Seat[]): GameState {
  return {
    seats, players: [], turn, phase, zones: [], pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}

describe('advancePhaseOrTurn', () => {
  it('names a phase’s skip flag after the phase', () => {
    expect(skipFlagOf('Play')).toBe('skipPlay');
    expect(skipFlagOf('Draw')).toBe('skipDraw');
  });

  it('passes over every phase flagged to skip this turn, and says which', () => {
    const turn = { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [], flags: { skipDraw: true, skipPlay: true } };
    const result = advancePhaseOrTurn(state('Judgment', turn, [seat('seat-a', 0), seat('seat-b', 1)]));
    expect(result.phase).toBe('Discard');
    expect(result.skipped).toEqual(['Draw', 'Play']);
    expect(result.turn).toBe(turn);
  });

  it('skips nothing without flags', () => {
    const turn = { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] };
    expect(advancePhaseOrTurn(state('Draw', turn, [seat('seat-a', 0)])).skipped).toEqual([]);
  });

  it('starts the next turn without the last turn’s flags', () => {
    const turn = { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [], flags: { skipPlay: true } };
    const result = advancePhaseOrTurn(state('End', turn, [seat('seat-a', 0), seat('seat-b', 1)]));
    expect(result.phase).toBe('Start');
    expect(result.turn.flags).toBeUndefined();
    expect(result.skipped).toEqual([]);
  });

  it('has six phases, starting at Start', () => {
    expect(PHASE_ORDER).toEqual(['Start', 'Judgment', 'Draw', 'Play', 'Discard', 'End']);
  });

  it('cycles through phases in order without advancing the turn', () => {
    const turn = { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] };
    const seats = [seat('seat-a', 0), seat('seat-b', 1)];
    let current = state('Start', turn, seats);
    for (let i = 1; i < PHASE_ORDER.length; i++) {
      const next = advancePhaseOrTurn(current);
      expect(next.phase).toBe(PHASE_ORDER[i]);
      expect(next.turn.turnNumber).toBe(1);
      current = { ...current, phase: next.phase, turn: next.turn };
    }
  });

  it('wraps to Start and advances to the next living seat clockwise after End', () => {
    const turn = { turnNumber: 3, ownerSeatId: 'seat-a', extraTurnStack: [] };
    const seats = [seat('seat-a', 0), seat('seat-b', 1, true), seat('seat-c', 2)];
    const result = advancePhaseOrTurn(state('End', turn, seats));
    expect(result.phase).toBe('Start');
    expect(result.turn).toEqual({ turnNumber: 4, ownerSeatId: 'seat-c', extraTurnStack: [] });
  });

  it('gives priority to a queued extra turn over clockwise order', () => {
    const turn = { turnNumber: 3, ownerSeatId: 'seat-a', extraTurnStack: ['seat-c'] };
    const seats = [seat('seat-a', 0), seat('seat-b', 1), seat('seat-c', 2)];
    const result = advancePhaseOrTurn(state('End', turn, seats));
    expect(result.turn).toEqual({ turnNumber: 4, ownerSeatId: 'seat-c', extraTurnStack: [] });
  });

  it('continues clockwise from the current owner even when the current owner is itself eliminated', () => {
    // seat-b just died on its own turn: the next turn must be seat-c (the next
    // living seat clockwise from seat-b), not seat-a (the first living seat).
    const turn = { turnNumber: 3, ownerSeatId: 'seat-b', extraTurnStack: [] };
    const seats = [seat('seat-a', 0), seat('seat-b', 1, true), seat('seat-c', 2)];
    const result = advancePhaseOrTurn(state('End', turn, seats));
    expect(result.turn).toEqual({ turnNumber: 4, ownerSeatId: 'seat-c', extraTurnStack: [] });
  });

  it('wraps back to the sole surviving seat when it is the current owner', () => {
    const turn = { turnNumber: 3, ownerSeatId: 'seat-a', extraTurnStack: [] };
    const seats = [seat('seat-a', 0), seat('seat-b', 1, true), seat('seat-c', 2, true)];
    const result = advancePhaseOrTurn(state('End', turn, seats));
    expect(result.turn).toEqual({ turnNumber: 4, ownerSeatId: 'seat-a', extraTurnStack: [] });
  });

  it('throws rather than falling back to an arbitrary seat when every seat is eliminated', () => {
    const turn = { turnNumber: 3, ownerSeatId: 'seat-a', extraTurnStack: [] };
    const seats = [seat('seat-a', 0, true), seat('seat-b', 1, true)];
    expect(() => advancePhaseOrTurn(state('End', turn, seats))).toThrow(/every seat is eliminated/);
  });

  it('throws for an unknown current turn owner', () => {
    const turn = { turnNumber: 3, ownerSeatId: 'ghost-seat', extraTurnStack: [] };
    const seats = [seat('seat-a', 0), seat('seat-b', 1)];
    expect(() => advancePhaseOrTurn(state('End', turn, seats))).toThrow(/unknown current turn owner ghost-seat/);
  });

  it('throws for an unrecognized phase rather than silently restarting at Judgment', () => {
    const turn = { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] };
    const seats = [seat('seat-a', 0), seat('seat-b', 1)];
    const bogus = { ...state('Play', turn, seats), phase: 'NotAPhase' as unknown as GameState['phase'] };
    expect(() => advancePhaseOrTurn(bogus)).toThrow(/Unrecognized phase: NotAPhase/);
  });
});

function discardTable(handSize: number): GameState {
  const hand = Array.from({ length: handSize }, (_, i) => ({ instanceId: `c${i}`, definitionId: 'x', suit: 'spade' as const, rank: 1 }));
  return {
    seats: [{ id: 'a', index: 0, kingdom: 'Wei', eliminated: false, generals: null, combinedHp: 3, maxCombinedHp: 4, hand: { zoneId: 'a:hand' }, equipped: { zoneId: 'a:equip' }, judgment: { zoneId: 'a:judgment' } }],
    players: [], turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] }, phase: 'Discard',
    zones: [{ id: 'a:hand', kind: 'hand', ownerSeatId: 'a', cards: hand }],
    pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  };
}

describe('phaseWaitsForPlayer in Start', () => {
  it('waits only while the Start window is open', () => {
    const start: GameState = { ...discardTable(0), phase: 'Start' };
    expect(phaseWaitsForPlayer(start, registry)).toBe(false);
    expect(phaseWaitsForPlayer({ ...start, turn: { ...start.turn, startWindow: true } }, registry)).toBe(true);
  });
});

describe('discardOwed', () => {
  it('is what the turn owner is over its hand limit, or none once its Discard Phase is flagged to skip', () => {
    const base = discardTable(5); // the owner 'a' holds 5 cards at 3 HP: 2 over
    expect(discardOwed(base, 'a', registry)).toBe(2);
    expect(phaseWaitsForPlayer(base, registry)).toBe(true);
    const skipping = { ...base, turn: { ...base.turn, flags: { [skipFlagOf('Discard')]: true } } };
    expect(discardOwed(skipping, 'a', registry)).toBe(0);
    expect(phaseWaitsForPlayer(skipping, registry)).toBe(false);
  });
});

describe('an extra Play Phase after Start (Vanguard)', () => {
  const seats = [seat('seat-a', 0), seat('seat-b', 1)];
  const turn = (flags?: Record<string, boolean>) => ({ turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [], ...(flags ? { flags } : {}) });

  it('with the marker set, Start is followed by a Play Phase, then Judgment, Draw, Play, Discard', () => {
    const first = advancePhaseOrTurn(state('Start', turn({ [EXTRA_PLAY_FLAG]: true }), seats));
    expect(first.phase).toBe('Play');
    expect(first.skipped).toEqual([]);
    expect(first.turn.flags).toMatchObject({ [EXTRA_PLAY_FLAG]: false, [IN_EXTRA_PLAY_FLAG]: true });
    const second = advancePhaseOrTurn(state('Play', first.turn, seats));
    expect(second.phase).toBe('Judgment');
    expect(second.turn.flags?.[IN_EXTRA_PLAY_FLAG]).toBe(false);
    const third = advancePhaseOrTurn(state('Judgment', second.turn, seats));
    expect(third.phase).toBe('Draw');
    expect(advancePhaseOrTurn(state('Draw', third.turn, seats)).phase).toBe('Play');
    expect(advancePhaseOrTurn(state('Play', second.turn, seats)).phase).toBe('Discard');
  });

  it('a turn without the marker runs as before', () => {
    expect(advancePhaseOrTurn(state('Start', turn(), seats)).phase).toBe('Judgment');
    expect(advancePhaseOrTurn(state('Play', turn(), seats)).phase).toBe('Discard');
  });
});
