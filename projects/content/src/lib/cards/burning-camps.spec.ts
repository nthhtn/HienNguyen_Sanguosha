import type { GameState, Kingdom } from 'engine';
import { card, harness, kwMode, registry, seat, table, TableOptions } from '../generals/skills.testing';

// Burning Camps (spec "Burning Camps"): 1 fire damage to the next player and everyone in the same formation as them.
const { legal, play, pass, respond } = harness(kwMode);

const kingdoms = (...ks: Kingdom[]) => Object.fromEntries(ks.map((k, i) => [`seat-${'abcdef'[i]}`, k]));
const camps = (o: TableOptions, more: Record<string, ReturnType<typeof card>[]> = {}) => table({ 'seat-a:hand': [card('bc', 'burning-camps', 'spade', 4)], ...more }, o);
const offers = (s: GameState) => legal(s, 'seat-a').flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === 'bc' ? [a.targets.map((t) => t.seatId)] : []));
const hp = (s: GameState) => s.seats.map((x) => x.combinedHp);

describe('Burning Camps', () => {
  it('targets the next player’s formation', () => {
    expect(offers(camps({ kingdoms: kingdoms('Shu', 'Wei', 'Wei', 'Qun') }))).toEqual([['seat-b', 'seat-c']]);
    expect(offers(camps({ kingdoms: kingdoms('Shu', 'Wei', 'Wu', 'Wei') }))).toEqual([['seat-b']]);
  });

  it('includes its user, first, when they are in that row', () => {
    expect(offers(camps({ kingdoms: kingdoms('Wei', 'Wei', 'Wei', 'Qun') }))).toEqual([['seat-a', 'seat-b', 'seat-c']]);
    expect(offers(camps({ kingdoms: kingdoms('Wei', 'Wei', 'Shu', 'Wei') }))).toEqual([['seat-a', 'seat-b', 'seat-d']]);
  });

  it('passes over a lured next player', () => {
    const s = camps({ kingdoms: kingdoms('Shu', 'Qun', 'Wei', 'Wei') });
    expect(offers({ ...s, turn: { ...s.turn, away: ['seat-b'] } })).toEqual([['seat-c', 'seat-d']]);
  });

  it('leaves out a player black Tools cannot target, and burns the rest', () => {
    const generals = { 'seat-b': ['jia-xu', 'filler-dong-zhuo'] as [string, string] };
    expect(offers(camps({ kingdoms: kingdoms('Shu', 'Qun', 'Qun', 'Wei'), generals }))).toEqual([['seat-c']]);
    expect(offers(camps({ kingdoms: kingdoms('Shu', 'Qun', 'Wu', 'Wei'), generals }))).toEqual([]);
  });

  it('has no effect on Kingdom Wars Jia Xu (Behind the Curtain), and burns the rest', () => {
    const s = camps({ kingdoms: kingdoms('Shu', 'Qun', 'Qun', 'Wei'), generals: { 'seat-b': ['kingdomWars:jia-xu', 'filler-dong-zhuo'] } });
    expect(hp(play(s, 'bc', 'seat-b', 'seat-c'))).toEqual([4, 4, 3, 4]);
  });

  it('deals each 1 fire damage from the user', () => {
    const s = play(camps({ kingdoms: kingdoms('Wei', 'Wei', 'Wei', 'Qun') }), 'bc', 'seat-a', 'seat-b', 'seat-c');
    expect(hp(s)).toEqual([3, 3, 3, 4]);
    const damage = s.log.flatMap((e) => (e.kind === 'DamageDealtEvent' ? [e.damage] : []));
    expect(damage.map((d) => d.target)).toEqual([seat('seat-a'), seat('seat-b'), seat('seat-c')]);
    for (const d of damage) expect(d).toMatchObject({ source: seat('seat-a'), amount: 1, nature: 'fire', cause: { card: { as: 'burning-camps' }, cardInstanceId: 'bc' } });
  });

  it('a Wuxie saves one target only', () => {
    let s = play(camps({ kingdoms: kingdoms('Shu', 'Wei', 'Wei', 'Qun') }, { 'seat-d:hand': [card('w', 'wuxie')] }), 'bc', 'seat-b', 'seat-c');
    s = respond(s, 'w');
    while (s.pendingResponse) s = pass(s);
    expect(hp(s)).toEqual([4, 4, 3, 4]);
  });

  it('does nothing to a player wearing Iron Armor', () => {
    const s = play(camps({ kingdoms: kingdoms('Shu', 'Wei', 'Wei', 'Qun') }, { 'seat-b:equip': [card('ia', 'iron-armor')] }), 'bc', 'seat-b', 'seat-c');
    expect(hp(s)).toEqual([4, 4, 3, 4]);
  });

  it('a player who joins the row while it resolves is not burned', () => {
    // seat-c is hidden Wei: revealing changes the row, not the targets the card was played at.
    const s = camps({ kingdoms: kingdoms('Shu', 'Wei', 'Wei', 'Qun'), generals: { 'seat-c': ['filler-xu-huang', 'filler-dong-zhuo', false] } }, { 'seat-d:hand': [card('w', 'wuxie')] });
    expect(offers(s)).toEqual([['seat-b']]);
    const open = play(s, 'bc', 'seat-b');
    const shown = { ...open, seats: open.seats.map((x) => (x.id === 'seat-c' ? { ...x, generals: { main: { ...x.generals!.main!, revealed: true }, deputy: x.generals!.deputy } } : x)) };
    expect(hp(pass(shown))).toEqual([4, 3, 4, 4]);
  });

  it('is a registered Tool', () => {
    expect(registry.cards.get('burning-camps')).toMatchObject({ category: 'tool', name: 'Burning Camps' });
  });
});
