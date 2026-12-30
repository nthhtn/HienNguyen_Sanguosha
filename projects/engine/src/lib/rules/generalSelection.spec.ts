import { getLegalActions } from './legality';
import { resolve, EngineContext } from '../pipeline/resolve';
import { redactStateForSeat } from '../domain/redact';
import { ContentRegistry, GameModeDefinition, GeneralDefinition } from '../registry/types';
import { GameResult, GameState, Kingdom, Seat } from '../domain/types';
import { Action } from '../pipeline/actions';
import { createRng } from '../rng/rng';
import { getActingSeatIds, getActiveSeatId } from './activeSeat';

function general(id: string, kingdom: Kingdom, maxHp: number): [string, GeneralDefinition] {
  return [id, { id, kingdom, maxHp, skills: [] }];
}

const registry: ContentRegistry = {
  cards: new Map(),
  generals: new Map([
    general('w1', 'Wei', 4), general('w2', 'Wei', 3), general('s1', 'Shu', 4), general('s2', 'Shu', 4),
    general('q1', 'Qun', 5), general('w3', 'Wei', 4), general('u1', 'Wu', 3), general('u2', 'Wu', 4),
    general('s3', 'Shu', 3), general('q2', 'Qun', 4),
  ]),
};

function unchosenSeat(id: string, index: number): Seat {
  return {
    id, index, kingdom: 'hidden', generals: null, combinedHp: 0, maxCombinedHp: 0,
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, eliminated: false,
  };
}

function selectingState(): GameState {
  return {
    seats: [unchosenSeat('seat-a', 0), unchosenSeat('seat-b', 1)],
    players: [],
    turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] },
    phase: 'GeneralSelection',
    zones: [],
    pendingResponse: null,
    log: [],
    rng: createRng(1),
    result: null,
    generalSelection: {
      candidates: { 'seat-a': ['w1', 's1', 'w2', 's2', 'q1'], 'seat-b': ['w3', 'u1', 'u2', 's3', 'q2'] },
    },
  };
}

function mode(checkWinCondition: (s: GameState) => GameResult | null = () => null): GameModeDefinition {
  return { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition, triggers: [] };
}

const ctx: EngineContext = { registry, mode: mode() };
const choose = (seatId: string, mainId: string, deputyId: string): Action => ({ kind: 'ChooseGeneralsAction', seatId, mainId, deputyId });

describe('getLegalActions during GeneralSelection', () => {
  it('offers every ordered same-kingdom pair of the active seat, main-major in candidate order', () => {
    expect(getLegalActions(selectingState(), 'seat-a', registry)).toEqual([
      choose('seat-a', 'w1', 'w2'),
      choose('seat-a', 's1', 's2'),
      choose('seat-a', 'w2', 'w1'),
      choose('seat-a', 's2', 's1'),
    ]);
  });

  it('offers every seat that still has candidates its own pairs, not only the first', () => {
    expect(getLegalActions(selectingState(), 'seat-b', registry)).toEqual([
      choose('seat-b', 'u1', 'u2'),
      choose('seat-b', 'u2', 'u1'),
    ]);
  });

  it('offers nothing to a seat that has chosen', () => {
    const afterB = resolve(selectingState(), choose('seat-b', 'u1', 'u2'), ctx).state;
    expect(getLegalActions(afterB, 'seat-b', registry)).toEqual([]);
    expect(getLegalActions(afterB, 'seat-a', registry).length).toBeGreaterThan(0);
  });

  it('requires the registry during GeneralSelection', () => {
    expect(() => getLegalActions(selectingState(), 'seat-a')).toThrow(/registry/);
  });
});

