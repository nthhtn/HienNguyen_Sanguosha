import { besiegersOf, exposedKingdom, exposedKingdomCounts, exposedGroup, formationOf, groupOnReveal, kingdomCap, ownKingdom, sameKingdomSeatIds, seatsInKingdom } from './kingdom';
import type { GameState, Seat } from 'engine';

function seat(id: string, index: number, kingdom: Seat['kingdom'], eliminated = false, revealed = kingdom !== 'hidden'): Seat {
  return {
    id, index, kingdom,
    generals: { main: { generalDefinitionId: 'g1', revealed }, deputy: { generalDefinitionId: 'g2', revealed } },
    combinedHp: 5, maxCombinedHp: 5,
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, eliminated,
  };
}

function stateWith(seats: Seat[]): GameState {
  return {
    seats, players: [],
    turn: { turnNumber: 1, ownerSeatId: seats[0].id, extraTurnStack: [] },
    phase: 'Play', zones: [], pendingResponse: null, log: [],
    rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  };
}

describe('Kingdom helpers', () => {
  const state = stateWith([seat('a', 0, 'Wei'), seat('b', 1, 'Wei'), seat('c', 2, 'hidden')]);

  it('two Ambitionists are different groups, and neither is the group of a Kingdom seat of the same printed Force', () => {
    const ambitionist = (id: string, index: number): Seat => ({ ...seat(id, index, 'Wei'), allegiance: 'ambitionist' });
    const table = stateWith([seat('a', 0, 'Wei'), ambitionist('b', 1), ambitionist('c', 2)]);
    expect(exposedGroup(table, 'b')).not.toBe(exposedGroup(table, 'c'));
    expect(exposedGroup(table, 'b')).not.toBe(exposedGroup(table, 'a'));
    expect(sameKingdomSeatIds(table, 'b')).toEqual(['b']);
  });

  it('lists living seats sharing the Kingdom, starting with the given seat', () => {
    expect(sameKingdomSeatIds(state, 'a')).toEqual(['a', 'b']);
    expect(sameKingdomSeatIds(state, 'b')).toEqual(['b', 'a']);
  });

  it('returns only the seat itself when it has no Kingdom', () => {
    expect(sameKingdomSeatIds(state, 'c')).toEqual(['c']);
  });

  it('a seat that has not chosen Generals (generals null) has no exposed Kingdom', () => {
    const early = stateWith([seat('a', 0, 'Wei'), { ...seat('b', 1, 'Wei'), generals: null } as Seat]);
    expect(exposedKingdom(early, 'b')).toBeNull();
    expect(sameKingdomSeatIds(early, 'a')).toEqual(['a']);
    expect(exposedKingdomCounts(early).get('Wei')).toBe(1);
  });

  it('excludes dead seats', () => {
    const dead = stateWith([seat('a', 0, 'Wei'), seat('b', 1, 'Wei', true), seat('c', 2, 'hidden')]);
    expect(sameKingdomSeatIds(dead, 'a')).toEqual(['a']);
  });

  it('exposedKingdom is null for a hidden seat and the Kingdom otherwise', () => {
    expect(exposedKingdom(state, 'c')).toBeNull();
    expect(exposedKingdom(state, 'a')).toBe('Wei');
  });

  describe('exposure', () => {
    it('a seat with a true Kingdom but both Generals face-down has no exposed Kingdom', () => {
      const s = stateWith([seat('a', 0, 'Wei'), seat('b', 1, 'Wei', false, false)]);
      expect(exposedKingdom(s, 'b')).toBeNull();
      expect(sameKingdomSeatIds(s, 'a')).toEqual(['a']);
    });

    it('revealing only the deputy exposes the Kingdom', () => {
      const b = seat('b', 1, 'Wei', false, false);
      b.generals!.deputy!.revealed = true;
      const s = stateWith([seat('a', 0, 'Wei'), b]);
      expect(exposedKingdom(s, 'b')).toBe('Wei');
      expect(sameKingdomSeatIds(s, 'a')).toEqual(['a', 'b']);
    });

    it('exposedKingdomCounts counts living exposed seats per Kingdom', () => {
      const s = stateWith([
        seat('a', 0, 'Wei'), seat('b', 1, 'Wei', false, false), seat('c', 2, 'Wei', true),
        seat('d', 3, 'Shu'), seat('e', 4, 'hidden'),
      ]);
      expect(exposedKingdomCounts(s)).toEqual(new Map([['Wei', 1], ['Shu', 1]]));
    });
  });
});

