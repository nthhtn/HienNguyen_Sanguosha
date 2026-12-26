import type { GameState } from 'engine';
import { isChained } from 'engine';
import { card, handIds, harness, ids, registry, seat, table, TableOptions } from '../generals/skills.testing';
import { packCardData } from '../packs';
import { isRecastPlay } from './chains';

// Fight Together (spec "Fight Together"): all players of big Kingdoms, or all of small ones; each
// unchained one becomes chained, each chained one draws 1. Or Recast: discard it, draw 1.
const { legal, play, pass, respond } = harness();

// Seats a and b Wei (big), c Shu (small), d hidden; seat-a plays.
const fourSeats = (o: TableOptions = {}, more: Record<string, ReturnType<typeof card>[]> = {}) =>
  table(
    { 'seat-a:hand': [card('ft', 'fight-together', 'spade', 12)], drawPile: [card('d1', 'shan', 'heart', 1), card('d2', 'shan', 'heart', 2)], ...more },
    {
      kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun' },
      generals: { 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo', false] },
      ...o,
    }
  );
const chain = (s: GameState, ...seatIds: string[]): GameState => ({ ...s, seats: s.seats.map((x) => (seatIds.includes(x.id) ? { ...x, chained: true as const } : x)) });
const offers = (s: GameState) => legal(s, 'seat-a').flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === 'ft' ? [a.targets] : []));
const chained = (s: GameState) => s.seats.filter((x) => isChained(s, x.id)).map((x) => x.id);
const passAll = (s: GameState): GameState => {
  while (s.pendingResponse) s = pass(s);
  return s;
};

describe('Fight Together', () => {
  it('is a registered Tool that may be Recast, under the pack’s name', () => {
    expect(registry.cards.get('fight-together')).toMatchObject({ id: 'fight-together', category: 'tool', recastable: true, name: packCardData('fight-together')!.name });
  });

  it('offers the Recast, the big Kingdoms and the small ones', () => {
    expect(offers(fourSeats())).toEqual([[], [seat('seat-a'), seat('seat-b')], [seat('seat-c')]]);
  });

  it('with no big Kingdom only the Recast is offered', () => {
    const s = fourSeats({ kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Qun' } });
    expect(offers(s)).toEqual([[]]);
  });

  it('a conversion is offered no Recast', () => {
    const lists = registry.cards.get('fight-together')!.legalPlayTargets!(
      fourSeats(),
      { seatId: 'seat-a', cardInstanceId: 'ft', via: { cards: 1, fromHandOnly: true } },
      registry
    );
    expect(lists).toEqual([[seat('seat-a'), seat('seat-b')], [seat('seat-c')]]);
  });

  it('chains the unchained; a chained target stays chained and draws 1', () => {
    const s = play(chain(fourSeats(), 'seat-b'), 'ft', 'seat-a', 'seat-b');
    expect(s.pendingResponse).toBeNull();
    expect(chained(s)).toEqual(['seat-a', 'seat-b']);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(handIds(s, 'seat-b')).toEqual(['d1']);
    expect(ids(s, 'discardPile')).toEqual(['ft']);
  });

  it('a small-Kingdom wearer of Iron Armor is not chained and draws nothing', () => {
    const s = play(fourSeats({}, { 'seat-c:equip': [card('ia', 'iron-armor', 'spade', 2)] }), 'ft', 'seat-c');
    expect(chained(s)).toEqual([]);
    expect(handIds(s, 'seat-c')).toEqual([]);
  });

  it('the Recast discards it and draws 1, asking no Wuxie', () => {
    const s = play(fourSeats({}, { 'seat-d:hand': [card('w', 'wuxie', 'spade', 13)] }), 'ft');
    expect(s.pendingResponse).toBeNull();
    expect(ids(s, 'discardPile')).toEqual(['ft']);
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
    expect(chained(s)).toEqual([]);
    expect(isRecastPlay('fight-together', [])).toBe(true);
  });

  it('a Wuxie on one target stops only that one', () => {
    let s = play(fourSeats({}, { 'seat-d:hand': [card('w', 'wuxie', 'spade', 13)] }), 'ft', 'seat-a', 'seat-b');
    expect(s.pendingResponse).toMatchObject({ reason: { kind: 'wuxie', target: { seatId: 'seat-a' } } });
    s = passAll(respond(s, 'w'));
    expect(chained(s)).toEqual(['seat-b']);
  });

  it('Wuxie Kingdom stops the whole Kingdom', () => {
    let s = play(fourSeats({}, { 'seat-d:hand': [card('wk', 'wuxie-guo', 'club', 13)] }), 'ft', 'seat-a', 'seat-b');
    expect(s.pendingResponse).toMatchObject({ reason: { kind: 'wuxie', target: { seatId: 'seat-a' } } });
    s = passAll(respond(s, 'wk'));
    expect(chained(s)).toEqual([]);
  });

  it('a user with no Kingdom shown may play it at either group', () => {
    const o: TableOptions = {
      kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Shu' },
      generals: { 'seat-a': ['filler-xu-huang', 'filler-dong-zhuo', false] },
    };
    const s = fourSeats(o);
    expect(offers(s)).toEqual([[], [seat('seat-b'), seat('seat-c')], [seat('seat-d')]]);
    expect(chained(play(s, 'ft', 'seat-b', 'seat-c'))).toEqual(['seat-b', 'seat-c']);
    expect(chained(play(s, 'ft', 'seat-d'))).toEqual(['seat-d']);
  });

  it('a target eliminated during an earlier target’s Wuxie window is skipped', () => {
    let s = play(fourSeats({}, { 'seat-d:hand': [card('w', 'wuxie', 'spade', 13)] }), 'ft', 'seat-a', 'seat-b');
    s = { ...s, seats: s.seats.map((x) => (x.id === 'seat-b' ? { ...x, eliminated: true } : x)) };
    s = passAll(s);
    expect(chained(s)).toEqual(['seat-a']);
  });

  it('a chained target eliminated during its own Wuxie window draws nothing', () => {
    let s = play(chain(fourSeats({}, { 'seat-d:hand': [card('w', 'wuxie', 'spade', 13)] }), 'seat-c'), 'ft', 'seat-c');
    s = { ...s, seats: s.seats.map((x) => (x.id === 'seat-c' ? { ...x, eliminated: true } : x)) };
    s = passAll(s);
    expect(handIds(s, 'seat-c')).toEqual([]);
  });

  it('leaves out a target it cannot affect (Curtain: a black Tool)', () => {
    const s = fourSeats({ generals: { 'seat-b': ['jia-xu', 'filler-dong-zhuo'], 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo', false] } });
    expect(offers(s)).toEqual([[], [seat('seat-a')], [seat('seat-c')]]);
  });

  it('does not offer a group left empty, which would read as the Recast', () => {
    const s = fourSeats({ generals: { 'seat-c': ['jia-xu', 'filler-dong-zhuo'], 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo', false] } });
    expect(offers(s)).toEqual([[], [seat('seat-a'), seat('seat-b')]]);
  });
});