describe('resolving ChooseGeneralsAction', () => {
  it('seats the chosen pair unrevealed, derives kingdom and HP, and removes the candidates', () => {
    const { state } = resolve(selectingState(), choose('seat-a', 'w2', 'w1'), ctx);
    const seatA = state.seats[0];
    expect(seatA.generals).toEqual({
      main: { generalDefinitionId: 'w2', revealed: false },
      deputy: { generalDefinitionId: 'w1', revealed: false },
    });
    expect(seatA.kingdom).toBe('Wei');
    expect(seatA.combinedHp).toBe(3);
    expect(seatA.maxCombinedHp).toBe(3);
    expect(state.generalSelection).toEqual({ candidates: { 'seat-b': ['w3', 'u1', 'u2', 's3', 'q2'] } });
    expect(state.phase).toBe('GeneralSelection');
  });

  it('logs a GeneralsChosenEvent that names no general', () => {
    const { state } = resolve(selectingState(), choose('seat-a', 'w1', 'w2'), ctx);
    const event = state.log[state.log.length - 1];
    expect(event).toEqual({ kind: 'GeneralsChosenEvent', seatId: 'seat-a' });
  });

  it('starts turn 1 at Start once the last seat has chosen, and settles in its Play phase', () => {
    const afterA = resolve(selectingState(), choose('seat-a', 'w1', 'w2'), ctx).state;
    const { state, events } = resolve(afterA, choose('seat-b', 'u1', 'u2'), ctx);
    expect(state.phase).toBe('Play');
    expect(state.generalSelection).toBeNull();
    expect(state.turn).toEqual({ turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] });
    expect(state.seats.map((s) => s.kingdom)).toEqual(['Wei', 'Wu']);
    expect(events.filter((e) => e.kind === 'PhaseChangedEvent')).toEqual([
      { kind: 'PhaseChangedEvent', seatId: 'seat-a', phase: 'Start' },
      { kind: 'PhaseChangedEvent', seatId: 'seat-a', phase: 'Judgment' },
      { kind: 'PhaseChangedEvent', seatId: 'seat-a', phase: 'Draw' },
      { kind: 'PhaseChangedEvent', seatId: 'seat-a', phase: 'Play' },
    ]);
  });

  it('lets a later seat choose before an earlier one', () => {
    const { state } = resolve(selectingState(), choose('seat-b', 'u1', 'u2'), ctx);
    expect(state.seats[1].generals?.main.generalDefinitionId).toBe('u1');
    expect(state.generalSelection).toEqual({ candidates: { 'seat-a': ['w1', 's1', 'w2', 's2', 'q1'] } });
    expect(state.phase).toBe('GeneralSelection');
  });

  it('starts the game when the last seat has chosen, whatever the order', () => {
    const afterB = resolve(selectingState(), choose('seat-b', 'u1', 'u2'), ctx).state;
    const { state } = resolve(afterB, choose('seat-a', 'w1', 'w2'), ctx);
    expect(state.generalSelection).toBeNull();
    expect(state.phase).not.toBe('GeneralSelection');
    expect(state.seats.map((s) => s.kingdom)).toEqual(['Wei', 'Wu']);
  });

  it('gives the same seats and HP in either order of choosing', () => {
    const ab = resolve(resolve(selectingState(), choose('seat-a', 'w1', 'w2'), ctx).state, choose('seat-b', 'u1', 'u2'), ctx).state;
    const ba = resolve(resolve(selectingState(), choose('seat-b', 'u1', 'u2'), ctx).state, choose('seat-a', 'w1', 'w2'), ctx).state;
    expect(ba.seats).toEqual(ab.seats);
  });

  it('refuses a seat that has already chosen', () => {
    const afterA = resolve(selectingState(), choose('seat-a', 'w1', 'w2'), ctx).state;
    expect(() => resolve(afterA, choose('seat-a', 's1', 's2'), ctx)).toThrow(/not seat seat-a's turn/);
  });

  it('does not evaluate the win condition until selection has finished', () => {
    const alwaysWins = mode(() => ({ endedAt: 1, winningSeatIds: [], losingSeatIds: [] }));
    const winCtx: EngineContext = { registry, mode: alwaysWins };
    const afterA = resolve(selectingState(), choose('seat-a', 'w1', 'w2'), winCtx).state;
    expect(afterA.result).toBeNull();
    const afterB = resolve(afterA, choose('seat-b', 'u1', 'u2'), winCtx).state;
    expect(afterB.result).not.toBeNull();
  });

  it.each([
    ['a seat choosing another seat’s candidates', choose('seat-b', 'w1', 'w2'), /not a candidate/],
    ['a general that is not one of the seat’s candidates', choose('seat-a', 'w1', 'w3'), /not a candidate/],
    ['the same general twice', choose('seat-a', 'w1', 'w1'), /different generals/],
    ['a cross-kingdom pair', choose('seat-a', 'w1', 's1'), /do not share a kingdom/],
  ])('rejects %s', (_label, action, message) => {
    expect(() => resolve(selectingState(), action, ctx)).toThrow(message);
  });

  it('rejects any other action kind during GeneralSelection', () => {
    expect(() => resolve(selectingState(), { kind: 'EndPhaseAction', seatId: 'seat-a' }, ctx)).toThrow(
      /not legal during general selection/
    );
  });

  it('rejects ChooseGeneralsAction after selection has finished', () => {
    const afterA = resolve(selectingState(), choose('seat-a', 'w1', 'w2'), ctx).state;
    const done = resolve(afterA, choose('seat-b', 'u1', 'u2'), ctx).state;
    expect(() => resolve(done, choose('seat-a', 'w1', 'w2'), ctx)).toThrow(/only be chosen during the GeneralSelection phase/);
  });
});

