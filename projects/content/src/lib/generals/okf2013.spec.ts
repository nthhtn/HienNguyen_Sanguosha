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
    const s = kw.use(lethal(table({ ...cards, 'seat-a:equip': [card('w', 'crossbow', 'club', 1)] }, o)));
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

describe('Man Chong: Corporal Punishment', () => {
  const mc = { generals: { 'seat-a': ['man-chong', 'filler-dong-zhuo'] as [string, string] } };
  const mine = [card('m1', 'sha', 'spade', 5), card('m2', 'sha', 'club', 6), card('m3', 'draw-two', 'heart', 3)];
  const theirs = [card('b1', 'shan', 'heart', 2), card('b2', 'draw-two', 'heart', 4), card('b3', 'crossbow', 'club', 1)];
  const pile = Array.from({ length: 10 }, (_, i) => card(`p${i}`, 'shan', 'club', 2));
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}) => table({ 'seat-a:hand': mine, 'seat-b:hand': theirs, drawPile: pile, ...cards }, mc);
  // He picks seat-b then the cards `discard`.
  const used = (discard: string[], cards: Record<string, ReturnType<typeof card>[]> = {}) => {
    let s = h.useSkill(start(cards), 'seat-a', 'corporal-punishment');
    s = h.select(s, 'seat-b');
    return h.select(s, ...discard);
  };

  it('is offered with a hand card and another seat, once per turn', () => {
    const s = start();
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'corporal-punishment')).toBe(true);
    const again = used(['m1']);
    const next = h.choose(again, 'corporal-flip');
    expect(h.legal(next, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'corporal-punishment')).toBe(false);
  });

  it('is not offered with an empty hand', () => {
    expect(h.legal(table({ 'seat-b:hand': theirs }, mc), 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'corporal-punishment')).toBe(false);
  });

  it('discards his cards and lets the target choose: another type, or turn over and draw X', () => {
    const s = used(['m1', 'm2']);
    expect(ids(s, 'discardPile').sort()).toEqual(['m1', 'm2']);
    expect(s.pendingChoice!.seatId).toBe('seat-b');
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['corporal-discard', 'corporal-flip']);
    expect(s.pendingChoice!.options[1].shows).toEqual({ kind: 'label', text: 'Turn Over and Draw 2 Cards' });
  });

  it('choosing to discard offers only cards of another type than every type he discarded', () => {
    const s = h.choose(used(['m1', 'm2']), 'corporal-discard');
    // He discarded Basic cards; Shan is Basic, so the Tool and the Equipment card are eligible.
    expect(s.pendingSelection!.eligibleIds.sort()).toEqual(['b2', 'b3']);
    const after = h.select(s, 'b2');
    expect(handIds(after, 'seat-b')).toHaveLength(2);
    expect(after.seats.find((x) => x.id === 'seat-b')!.faceDown).toBeFalsy();
  });

  it('choosing to flip turns the target over and draws X cards', () => {
    const s = h.choose(used(['m1', 'm2']), 'corporal-flip');
    expect(s.seats.find((x) => x.id === 'seat-b')!.faceDown).toBe(true);
    expect(handIds(s, 'seat-b')).toHaveLength(5);
  });

  it('with no card of another type the target has no choice: it turns over and draws', () => {
    const s = used(['m1'], { 'seat-b:hand': [card('b1', 'shan', 'heart', 2)] });
    expect(s.pendingChoice).toBeFalsy();
    expect(s.seats.find((x) => x.id === 'seat-b')!.faceDown).toBe(true);
    expect(handIds(s, 'seat-b')).toHaveLength(2);
  });

  it('discarding all three types leaves nothing that differs', () => {
    const s = used(['m1', 'm3'], { 'seat-a:hand': [...mine, card('m4', 'crossbow', 'club', 2)] });
    expect(s.pendingChoice).toBeTruthy();
  });

  it('a face-down target turns face up (turn-over toggles)', () => {
    const base = start();
    const down = { ...base, seats: base.seats.map((x) => (x.id === 'seat-b' ? { ...x, faceDown: true as const } : x)) } as GameState;
    let s = h.useSkill(down, 'seat-a', 'corporal-punishment');
    s = h.select(h.select(s, 'seat-b'), 'm1', 'm2');
    s = h.choose(s, 'corporal-flip');
    expect(s.seats.find((x) => x.id === 'seat-b')!.faceDown).toBeFalsy();
  });
});

