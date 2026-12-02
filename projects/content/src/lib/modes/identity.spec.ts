import { createGame, resolve, getActingSeatIds, getLegalActions } from 'engine';
import type { ContentRegistry, GameEvent, GameState } from 'engine';
import { buildContentRegistry } from '../registry';
import { generalPool } from './guozhan';
import { identityMode, identityCandidateCounts, identityMaxSeats, IMPLEMENTED_LORD_SKILL_IDS } from './identity';
import { roleSet } from './identityRules';

const seatsOf = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);
const lordOf = (state: GameState) => state.seats.find((s) => s.role === 'lord')!;

// The real registry with the Identity pool cut down to `keep` Generals that have no Lord skill.
function shortRegistry(registry: ContentRegistry, keep: number): ContentRegistry {
  const plain = generalPool(registry, 'identity').filter((id) => !registry.generals.get(id)!.skills.some((s) => s.lord));
  const kept = new Set(plain.slice(0, keep));
  return { cards: registry.cards, generals: new Map([...registry.generals].filter(([id]) => kept.has(id))) };
}

// Every acting seat takes its first legal ChooseGeneralsAction until selection ends.
function chooseAll(state: GameState, registry: ContentRegistry): { state: GameState; lastEvents: GameEvent[] } {
  const ctx = { registry, mode: identityMode };
  let lastEvents: GameEvent[] = [];
  while (state.phase === 'GeneralSelection') {
    const seatId = getActingSeatIds(state)[0];
    const action = getLegalActions(state, seatId, registry).find((a) => a.kind === 'ChooseGeneralsAction')!;
    const result = resolve(state, action, ctx);
    state = result.state;
    lastEvents = result.events;
  }
  return { state, lastEvents };
}

