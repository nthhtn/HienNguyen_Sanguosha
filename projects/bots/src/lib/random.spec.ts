import { seatToAct, pickRandomAction } from './random';
import { createRng } from 'engine';
import type { CardInstance, GameState, Effect } from 'engine';
import { act, card, registry, table } from './testing';

const deferredEffect: Effect = { kind: 'HealEffect', target: { kind: 'seat', seatId: 'seat-b' }, amount: 1 };
const emptyRegistry = { cards: new Map(), generals: new Map() };

function state(pendingResponse: GameState['pendingResponse'] = null): GameState {
  return {
    seats: [
      {
        id: 'seat-a', index: 0, kingdom: 'Wei',
        generals: { main: { generalDefinitionId: 'g1', revealed: false }, deputy: { generalDefinitionId: 'g2', revealed: false } },
        combinedHp: 5, maxCombinedHp: 5,
        hand: { zoneId: 'seat-a:hand' }, equipped: { zoneId: 'seat-a:equip' }, judgment: { zoneId: 'seat-a:judgment' }, eliminated: false,
      },
      {
        id: 'seat-b', index: 1, kingdom: 'Shu',
        generals: { main: { generalDefinitionId: 'g3', revealed: false }, deputy: { generalDefinitionId: 'g4', revealed: false } },
        combinedHp: 5, maxCombinedHp: 5,
        hand: { zoneId: 'seat-b:hand' }, equipped: { zoneId: 'seat-b:equip' }, judgment: { zoneId: 'seat-b:judgment' }, eliminated: false,
      },
    ],
    players: [], turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'seat-a:hand', kind: 'hand', ownerSeatId: 'seat-a', cards: [] },
      { id: 'seat-a:equip', kind: 'equip', ownerSeatId: 'seat-a', cards: [] },
      { id: 'seat-b:hand', kind: 'hand', ownerSeatId: 'seat-b', cards: [] },
      { id: 'seat-b:equip', kind: 'equip', ownerSeatId: 'seat-b', cards: [] },
    ],
    pendingResponse, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}

describe('seatToAct', () => {
  it('is the turn owner when no response is pending', () => {
    expect(seatToAct(state())).toBe('seat-a');
  });

  it('is the responding seat when a response is pending', () => {
    const withPending = state({
      id: 'resp-1',
      respondingSeatId: 'seat-b',
      allowedActionKinds: ['PassAction'],
      context: { effect: deferredEffect },
    });
    expect(seatToAct(withPending)).toBe('seat-b');
  });

  it('is null when the turn owner has been eliminated', () => {
    const base = state();
    const withEliminatedOwner: GameState = {
      ...base,
      seats: base.seats.map((s) => (s.id === 'seat-a' ? { ...s, eliminated: true } : s)),
    };
    expect(seatToAct(withEliminatedOwner)).toBeNull();
  });

  it('is null when the pending responder has been eliminated', () => {
    const base = state({
      id: 'resp-1',
      respondingSeatId: 'seat-b',
      allowedActionKinds: ['PassAction'],
      context: { effect: deferredEffect },
    });
    const withEliminatedResponder: GameState = {
      ...base,
      seats: base.seats.map((s) => (s.id === 'seat-b' ? { ...s, eliminated: true } : s)),
    };
    expect(seatToAct(withEliminatedResponder)).toBeNull();
  });
});

describe('pickRandomAction', () => {
  it('picks a legal action for the acting seat (EndPhaseAction is always legal on its turn)', () => {
    const { action } = pickRandomAction(state(), createRng(5), emptyRegistry);
    expect(action.seatId).toBe('seat-a');
  });

  it('is deterministic for a given seed', () => {
    const first = pickRandomAction(state(), createRng(5), emptyRegistry);
    const second = pickRandomAction(state(), createRng(5), emptyRegistry);
    expect(first.action).toEqual(second.action);
  });

  it('throws a descriptive error rather than acting for an eliminated turn owner', () => {
    const base = state();
    const withEliminatedOwner: GameState = {
      ...base,
      seats: base.seats.map((s) => (s.id === 'seat-a' ? { ...s, eliminated: true } : s)),
    };
    expect(() => pickRandomAction(withEliminatedOwner, createRng(5), emptyRegistry)).toThrow(/No seat is able to act/);
  });
});
describe('pickRandomAction with a selection', () => {
  it('fills the template with `min` of the eligible ids', () => {
    const s: GameState = {
      ...state(),
      pendingSelection: {
        id: 's1', seatId: 'seat-a', of: 'cards', eligibleIds: ['c1', 'c2', 'c3'], min: 2, max: 2, then: { kind: 'discard' },
        reason: { kind: 'ability', owner: { kind: 'equipment', seatId: 'seat-a', cardInstanceId: 'x' }, abilityId: 'x' },
      },
    };
    const { action } = pickRandomAction(s, createRng(3), emptyRegistry);
    if (action.kind !== 'SelectAction') throw new Error(`expected a SelectAction, got ${action.kind}`);
    expect(action.ids).toHaveLength(2);
    expect(action.ids.every((id) => ['c1', 'c2', 'c3'].includes(id))).toBe(true);
    expect(new Set(action.ids).size).toBe(2);
  });
});

describe('pickRandomAction with an arrangement', () => {
  it('puts every card on top, in the order given', () => {
    const s: GameState = {
      ...state(),
      pendingArrangement: {
        id: 'arr', seatId: 'seat-a', cardInstanceIds: ['t1', 't2'],
        reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'x' }, abilityId: 'x' },
      },
    };
    expect(pickRandomAction(s, createRng(3), emptyRegistry).action).toEqual({ kind: 'ArrangeCardsAction', seatId: 'seat-a', arrangementId: 'arr', top: ['t1', 't2'], bottom: [] });
  });
});

describe('pickRandomAction with an arrangement that takes cards', () => {
  it('takes the first ones and puts the rest at the bottom, as given', () => {
    const s: GameState = {
      ...state(),
      pendingArrangement: {
        id: 'arr', seatId: 'seat-a', cardInstanceIds: ['t1', 't2', 't3'], take: 2,
        reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'x' }, abilityId: 'x' },
      },
    };
    expect(pickRandomAction(s, createRng(3), emptyRegistry).action).toEqual({ kind: 'ArrangeCardsAction', seatId: 'seat-a', arrangementId: 'arr', top: [], bottom: ['t3'], taken: ['t1', 't2'] });
  });
});

describe('pickRandomAction with a gift of alliance cards', () => {
  it('gives 1 to `max` of the marked cards to one receiver, and the engine takes it', () => {
    const marked = ['m1', 'm2', 'm3', 'm4'].map((id): CardInstance => ({ ...card(id, 'shan'), alliance: true }));
    const s = table({ 'seat-a:hand': marked, drawPile: ['d1', 'd2', 'd3'].map((id) => card(id, 'shan')) });
    const sizes = new Set<number>();
    const receivers = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const { action } = pickRandomAction(s, createRng(seed), registry);
      if (action.kind !== 'GiveAllianceCardsAction') continue;
      expect(action.pick).toBeUndefined();
      expect(() => act(s, action)).not.toThrow();
      sizes.add(action.cardInstanceIds.length);
      receivers.add(action.toSeatId);
    }
    expect([...sizes].sort()).toEqual([1, 2, 3]);
    expect([...receivers].sort()).toEqual(['seat-b', 'seat-c', 'seat-d']);
  });
});
