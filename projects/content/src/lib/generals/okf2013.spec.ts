import type { GameState } from 'engine';
import { card, harness, handIds, hp, ids, kwMode, table, askedAbout } from './skills.testing';

const h = harness();
const cc = { generals: { 'seat-a': ['cao-chong', 'filler-dong-zhuo'] as [string, string] } };
const hit = (target: string, amount = 1) => [{ kind: 'DamageEffect' as const, damage: { source: { kind: 'seat' as const, seatId: 'seat-b' }, target: { kind: 'seat' as const, seatId: target }, amount, nature: 'normal' as const } }];

describe('Cao Chong: Weigh the Elephant', () => {
  // The top 4 cards have ranks 4, 6, 2 and 11 (Jack); more cards sit below them.
  const top = [card('c4', 'shan', 'spade', 4), card('c6', 'shan', 'heart', 6), card('c2', 'shan', 'club', 2), card('cj', 'shan', 'diamond', 11)];
  const pile = [...top, card('x1', 'shan', 'diamond', 9), card('x2', 'shan', 'club', 9)];
  const damaged = (o: Parameters<typeof table>[1] = {}, amount = 1) => h.run(table({ drawPile: pile }, { ...cc, ...o }), hit('seat-a', amount));
  const optionIds = (s: GameState) => s.pendingChoice!.options.map((o) => o.id);
  const disabled = (s: GameState) => s.pendingChoice!.options.filter((o) => o.disabled).map((o) => o.id);

  it('is asked after he is damaged, and declining reveals nothing', () => {
    const s = damaged();
    expect(askedAbout(s)).toBe('weigh-the-elephant');
    const declined = h.decline(s);
    expect(handIds(declined, 'seat-a')).toEqual([]);
    expect(ids(declined, 'drawPile')).toHaveLength(6);
  });

  it('is not asked when another seat is damaged', () => {
    expect(askedAbout(h.run(table({ drawPile: pile }, cc), hit('seat-b')))).toBeNull();
  });

  it('reveals 4 cards and offers each of them, plus Done', () => {
    const s = h.use(damaged());
    expect(optionIds(s)).toEqual(['c4', 'c6', 'c2', 'cj', 'done']);
    expect(disabled(s)).toEqual([]);
  });

  it('picks one at a time: a card that would bring the sum to 13 is greyed out', () => {
    let s = h.choose(h.use(damaged()), 'c4');
    expect(disabled(s)).toEqual(['cj']);
    s = h.choose(s, 'c6');
    expect(disabled(s)).toEqual(['cj']);
    expect(handIds(s, 'seat-a')).toEqual(['c4', 'c6']);
  });

  it('keeps the picked cards and discards the rest once nothing more fits (4 + 6 + 2 = 12)', () => {
    let s = h.use(damaged());
    for (const id of ['c4', 'c6', 'c2']) s = h.choose(s, id);
    expect(s.pendingChoice).toBeFalsy();
    expect(handIds(s, 'seat-a').sort()).toEqual(['c2', 'c4', 'c6']);
    expect(ids(s, 'discardPile')).toEqual(['cj']);
    expect(ids(s, 'drawPile')).toEqual(['x1', 'x2']);
  });

  it('picking the Jack ends the picks at once: nothing else fits under 13', () => {
    const s = h.choose(h.use(damaged()), 'cj');
    expect(s.pendingChoice).toBeFalsy();
    expect(handIds(s, 'seat-a')).toEqual(['cj']);
    expect(ids(s, 'discardPile').sort()).toEqual(['c2', 'c4', 'c6']);
  });

  it('Done after one pick keeps that card and discards the rest', () => {
    const s = h.choose(h.choose(h.use(damaged()), 'c4'), 'done');
    expect(handIds(s, 'seat-a')).toEqual(['c4']);
    expect(ids(s, 'discardPile').sort()).toEqual(['c2', 'c6', 'cj']);
  });

  it('Done with nothing picked discards all 4', () => {
    const s = h.choose(h.use(damaged()), 'done');
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(ids(s, 'discardPile').sort()).toEqual(['c2', 'c4', 'c6', 'cj']);
  });

  it('is once per damage event: 2 damage from one hit is one ask', () => {
    let s = h.use(damaged({}, 2));
    expect(hp(s, 'seat-a')).toBe(2);
    s = h.choose(s, 'done');
    expect(askedAbout(s)).toBeNull();
  });

  it('counts the rank of a face card as J 11, Q 12, K 13: a King never fits', () => {
    const king = h.use(h.run(table({ drawPile: [card('k', 'shan', 'spade', 13), card('a', 'shan', 'heart', 1), card('b', 'shan', 'club', 5), card('d', 'shan', 'club', 5)] }, cc), hit('seat-a')));
    expect(disabled(king)).toEqual(['k']);
  });
});