describe('a General with a half-HP cost in one slot', () => {
  const costly: GeneralDefinition = { id: 'cost', kingdom: 'Wei', maxHp: 4, skills: [{ id: 'costly', slotOnly: 'main', halfHpCost: true }] };
  const withCost: EngineContext = { ...ctx, registry: { ...registry, generals: new Map([...registry.generals, ['cost', costly]]) } };
  const seatHp = (mainId: string, deputyId: string) => {
    const state = selectingState();
    state.generalSelection!.candidates['seat-a'] = ['cost', 'w1'];
    const seated = resolve(state, choose('seat-a', mainId, deputyId), withCost).state.seats[0];
    return [seated.combinedHp, seated.maxCombinedHp];
  };

  it('seats 3/3 HP with it as Main and 4/4 with it as Deputy', () => {
    expect(seatHp('cost', 'w1')).toEqual([3, 3]);
    expect(seatHp('w1', 'cost')).toEqual([4, 4]);
  });
});

describe('redactStateForSeat during GeneralSelection', () => {
  it("hides other seats' candidates but keeps their count, and keeps the viewer's own", () => {
    const redacted = redactStateForSeat(selectingState(), 'seat-a');
    expect(redacted.generalSelection!.candidates['seat-a']).toEqual(['w1', 's1', 'w2', 's2', 'q1']);
    expect(redacted.generalSelection!.candidates['seat-b']).toEqual(['hidden', 'hidden', 'hidden', 'hidden', 'hidden']);
  });

  it('leaves a null generalSelection as null', () => {
    const done = { ...selectingState(), phase: 'Judgment' as const, generalSelection: null };
    expect(redactStateForSeat(done, 'seat-a').generalSelection).toBeNull();
  });
});

