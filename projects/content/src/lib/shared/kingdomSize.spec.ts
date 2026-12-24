import { bigKingdoms, kingdomSize, seatsOfSize } from './kingdom';
import { buildContentRegistry } from '../registry';
import { card, table } from '../generals/skills.testing';
import type { TableOptions } from '../generals/skills.testing';
import type { GameState, Seat } from 'engine';

const registry = buildContentRegistry();
const KINGDOMS = { W: 'Wei', S: 'Shu', U: 'Wu', Q: 'Qun', h: 'Wei', A: 'Wei' } as const;

/** One seat per word of `table`: a shown Wei, Shu, Wu or Qun seat (W S U Q), a hidden one (h) or a shown Ambitionist (A); † is eliminated. Ids are the positions. */
function tableOf(table: string): GameState {
  const seats = table.split(' ').map((word, index): Seat => {
    const letter = word[0] as keyof typeof KINGDOMS;
    const revealed = letter !== 'h';
    return {
      id: `${index}`, index, kingdom: KINGDOMS[letter],
      ...(letter === 'A' ? { allegiance: 'ambitionist' as const } : {}),
      generals: { main: { generalDefinitionId: 'g1', revealed }, deputy: { generalDefinitionId: 'g2', revealed } },
      combinedHp: 5, maxCombinedHp: 5,
      hand: { zoneId: `${index}:hand` }, equipped: { zoneId: `${index}:equip` }, judgment: { zoneId: `${index}:judgment` },
      eliminated: word.endsWith('†'),
    };
  });
  return {
    seats, players: [],
    turn: { turnNumber: 1, ownerSeatId: '0', extraTurnStack: [] },
    phase: 'Play', zones: [], pendingResponse: null, log: [],
    rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  };
}

describe('Big and small Kingdoms', () => {
  it.each([
    ['W W S h', ['Wei'], ['0', '1'], ['2']],
    ['W W S S Q', ['Shu', 'Wei'], ['0', '1', '2', '3'], ['4']],
    ['W S U Q', [], [], []],
    ['h h h h', [], [], []],
    ['W W A A', ['Wei'], ['0', '1'], ['2', '3']],
    ['W W† S S', ['Shu'], ['2', '3'], ['0']],
    ['W W† S U', [], [], []],
  ])('%s', (table, big, bigSeats, smallSeats) => {
    const state = tableOf(table);
    expect([...bigKingdoms(state, registry)].sort()).toEqual(big);
    expect(seatsOfSize(state, 'big', '0', registry)).toEqual(bigSeats);
    expect(seatsOfSize(state, 'small', '0', registry)).toEqual(smallSeats);
    for (const { id, eliminated } of state.seats) {
      if (eliminated) continue;
      const expected = bigSeats.includes(id) ? 'big' : smallSeats.includes(id) ? 'small' : null;
      expect(kingdomSize(state, id, registry)).toBe(expected);
    }
  });

  it('two Ambitionists are two small groups, not one Kingdom of two', () => {
    const state = tableOf('A A S');
    expect(bigKingdoms(state, registry).size).toBe(0);
    expect(kingdomSize(state, '0', registry)).toBeNull();
  });

  it('lists seats of a size in turn order from a seat in the middle of the table', () => {
    const state = tableOf('W S W S Q h W†');
    expect(seatsOfSize(state, 'big', '2', registry)).toEqual(['2', '3', '0', '1']);
    expect(seatsOfSize(state, 'small', '5', registry)).toEqual(['4']);
  });

  it('has no size for a seat out of play', () => {
    expect(kingdomSize(tableOf('W W S W†'), '3', registry)).toBeNull();
  });

  describe('with Jade Seal worn', () => {
    // seat-a and seat-b are Wei, seat-c (the wearer) Shu, seat-d Wu, all shown unless told otherwise.
    const tableWith = (o: TableOptions = {}) =>
      table({ 'seat-c:equip': [card('js', 'jade-seal', 'club', 1)] }, { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Wu' }, ...o });
    const withWearer = (change: Partial<Seat>): GameState => {
      const state = tableWith();
      return { ...state, seats: state.seats.map((s) => (s.id === 'seat-c' ? { ...s, ...change } : s)) };
    };

    it('the wearer’s Kingdom is the only big one, even with one member', () => {
      const state = tableWith();
      expect(bigKingdoms(state, registry)).toEqual(new Set(['Shu']));
      expect(['seat-a', 'seat-b', 'seat-c', 'seat-d'].map((id) => kingdomSize(state, id, registry))).toEqual(['small', 'small', 'big', 'small']);
    });

    it('does nothing while both its wearer’s Generals are hidden', () => {
      const state = tableWith({ generals: { 'seat-c': ['filler-xu-huang', 'filler-dong-zhuo', false] } });
      expect(bigKingdoms(state, registry)).toEqual(new Set(['Wei']));
      expect(kingdomSize(state, 'seat-c', registry)).toBeNull();
    });

    it('an Ambitionist wearer alone is big', () => {
      expect(bigKingdoms(withWearer({ allegiance: 'ambitionist' }), registry)).toEqual(new Set(['ambitionist:seat-c']));
    });

    it('does nothing once its wearer is eliminated', () => {
      expect(bigKingdoms(withWearer({ eliminated: true }), registry)).toEqual(new Set(['Wei']));
    });
  });
});