describe('Cao Chong: Benevolence', () => {
  // Dying rounds are the mode's: Guozhan's triggers stand in for them.
  const kw = harness(kwMode);
  const cards = { 'seat-a:hand': [card('h1', 'shan', 'heart', 3), card('h2', 'sha', 'spade', 7), card('h3', 'peach', 'heart', 4)], 'seat-b:hand': [card('b1', 'shan', 'club', 2)] };
  const o = { ...cc, hp: { 'seat-b': 1 }, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const };
  const lethal = (s: GameState) => kw.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-c' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal' } }]);
  const faceDown = (s: GameState, id: string) => !!s.seats.find((x) => x.id === id)!.faceDown;

  it('is asked as another seat\'s dying round starts', () => {
    expect(askedAbout(lethal(table(cards, o)))).toBe('benevolence');
  });

  it('using it: his whole hand goes to the dying seat, he turns face down, it recovers 1 HP', () => {
    const s = kw.use(lethal(table(cards, o)));
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(handIds(s, 'seat-b').sort()).toEqual(['b1', 'h1', 'h2', 'h3']);
    expect(faceDown(s, 'seat-a')).toBe(true);
    expect(hp(s, 'seat-b')).toBe(1);
    expect(s.log.some((e) => e.kind === 'SeatSavedEvent' && e.seatId === 'seat-b')).toBe(true);
  });

  it('declining leaves his hand and the dying round goes on', () => {
    const s = kw.decline(lethal(table(cards, o)));
    expect(handIds(s, 'seat-a')).toHaveLength(3);
    expect(faceDown(s, 'seat-a')).toBe(false);
    expect(hp(s, 'seat-b')).toBe(0);
  });

  it('is not asked with an empty hand', () => {
    expect(askedAbout(lethal(table({ 'seat-b:hand': [card('b1', 'shan', 'club', 2)] }, o)))).toBeNull();
  });

  it('is not asked on his own dying round', () => {
    const own = kw.run(table(cards, { ...o, hp: { 'seat-a': 1 } }), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-c' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
    expect(askedAbout(own)).not.toBe('benevolence');
  });

  it('equipment stays: only hand cards are given', () => {
    const s = kw.use(lethal(table({ ...cards, 'seat-a:equip': [card('w', 'zhuge-crossbow', 'club', 1)] }, o)));
    expect(ids(s, 'seat-a:equip')).toEqual(['w']);
  });

  it('a face-down Cao Chong turns face up (turn-over toggles)', () => {
    const start = table(cards, o);
    const down = { ...start, seats: start.seats.map((x) => (x.id === 'seat-a' ? { ...x, faceDown: true as const } : x)) } as GameState;
    const s = kw.use(lethal(down));
    expect(faceDown(s, 'seat-a')).toBe(false);
  });
});

describe('Guo Huai: Refined Strategy', () => {
  const gh = { generals: { 'seat-a': ['guo-huai', 'filler-dong-zhuo'] as [string, string] } };
  const tools = (n: number) => Array.from({ length: n }, (_, i) => card(`t${i}`, 'draw-two', 'heart', 3 + i));
  // He plays `n` Draw Two in his Play Phase at `hpA` HP, then ends the phase: the Discard Phase starts.
  const endOfPlay = (n: number, hpA: number) => {
    let s = table({ 'seat-a:hand': tools(n), drawPile: Array.from({ length: 20 }, (_, i) => card(`p${i}`, 'shan', 'club', 2)) }, { ...gh, hp: { 'seat-a': hpA } });
    for (let i = 0; i < n; i++) s = h.play(s, `t${i}`);
    return h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
  };

  it('is asked at the start of his Discard Phase when he used at least X cards (X is his HP)', () => {
    expect(askedAbout(endOfPlay(2, 2))).toBe('refined-strategy');
    expect(askedAbout(endOfPlay(3, 2))).toBe('refined-strategy');
  });

  it('is not asked with fewer cards used than his HP', () => {
    expect(askedAbout(endOfPlay(1, 2))).toBeNull();
  });

  it('using it draws 2 cards', () => {
    const before = handIds(endOfPlay(2, 2), 'seat-a').length;
    const s = h.use(endOfPlay(2, 2));
    expect(handIds(s, 'seat-a')).toHaveLength(before + 2);
  });

  it('declining draws nothing', () => {
    const before = handIds(endOfPlay(2, 2), 'seat-a').length;
    const s = h.decline(endOfPlay(2, 2));
    expect(handIds(s, 'seat-a')).toHaveLength(before);
  });

  it('is not asked in another seat\'s Discard Phase', () => {
    let s = table({ 'seat-b:hand': tools(2) }, { ...gh, owner: 'seat-b', hp: { 'seat-a': 1 } });
    for (let i = 0; i < 2; i++) s = h.play(s, `t${i}`);
    s = h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-b' });
    expect(askedAbout(s)).toBeNull();
  });
});