describe('one-General selection (generalsPerSeat 1)', () => {
  function oneState(firstSeatId?: string): GameState {
    const base = selectingState();
    return {
      ...base,
      seats: [unchosenSeat('seat-0', 0), unchosenSeat('seat-1', 1), unchosenSeat('seat-2', 2)],
      turn: { turnNumber: 1, ownerSeatId: 'seat-0', extraTurnStack: [] },
      generalSelection: {
        candidates: { 'seat-0': ['w1', 's1', 'q1'], 'seat-1': ['w2', 'u1', 'u2'], 'seat-2': ['s2', 'w3', 'q2'] },
        generalsPerSeat: 1,
        ...(firstSeatId ? { firstSeatId } : {}),
      },
    };
  }
  const chooseOne = (seatId: string, mainId: string): Action => ({ kind: 'ChooseGeneralsAction', seatId, mainId });

  it('one-General table offers one choice per candidate', () => {
    const legal = getLegalActions(oneState(), 'seat-0', registry);
    expect(legal).toEqual([chooseOne('seat-0', 'w1'), chooseOne('seat-0', 's1'), chooseOne('seat-0', 'q1')]);
    expect(legal.every((a) => a.kind === 'ChooseGeneralsAction' && a.deputyId === undefined)).toBe(true);
  });

  it('choosing seats a revealed General with its printed HP', () => {
    const next = resolve(oneState(), chooseOne('seat-0', 'q1'), ctx).state;
    const seat = next.seats[0];
    expect(seat.generals).toEqual({ main: { generalDefinitionId: 'q1', revealed: true } });
    expect(seat.kingdom).toBe('Qun');
    expect(seat.combinedHp).toBe(5);
    expect(seat.maxCombinedHp).toBe(5);
  });

  it('rejects a General that is not a candidate', () => {
    expect(() => resolve(oneState(), chooseOne('seat-0', 'u1'), ctx)).toThrow(/not a candidate/);
  });

  it('firstSeatId limits who may act', () => {
    const state = oneState('seat-1');
    expect(getActingSeatIds(state)).toEqual(['seat-1']);
    expect(getActiveSeatId(state)).toBe('seat-1');
    expect(getLegalActions(state, 'seat-0', registry)).toEqual([]);
    const next = resolve(state, chooseOne('seat-1', 'w2'), ctx).state;
    expect(next.generalSelection?.firstSeatId).toBeUndefined();
    expect(getActingSeatIds(next)).toEqual(['seat-0', 'seat-2']);
    expect(getLegalActions(next, 'seat-0', registry).length).toBe(3);
  });

  it('a seat other than firstSeatId cannot choose first', () => {
    expect(() => resolve(oneState('seat-1'), chooseOne('seat-0', 'w1'), ctx)).toThrow();
  });
});

describe('a later deal with a priority seat', () => {
  const chooseOne = (seatId: string, mainId: string): Action => ({ kind: 'ChooseGeneralsAction', seatId, mainId });
  function dealState(): GameState {
    const base = selectingState();
    return {
      ...base,
      seats: [unchosenSeat('seat-0', 0), unchosenSeat('seat-1', 1), unchosenSeat('seat-2', 2)],
      turn: { turnNumber: 1, ownerSeatId: 'seat-0', extraTurnStack: [] },
      generalSelection: {
        candidates: { 'seat-0': ['w1', 's1', 'q1'], 'seat-1': [], 'seat-2': [] },
        generalsPerSeat: 1,
        firstSeatId: 'seat-0',
        laterDeal: {
          seatIds: ['seat-2'],
          pool: ['w1', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
          perSeat: 2,
          priority: { seatId: 'seat-1', pool: ['g1', 'p2', 'w1', 'g2', 'p4', 'p5'], perSeat: 3 },
        },
      },
    };
  }

  it('deals the priority seat first from its own pool, then the rest from what is left', () => {
    const next = resolve(dealState(), chooseOne('seat-0', 'w1'), ctx).state;
    // The first seat's pick is left out of both pools; seat-1 takes the first three of its pool.
    expect(next.generalSelection?.candidates['seat-1']).toEqual(['g1', 'p2', 'g2']);
    // seat-2 deals from the shared pool, less the pick and less what seat-1 was dealt (p2).
    expect(next.generalSelection?.candidates['seat-2']).toEqual(['p1', 'p3']);
  });

  it('never deals a General twice or deals the first seat\'s pick again', () => {
    const next = resolve(dealState(), chooseOne('seat-0', 'w1'), ctx).state;
    const all = Object.values(next.generalSelection!.candidates).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all).not.toContain('w1');
  });
});