describe('Identity mode setup', () => {
  const registry = buildContentRegistry();

  it('has the id identity and ships no implemented Lord skill yet', () => {
    expect(identityMode.id).toBe('identity');
    expect(IMPLEMENTED_LORD_SKILL_IDS.size).toBe(0);
  });

  it('setup deals one Lord, the table\'s role set, and reveals only the Lord\'s role', () => {
    for (const n of [4, 5, 6, 7, 8]) {
      const state = createGame(identityMode, registry, seatsOf(n), 7);
      expect(state.seats.map((s) => s.role).sort()).toEqual([...roleSet(n)].sort());
      expect(state.seats.filter((s) => s.role === 'lord')).toHaveLength(1);
      for (const seat of state.seats) {
        if (seat.role === 'lord') expect(seat.roleRevealed).toBe(true);
        else expect(seat.roleRevealed).toBeUndefined();
        expect(seat.allegiance).toBeUndefined();
        expect(seat.generals).toBeNull();
        expect(seat.kingdom).toBe('hidden');
        expect(state.zones.find((z) => z.id === seat.hand.zoneId)!.cards).toHaveLength(4);
      }
      expect(state.phase).toBe('GeneralSelection');
      expect(state.spareGenerals).toBeUndefined();
    }
  });

  it('the Lord has 3 candidates when no Lord skill is implemented, none with a Lord skill', () => {
    const state = createGame(identityMode, registry, seatsOf(5), 11);
    const lord = lordOf(state);
    const candidates = state.generalSelection!.candidates[lord.id];
    expect(candidates).toHaveLength(3);
    expect(candidates.some((id) => registry.generals.get(id)!.skills.some((s) => s.lord))).toBe(false);
  });

  it('others have 5 candidates, all unique', () => {
    const state = createGame(identityMode, registry, seatsOf(8), 3);
    const lordId = lordOf(state).id;
    const { candidates } = state.generalSelection!;
    for (const seat of state.seats.filter((s) => s.id !== lordId)) expect(candidates[seat.id]).toHaveLength(5);
    const all = Object.values(candidates).flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it('others have 3 candidates when the pool is short', () => {
    const short = shortRegistry(registry, 30);
    const state = createGame(identityMode, short, seatsOf(8), 3);
    const lordId = lordOf(state).id;
    const { candidates } = state.generalSelection!;
    expect(candidates[lordId]).toHaveLength(3);
    for (const seat of state.seats.filter((s) => s.id !== lordId)) expect(candidates[seat.id]).toHaveLength(3);
  });

  it('identityCandidateCounts deals 5, then 3, then nothing as the pool shrinks', () => {
    expect(identityCandidateCounts(8, 57, 0)).toEqual({ lord: 3, others: 5 });
    expect(identityCandidateCounts(8, 38, 0)).toEqual({ lord: 3, others: 5 });
    expect(identityCandidateCounts(8, 37, 0)).toEqual({ lord: 3, others: 3 });
    expect(identityCandidateCounts(8, 24, 0)).toEqual({ lord: 3, others: 3 });
    expect(identityCandidateCounts(8, 23, 0)).toBeNull();
    // Each implemented Lord General joins the Lord's candidates, with two others.
    expect(identityCandidateCounts(4, 57, 1)).toEqual({ lord: 3, others: 5 });
    expect(identityCandidateCounts(4, 57, 3)).toEqual({ lord: 5, others: 5 });
  });

  it('identityMaxSeats is 8 for the real pool and lower for a short one', () => {
    expect(generalPool(registry, 'identity').length).toBe(57);
    expect(identityMaxSeats(registry)).toBe(8);
    expect(identityMode.maxSeats!(registry)).toBe(8);
    // 3 for the Lord and 3 each for the rest: 20 Generals seat 6.
    expect(identityMaxSeats(shortRegistry(registry, 20))).toBe(6);
    // Not even 4 seats fit: setup always refuses.
    expect(identityMaxSeats(shortRegistry(registry, 11))).toBe(3);
  });

  it('setup throws for 3 seats and for 9', () => {
    expect(() => createGame(identityMode, registry, seatsOf(3), 1)).toThrow(/Identity needs between 4 and 8 seats/);
    expect(() => createGame(identityMode, registry, seatsOf(9), 1)).toThrow(/Identity needs between 4 and 8 seats/);
    expect(() => createGame(identityMode, shortRegistry(registry, 20), seatsOf(7), 1)).toThrow(/Identity needs between 4 and 6 seats/);
  });

  it('turn 1 belongs to the Lord seat wherever it sits', () => {
    const lordIndexes = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const state = createGame(identityMode, registry, seatsOf(5), seed);
      const lord = lordOf(state);
      lordIndexes.add(lord.index);
      expect(state.seats.map((s) => s.id)).toEqual(seatsOf(5));
      expect(state.turn).toEqual({ turnNumber: 1, ownerSeatId: lord.id, extraTurnStack: [] });
    }
    expect(lordIndexes.size).toBeGreaterThan(1);
  });

  it('selection starts with the Lord alone', () => {
    const state = createGame(identityMode, registry, seatsOf(6), 5);
    const lordId = lordOf(state).id;
    expect(state.generalSelection).toMatchObject({ generalsPerSeat: 1, firstSeatId: lordId });
    expect(getActingSeatIds(state)).toEqual([lordId]);
    for (const seat of state.seats.filter((s) => s.id !== lordId)) {
      expect(getLegalActions(state, seat.id, registry).some((a) => a.kind === 'ChooseGeneralsAction')).toBe(false);
    }
  });

  it('after every seat chooses, the Lord has +1 max HP at 5 seats and not at 4', () => {
    for (const [n, bonus] of [[4, 0], [5, 1], [8, 1]] as const) {
      const { state } = chooseAll(createGame(identityMode, registry, seatsOf(n), 9), registry);
      for (const seat of state.seats) {
        const printed = registry.generals.get(seat.generals!.main.generalDefinitionId)!.maxHp;
        const expected = printed + (seat.role === 'lord' ? bonus : 0);
        expect(seat.maxCombinedHp).toBe(expected);
        expect(seat.combinedHp).toBe(expected);
        expect(seat.generals!.deputy).toBeUndefined();
      }
    }
  });

  it('after everyone chose, selection is over and turn 1 starts with the Lord', () => {
    const { state, lastEvents } = chooseAll(createGame(identityMode, registry, seatsOf(5), 13), registry);
    expect(state.generalSelection).toBeNull();
    expect(lastEvents).toContainEqual({ kind: 'PhaseChangedEvent', seatId: lordOf(state).id, phase: 'Start' });
    // resolve carries on from Start and rests in the Lord's Play Phase.
    expect(state.phase).toBe('Play');
    expect(state.turn.ownerSeatId).toBe(lordOf(state).id);
  });
});