describe('Man Chong: Defense Strategy', () => {
  const mc = { generals: { 'seat-a': ['man-chong', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-a': 2 } };
  const cards = { 'seat-a:hand': [card('m1', 'sha', 'spade', 5)], 'seat-b:hand': [card('b1', 'draw-two', 'heart', 4)], 'seat-b:equip': [card('b2', 'crossbow', 'club', 1)] };
  const damaged = (o: Record<string, ReturnType<typeof card>[]> = cards) => h.run(table(o, mc), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);

  it('is asked after damage from another seat when he holds a hand card', () => {
    expect(askedAbout(damaged())).toBe('defense-strategy');
  });

  it('is not asked with an empty hand, with no source, or from his own damage', () => {
    expect(askedAbout(damaged({ 'seat-b:hand': cards['seat-b:hand'] }))).toBeNull();
    const none = h.run(table(cards, mc), [{ kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
    expect(askedAbout(none)).toBeNull();
    const own = h.run(table(cards, mc), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
    expect(askedAbout(own)).toBeNull();
  });

  it('shows a hand card, then the source chooses: discard another type (hand or equipment) or let him recover', () => {
    const s = h.select(h.use(damaged()), 'm1');
    expect(s.pendingChoice!.seatId).toBe('seat-b');
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['defense-discard', 'defense-recover']);
    // The shown card is a Basic: the Tool in hand and the Equipment card both differ.
    const discard = h.choose(s, 'defense-discard');
    expect(discard.pendingSelection!.eligibleIds.sort()).toEqual(['b1', 'b2']);
    const after = h.select(discard, 'b2');
    expect(ids(after, 'seat-b:equip')).toEqual([]);
    expect(hp(after, 'seat-a')).toBe(1);
  });

  it('letting him recover heals 1 HP', () => {
    const s = h.choose(h.select(h.use(damaged()), 'm1'), 'defense-recover');
    expect(hp(s, 'seat-a')).toBe(2);
  });

  it('with no card of another type the source cannot discard: he recovers', () => {
    const s = h.select(h.use(damaged({ 'seat-a:hand': [card('m1', 'sha', 'spade', 5)], 'seat-b:hand': [card('b1', 'shan', 'heart', 2)] })), 'm1');
    expect(s.pendingChoice).toBeFalsy();
    expect(hp(s, 'seat-a')).toBe(2);
  });

  it('declining shows nothing', () => {
    const s = h.decline(damaged());
    expect(hp(s, 'seat-a')).toBe(1);
    expect(s.pendingChoice).toBeFalsy();
  });
});

describe('Guan Ping: Dragon Roar', () => {
  const gp = { generals: { 'seat-a': ['filler-dong-zhuo', 'filler-dong-zhuo'] as [string, string], 'seat-b': ['guan-ping', 'filler-dong-zhuo'] as [string, string] } };
  const shas = [card('s1', 'sha', 'heart', 5), card('s2', 'sha', 'spade', 6), card('s3', 'sha', 'diamond', 7)];
  const start = (hands: Record<string, ReturnType<typeof card>[]> = {}) =>
    table({ 'seat-a:hand': shas, 'seat-b:hand': [card('g1', 'draw-two', 'club', 2), card('g2', 'shan', 'club', 3)], drawPile: Array.from({ length: 10 }, (_, i) => card(`p${i}`, 'shan', 'club', 2)), ...hands }, { ...gp, seats: 4 });
  const pile10 = Array.from({ length: 10 }, (_, i) => card(`q${i}`, 'shan', 'club', 2));
  const shaPlays = (s: GameState) => h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction' && shas.some((c) => c.instanceId === a.cardInstanceId));
  // seat-a plays a Sha at seat-c; seat-c passes (takes the hit).
  const play = (s: GameState, id: string) => h.play(s, id, 'seat-d');

  it('is asked after another seat plays a Sha in its own Play Phase', () => {
    expect(askedAbout(play(start(), 's1'))).toBe('dragon-roar');
  });

  it('is not asked when he has no card at all', () => {
    expect(askedAbout(play(start({ 'seat-b:hand': [] }), 's1'))).toBeNull();
  });

  it('discarding a card lets the user play another Sha (the limit is otherwise 1)', () => {
    // Without Guan Ping at the table the second Sha is not offered.
    const plain = h.pass(h.play(table({ 'seat-a:hand': shas, drawPile: pile10 }, {}), 's1', 'seat-d'));
    expect(shaPlays(plain)).toHaveLength(0);
    let s = h.use(play(start(), 's1'));
    s = h.select(s, 'g2');
    s = h.pass(s);
    expect(shaPlays(s).length).toBeGreaterThan(0);
  });

  it('a red Sha draws 1 card for Guan Ping, a black one does not', () => {
    const red = h.select(h.use(play(start(), 's1')), 'g2');
    expect(handIds(red, 'seat-b')).toHaveLength(2);
    const black = h.select(h.use(play(start(), 's2')), 'g2');
    expect(handIds(black, 'seat-b')).toHaveLength(1);
  });

  it('declining discards nothing', () => {
    const s = h.decline(play(start(), 's1'));
    expect(handIds(s, 'seat-b')).toHaveLength(2);
  });
});

describe('Liu Feng: Fallen Heir', () => {
  const lf = { generals: { 'seat-a': ['liu-feng', 'filler-dong-zhuo'] as [string, string] }, owner: 'seat-d', phase: 'Play' as const };
  const hands = { 'seat-b:hand': [card('b1', 'shan', 'heart', 2), card('b2', 'sha', 'spade', 9)], 'seat-b:equip': [card('bw', 'crossbow', 'club', 1)], 'seat-c:hand': [card('c1', 'peach', 'heart', 4)] };
  // seat-d ends its turn: seat-a's Start Phase begins.
  const started = (cards: Record<string, ReturnType<typeof card>[]> = hands) => h.act(table(cards, lf), { kind: 'EndPhaseAction', seatId: 'seat-d' });
  const stash = (s: GameState) => ids(s, 'seat-a:stash');

  it('is asked at the start of his Start Phase when another seat holds a card', () => {
    expect(askedAbout(started())).toBe('fallen-heir');
    expect(askedAbout(started({}))).toBeNull();
  });

  it('takes 1 card from each of up to 2 seats: a worn card he picks, a hand card at random', () => {
    let s = h.select(h.use(started()), 'seat-b', 'seat-c');
    expect(s.pendingChoice!.options.map((o) => o.id).sort()).toEqual(['bw', 'hand']);
    s = h.choose(s, 'bw');
    expect(stash(s)).toEqual(['bw']);
    s = h.choose(s, 'hand');
    expect(stash(s).sort()).toEqual(['bw', 'c1']);
    expect(handIds(s, 'seat-c')).toEqual([]);
  });

  it('declining takes nothing', () => {
    expect(stash(h.decline(started()))).toEqual([]);
  });
});

describe('Liu Feng: the Betrayal attack', () => {
  const lf = { generals: { 'seat-a': ['liu-feng', 'filler-dong-zhuo'] as [string, string] }, owner: 'seat-b' };
  const base = (cards: Record<string, ReturnType<typeof card>[]> = {}) =>
    table({ 'seat-a:stash': [card('n1', 'shan', 'heart', 2), card('n2', 'sha', 'spade', 9), card('n3', 'peach', 'heart', 4)], drawPile: Array.from({ length: 8 }, (_, i) => card(`p${i}`, 'shan', 'club', 2)), ...cards }, lf);
  const offered = (s: GameState, seat = 'seat-b') => h.legal(s, seat).some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'fallen-heir');

  it('is offered to another seat in its Play Phase with 2 Betrayals, never to him', () => {
    expect(offered(base())).toBe(true);
    expect(offered({ ...base(), turn: { ...base().turn, ownerSeatId: 'seat-a' } } as GameState, 'seat-a')).toBe(false);
  });

  it('is not offered with fewer than 2 Betrayals', () => {
    expect(offered(base({ 'seat-a:stash': [card('n1', 'shan', 'heart', 2)] }))).toBe(false);
  });

  it('is not offered out of attack range', () => {
    const far = table({ 'seat-a:stash': [card('n1', 'shan', 'heart', 2), card('n2', 'sha', 'spade', 9)] }, { ...lf, owner: 'seat-c' });
    expect(offered(far, 'seat-c')).toBe(false);
  });

  it('discards the 2 picked Betrayals and uses a Sha on him, counted toward the Sha limit', () => {
    let s = h.useSkill(base(), 'seat-b', 'fallen-heir');
    s = h.select(s, 'n1', 'n2');
    expect(ids(s, 'seat-a:stash')).toEqual(['n3']);
    expect(ids(s, 'discardPile').sort()).toEqual(['n1', 'n2']);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-a');
    expect(s.turn.cardPlays?.['sha']).toBe(1);
    const hit = h.pass(s);
    expect(hp(hit, 'seat-a')).toBe(3);
  });

  it('a counted Sha uses up the allowance: a second attack is not offered', () => {
    let s = h.select(h.useSkill(base({ 'seat-a:stash': [card('n1', 'shan', 'heart', 2), card('n2', 'sha', 'spade', 9), card('n3', 'peach', 'heart', 4), card('n4', 'shan', 'club', 3)] }), 'seat-b', 'fallen-heir'), 'n1', 'n2');
    s = h.pass(s);
    expect(offered(s)).toBe(false);
  });

  it('his Betrayals go to the Discard Pile when he is eliminated', () => {
    const s = h.run(base(), [{ kind: 'EliminateSeatEffect', seatId: 'seat-a' } as never]);
    expect(ids(s, 'seat-a:stash')).toEqual([]);
  });
});

describe('Jian Yong: Persuade and Ignore Formalities', () => {
  const jy = { generals: { 'seat-a': ['jian-yong', 'filler-dong-zhuo'] as [string, string] }, phase: 'Draw' as const };
  const pile = Array.from({ length: 10 }, (_, i) => card(`p${i}`, 'shan', 'club', 2));
  const mine = (rank: number) => [card('a1', 'draw-two', 'spade', rank), card('sh1', 'sha', 'heart', 5), card('sh2', 'sha', 'club', 6)];
  const theirs = (rank: number) => ({ 'seat-b:hand': [card('b1', 'shan', 'heart', rank)] });
  const playPhase = (mineRank: number, theirRank: number) =>
    h.run(table({ 'seat-a:hand': mine(mineRank), ...theirs(theirRank), drawPile: pile }, jy), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count: 0 }]);
  // Persuade, competing with seat-b: Jian Yong shows a1, seat-b shows b1; then Ignore Formalities' ask (declined here).
  const competed = (mineRank: number, theirRank: number, keep?: boolean) => {
    let s = h.select(h.use(playPhase(mineRank, theirRank)), 'seat-b');
    s = h.select(s, 'a1');
    s = h.select(s, 'b1');
    if (keep !== undefined) s = keep ? h.use(s) : h.decline(s);
    return s;
  };
  const flags = (s: GameState) => Object.keys(s.turn.flags ?? {});

  it('is asked as his Play Phase begins, and declining does nothing', () => {
    const s = playPhase(9, 3);
    expect(askedAbout(s)).toBe('persuade');
    expect(flags(h.decline(s))).toEqual([]);
  });

  it('a win lets the next card with chosen targets add or remove 1 target', () => {
    const s = competed(12, 3, false);
    expect(flags(s)).toContain('rewrite-card-targets');
    const played = h.play(s, 'sh1', 'seat-b');
    expect(askedAbout(played)).toBe('persuade');
    expect(played.pendingChoice!.options.map((o) => o.id)).toEqual(['persuade-add', 'decline']);
  });

  it('adding a target: the Sha resolves at both seats (any distance)', () => {
    const played = h.play(competed(12, 3, false), 'sh1', 'seat-b');
    let s = h.choose(played, 'persuade-add');
    expect(s.pendingSelection!.eligibleIds.sort()).toEqual(['seat-c', 'seat-d']);
    s = h.select(s, 'seat-c');
    const aimed = [s.pendingResponse?.respondingSeatId];
    expect(aimed).toContain('seat-b');
    s = h.pass(s);
    s = h.pass(s);
    expect(hp(s, 'seat-b')).toBe(3);
    expect(hp(s, 'seat-c')).toBe(3);
  });

  it('declining keeps the targets, and the flag is spent either way', () => {
    const played = h.play(competed(12, 3, false), 'sh1', 'seat-b');
    const s = h.decline(played);
    expect(flags(s)).not.toContain('rewrite-card-targets');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
  });

  it('a loss bars Tools for the turn, but not a Sha', () => {
    const s = competed(2, 9, false);
    expect(flags(s)).toContain('no-tools');
    const legal = h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction').map((a) => (a as { cardInstanceId: string }).cardInstanceId);
    expect(legal).not.toContain('a1');
    expect(legal).toContain('sh1');
  });

  it('a tie loses', () => {
    expect(flags(competed(5, 5, false))).toContain('no-tools');
  });

  it('Ignore Formalities: he may keep the loser\'s card; the winner\'s is discarded', () => {
    const s = competed(12, 3, true);
    expect(handIds(s, 'seat-a')).toContain('b1');
    expect(ids(s, 'discardPile')).toContain('a1');
    expect(ids(s, 'discardPile')).not.toContain('b1');
  });

  it('Ignore Formalities: when he loses, keeping the loser\'s card returns his own', () => {
    const s = competed(2, 9, true);
    expect(handIds(s, 'seat-a')).toContain('a1');
    expect(ids(s, 'discardPile')).toContain('b1');
  });

  it('declining Ignore Formalities discards both cards as always', () => {
    const s = competed(12, 3, false);
    expect(ids(s, 'discardPile').sort()).toEqual(['a1', 'b1']);
  });
});

describe('Pan Zhang and Ma Zhong', () => {
  const pz = { generals: { 'seat-a': ['pan-zhang-and-ma-zhong', 'filler-dong-zhuo'] as [string, string] } };
  const crossbow = card('w', 'crossbow', 'club', 1);
  const sha = card('s1', 'sha', 'spade', 7);
  const own = { 'seat-a:hand': [card('h1', 'shan', 'heart', 2), card('h2', 'break', 'club', 3)], 'seat-b:hand': [sha], 'seat-b:equip': [crossbow], drawPile: Array.from({ length: 6 }, (_, i) => card(`p${i}`, 'shan', 'club', 2)) };
  const hitBySha = (cards: Record<string, ReturnType<typeof card>[]> = own) => {
    const s = table(cards, { ...pz, owner: 'seat-b' });
    return h.pass(h.play(s, 's1', 'seat-a'));
  };

  it('Seize Weapon: asked after a Sha damages them while the attacker wears a Weapon', () => {
    expect(askedAbout(hitBySha())).toBe('seize-weapon');
  });

  it('Seize Weapon: discards 1 card (hand or equipment) and takes the Weapon into the hand', () => {
    const s = h.select(h.use(hitBySha()), 'h1');
    expect(handIds(s, 'seat-a')).toContain('w');
    expect(ids(s, 'seat-b:equip')).toEqual([]);
    expect(ids(s, 'discardPile')).toContain('h1');
  });

  it('Seize Weapon: not asked when the attacker wears no Weapon', () => {
    expect(askedAbout(hitBySha({ ...own, 'seat-b:equip': [] }))).toBeNull();
  });

  it('Seize Weapon: declining leaves everything', () => {
    const s = h.decline(hitBySha());
    expect(ids(s, 'seat-b:equip')).toEqual(['w']);
  });

  it('Silent Arrow: any damage they deal to a seat that cannot reach them is 1 more', () => {
    // seat-c is two seats away from seat-a (4 seats): attack range 1 does not reach.
    const far = h.run(table({}, pz), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-c' }, amount: 1, nature: 'normal' } }]);
    expect(hp(far, 'seat-c')).toBe(2);
    const near = h.run(table({}, pz), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal' } }]);
    expect(hp(near, 'seat-b')).toBe(3);
  });

  it('Silent Arrow: damage dealt to them is not increased', () => {
    const s = h.run(table({}, pz), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-c' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
    expect(hp(s, 'seat-a')).toBe(3);
  });
});

describe('Zhu Ran: Nerves of Steel', () => {
  const kw = harness(kwMode);
  const zr = { generals: { 'seat-a': ['zhu-ran', 'filler-dong-zhuo'] as [string, string] } };
  const pile = Array.from({ length: 8 }, (_, i) => card(`p${i}`, 'shan', 'club', 2));
  const dmg = (from: string, to: string, amount = 1) => [{ kind: 'DamageEffect' as const, damage: { source: { kind: 'seat' as const, seatId: from }, target: { kind: 'seat' as const, seatId: to }, amount, nature: 'normal' as const } }];

  it('is asked after he damages another seat, not after other damage', () => {
    expect(askedAbout(h.run(table({ drawPile: pile }, zr), dmg('seat-a', 'seat-b')))).toBe('nerves-of-steel');
    expect(askedAbout(h.run(table({ drawPile: pile }, zr), dmg('seat-b', 'seat-c')))).toBeNull();
    expect(askedAbout(h.run(table({ drawPile: pile }, zr), dmg('seat-b', 'seat-a')))).toBeNull();
  });

  it('declining changes nothing: the turn goes on', () => {
    const s = h.decline(h.run(table({ drawPile: pile }, zr), dmg('seat-a', 'seat-b')));
    expect(s.phase).toBe('Play');
    expect(s.turn.ownerSeatId).toBe('seat-a');
  });

  it('using it draws 1 card and ends his own turn: the next seat begins its turn', () => {
    const before = h.run(table({ drawPile: pile }, zr), dmg('seat-a', 'seat-b'));
    const s = h.use(before);
    expect(handIds(s, 'seat-a')).toHaveLength(1);
    expect(s.turn.ownerSeatId).not.toBe('seat-a');
    expect(['Play', 'Draw', 'Judgment', 'Start']).toContain(s.phase);
  });

  it('it also ends another seat\'s turn when he damages someone then', () => {
    const base = table({ drawPile: pile }, { ...zr, owner: 'seat-b' });
    const s = h.use(h.run(base, dmg('seat-a', 'seat-c')));
    expect(s.turn.ownerSeatId).not.toBe('seat-b');
  });

  it('the rest of what was queued is dropped', () => {
    const queued = [...dmg('seat-a', 'seat-b'), { kind: 'DrawCardsEffect' as const, seatId: 'seat-c', count: 2 }];
    const s = h.use(h.run(table({ drawPile: pile }, zr), queued));
    expect(handIds(s, 'seat-c')).toHaveLength(0);
  });

  it('a dying round the damage caused is finished before the turn ends', () => {
    let s = kw.run(table({ drawPile: pile }, { ...zr, hp: { 'seat-b': 1 }, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wu', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const }), dmg('seat-a', 'seat-b'));
    for (let i = 0; i < 6 && s.pendingResponse; i++) s = kw.pass(s);
    if (s.pendingChoice) s = kw.use(s);
    const dying = s.log.some((e) => e.kind === 'SeatDyingEvent' && e.seatId === 'seat-b');
    expect(dying).toBe(true);
    expect(s.turn.ownerSeatId).not.toBe('seat-a');
  });
});

describe('Yu Fan', () => {
  const yf = { generals: { 'seat-a': ['yu-fan', 'filler-dong-zhuo'] as [string, string] } };
  const pile = Array.from({ length: 6 }, (_, i) => card(`p${i}`, 'shan', 'club', 2 + i));
  const discardPileId = (s: GameState) => s.zones.find((z) => z.kind === 'discardPile')!.id;
  const discarding = (cardId: string, o: Parameters<typeof table>[1] = yf, cards: Record<string, ReturnType<typeof card>[]> = {}) => {
    const s = table({ 'seat-a:hand': [card('a1', 'shan', 'heart', 3), card('a2', 'peach', 'heart', 4)], 'seat-b:hand': [card('b1', 'shan', 'spade', 5)], drawPile: pile, ...cards }, o);
    return h.run(s, [{ kind: 'MoveCardEffect', cardInstanceId: cardId, toZoneId: discardPileId(s), discard: true }]);
  };

  it('Release Into Abyss: asked when a card of his is discarded from his hand', () => {
    expect(askedAbout(discarding('a1'))).toBe('release-into-abyss');
  });

  it('Release Into Abyss: using it puts the card on top of the Draw Pile', () => {
    const s = h.use(discarding('a1'));
    expect(ids(s, 'drawPile')[0]).toBe('a1');
    expect(ids(s, 'discardPile')).toEqual([]);
  });

  it('Release Into Abyss: declining discards it and is not asked again', () => {
    const s = h.decline(discarding('a1'));
    expect(ids(s, 'discardPile')).toEqual(['a1']);
    expect(askedAbout(s)).toBeNull();
  });

  it('Release Into Abyss: not for another seat\'s card, nor for a card that is used', () => {
    expect(askedAbout(discarding('b1'))).toBeNull();
    const s = table({ 'seat-a:hand': [card('a1', 'shan', 'heart', 3)], drawPile: pile }, yf);
    expect(askedAbout(h.run(s, [{ kind: 'MoveCardEffect', cardInstanceId: 'a1', toZoneId: discardPileId(s) }]))).toBeNull();
  });

  it('Release Into Abyss: a worn card that is discarded counts too', () => {
    expect(askedAbout(discarding('w1', yf, { 'seat-a:equip': [card('w1', 'crossbow', 'club', 1)] }))).toBe('release-into-abyss');
  });

  it('Blunt Words: asked at the start of his End Phase, any living seat', () => {
    const s = h.act(table({ 'seat-a:hand': [], drawPile: [card('t1', 'peach', 'heart', 4)] }, { ...yf, phase: 'Play' }), { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(askedAbout(s)).toBe('blunt-words');
    expect(s.pendingChoice).toBeTruthy();
  });

  const blunt = (top: ReturnType<typeof card>, target: string, o: Parameters<typeof table>[1] = {}, cards: Record<string, ReturnType<typeof card>[]> = {}) => {
    let s = h.act(table({ drawPile: [top, card('t2', 'shan', 'club', 2)], ...cards }, { ...yf, phase: 'Play', ...o }), { kind: 'EndPhaseAction', seatId: 'seat-a' });
    s = h.use(s);
    return h.select(s, target);
  };

  it('Blunt Words: a non-equipment top card goes to the seat\'s hand', () => {
    const s = blunt(card('t1', 'peach', 'heart', 4), 'seat-b');
    expect(handIds(s, 'seat-b')).toEqual(['t1']);
  });

  it('Blunt Words: an Equipment card is worn at once and heals 1 HP when hurt', () => {
    const s = blunt(card('t1', 'crossbow', 'club', 1), 'seat-b', { hp: { 'seat-b': 2 } });
    expect(ids(s, 'seat-b:equip')).toEqual(['t1']);
    expect(hp(s, 'seat-b')).toBe(3);
  });

  it('Blunt Words: a full slot is replaced: the old card is discarded', () => {
    const s = blunt(card('t1', 'crossbow', 'club', 1), 'seat-b', {}, { 'seat-b:equip': [card('old', 'axe', 'spade', 5)] });
    expect(ids(s, 'seat-b:equip')).toEqual(['t1']);
    expect(ids(s, 'discardPile')).toContain('old');
  });

  it('Blunt Words: he may pick himself', () => {
    const s = blunt(card('t1', 'peach', 'heart', 4), 'seat-a');
    expect(handIds(s, 'seat-a')).toEqual(['t1']);
  });
});

describe('Empress Fu', () => {
  const ef = { generals: { 'seat-a': ['empress-fu', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-a': 2 } };
  const pile = Array.from({ length: 8 }, (_, i) => card(`p${i}`, 'shan', 'club', 2));
  it('Anxious Fear: asked at another seat\'s Start Phase when hurt and both hold a card', () => {
    // seat-d ends its turn: seat-a begins one, so Empress Fu is the turn owner; use seat-b's start instead.
    const s = h.act(table({ 'seat-a:hand': [card('a1', 'shan', 'heart', 9)], 'seat-b:hand': [card('b1', 'shan', 'spade', 3)], drawPile: pile }, { ...ef, owner: 'seat-a', phase: 'Play' }), { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(askedAbout(s)).toBe('anxious-fear');
  });

  it('Anxious Fear: not asked at full HP', () => {
    const s = h.act(table({ 'seat-a:hand': [card('a1', 'shan', 'heart', 9)], 'seat-b:hand': [card('b1', 'shan', 'spade', 3)], drawPile: pile }, { generals: ef.generals, owner: 'seat-a', phase: 'Play' }), { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(askedAbout(s)).toBeNull();
  });

  const competed = (mine: number, theirs: number) => {
    let s = h.act(table({ 'seat-a:hand': [card('a1', 'shan', 'heart', mine)], 'seat-b:hand': [card('b1', 'shan', 'spade', theirs)], drawPile: pile }, { ...ef, owner: 'seat-a', phase: 'Play' }), { kind: 'EndPhaseAction', seatId: 'seat-a' });
    s = h.select(h.use(s), 'a1');
    return h.select(s, 'b1');
  };

  it('Anxious Fear: a win makes that seat skip its Play Phase', () => {
    const s = competed(12, 3);
    expect(s.log.some((e) => e.kind === 'PhaseSkippedEvent' && e.seatId === 'seat-b' && e.phase === 'Play')).toBe(true);
  });

  it('Anxious Fear: a loss makes its distance to her 1 for the turn', () => {
    const s = competed(2, 9);
    expect(s.turn.flags?.['distance1:seat-b:seat-a']).toBe(true);
    expect(s.turn.flags?.['skipPlay']).toBeFalsy();
  });

  const sha = card('s1', 'sha', 'spade', 7);
  const pleaded = (givenDefinition: string) => {
    const s = table({ 'seat-a:hand': [], 'seat-b:hand': [sha], 'seat-c:hand': [card('c1', givenDefinition, 'club', 5)], drawPile: pile }, { generals: ef.generals, owner: 'seat-b' });
    return h.play(s, 's1', 'seat-a');
  };

  it('Plead: asked when a Sha is aimed at her and a third seat holds a card', () => {
    expect(askedAbout(pleaded('shan'))).toBe('plead');
  });

  it('Plead: the third seat gives her its card; a Shan spares it', () => {
    let s = h.select(h.use(pleaded('shan')), 'seat-c');
    s = h.select(s, 'c1');
    expect(handIds(s, 'seat-a')).toContain('c1');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-a');
    s = h.pass(s);
    expect(hp(s, 'seat-c')).toBe(4);
  });

  it('Plead: any other card makes the giver a target of the Sha too', () => {
    let s = h.select(h.use(pleaded('peach')), 'seat-c');
    s = h.select(s, 'c1');
    s = h.pass(s);
    s = h.pass(s);
    expect(hp(s, 'seat-a')).toBe(3);
    expect(hp(s, 'seat-c')).toBe(3);
  });

  it('Plead: the attacker is never the third seat', () => {
    const s = h.use(pleaded('shan'));
    expect(s.pendingSelection!.eligibleIds).not.toContain('seat-b');
  });
});

describe('Li Ru', () => {
  const lr = { generals: { 'seat-a': ['li-ru', 'filler-dong-zhuo'] as [string, string] } };
  const pile = Array.from({ length: 10 }, (_, i) => card(`p${i}`, 'shan', 'club', 2));
  const discardId = (s: GameState) => s.zones.find((z) => z.kind === 'discardPile')!.id;

  it('Vanishing Act: asked when another seat loses its last hand card on his turn', () => {
    const s = table({ 'seat-b:hand': [card('b1', 'shan', 'heart', 2)], drawPile: pile }, lr);
    const after = h.run(s, [{ kind: 'MoveCardEffect', cardInstanceId: 'b1', toZoneId: discardId(s) }]);
    expect(askedAbout(after)).toBe('vanishing-act');
    const done = h.use(after);
    expect(hp(done, 'seat-b')).toBe(3);
  });

  it('Vanishing Act: not while the hand still holds a card, not for his own hand, not on another turn', () => {
    const s = table({ 'seat-b:hand': [card('b1', 'shan', 'heart', 2), card('b2', 'sha', 'spade', 3)], 'seat-a:hand': [card('a1', 'shan', 'heart', 3)], drawPile: pile }, lr);
    expect(askedAbout(h.run(s, [{ kind: 'MoveCardEffect', cardInstanceId: 'b1', toZoneId: discardId(s) }]))).toBeNull();
    expect(askedAbout(h.run(s, [{ kind: 'MoveCardEffect', cardInstanceId: 'a1', toZoneId: discardId(s) }]))).toBeNull();
    const other = table({ 'seat-b:hand': [card('b1', 'shan', 'heart', 2)], drawPile: pile }, { ...lr, owner: 'seat-c' });
    expect(askedAbout(h.run(other, [{ kind: 'MoveCardEffect', cardInstanceId: 'b1', toZoneId: discardId(other) }]))).toBeNull();
  });

  it('Vanishing Act: once per seat per turn', () => {
    const s = table({ 'seat-b:hand': [card('b1', 'shan', 'heart', 2)], drawPile: pile }, lr);
    const first = h.decline(h.run(s, [{ kind: 'MoveCardEffect', cardInstanceId: 'b1', toZoneId: discardId(s) }]));
    expect(askedAbout(first)).toBeNull();
    const used = h.use(h.run(s, [{ kind: 'MoveCardEffect', cardInstanceId: 'b1', toZoneId: discardId(s) }]));
    const again = h.run({ ...used, zones: used.zones.map((z) => (z.id === 'seat-b:hand' ? { ...z, cards: [card('b9', 'shan', 'heart', 4)] } : z)) }, [{ kind: 'MoveCardEffect', cardInstanceId: 'b9', toZoneId: discardId(used) }]);
    expect(askedAbout(again)).toBeNull();
  });

  const armed = { ...lr, flags: { 'rewrite-card-targets': true } };
  const breakCard = card('br', 'break', 'spade', 5);
  const withBreak = (o = armed, cards: Record<string, ReturnType<typeof card>[]> = {}) =>
    h.play(table({ 'seat-a:hand': [breakCard], 'seat-b:hand': [card('b1', 'shan', 'heart', 2)], 'seat-c:hand': [card('c1', 'sha', 'club', 2)], drawPile: pile, ...cards }, o), 'br', 'seat-b');

  it('Extermination: asked after a black non-delay Tool with one target', () => {
    expect(askedAbout(withBreak())).toBe('extermination');
  });

  it('Extermination: not for a red Tool, nor a Basic card', () => {
    const red = h.play(table({ 'seat-a:hand': [card('br', 'break', 'heart', 5)], 'seat-b:hand': [card('b1', 'shan', 'heart', 2)], drawPile: pile }, armed), 'br', 'seat-b');
    expect(askedAbout(red)).toBeNull();
  });

  it('Extermination: the extra seat is any other living seat, and the Tool resolves at both', () => {
    let s = h.select(h.use(withBreak()), 'seat-c');
    // Break resolves at seat-b then seat-c: each is asked what the user discards.
    let guard = 0;
    while ((s.pendingChoice || s.pendingResponse) && guard++ < 6) {
      if (s.pendingChoice) s = h.choose(s, s.pendingChoice.options[0].id);
      else s = h.pass(s);
    }
    const lost = ids(s, 'seat-b:hand').length + ids(s, 'seat-c:hand').length;
    expect(lost).toBe(0);
  });

  it('Burn the City: once per game, each other seat chooses to discard X or take 1 fire damage', () => {
    const s0 = table({ 'seat-a:hand': [], 'seat-b:hand': [card('b1', 'shan', 'heart', 2), card('b2', 'sha', 'spade', 3)], 'seat-c:hand': [], drawPile: pile }, lr);
    let s = h.useSkill(s0, 'seat-a', 'burn-the-city');
    expect(s.pendingChoice!.seatId).toBe('seat-b');
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['burn-discard', 'burn-damage']);
    s = h.choose(s, 'burn-discard');
    s = h.select(s, 'b1');
    expect(ids(s, 'seat-b:hand')).toEqual(['b2']);
    // seat-c has no cards: it can only take the fire damage; seat-d likewise.
    expect(hp(s, 'seat-c')).toBe(3);
    expect(hp(s, 'seat-d')).toBe(3);
    expect(hp(s, 'seat-b')).toBe(4);
  });

  it('Burn the City: X is the equipment count, and a seat with too few cards must take the damage', () => {
    const s0 = table({ 'seat-b:hand': [], 'seat-b:equip': [card('w', 'crossbow', 'club', 1), card('ar', 'silver-lion', 'club', 1)], drawPile: pile }, lr);
    let s = h.useSkill(s0, 'seat-a', 'burn-the-city');
    // Two worn cards: it may discard both (X is 2) or take the damage.
    expect(s.pendingChoice!.options[0].shows).toEqual({ kind: 'label', text: 'Discard 2 of Your Cards' });
    s = h.choose(s, 'burn-damage');
    expect(hp(s, 'seat-b')).toBe(3);
    const empty = h.useSkill(table({ drawPile: pile }, lr), 'seat-a', 'burn-the-city');
    expect(hp(empty, 'seat-b')).toBe(3);
  });

  it('Burn the City: not offered again after it is used', () => {
    const s0 = table({ drawPile: pile }, lr);
    const s = h.useSkill(s0, 'seat-a', 'burn-the-city');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'burn-the-city')).toBe(false);
  });
});
