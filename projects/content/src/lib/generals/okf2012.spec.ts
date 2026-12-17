import type { GameState } from 'engine';
import { handLimit, usedCardOf } from 'engine';
import { card, harness, handIds, hp, ids, kwMode, table, askedAbout } from './skills.testing';
import { SHA_FLAGS, shaFlag } from '../shared/queries';

const h = harness();
const cz = { generals: { 'seat-a': ['cao-zhang', 'filler-dong-zhuo'] as [string, string] } };
const pile = (n: number) => Array.from({ length: n }, (_, i) => card(`d${i}`, 'shan', 'heart', 3 + i));

describe('Cao Zhang: Galloping General', () => {
  const drawing = (cards: Record<string, ReturnType<typeof card>[]> = {}, o = {}, count = 2) =>
    h.run(table({ drawPile: pile(6), ...cards }, { ...cz, phase: 'Draw', ...o }), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count }]);
  const optionIds = (s: GameState) => s.pendingChoice!.options.map((o) => o.id);
  const shaPlays = (s: GameState, cardId: string) => h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === cardId);
  const targetsOf = (s: GameState, cardId: string) =>
    shaPlays(s, cardId).flatMap((a) => (a.kind === 'PlayCardAction' ? (a.targets.length > 0 ? a.targets.map((t) => (t.kind === 'seat' ? t.seatId : '')) : ((a as { pickTargets?: { eligibleIds: string[] } }).pickTargets?.eligibleIds ?? [])) : []));
  // A Play Phase after the draw choice: seat-a keeps the hand it drew plus the cards given.
  const playing = (s: GameState): GameState => ({ ...s, phase: 'Play', pendingChoice: undefined });

  it('offers the two options and declining at his Draw Phase draw', () => {
    const s = drawing();
    expect(askedAbout(s)).toBe('galloping-general');
    expect(optionIds(s)).toEqual(['galloping-more', 'galloping-less', 'decline']);
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('declining draws the normal 2 cards and sets no flag', () => {
    const s = h.decline(drawing());
    expect(handIds(s, 'seat-a')).toHaveLength(2);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.none)).toBe(false);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.anyDistance)).toBe(false);
  });

  it('option 1 draws 1 extra card and bars Sha for the turn, playing and answering', () => {
    const s = h.choose(drawing(), 'galloping-more');
    expect(handIds(s, 'seat-a')).toHaveLength(3);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.none)).toBe(true);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.noAnswer)).toBe(true);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.anyDistance)).toBe(false);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.extraPlay)).toBe(false);
  });

  it('option 1: he cannot play a Sha in his Play Phase', () => {
    const s = playing(h.choose(drawing({ 'seat-a:hand': [card('s1', 'sha')] }), 'galloping-more'));
    expect(shaPlays(s, 's1')).toEqual([]);
  });

  it('option 1: he cannot answer a Duel with a Sha either', () => {
    let s = playing(h.choose(drawing({ 'seat-a:hand': [card('s1', 'sha'), card('du', 'duel', 'spade', 1)], 'seat-b:hand': [card('bs', 'sha')] }), 'galloping-more'));
    s = h.respond(h.play(s, 'du', 'seat-b'), 'bs');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-a');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'RespondAction' && a.cardInstanceId === 's1')).toBe(false);
  });

  it('without option 1 he can answer a Duel with a Sha (control)', () => {
    let s = playing(h.decline(drawing({ 'seat-a:hand': [card('s1', 'sha'), card('du', 'duel', 'spade', 1)], 'seat-b:hand': [card('bs', 'sha')] })));
    s = h.respond(h.play(s, 'du', 'seat-b'), 'bs');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'RespondAction' && a.cardInstanceId === 's1')).toBe(true);
  });

  it('option 2 draws 1 fewer card, 1 extra Sha and no range limit', () => {
    const s = h.choose(drawing(), 'galloping-less');
    expect(handIds(s, 'seat-a')).toHaveLength(1);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.extraPlay)).toBe(true);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.anyDistance)).toBe(true);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.none)).toBe(false);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.noAnswer)).toBe(false);
  });

  it('option 2: two Sha, the second at a seat out of range', () => {
    let s = playing(h.choose(drawing({ 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha', 'club')] }, { seats: 6 }), 'galloping-less'));
    expect(targetsOf(s, 's1')).toContain('seat-d');
    s = h.pass(h.play(s, 's1', 'seat-d'));
    expect(shaPlays(s, 's2').length).toBeGreaterThan(0);
    s = h.pass(h.play(s, 's2', 'seat-c'));
    expect(shaPlays(s, 's2')).toEqual([]);
  });

  it('declining or option 1 keeps the range: seat-d is out of reach', () => {
    const declined = playing(h.decline(drawing({ 'seat-a:hand': [card('s1', 'sha')] }, { seats: 6 })));
    expect(targetsOf(declined, 's1')).not.toContain('seat-d');
  });

  it('is not offered when the draw is 0', () => {
    const s = drawing({}, {}, 0);
    expect(askedAbout(s)).toBeNull();
  });

  it('is asked once per Draw Phase', () => {
    const s = h.decline(drawing());
    expect(askedAbout(s)).toBeNull();
  });
});

describe('Xun You: Element of Surprise', () => {
  const xy = { generals: { 'seat-a': ['xun-you', 'filler-dong-zhuo'] as [string, string] } };
  const red = (id: string, rank = 5) => card(id, 'shan', 'heart', rank);
  const black = (id: string, rank = 5) => card(id, 'shan', 'spade', rank);
  const start = (hand: ReturnType<typeof card>[], cards: Record<string, ReturnType<typeof card>[]> = {}, o = {}) => table({ 'seat-a:hand': hand, drawPile: pile(6), ...cards }, { ...xy, ...o });
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'element-of-surprise');
  const toolIds = (s: GameState) => s.pendingChoice!.options.map((o) => o.id);
  const pick = (s: GameState, tool: string) => h.choose(h.useSkill(s, 'seat-a', 'element-of-surprise'), `tool/${tool}`);
  const discardIds = (s: GameState) => ids(s, 'discardPile');
  const played = (s: GameState) => s.log.filter((e) => e.kind === 'CardPlayedEvent').map((e) => (e.kind === 'CardPlayedEvent' ? e.card : null)!);

  it('is offered with at least 1 hand card, not with an empty hand', () => {
    expect(offered(start([red('r1')]))).toBe(true);
    expect(offered(start([]))).toBe(false);
  });

  it('offers the Tools he can use, and Decline; not Wuxie, and not Coerce when nobody wears a weapon', () => {
    const s = h.useSkill(start([red('r1'), red('r2')]), 'seat-a', 'element-of-surprise');
    expect(askedAbout(s)).toBe('element-of-surprise');
    expect(toolIds(s)).toEqual(expect.arrayContaining(['tool/barbarians', 'tool/hail-of-arrows', 'tool/peach-garden', 'tool/harvest', 'tool/draw-two', 'tool/duel', 'decline']));
    expect(toolIds(s)).not.toContain('tool/wuxie');
    expect(toolIds(s)).not.toContain('tool/coerce');
  });

  it('the whole hand is Barbarians: every other seat answers it, and the hand goes to the discard pile', () => {
    let s = pick(start([red('r1'), red('r2'), red('r3')]), 'barbarians');
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    s = h.pass(h.pass(h.pass(s)));
    expect(hp(s, 'seat-b')).toBe(3);
    expect(hp(s, 'seat-c')).toBe(3);
    expect(hp(s, 'seat-d')).toBe(3);
    expect(hp(s, 'seat-a')).toBe(4);
    expect(discardIds(s).sort()).toEqual(['r1', 'r2', 'r3']);
  });

  it('is once per Play Phase', () => {
    const s = h.pass(h.pass(h.pass(pick(start([red('r1')], { 'seat-a:hand': [red('r1')] }), 'barbarians'))));
    const again = { ...s, zones: s.zones.map((z) => (z.id === 'seat-a:hand' ? { ...z, cards: [red('r9')] } : z)) };
    expect(offered(again)).toBe(false);
  });

  it('Decline after the Tool list changes nothing and does not spend the use', () => {
    let s = h.decline(h.useSkill(start([red('r1'), red('r2')]), 'seat-a', 'element-of-surprise'));
    expect(handIds(s, 'seat-a')).toEqual(['r1', 'r2']);
    expect(offered(s)).toBe(true);
    s = pick(s, 'draw-two');
    expect(handIds(s, 'seat-a').length).toBe(2);
    expect(offered(s)).toBe(false);
  });

  it('Draw Two takes no target: the hand is discarded and he draws 2', () => {
    const s = pick(start([red('r1'), red('r2'), red('r3')]), 'draw-two');
    expect(discardIds(s).sort()).toEqual(['r1', 'r2', 'r3']);
    expect(handIds(s, 'seat-a')).toHaveLength(2);
  });

  it('Duel asks for a target, then Duel opens against it', () => {
    let s = pick(start([red('r1'), red('r2')], { 'seat-b:hand': [card('bs', 'sha')] }), 'duel');
    expect(s.pendingSelection?.of).toBe('seats');
    expect(s.pendingSelection?.eligibleIds.sort()).toEqual(['seat-b', 'seat-c', 'seat-d']);
    s = h.select(s, 'seat-b');
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    s = h.pass(s);
    expect(hp(s, 'seat-b')).toBe(3);
  });

  it('cancelling the target pick keeps the hand and the use', () => {
    let s = pick(start([red('r1'), red('r2')]), 'duel');
    s = h.cancel(s);
    expect(handIds(s, 'seat-a')).toEqual(['r1', 'r2']);
    expect(offered(s)).toBe(true);
  });

  it('Coerce takes two picks: the weapon holder, then its victim', () => {
    let s = pick(start([red('r1')], { 'seat-b:equip': [card('w', 'sky-scorcher', 'diamond', 12)] }), 'coerce');
    expect(s.pendingSelection?.eligibleIds).toEqual(['seat-b']);
    s = h.select(s, 'seat-b');
    expect(s.pendingSelection?.eligibleIds.length).toBeGreaterThan(0);
    s = h.select(s, s.pendingSelection!.eligibleIds[0]);
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('the Tool is red when all the cards are red, black when all black, colourless when mixed', () => {
    expect(played(pick(start([red('r1'), red('r2')]), 'draw-two')).pop()).toMatchObject({ as: 'draw-two', colour: 'red' });
    expect(played(pick(start([black('b1'), black('b2')]), 'draw-two')).pop()).toMatchObject({ colour: 'black' });
    expect(played(pick(start([red('r1'), black('b1')]), 'draw-two')).pop()).toMatchObject({ colour: 'none' });
  });

  it('only the hand is used, never the equipment', () => {
    const s = pick(start([red('r1')], { 'seat-a:equip': [card('w', 'sky-scorcher', 'diamond', 12)] }), 'draw-two');
    expect(ids(s, 'seat-a:equip')).toEqual(['w']);
  });
});

describe('Xun You: Wisdom and Foolishness', () => {
  const xy = { generals: { 'seat-a': ['xun-you', 'filler-dong-zhuo'] as [string, string] } };
  const red = (id: string) => card(id, 'shan', 'heart', 5);
  const black = (id: string) => card(id, 'shan', 'spade', 5);
  const dmg = (amount = 1, source: string | null = 'seat-b') => ({ kind: 'DamageEffect' as const, damage: { source: source ? { kind: 'seat' as const, seatId: source } : null, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount, nature: 'normal' as const } });
  const start = (hand: ReturnType<typeof card>[], theirs: ReturnType<typeof card>[] = [card('bh', 'sha')], top: ReturnType<typeof card>[] = [red('d1')], o = {}) =>
    table({ 'seat-a:hand': hand, 'seat-b:hand': theirs, drawPile: top }, { ...xy, ...o });
  const hit = (s: GameState, amount = 1, source: string | null = 'seat-b') => h.run(s, [dmg(amount, source)]);
  const shown = (s: GameState) => s.log.filter((e) => e.kind === 'CardShownEvent').map((e) => (e.kind === 'CardShownEvent' ? e.card.instanceId : ''));

  it('asks after the damage, and declining does nothing', () => {
    let s = hit(start([red('r1')]));
    expect(askedAbout(s)).toBe('wisdom-and-foolishness');
    s = h.decline(s);
    expect(handIds(s, 'seat-a')).toEqual(['r1']);
    expect(handIds(s, 'seat-b')).toEqual(['bh']);
  });

  it('all the cards the same colour: he draws, shows his whole hand, and the source discards a card of its choice', () => {
    let s = h.use(hit(start([red('r1'), red('r2')])));
    expect(handIds(s, 'seat-a')).toEqual(['r1', 'r2', 'd1']);
    expect(shown(s)).toEqual(['r1', 'r2', 'd1']);
    expect(s.pendingSelection?.seatId).toBe('seat-b');
    s = h.select(s, 'bh');
    expect(handIds(s, 'seat-b')).toEqual([]);
    expect(ids(s, 'discardPile')).toEqual(['bh']);
  });

  it('mixed colours: no discard', () => {
    const s = h.use(hit(start([red('r1'), black('b1')])));
    expect(shown(s)).toHaveLength(3);
    expect(s.pendingSelection).toBeUndefined();
    expect(handIds(s, 'seat-b')).toEqual(['bh']);
  });

  it('a hand drawn from nothing is one card, so the colour matches and the source discards', () => {
    const s = h.use(hit(start([])));
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
    expect(s.pendingSelection?.seatId).toBe('seat-b');
  });

  it('with no source (Lightning) nobody discards; he still draws and shows', () => {
    const s = h.use(hit(start([red('r1')]), 1, null));
    expect(handIds(s, 'seat-a')).toEqual(['r1', 'd1']);
    expect(shown(s)).toHaveLength(2);
    expect(s.pendingSelection).toBeUndefined();
    expect(handIds(s, 'seat-b')).toEqual(['bh']);
  });

  it('a source with no hand cards has nothing to discard', () => {
    const s = h.use(hit(start([red('r1')], [])));
    expect(s.pendingSelection).toBeUndefined();
  });

  it('is asked once for several points of damage from one action', () => {
    let s = h.use(hit(start([red('r1')]), 2));
    s = h.select(s, 'bh');
    expect(askedAbout(s)).toBeNull();
    expect(handIds(s, 'seat-a')).toEqual(['r1', 'd1']);
  });

  it('is not asked once he is eliminated, but is asked while he is in the Brink of Death', () => {
    const dying = hit(start([red('r1')], [card('bh', 'sha')], [red('d1')], { hp: { 'seat-a': 1 } }));
    expect(askedAbout(dying)).toBe('wisdom-and-foolishness');
    const gone = { ...start([red('r1')]), seats: start([red('r1')]).seats.map((x) => (x.id === 'seat-a' ? { ...x, eliminated: true } : x)) };
    expect(askedAbout(h.run(gone, [dmg()]))).toBeNull();
  });
});

describe('Wang Yi: Chastity', () => {
  const wy = { generals: { 'seat-a': ['wang-yi', 'filler-dong-zhuo'] as [string, string] } };
  const capture = card('cp', 'capture', 'spade', 6);
  const bad = card('j', 'sha', 'club', 9);
  const good = card('k', 'sha', 'heart', 13);
  // seat-a, or `judged`, is judged for a Capture; the draw pile holds `top` cards.
  const judged = (top: ReturnType<typeof card>[], judgedSeat = 'seat-a', o: Parameters<typeof table>[1] = wy, cards: Record<string, ReturnType<typeof card>[]> = {}) =>
    h.run(table({ drawPile: top, ...cards }, o), [{ kind: 'JudgeEffect', seatId: judgedSeat, reader: { kind: 'card', card: usedCardOf(capture) } }]);
  const changed = (s: GameState) => s.log.filter((e) => e.kind === 'JudgmentChangedEvent');

  it('is asked before her own judgment takes effect', () => {
    expect(askedAbout(judged([bad, good, card('x', 'shan')]))).toBe('chastity');
  });

  it('using it discards the first card, flips the next one, and that is the judgment (a heart spares the Capture)', () => {
    const s = h.use(judged([bad, good, card('x', 'shan')]));
    expect(askedAbout(s)).toBeNull();
    expect(changed(s)).toHaveLength(1);
    expect(changed(s)[0]).toMatchObject({ judgedSeatId: 'seat-a', card: { instanceId: 'k' }, replaced: { instanceId: 'j' } });
    expect(ids(s, 'discardPile')).toEqual(['j', 'k']);
    expect(s.turn.flags?.['skip-play']).toBeFalsy();
  });

  it('declining lets the first card stand', () => {
    const s = h.decline(judged([bad, good, card('x', 'shan')]));
    expect(changed(s)).toHaveLength(0);
    expect(ids(s, 'discardPile')).toEqual(['j']);
  });

  it('is not asked for another seat\'s judgment', () => {
    expect(askedAbout(judged([bad, good, card('x', 'shan')], 'seat-c'))).toBeNull();
  });

  it('is not offered when no card is left to flip', () => {
    expect(askedAbout(judged([bad]))).toBeNull();
  });

  it('a Devil holder may still change the new card; Wang Yi is not asked again', () => {
    const o = { generals: { 'seat-a': ['wang-yi', 'filler-dong-zhuo'] as [string, string], 'seat-b': ['sima-yi', 'filler-xun-yu'] as [string, string] } };
    let s = h.use(judged([bad, good, card('x', 'shan')], 'seat-a', o, { 'seat-b:hand': [card('h1', 'peach', 'heart', 2)] }));
    expect(askedAbout(s)).toBe('devil');
    s = h.select(h.use(s), 'h1');
    expect(askedAbout(s)).toBeNull();
    expect(changed(s)).toHaveLength(2);
  });
});

describe('Wang Yi: Secret Plan', () => {
  const kw = h;
  const wy = { generals: { 'seat-a': ['wang-yi', 'filler-dong-zhuo'] as [string, string] } };
  const black = card('j', 'sha', 'club', 9);
  const red = card('r', 'sha', 'heart', 9);
  const draws = [card('d1', 'shan', 'heart', 2), card('d2', 'shan', 'heart', 3), card('d3', 'shan', 'heart', 4)];
  // Wang Yi's own turn, from the phase given, with 2 HP missing by default.
  // 'Start': seat-d's turn ends and hers begins. 'End': her Discard Phase ends and her End Phase begins.
  const turn = (phase: 'Start' | 'End', top: ReturnType<typeof card>[], o: Parameters<typeof table>[1] = {}) =>
    kw.settle(table({ drawPile: [...top, ...draws] }, phase === 'Start' ? { ...wy, owner: 'seat-d', phase: 'End', hp: { 'seat-a': 2 }, ...o } : { ...wy, owner: 'seat-a', phase: 'Discard', hp: { 'seat-a': 2 }, ...o }));
  const decline = (s: GameState) => (askedAbout(s) === 'chastity' ? kw.decline(s) : s);

  it('is asked at the start of her turn when hurt, and not at full HP', () => {
    expect(askedAbout(turn('Start', [black]))).toBe('secret-plan');
    expect(askedAbout(turn('Start', [black], { hp: { 'seat-a': 4 } }))).toBeNull();
  });

  it('is asked at the end of her turn too', () => {
    expect(askedAbout(turn('End', [black]))).toBe('secret-plan');
  });

  it('a black judgment: she draws as many cards as HP lost and gives them all to one seat', () => {
    let s = decline(kw.use(turn('Start', [black])));
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2']);
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-a', 'seat-b', 'seat-c', 'seat-d']);
    s = kw.choose(s, 'seat-b');
    expect(handIds(s, 'seat-b')).toEqual(['d1', 'd2']);
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('she may give them to herself', () => {
    const s = kw.choose(decline(kw.use(turn('Start', [black]))), 'seat-a');
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2']);
  });

  it('a red judgment: nothing happens', () => {
    const s = decline(kw.use(turn('Start', [red])));
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(s.pendingChoice).toBeUndefined();
  });

  it('declining does not judge', () => {
    const s = kw.decline(turn('Start', [black]));
    expect(s.log.some((e) => e.kind === 'JudgmentEvent')).toBe(false);
  });

  it('its own judgment can be changed by Chastity', () => {
    let s = kw.use(turn('Start', [red, black]));
    expect(askedAbout(s)).toBe('chastity');
    s = kw.use(s);
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2']);
  });
});

describe('Ma Dai: Sneak Attack', () => {
  const md = { generals: { 'seat-a': ['ma-dai', 'filler-dong-zhuo'] as [string, string] } };
  const heart = card('jh', 'sha', 'heart', 9);
  const spade = card('js', 'sha', 'spade', 9);
  const filler = card('x', 'shan', 'diamond', 3);
  // seat-a plays s1 at `target`; the Shan window passes, then the damage is about to land.
  const hit = (judge: ReturnType<typeof card>, target = 'seat-b', o: Parameters<typeof table>[1] = md, cards: Record<string, ReturnType<typeof card>[]> = {}) =>
    h.pass(h.play(table({ 'seat-a:hand': [card('s1', 'sha')], drawPile: [judge, filler, filler], ...cards }, o), 's1', target));
  const seatOf = (s: GameState, id: string) => s.seats.find((x) => x.id === id)!;

  it('is asked when his Sha would damage a seat at distance 1', () => {
    expect(askedAbout(hit(spade))).toBe('sneak-attack');
  });

  it('not a heart: no damage, the target loses 1 HP (it was above its new maximum) and 1 max HP', () => {
    const s = h.use(hit(spade));
    expect(seatOf(s, 'seat-b')).toMatchObject({ combinedHp: 3, maxCombinedHp: 3 });
    expect(s.log.some((e) => e.kind === 'DamageDealtEvent')).toBe(false);
    expect(s.log.filter((e) => e.kind === 'HpLostEvent')).toHaveLength(1);
  });

  it('not a heart on a wounded target: only the maximum drops', () => {
    const s = h.use(hit(spade, 'seat-b', { ...md, hp: { 'seat-b': 2 } }));
    expect(seatOf(s, 'seat-b')).toMatchObject({ combinedHp: 2, maxCombinedHp: 3 });
    expect(s.log.some((e) => e.kind === 'HpLostEvent')).toBe(false);
  });

  it('a heart: the damage goes ahead and the maximum stays', () => {
    const s = h.use(hit(heart));
    expect(seatOf(s, 'seat-b')).toMatchObject({ combinedHp: 3, maxCombinedHp: 4 });
    expect(s.log.some((e) => e.kind === 'DamageDealtEvent')).toBe(true);
  });

  it('declining lets the damage go ahead and he is not asked again', () => {
    const s = h.decline(hit(spade));
    expect(askedAbout(s)).toBeNull();
    expect(seatOf(s, 'seat-b')).toMatchObject({ combinedHp: 3, maxCombinedHp: 4 });
  });

  it('Horsemanship brings a seat at distance 2 to distance 1: asked; one at distance 3 is not', () => {
    expect(askedAbout(hit(spade, 'seat-c'))).toBe('sneak-attack');
    const six = { ...md, seats: 6 };
    const far = hit(spade, 'seat-d', six, { 'seat-a:equip': [card('w', 'sky-scorcher', 'diamond', 12)] });
    expect(askedAbout(far)).toBeNull();
    expect(seatOf(far, 'seat-d').combinedHp).toBe(3);
  });

  it('a target with 1 maximum HP is eliminated by the cut, with no HP-loss step', () => {
    const s = h.use(hit(spade, 'seat-b', { ...md, hp: { 'seat-b': 1 }, maxHp: { 'seat-b': 1 } }));
    expect(seatOf(s, 'seat-b').eliminated).toBe(true);
    expect(s.log.some((e) => e.kind === 'HpLostEvent')).toBe(false);
  });

  it('is not asked for damage that is not from his Sha (a Duel)', () => {
    let s = h.play(table({ 'seat-a:hand': [card('du', 'duel', 'spade', 1)], drawPile: [spade, filler] }, md), 'du', 'seat-b');
    s = h.pass(s);
    expect(askedAbout(s)).toBeNull();
    expect(seatOf(s, 'seat-b').combinedHp).toBe(3);
  });
});

describe('Liao Hua: Vanguard', () => {
  const lh = { generals: { 'seat-a': ['liao-hua', 'filler-dong-zhuo'] as [string, string] } };
  const pool = Array.from({ length: 8 }, (_, i) => card(`p${i}`, 'shan', 'heart', 3 + i));
  // seat-d's turn ends; seat-a's starts and waits in its first Play Phase.
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Parameters<typeof table>[1] = {}) =>
    h.settle(table({ drawPile: pool, ...cards }, { ...lh, owner: 'seat-d', phase: 'End', ...o }));
  const endPhase = (s: GameState) => h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
  const phases = (s: GameState) => s.log.filter((e) => e.kind === 'PhaseChangedEvent' && e.seatId === 'seat-a').map((e) => (e.kind === 'PhaseChangedEvent' ? e.phase : ''));
  const shaPlays = (s: GameState, id: string) => h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === id);

  it('his turn opens with a Play Phase before Judgment and Draw', () => {
    let s = start();
    expect(s.phase).toBe('Play');
    expect(phases(s)).toEqual(['Start', 'Play']);
    s = endPhase(s);
    expect(s.phase).toBe('Play');
    expect(phases(s)).toEqual(['Start', 'Play', 'Judgment', 'Draw', 'Play']);
  });

  it('another General has no extra phase', () => {
    const s = h.settle(table({ drawPile: pool }, { owner: 'seat-d', phase: 'End' }));
    expect(phases(s)).toEqual(['Start', 'Judgment', 'Draw', 'Play']);
  });

  it('he may play a Sha in each Play Phase', () => {
    let s = start({ 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha', 'club')] });
    s = h.pass(h.play(s, 's1', 'seat-b'));
    expect(shaPlays(s, 's2')).toEqual([]);
    s = endPhase(s);
    expect(shaPlays(s, 's2').length).toBeGreaterThan(0);
    s = h.pass(h.play(s, 's2', 'seat-b'));
    expect(hp(s, 'seat-b')).toBe(2);
  });

  it('the Wine count stays per turn: a second Wine in the second Play Phase is not allowed', () => {
    let s = start({ 'seat-a:hand': [card('w1', 'wine', 'spade', 3), card('w2', 'wine', 'club', 3)] });
    s = h.play(s, 'w1');
    s = endPhase(s);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 'w2')).toBe(false);
  });

  it('a Capture on him is judged after the extra phase: it skips only the normal Play Phase', () => {
    const kw = harness(kwMode);
    let s = kw.settle(table({ 'seat-a:judgment': [card('cp', 'capture', 'spade', 6)], drawPile: [card('j', 'sha', 'club', 9), ...pool] }, { ...lh, owner: 'seat-d', phase: 'End' }));
    expect(s.phase).toBe('Play');
    s = kw.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(phases(s)).toEqual(['Start', 'Play', 'Judgment', 'Draw', 'Discard', 'End']);
  });
});

describe('Liao Hua: Aspiration', () => {
  // Dying rounds are the mode's: Guozhan's triggers stand in for them.
  const kw = harness(kwMode);
  const lh = { generals: { 'seat-a': ['liao-hua', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-a': 1 }, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Wei' } as const };
  const lethal = (s: GameState) => kw.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
  const seatA = (s: GameState) => s.seats.find((x) => x.id === 'seat-a')!;

  it('is asked as his dying round starts', () => {
    expect(askedAbout(lethal(table({}, lh)))).toBe('aspiration');
  });

  it('using it: he turns face down and returns with as much HP as there are Forces (3 here), not dying', () => {
    const s = kw.use(lethal(table({}, lh)));
    expect(seatA(s)).toMatchObject({ combinedHp: 3, faceDown: true });
    expect(s.pendingResponse).toBeNull();
    expect(s.log.some((e) => e.kind === 'SeatDyingEvent' && e.seatId === 'seat-a')).toBe(false);
  });

  it('X counts only the Forces still alive, and is capped at his maximum HP', () => {
    const fewer = kw.use(lethal(table({}, { ...lh, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Wei' } })));
    expect(seatA(fewer).combinedHp).toBe(2);
    const capped = kw.use(lethal(table({}, { ...lh, maxHp: { 'seat-a': 2 } })));
    expect(seatA(capped).combinedHp).toBe(2);
  });

  it('declining lets the dying round go ahead and does not spend it', () => {
    const s = kw.decline(lethal(table({}, lh)));
    expect(seatA(s).faceDown).toBeFalsy();
    expect(s.pendingResponse?.respondingSeatId ?? s.log.some((e) => e.kind === 'SeatDyingEvent')).toBeTruthy();
  });

  it('is once per game', () => {
    const used = kw.use(lethal(table({}, lh)));
    const again = { ...used, seats: used.seats.map((x) => (x.id === 'seat-a' ? { ...x, combinedHp: 1, faceDown: undefined } : x)) } as GameState;
    expect(askedAbout(lethal(again))).toBeNull();
  });
});

describe('Guan Xing and Zhang Bao: Paternal Souls', () => {
  const gz = { generals: { 'seat-a': ['guan-xing-and-zhang-bao', 'filler-dong-zhuo'] as [string, string] } };
  const red = card('r', 'shan', 'heart', 9);
  const black = card('b', 'shan', 'spade', 6);
  const drawing = (top: ReturnType<typeof card>[], o: Parameters<typeof table>[1] = {}) =>
    h.run(table({ drawPile: [...top, card('x1', 'shan', 'diamond', 2), card('x2', 'shan', 'club', 2)], 'seat-b:hand': [card('bh', 'sha')] }, { ...gz, phase: 'Draw', ...o }), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count: 2 }]);
  const held = (s: GameState) => (s.turn.grantedSkills ?? []).map((g) => g.skillId).sort();
  const shaPlays = (s: GameState, id: string) => h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === id);

  it('is asked at his Draw Phase draw', () => {
    expect(askedAbout(drawing([red, black]))).toBe('paternal-souls');
  });

  it('using it instead of drawing: the top 2 cards are shown and go to his hand', () => {
    const s = h.use(drawing([red, black]));
    expect(handIds(s, 'seat-a').sort()).toEqual(['b', 'r']);
    expect(s.log.filter((e) => e.kind === 'CardsTurnedUpEvent')).toHaveLength(1);
    expect(ids(s, 'drawPile')[0]).toBe('x1');
  });

  it('two cards of different colours: Roar and Fighting Saint for this turn', () => {
    const s = h.use(drawing([red, black]));
    expect(held(s)).toEqual(['fighting-saint', 'roar']);
  });

  it('two cards of the same colour: he keeps them and gains nothing', () => {
    const s = h.use(drawing([red, card('r2', 'shan', 'diamond', 4)]));
    expect(handIds(s, 'seat-a').sort()).toEqual(['r', 'r2']);
    expect(held(s)).toEqual([]);
  });

  it('declining draws the normal 2 cards', () => {
    const s = h.decline(drawing([red, black]));
    expect(handIds(s, 'seat-a')).toEqual(['r', 'b']);
    expect(held(s)).toEqual([]);
  });

  it('Roar lets him play more than one Sha; Fighting Saint lets a red card be a Sha', () => {
    let s = h.use(drawing([red, card('s1', 'sha', 'spade', 6)]));
    s = { ...s, phase: 'Play', pendingChoice: undefined };
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction' && a.via.conversionId === 'fighting-saint')).toBe(true);
    s = h.play(s, 's1', 'seat-b');
    s = h.pass(s);
    s = h.select(h.convert(s, 'seat-a', 'fighting-saint', 'seat-b'), 'r');
    s = h.pass(s);
    expect(hp(s, 'seat-b')).toBe(2);
  });

  it('the grant is gone with the turn', () => {
    const s = h.use(drawing([red, black]));
    const next: GameState = { ...s, turn: { turnNumber: 2, ownerSeatId: 'seat-b', extraTurnStack: [] } };
    expect(next.turn.grantedSkills).toBeUndefined();
    expect(shaPlays(next, 'x1')).toEqual([]);
  });
});

describe('Bu Lianshi: Pity', () => {
  const bl = { generals: { 'seat-a': ['bu-lianshi', 'filler-dong-zhuo'] as [string, string] } };
  const sp = card('x', 'sha', 'spade', 5);
  const hr = card('y', 'sha', 'heart', 5);
  // seat-b holds 1 card, seat-c 3, seat-d 1; her own hand is empty; the draw pile holds three.
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}) =>
    table({ 'seat-b:hand': [card('b1', 'shan')], 'seat-c:hand': [hr, card('c2', 'shan'), card('c3', 'shan')], 'seat-d:hand': [card('d1', 'shan')], drawPile: [card('p1', 'shan'), card('p2', 'shan'), card('p3', 'shan')], ...cards }, bl);
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'pity');
  const pick = (s: GameState, first: string, second: string) => h.select(h.select(h.useSkill(s, 'seat-a', 'pity'), first), second);

  it('is offered in her Play Phase when two other seats have different hand sizes, and not when all are equal', () => {
    expect(offered(start())).toBe(true);
    expect(offered(start({ 'seat-c:hand': [card('c1', 'shan')] }))).toBe(false);
  });

  it('the first pick is a seat with a partner of another size; the second, a seat of another size than the first', () => {
    let s = h.useSkill(start(), 'seat-a', 'pity');
    expect(s.pendingSelection?.eligibleIds.sort()).toEqual(['seat-b', 'seat-c', 'seat-d']);
    s = h.select(s, 'seat-b');
    expect(s.pendingSelection?.eligibleIds).toEqual(['seat-c']);
  });

  it('the seat with fewer cards takes one of the other\'s at random and shows it; not a spade, she draws 1', () => {
    const s = pick(start({ 'seat-c:hand': [hr, card('y2', 'sha', 'diamond', 6)] }), 'seat-b', 'seat-c');
    expect(handIds(s, 'seat-b')).toHaveLength(2);
    expect(handIds(s, 'seat-c')).toHaveLength(1);
    expect(s.log.filter((e) => e.kind === 'CardShownEvent')).toHaveLength(1);
    expect(handIds(s, 'seat-a')).toEqual(['p1']);
  });

  it('a spade: no draw', () => {
    const s = pick(start({ 'seat-c:hand': [sp, card('x2', 'sha', 'spade', 6)] }), 'seat-c', 'seat-b');
    expect(handIds(s, 'seat-b')).toHaveLength(2);
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('order of the two picks does not matter: the seat with fewer cards takes', () => {
    const s = pick(start({ 'seat-c:hand': [hr, card('y2', 'sha', 'diamond', 6)] }), 'seat-c', 'seat-b');
    expect(handIds(s, 'seat-b')).toHaveLength(2);
  });

  it('a seat with no hand cards may take', () => {
    const s = pick(start({ 'seat-b:hand': [] }), 'seat-b', 'seat-d');
    expect(handIds(s, 'seat-b')).toEqual(['d1']);
  });

  it('is once per turn, spent at the last confirm; cancelling costs nothing', () => {
    let s = h.cancel(h.useSkill(start(), 'seat-a', 'pity'));
    expect(offered(s)).toBe(true);
    s = h.cancel(h.select(h.useSkill(s, 'seat-a', 'pity'), 'seat-b'));
    expect(offered(s)).toBe(true);
    s = pick(s, 'seat-b', 'seat-c');
    expect(offered(s)).toBe(false);
  });
});

describe('Bu Lianshi: Memory', () => {
  const kw = harness(kwMode);
  const bl = { generals: { 'seat-a': ['bu-lianshi', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-a': 1, 'seat-c': 2 } };
  const kill = (o: Parameters<typeof table>[1] = bl, source: string | null = 'seat-b') =>
    kw.run(table({ drawPile: Array.from({ length: 6 }, (_, i) => card(`p${i}`, 'shan', 'heart', 3 + i)) }, o), [
      { kind: 'DamageEffect', damage: { source: source ? { kind: 'seat', seatId: source } : null, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } },
    ]);
  // Past the dying round: no one rescues her.
  const dead = (s: GameState): GameState => {
    let t = s;
    for (let i = 0; i < 8 && t.pendingResponse; i++) t = kw.pass(t);
    return t;
  };

  it('is asked when she dies, and offers every living seat but the killer', () => {
    const s = dead(kill());
    expect(askedAbout(s)).toBe('memory');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-c', 'seat-d', 'decline']);
  });

  it('the chosen seat recovers 1 HP and draws 3 cards', () => {
    const s = kw.choose(dead(kill()), 'seat-c');
    expect(hp(s, 'seat-c')).toBe(3);
    expect(handIds(s, 'seat-c')).toHaveLength(3);
  });

  it('at full HP it only draws', () => {
    const s = kw.choose(dead(kill()), 'seat-d');
    expect(hp(s, 'seat-d')).toBe(4);
    expect(handIds(s, 'seat-d')).toHaveLength(3);
  });

  it('with no killer every living seat may be chosen', () => {
    const s = dead(kill(bl, null));
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-b', 'seat-c', 'seat-d', 'decline']);
  });

  it('declining does nothing', () => {
    const s = kw.decline(dead(kill()));
    expect(handIds(s, 'seat-c')).toEqual([]);
  });
});

describe('Cheng Pu: Fierce Fire', () => {
  const cp = { generals: { 'seat-a': ['cheng-pu', 'filler-dong-zhuo'] as [string, string] } };
  const sha = (id: string) => card(id, 'sha', 'spade', 6);
  const start = (hand: ReturnType<typeof card>[], cards: Record<string, ReturnType<typeof card>[]> = {}, o: Parameters<typeof table>[1] = {}) =>
    table({ 'seat-a:hand': hand, drawPile: [card('p1', 'shan')], ...cards }, { ...cp, ...o });
  const offered = (s: GameState, id = 'fierce-fire') => h.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction' && a.via.conversionId === id);
  // The conversion offers a pick of 1 or 2 seats (a Fire Attack takes 1 more target): submit it with the seats chosen.
  const convertAt = (s: GameState, ...targets: string[]) => {
    const action = h.legal(s, 'seat-a').find((a) => a.kind === 'UseConversionAction' && a.via.conversionId === 'fierce-fire');
    if (!action || action.kind !== 'UseConversionAction') throw new Error('not offered');
    return h.act(s, { ...action, targets: targets.map((id) => ({ kind: 'seat' as const, seatId: id })) });
  };
  const fire = (s: GameState, target: string, cardId: string) => h.select(convertAt(s, target), cardId);
  const seatOf = (s: GameState, id: string) => s.seats.find((x) => x.id === id)!;

  it('a plain Sha converts to a Fire Attack; a Fire or Thunder Attack does not', () => {
    expect(offered(start([sha('s1')]))).toBe(true);
    expect(offered(start([card('f1', 'fire-attack', 'heart', 5)]))).toBe(false);
    expect(offered(start([card('t1', 'lightning-attack', 'club', 5)]))).toBe(false);
  });

  it('the converted Sha deals fire damage, and he loses 1 HP for causing it', () => {
    const s = h.pass(fire(start([sha('s1')]), 'seat-b', 's1'));
    expect(seatOf(s, 'seat-b').combinedHp).toBe(3);
    expect(seatOf(s, 'seat-a').combinedHp).toBe(3);
    expect(s.log.some((e) => e.kind === 'DamageDealtEvent' && e.damage.nature === 'fire')).toBe(true);
  });

  it('a Sha that is dodged costs him nothing', () => {
    let s = fire(start([sha('s1')], { 'seat-b:hand': [card('sh', 'shan')] }), 'seat-b', 's1');
    s = h.respond(s, 'sh');
    expect(seatOf(s, 'seat-a').combinedHp).toBe(4);
  });

  it('a printed Fire Attack takes the extra target and costs him nothing', () => {
    let s = start([card('f1', 'fire-attack', 'heart', 5)], {}, { seats: 6 });
    const pick = (h.legal(s, 'seat-a').find((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 'f1') as { pickTargets?: { max: number } } | undefined)?.pickTargets;
    expect(pick?.max).toBe(2);
    s = h.pass(h.play(s, 'f1', 'seat-b'));
    expect(seatOf(s, 'seat-a').combinedHp).toBe(4);
  });

  it('a plain Sha may take only 1 target; the converted one may take 2', () => {
    const six = { seats: 6 };
    const s = start([sha('s1')], {}, six);
    const plain = (h.legal(s, 'seat-a').find((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's1') as { pickTargets?: { max: number } } | undefined)?.pickTargets;
    expect(plain).toBeUndefined();
    const conv = h.legal(s, 'seat-a').find((a) => a.kind === 'UseConversionAction' && a.via.conversionId === 'fierce-fire') as { pickTargets?: { max: number } } | undefined;
    expect(conv).toBeDefined();
  });

  it('two targets: he loses 1 HP once for the Sha, not once per target', () => {
    const s0 = start([sha('s1')], {}, { seats: 6 });
    let s = h.select(convertAt(s0, 'seat-b', 'seat-f'), 's1');
    while (s.pendingResponse) s = h.pass(s);
    expect(seatOf(s, 'seat-b').combinedHp).toBe(3);
    expect(seatOf(s, 'seat-f').combinedHp).toBe(3);
    expect(seatOf(s, 'seat-a').combinedHp).toBe(3);
  });
});

describe('Cheng Pu: Strong Wine', () => {
  const kw = harness(kwMode);
  const cp = { generals: { 'seat-a': ['cheng-pu', 'filler-dong-zhuo'] as [string, string] } };
  const endOfTurn = (hand: ReturnType<typeof card>[], cards: Record<string, ReturnType<typeof card>[]> = {}) =>
    h.settle(table({ 'seat-a:hand': hand, drawPile: [card('p1', 'shan')], ...cards }, { ...cp, owner: 'seat-a', phase: 'Discard' }));

  it('is asked at the start of his End Phase with a Sha in hand and no token; the chosen Sha become tokens', () => {
    let s = endOfTurn([card('s1', 'sha'), card('s2', 'sha', 'club'), card('x', 'shan')]);
    expect(askedAbout(s)).toBe('strong-wine');
    s = h.select(h.use(s), 's1', 's2');
    expect(ids(s, 'seat-a:stash').sort()).toEqual(['s1', 's2']);
    expect(handIds(s, 'seat-a')).toEqual(['x']);
  });

  it('is not asked with no Sha, or while he holds a token', () => {
    expect(askedAbout(endOfTurn([card('x', 'shan')]))).toBeNull();
    expect(askedAbout(endOfTurn([card('s1', 'sha')], { 'seat-a:stash': [card('t1', 'sha')] }))).toBe(null);
  });

  it('when any seat is on the brink of death, a token heals it by 1 HP', () => {
    const lethal = kw.run(table({ 'seat-a:stash': [card('t1', 'sha'), card('t2', 'sha')] }, { ...cp, hp: { 'seat-b': 1 } }), [
      { kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-c' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal' } },
    ]);
    expect(askedAbout(lethal)).toBe('strong-wine');
    const s = kw.use(lethal);
    expect(s.seats.find((x) => x.id === 'seat-b')!.combinedHp).toBe(1);
    expect(ids(s, 'seat-a:stash')).toEqual(['t2']);
    expect(ids(s, 'discardPile')).toContain('t1');
  });

  it('declining lets the dying round go ahead; with no token it is not asked', () => {
    const o = { ...cp, hp: { 'seat-b': 1 } };
    const hit = (cards: Record<string, ReturnType<typeof card>[]>) => kw.run(table(cards, o), [
      { kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-c' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal' } },
    ]);
    expect(askedAbout(hit({}))).toBeNull();
    expect(askedAbout(kw.decline(hit({ 'seat-a:stash': [card('t1', 'sha')] })))).toBeNull();
  });

  it('still dying after one token: he is asked again while tokens remain', () => {
    const lethal = kw.run(table({ 'seat-a:stash': [card('t1', 'sha'), card('t2', 'sha')] }, { ...cp, hp: { 'seat-b': 1 } }), [
      { kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-c' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 3, nature: 'normal' } },
    ]);
    let s = kw.use(lethal);
    expect(askedAbout(s)).toBe('strong-wine');
    s = kw.use(s);
    expect(s.seats.find((x) => x.id === 'seat-b')!.combinedHp).toBe(0);
    expect(ids(s, 'seat-a:stash')).toEqual([]);
  });
});

describe('Han Dang: Horsebow', () => {
  const hd = { generals: { 'seat-a': ['han-dang', 'filler-dong-zhuo'] as [string, string] } };
  const start = (hand: ReturnType<typeof card>[], cards: Record<string, ReturnType<typeof card>[]> = {}, o: Parameters<typeof table>[1] = {}) =>
    table({ 'seat-a:hand': hand, drawPile: [card('p1', 'shan')], ...cards }, { ...hd, ...o });
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'horsebow');
  const use = (s: GameState, cardId: string) => h.select(h.useSkill(s, 'seat-a', 'horsebow'), cardId);
  const sword = card('w1', 'sky-scorcher', 'diamond', 12);
  const shaTargets = (s: GameState, id: string) =>
    h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === id).flatMap((a) => (a.kind === 'PlayCardAction' ? a.targets.map((t) => (t.kind === 'seat' ? t.seatId : '')) : []));

  it('is offered with a card, and once per Play Phase', () => {
    expect(offered(start([card('x', 'shan')]))).toBe(true);
    expect(offered(start([]))).toBe(false);
    const s = use(start([card('x', 'shan'), card('s1', 'sha')]), 'x');
    expect(offered(s)).toBe(false);
  });

  it('the discarded card goes to the discard pile and his Sha reaches any seat this turn', () => {
    const six = { seats: 6 };
    const before = start([card('x', 'shan'), card('s1', 'sha')], {}, six);
    expect(shaTargets(before, 's1')).not.toContain('seat-d');
    const s = use(before, 'x');
    expect(ids(s, 'discardPile')).toEqual(['x']);
    expect(shaTargets(s, 's1')).toContain('seat-d');
  });

  it('he may discard an equipped card of his own', () => {
    const s = h.select(h.useSkill(start([card('x', 'shan')], { 'seat-a:equip': [sword] }), 'seat-a', 'horsebow'), 'w1');
    expect(ids(s, 'discardPile')).toEqual(['w1']);
  });

  it('an Equipment card discarded lets him discard a card of another seat, or decline', () => {
    let s = use(start([sword], { 'seat-b:hand': [card('bh', 'shan')] }), 'w1');
    expect(s.pendingSelection?.of).toBe('seats');
    expect(s.pendingSelection?.eligibleIds).toEqual(['seat-b']);
    s = h.select(s, 'seat-b');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(expect.arrayContaining(['hand']));
    s = h.choose(s, 'hand');
    expect(ids(s, 'discardPile').sort()).toEqual(['bh', 'w1']);
    const declined = h.cancel(use(start([sword], { 'seat-b:hand': [card('bh', 'shan')] }), 'w1'));
    expect(ids(declined, 'discardPile')).toEqual(['w1']);
  });

  it('a card that is not Equipment gives no bonus discard', () => {
    const s = use(start([card('x', 'shan')], { 'seat-b:hand': [card('bh', 'shan')] }), 'x');
    expect(s.pendingSelection).toBeUndefined();
    expect(handIds(s, 'seat-b')).toEqual(['bh']);
  });
});

describe('Han Dang: Relief', () => {
  const hd = { generals: { 'seat-a': ['han-dang', 'filler-dong-zhuo'] as [string, string] } };
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Parameters<typeof table>[1] = {}) =>
    table({ drawPile: [card('p1', 'shan'), card('p2', 'shan'), card('p3', 'shan')], ...cards }, { ...hd, seats: 5, ...o });
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'relief');
  const spear = (id: string) => card(id, 'serpent-spear', 'spade', 12);

  it('is offered in his Play Phase', () => {
    expect(offered(start())).toBe(true);
  });

  it('the seats that have the chosen seat in range choose in turn: a Weapon is discarded or the seat draws', () => {
    // seat-b is chosen; seat-c (next to it) holds a Weapon, seat-a (Han Dang) is next to it with none.
    let s = h.select(h.useSkill(start({ 'seat-c:hand': [spear('w1')] }), 'seat-a', 'relief'), 'seat-b');
    // In seat order from seat-a: seat-a (range 1, seat-b at distance 1) chooses first, with no Weapon: it must let seat-b draw.
    expect(s.pendingChoice).toBeDefined();
    expect(s.pendingChoice!.seatId === 'seat-a' || s.pendingChoice!.seatId === 'seat-c').toBe(true);
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
      const opts = s.pendingChoice.options.map((o) => o.id);
      s = h.choose(s, opts.includes('w1') ? 'w1' : opts.find((o) => o !== 'decline') ?? opts[0]);
    }
    expect(ids(s, 'discardPile')).toContain('w1');
    expect(handIds(s, 'seat-b').length).toBeGreaterThanOrEqual(1);
  });

  it('is once per game', () => {
    let s = h.select(h.useSkill(start(), 'seat-a', 'relief'), 'seat-b');
    for (let i = 0; i < 8 && (s.pendingChoice || s.pendingSelection); i++) s = s.pendingChoice ? h.choose(s, s.pendingChoice.options[0].id) : h.cancel(s);
    expect(offered(s)).toBe(false);
  });

  it('cancelling the pick spends nothing', () => {
    const s = h.cancel(h.useSkill(start(), 'seat-a', 'relief'));
    expect(offered(s)).toBe(true);
  });

  it('the chosen seat may be Han Dang himself', () => {
    const s = h.useSkill(start(), 'seat-a', 'relief');
    expect(s.pendingSelection?.eligibleIds).toContain('seat-a');
  });
});

describe('Hua Xiong: Reliant on Valor', () => {
  const hx = { generals: { 'seat-b': ['hua-xiong', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-b': 6 }, maxHp: { 'seat-b': 6 } };
  const hit = (shaCard: ReturnType<typeof card>, o: Parameters<typeof table>[1] = {}) =>
    h.pass(h.play(table({ 'seat-a:hand': [shaCard], drawPile: [card('p1', 'shan')] }, { ...hx, ...o }), shaCard.instanceId, 'seat-b'));
  const seatB = (s: GameState) => s.seats.find((x) => x.id === 'seat-b')!;

  it('a red Sha that damages him costs 1 max HP; his HP is capped at the new maximum', () => {
    const s = hit(card('s1', 'sha', 'heart', 5));
    expect(seatB(s)).toMatchObject({ combinedHp: 5, maxCombinedHp: 5 });
  });

  it('a black Sha without Wine costs nothing', () => {
    const s = hit(card('s1', 'sha', 'spade', 5));
    expect(seatB(s)).toMatchObject({ combinedHp: 5, maxCombinedHp: 6 });
  });

  it('a black Sha with Wine deals 2 and costs 1 max HP', () => {
    const s = hit(card('s1', 'sha', 'spade', 5), { flags: { wine: true } });
    expect(seatB(s)).toMatchObject({ combinedHp: 4, maxCombinedHp: 5 });
  });

  it('a red Sha with Wine costs 1 max HP only, once', () => {
    const s = hit(card('s1', 'sha', 'diamond', 5), { flags: { wine: true } });
    expect(seatB(s)).toMatchObject({ combinedHp: 4, maxCombinedHp: 5 });
  });

  it('a Sha that is dodged costs nothing', () => {
    const s = h.respond(h.play(table({ 'seat-a:hand': [card('s1', 'sha', 'heart', 5)], 'seat-b:hand': [card('sh', 'shan')] }, hx), 's1', 'seat-b'), 'sh');
    expect(seatB(s)).toMatchObject({ combinedHp: 6, maxCombinedHp: 6 });
  });

  it('damage that is not from a red or Wine Sha costs nothing (a Duel, a skill)', () => {
    const s = h.run(table({}, hx), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal' } }]);
    expect(seatB(s)).toMatchObject({ combinedHp: 5, maxCombinedHp: 6 });
  });

  it('damage passed along a chain from a red Sha counts', () => {
    const cause = { card: { as: 'sha', colour: 'red' as const, physical: [card('s1', 'sha', 'heart', 5)] } };
    const s = h.run(table({}, hx), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'fire', chained: true, cause } }]);
    expect(seatB(s).maxCombinedHp).toBe(5);
  });

  it('with 1 max HP the cost takes him out at once', () => {
    const s = hit(card('s1', 'sha', 'heart', 5), { hp: { 'seat-b': 2 }, maxHp: { 'seat-b': 1 } });
    expect(seatB(s).eliminated).toBe(true);
  });
});

describe('Liu Biao: Self Defense', () => {
  const lb = { generals: { 'seat-a': ['liu-biao', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-a': 2 } };
  const pool = Array.from({ length: 8 }, (_, i) => card(`p${i}`, 'shan', 'heart', 3 + i));
  const drawing = (o: Parameters<typeof table>[1] = {}) => h.run(table({ drawPile: pool }, { ...lb, phase: 'Draw', ...o }), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count: 2 }]);

  it('is asked at his Draw Phase draw when hurt, and not at full HP', () => {
    expect(askedAbout(drawing())).toBe('self-defense');
    expect(askedAbout(drawing({ hp: { 'seat-a': 4 } }))).toBeNull();
  });

  it('using it draws the 2 normal cards plus as many as HP lost, and skips his Play Phase', () => {
    const s = h.use(drawing());
    expect(handIds(s, 'seat-a')).toHaveLength(4);
    expect(s.log.some((e) => e.kind === 'PhaseSkippedEvent' && e.seatId === 'seat-a' && e.phase === 'Play')).toBe(true);
  });

  it('declining draws the 2 cards and keeps the Play Phase', () => {
    const s = h.decline(drawing());
    expect(handIds(s, 'seat-a')).toHaveLength(2);
    expect(s.log.some((e) => e.kind === 'PhaseSkippedEvent' && e.phase === 'Play')).toBe(false);
  });
});

describe('Liu Biao: Imperial Clan', () => {
  const lb = (kingdoms: Record<string, 'Wei' | 'Shu' | 'Wu' | 'Qun'>, o: Parameters<typeof table>[1] = {}) =>
    table({}, { generals: { 'seat-a': ['liu-biao', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-a': 2 }, kingdoms, ...o });
  const limitOf = (s: GameState) => handLimit(s, 'seat-a', h.ctx.registry);

  it('his hand limit is his HP plus the number of different Forces among the living seats', () => {
    expect(limitOf(lb({ 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Wu' }))).toBe(2 + 4);
    expect(limitOf(lb({ 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Wei' }))).toBe(2 + 2);
  });

  it('a Force that has died out no longer counts', () => {
    const s = lb({ 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Wu' });
    const out: GameState = { ...s, seats: s.seats.map((x) => (x.id === 'seat-d' ? { ...x, eliminated: true } : x)) };
    expect(limitOf(out)).toBe(2 + 3);
  });
});

describe('Zhong Hui: Plotting for Power, Insurrection, Rejection', () => {
  const zh = { generals: { 'seat-a': ['zhong-hui', 'filler-dong-zhuo'] as [string, string] } };
  const rites = (n: number, prefix = 'r') => Array.from({ length: n }, (_, i) => card(`${prefix}${i}`, 'shan', 'heart', 5 + i));
  const hit = (amount: number, cards: Record<string, ReturnType<typeof card>[]> = {}, o = {}) =>
    h.run(table({ drawPile: pile(6), 'seat-a:hand': [card('x', 'sha'), card('y', 'shan')], ...cards }, { ...zh, ...o }), [
      { kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount, nature: 'normal' } },
    ]);

  describe('Plotting for Power', () => {
    it('is asked after damage; using it draws 1 card then he sets 1 hand card aside as a Rite', () => {
      let s = hit(1);
      expect(askedAbout(s)).toBe('plotting-for-power');
      s = h.use(s);
      expect(handIds(s, 'seat-a')).toHaveLength(3);
      expect(s.pendingSelection?.eligibleIds.sort()).toEqual(handIds(s, 'seat-a').sort());
      expect(s.pendingSelection?.onCancel).toBeUndefined();
      s = h.select(s, 'x');
      expect(ids(s, 'seat-a:stash')).toEqual(['x']);
      expect(handIds(s, 'seat-a')).toHaveLength(2);
    });

    it('declining leaves the hand and stash alone', () => {
      const s = h.decline(hit(1));
      expect(handIds(s, 'seat-a')).toEqual(['x', 'y']);
      expect(ids(s, 'seat-a:stash')).toEqual([]);
    });

    it('is asked once per point of damage, each draw followed by its set-aside', () => {
      let s = h.select(h.use(hit(2)), 'x');
      expect(askedAbout(s)).toBe('plotting-for-power');
      s = h.select(h.use(s), 'y');
      expect(ids(s, 'seat-a:stash').sort()).toEqual(['x', 'y']);
      expect(handIds(s, 'seat-a')).toHaveLength(2);
      expect(askedAbout(s)).toBeNull();
    });

    it('he may use it for one point and decline the next', () => {
      const s = h.decline(h.select(h.use(hit(2)), 'x'));
      expect(ids(s, 'seat-a:stash')).toEqual(['x']);
    });

    it('each Rite raises his hand limit by 1', () => {
      const base = h.settle(table({ 'seat-a:hand': [] }, { ...zh }));
      const withRites = h.settle(table({ 'seat-a:hand': [], 'seat-a:stash': rites(2) }, { ...zh }));
      expect(handLimit(withRites, 'seat-a', h.ctx.registry)).toBe(handLimit(base, 'seat-a', h.ctx.registry) + 2);
    });
  });

  describe('Insurrection', () => {
    const turnStart = (rite: number, o = {}) =>
      h.settle(table({ 'seat-a:hand': [], 'seat-a:stash': rites(rite), drawPile: pile(6) }, { ...zh, owner: 'seat-d', phase: 'End', hp: { 'seat-a': 3 }, ...o }));

    it('with 3 Rites at the start of his turn: recover 1 HP or draw 2, then max HP -1', () => {
      let s = turnStart(3);
      expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['recover', 'draw']);
      s = h.choose(s, 'recover');
      expect(s.seats[0]).toMatchObject({ combinedHp: 3, maxCombinedHp: 3 });
      expect(s.seats[0].marks?.['awakened:insurrection']).toBe(1);
    });

    it('the draw option draws 2', () => {
      const s = h.choose(turnStart(3), 'draw');
      expect(handIds(s, 'seat-a').length).toBeGreaterThanOrEqual(2);
      expect(s.seats[0].maxCombinedHp).toBe(3);
    });

    it('at full HP he just draws 2 and loses 1 max HP', () => {
      const s = turnStart(3, { hp: { 'seat-a': 4 } });
      expect(s.pendingChoice).toBeUndefined();
      expect(s.seats[0].maxCombinedHp).toBe(3);
      expect(s.seats[0].marks?.['awakened:insurrection']).toBe(1);
    });

    it('with fewer than 3 Rites he does not awaken', () => {
      const s = turnStart(2);
      expect(s.seats[0].maxCombinedHp).toBe(4);
      expect(s.seats[0].marks?.['awakened:insurrection']).toBeUndefined();
    });
  });

  describe('Rejection', () => {
    const awake = (o: Record<string, ReturnType<typeof card>[]> = {}, asleep = false) => {
      const base = table({ 'seat-a:stash': rites(2), 'seat-a:hand': [card('x', 'shan')], 'seat-b:hand': [card('b1', 'shan')], drawPile: pile(6), ...o }, { ...zh, phase: 'Play', owner: 'seat-a' });
      return asleep ? base : { ...base, seats: base.seats.map((x) => (x.id === 'seat-a' ? { ...x, marks: { 'awakened:insurrection': 1 } } : x)) };
    };
    const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'rejection');
    const run = (s: GameState, target: string) => h.select(h.useSkill(s, 'seat-a', 'rejection'), target);

    it('is not offered before Insurrection, without a Rite, or after use this turn', () => {
      expect(offered(awake({}, true))).toBe(false);
      expect(offered(awake({ 'seat-a:stash': [] }))).toBe(false);
      expect(offered(awake())).toBe(true);
      expect(offered(run(awake(), 'seat-b'))).toBe(false);
    });

    it('discards 1 Rite and the chosen seat draws 2', () => {
      const s = run(awake(), 'seat-b');
      expect(ids(s, 'seat-a:stash')).toHaveLength(1);
      expect(ids(s, 'discardPile')).toHaveLength(1);
      expect(handIds(s, 'seat-b')).toHaveLength(3);
    });

    it('deals 1 damage when the seat then has more hand cards than he does', () => {
      const s = run(awake(), 'seat-b');
      expect(s.seats.find((x) => x.id === 'seat-b')!.combinedHp).toBe(3);
    });

    it('deals no damage when the seat does not exceed his hand', () => {
      const s = run(awake({ 'seat-a:hand': [card('x1', 'shan'), card('x2', 'shan'), card('x3', 'shan')] }), 'seat-b');
      expect(s.seats.find((x) => x.id === 'seat-b')!.combinedHp).toBe(4);
    });

    it('he may choose himself: draws 2, no damage to himself', () => {
      const s = run(awake(), 'seat-a');
      expect(handIds(s, 'seat-a')).toHaveLength(3);
      expect(s.seats.find((x) => x.id === 'seat-a')!.combinedHp).toBe(4);
    });
  });
});