describe('Ambitionists and the Kingdom cap', () => {
  const withAllegiance = (s: Seat, allegiance: 'kingdom' | 'ambitionist'): Seat => ({ ...s, allegiance });
  const table = (n: number) => stateWith(Array.from({ length: n }, (_, i) => seat(`s${i}`, i, 'Shu')));

  it('kingdomCap is half the table rounded down', () => {
    expect(kingdomCap(table(7))).toBe(3);
    expect(kingdomCap(table(6))).toBe(3);
    expect(kingdomCap(table(2))).toBe(1);
  });

  it('seatsInKingdom counts decided Kingdom seats of that Kingdom, dead ones too', () => {
    const s = stateWith([
      withAllegiance(seat('a', 0, 'Wei'), 'kingdom'),
      withAllegiance(seat('b', 1, 'Wei', true), 'kingdom'),
      withAllegiance(seat('c', 2, 'Wei'), 'ambitionist'),
      seat('d', 3, 'Wei'),
      withAllegiance(seat('e', 4, 'Shu'), 'kingdom'),
    ]);
    expect(seatsInKingdom(s, 'Wei')).toBe(2);
    expect(seatsInKingdom(s, 'Shu')).toBe(1);
  });

  it('exposedKingdom is null for an Ambitionist, and it stands alone', () => {
    const s = stateWith([seat('a', 0, 'Wei'), withAllegiance(seat('b', 1, 'Wei'), 'ambitionist'), seat('c', 2, 'Wei')]);
    expect(exposedKingdom(s, 'b')).toBeNull();
    expect(sameKingdomSeatIds(s, 'b')).toEqual(['b']);
    expect(sameKingdomSeatIds(s, 'a')).toEqual(['a', 'c']);
  });

  it('exposedKingdomCounts skips Ambitionists', () => {
    const s = stateWith([seat('a', 0, 'Wei'), withAllegiance(seat('b', 1, 'Wei'), 'ambitionist')]);
    expect(exposedKingdomCounts(s).get('Wei')).toBe(1);
  });

  it('exposedGroup is the Kingdom, or a group of one for an Ambitionist, or null while hidden', () => {
    const s = stateWith([seat('a', 0, 'Wei'), withAllegiance(seat('b', 1, 'Wei'), 'ambitionist'), seat('c', 2, 'hidden')]);
    expect(exposedGroup(s, 'a')).toBe('Wei');
    expect(exposedGroup(s, 'b')).toBe('ambitionist:b');
    expect(exposedGroup(s, 'c')).toBeNull();
  });

  it('groupOnReveal is the Kingdom his General would show, or an Ambitionist’s own group when that is full', () => {
    const general = { id: 'g1', kingdom: 'Wei' as const, maxHp: 4, skills: [] };
    const registry = { cards: new Map(), generals: new Map([['g1', general]]) } as unknown as Parameters<typeof groupOnReveal>[2];
    const owner = { kind: 'general' as const, seatId: 'a', slot: 'main' as const, skillId: 'x' };
    const sworn = (id: string, index: number): Seat => ({ ...seat(id, index, 'Wei'), allegiance: 'kingdom' });
    const down = seat('a', 0, 'Wei', false, false);
    const group = (...seats: Seat[]) => groupOnReveal(stateWith(seats), owner, registry);
    expect(group(down, sworn('b', 1), seat('c', 2, 'Shu'), seat('d', 3, 'Shu'))).toBe('Wei');
    expect(group(down, sworn('b', 1), sworn('c', 2), seat('d', 3, 'Shu'))).toBe('ambitionist:a');
    // Decided already, the full Kingdom changes nothing.
    expect(group({ ...sworn('a', 0) }, sworn('b', 1), seat('c', 2, 'Shu'), seat('d', 3, 'Shu'))).toBe('Wei');
    expect(group({ ...down, allegiance: 'ambitionist' }, sworn('b', 1), seat('c', 2, 'Shu'), seat('d', 3, 'Shu'))).toBe('ambitionist:a');
  });

  it('ownKingdom is null for an Ambitionist', () => {
    const s = stateWith([withAllegiance(seat('a', 0, 'Wei'), 'ambitionist')]);
    expect(ownKingdom(s, { kind: 'general', seatId: 'a', slot: 'main', skillId: 'x' }, { cards: new Map(), generals: new Map() })).toBeNull();
  });
});

describe('formationOf', () => {
  const ring = (...kingdoms: Seat['kingdom'][]) => stateWith(kingdoms.map((k, i) => seat('abcdef'[i], i, k)));
  const change = (s: GameState, id: string, more: Partial<Seat>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === id ? { ...x, ...more } : x)) });

  it('is the unbroken row of the seat’s Kingdom, across the end of the ring, in seat order', () => {
    const s = ring('Wei', 'Wei', 'Shu', 'Wei');
    for (const id of ['d', 'a', 'b']) expect(formationOf(s, id)).toEqual(['d', 'a', 'b']);
    expect(formationOf(s, 'c')).toEqual(['c']);
  });

  it('stops at another Kingdom on both sides', () => {
    expect(formationOf(ring('Shu', 'Wei', 'Wei', 'Shu', 'Wei'), 'c')).toEqual(['b', 'c']);
  });

  it('is a row of one for a seat with no Kingdom shown and for an Ambitionist, also side by side', () => {
    const s = ring('hidden', 'hidden', 'Wei', 'Wei');
    expect(formationOf(s, 'a')).toEqual(['a']);
    const ambitionists = change(change(s, 'c', { allegiance: 'ambitionist' }), 'd', { allegiance: 'ambitionist' });
    expect(formationOf(ambitionists, 'c')).toEqual(['c']);
  });

  it('passes over the eliminated and those away from the table', () => {
    const s = change(ring('Wei', 'Shu', 'Shu', 'Wei', 'Wu'), 'b', { eliminated: true });
    expect(formationOf({ ...s, turn: { ...s.turn, away: ['c'] } }, 'a')).toEqual(['a', 'd']);
    expect(formationOf(s, 'a')).toEqual(['a']);
  });

  it('lists every seat once when all share one Kingdom', () => {
    expect(formationOf(ring('Wei', 'Wei', 'Wei'), 'b')).toEqual(['b', 'c', 'a']);
  });
});

describe('besiegersOf', () => {
  // Seats seat-a, seat-b, …; each its Kingdom, null for none shown.
  const shown = (...kingdoms: (Seat['kingdom'] | null)[]) => stateWith(kingdoms.map((k, i) => seat(`seat-${'abcdef'[i]}`, i, k ?? 'hidden')));
  const ambitionist = (s: GameState, ...ids: string[]): GameState => ({ ...s, seats: s.seats.map((x) => (ids.includes(x.id) ? { ...x, allegiance: 'ambitionist' as const } : x)) });
  const dead = (s: GameState, ...ids: string[]): GameState => ({ ...s, seats: s.seats.map((x) => (ids.includes(x.id) ? { ...x, eliminated: true } : x)) });
  const lured = (s: GameState, ...ids: string[]): GameState => ({ ...s, turn: { ...s.turn, away: ids } });

  it('is both neighbours, when they share a Kingdom that is not the player’s, also across the end of the ring', () => {
    expect(besiegersOf(shown('Wei', 'Shu', 'Wei', 'Wu'), 'seat-b')).toEqual(['seat-a', 'seat-c']);
    expect(besiegersOf(shown('Shu', 'Wei', 'Wu', 'Wei'), 'seat-a')).toEqual(['seat-d', 'seat-b']);
  });

  it('is null among one Kingdom, between two Kingdoms, and while the player or a neighbour shows none', () => {
    expect(besiegersOf(shown('Wei', 'Wei', 'Wei', 'Wu'), 'seat-b')).toBeNull();
    expect(besiegersOf(shown('Wei', 'Shu', 'Wu', 'Wu'), 'seat-b')).toBeNull();
    expect(besiegersOf(shown('Wei', null, 'Wei', 'Wu'), 'seat-b')).toBeNull();
    expect(besiegersOf(shown('Wei', 'Shu', null, 'Wu'), 'seat-b')).toBeNull();
    expect(besiegersOf(shown(null, 'Shu', null, 'Wu'), 'seat-b')).toBeNull();
  });

  it('an Ambitionist can be besieged, also by its printed Kingdom, but never besieges', () => {
    const table = shown('Wei', 'Wei', 'Wei', 'Wu');
    expect(besiegersOf(ambitionist(table, 'seat-b'), 'seat-b')).toEqual(['seat-a', 'seat-c']);
    const other = shown('Wei', 'Shu', 'Wei', 'Wu');
    expect(besiegersOf(ambitionist(other, 'seat-a'), 'seat-b')).toBeNull();
    expect(besiegersOf(ambitionist(other, 'seat-a', 'seat-c'), 'seat-b')).toBeNull();
  });

  it.each([['dead', dead], ['away', lured]] as const)('passes over a %s player', (_name, gone) => {
    expect(besiegersOf(gone(shown('Wei', 'Wu', 'Wei', 'Wu'), 'seat-d'), 'seat-b')).toEqual(['seat-a', 'seat-c']);
    expect(besiegersOf(gone(shown('Wei', 'Wu', 'Wei', 'Wu'), 'seat-b'), 'seat-b')).toBeNull();
    expect(besiegersOf(gone(shown('Shu', 'Wei', 'Qun', 'Wei'), 'seat-c'), 'seat-a')).toEqual(['seat-d', 'seat-b']);
  });

  it('is null with two players left: One neighbour is not two', () => {
    expect(besiegersOf(shown('Wei', 'Shu'), 'seat-b')).toBeNull();
    expect(besiegersOf(lured(shown('Wei', 'Shu', 'Wei'), 'seat-c'), 'seat-b')).toBeNull();
  });
});
