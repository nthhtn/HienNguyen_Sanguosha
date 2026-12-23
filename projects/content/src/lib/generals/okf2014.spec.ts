import type { GameState } from 'engine';
import { abilityLog, askedAbout, card, harness, handIds, hp, ids, table } from './skills.testing';

const h = harness();
const gy = { generals: { 'seat-a': ['gu-yong', 'filler-dong-zhuo'] as [string, string] } };
const pile = [card('t1', 'shan', 'club', 2), card('t2', 'shan', 'club', 3), card('t3', 'shan', 'club', 4), card('t4', 'shan', 'club', 5)];

describe('Gu Yong: Cautious Action', () => {
  const cards = { 'seat-a:hand': [card('a1', 'sha'), card('a2', 'shan')], 'seat-a:equip': [card('w1', 'crossbow')], drawPile: pile };

  it('discards 2 cards, equipment included, and draws 1', () => {
    let s = h.useSkill(table(cards, gy), 'seat-a', 'cautious-action');
    expect(s.pendingSelection!.eligibleIds).toEqual(['a1', 'a2', 'w1']);
    s = h.select(s, 'a1', 'w1');
    expect(handIds(s, 'seat-a')).toEqual(['a2', 't1']);
    expect(ids(s, 'discardPile').sort()).toEqual(['a1', 'w1']);
  });

  it('can be used again in the same Play Phase', () => {
    let s = h.select(h.useSkill(table(cards, gy), 'seat-a', 'cautious-action'), 'a1', 'a2');
    s = h.select(h.useSkill(s, 'seat-a', 'cautious-action'), 'w1', 't1');
    expect(handIds(s, 'seat-a')).toEqual(['t2']);
  });

  it('is not offered with fewer than 2 cards', () => {
    const s = table({ 'seat-a:hand': [card('a1', 'sha')] }, gy);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });
});

describe('Gu Yong: Uphold Unity', () => {
  const red = [card('r1', 'sha', 'heart'), card('r2', 'shan', 'diamond')];
  const ended = (hand: ReturnType<typeof card>[]) => h.act(table({ 'seat-a:hand': hand, drawPile: pile }, gy), { kind: 'EndPhaseAction', seatId: 'seat-a' });
  const shown = (s: GameState) => s.log.filter((e) => e.kind === 'CardShownEvent').length;

  it('is asked when his End Phase begins, and declining shows nothing', () => {
    const s = ended(red);
    expect(askedAbout(s)).toBe('uphold-unity');
    const declined = h.decline(s);
    expect(shown(declined)).toBe(0);
  });

  it('a hand of one colour: up to that many seats draw 1, himself included', () => {
    let s = h.use(ended(red));
    expect(s.pendingSelection!.max).toBe(2);
    s = h.select(s, 'seat-a', 'seat-c');
    expect(handIds(s, 'seat-a')).toEqual(['r1', 'r2', 't1']);
    expect(handIds(s, 'seat-c')).toEqual(['t2']);
    expect(shown(s)).toBe(2);
  });

  it('a mixed hand is shown and nobody draws', () => {
    const s = h.use(ended([card('r1', 'sha', 'heart'), card('b1', 'shan', 'spade')]));
    expect(s.pendingSelection).toBeFalsy();
    expect(shown(s)).toBe(2);
    expect(abilityLog(s).length).toBeGreaterThan(0);
  });

  it('is not asked with an empty hand', () => {
    expect(askedAbout(ended([]))).toBeNull();
  });
});

describe('Ju Shou: Progressive Strategy', () => {
  const js = { generals: { 'seat-a': ['ju-shou', 'filler-dong-zhuo'] as [string, string] } };
  const start = (hand: ReturnType<typeof card>[]) => table({ 'seat-a:hand': hand, drawPile: pile }, js);

  it('is asked for a card of the same suit as the one before, and draws 1', () => {
    let s = h.play(start([card('p1', 'crossbow', 'club', 2), card('p2', 'eight-trigrams', 'club', 9)]), 'p1');
    expect(askedAbout(s)).toBeNull();
    s = h.play(s, 'p2');
    expect(askedAbout(s)).toBe('progressive-strategy');
    expect(handIds(h.use(s), 'seat-a')).toEqual(['t1']);
  });

  it('is asked for the same number', () => {
    const s = h.play(h.play(start([card('p1', 'crossbow', 'club', 9), card('p2', 'eight-trigrams', 'heart', 9)]), 'p1'), 'p2');
    expect(askedAbout(s)).toBe('progressive-strategy');
  });

  it('is not asked when neither matches', () => {
    const s = h.play(h.play(start([card('p1', 'crossbow', 'club', 2), card('p2', 'eight-trigrams', 'heart', 9)]), 'p1'), 'p2');
    expect(askedAbout(s)).toBeNull();
  });
});

describe('Ju Shou: Arrow of the North', () => {
  const js = { generals: { 'seat-a': ['ju-shou', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-a': 2 } };
  const hit = (amount = 1) => ({ kind: 'DamageEffect' as const, damage: { source: { kind: 'seat' as const, seatId: 'seat-b' }, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount, nature: 'normal' as const } });

  it('recovers 1 HP after the first damage of a turn, even a damage of 2', () => {
    expect(hp(h.run(table({}, { ...js, hp: { 'seat-a': 4 } }), [hit(2)]), 'seat-a')).toBe(3);
  });

  it('loses 1 HP after each later damage of that turn', () => {
    const s = h.run(table({}, { ...js, hp: { 'seat-a': 4 } }), [hit(), hit()]);
    expect(hp(s, 'seat-a')).toBe(2);
  });
});

describe('Zhu Huan: Lure', () => {
  const zh = { generals: { 'seat-a': ['zhu-huan', 'filler-dong-zhuo'] as [string, string] } };
  const ended = (mine: ReturnType<typeof card>[], theirs: ReturnType<typeof card>[] = [card('t', 'peach')]) =>
    h.act(table({ 'seat-a:hand': mine, 'seat-b:hand': theirs }, zh), { kind: 'EndPhaseAction', seatId: 'seat-a' });

  it('is asked when his End Phase begins, and not with an empty hand', () => {
    expect(askedAbout(ended([card('m', 'shan')]))).toBe('lure');
    expect(askedAbout(ended([]))).toBeNull();
  });

  it('a card that is not a Sha is discarded and he takes a card of that seat', () => {
    let s = h.select(h.use(ended([card('m', 'shan')])), 'seat-b');
    expect(ids(s, 'discardPile')).toEqual(['m']);
    s = h.choose(s, 'hand');
    expect(handIds(s, 'seat-a')).toEqual(['t']);
  });

  it('a discarded Sha gives him nothing', () => {
    const s = h.select(h.use(ended([card('m', 'sha')])), 'seat-b');
    expect(ids(s, 'discardPile')).toEqual(['m']);
    expect(s.pendingChoice).toBeFalsy();
    expect(handIds(s, 'seat-b')).toEqual(['t']);
  });
});

describe('Zhou Cang: Loyal Bravery', () => {
  const zc = { generals: { 'seat-a': ['zhou-cang', 'filler-dong-zhuo'] as [string, string] } };
  const start = () => table({ 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha')], 'seat-b:hand': [card('d1', 'shan')] }, zc);
  const dodged = () => h.respond(h.play(start(), 's1', 'seat-b'), 'd1');

  it('is asked when the target plays a Shan, and declining leaves it in the pile', () => {
    const s = dodged();
    expect(askedAbout(s)).toBe('loyal-bravery');
    expect(ids(h.decline(s), 'discardPile')).toContain('d1');
  });

  it('gives the Shan to another seat and may use a Sha on the same target, past the limit', () => {
    let s = h.use(dodged());
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['seat-a', 'seat-c', 'seat-d']);
    s = h.choose(s, 'seat-c');
    expect(handIds(s, 'seat-c')).toEqual(['d1']);
    s = h.select(s, 's2');
    s = h.pass(s);
    expect(hp(s, 'seat-b')).toBe(3);
  });

  it('keeping the Shan himself gives no extra Sha', () => {
    const s = h.choose(h.use(dodged()), 'seat-a');
    expect(handIds(s, 'seat-a')).toContain('d1');
    expect(s.pendingSelection).toBeFalsy();
  });

  it('is not asked when the Sha hits', () => {
    const s = h.pass(h.play(start(), 's1', 'seat-b'));
    expect(askedAbout(s)).toBeNull();
  });
});

describe('Zhang Song: Keen Insight', () => {
  const zs = { generals: { 'seat-a': ['zhang-song', 'filler-dong-zhuo'] as [string, string] } };
  const started = () => h.run(table({ 'seat-a:hand': [card('a1', 'crossbow'), card('a2', 'sha')], 'seat-b:hand': [card('b1', 'eight-trigrams')], drawPile: pile }, { ...zs, phase: 'Start' }), []);

  it('shows a card of the picked seat, which keeps it, and draws for the same type', () => {
    let s = h.select(h.use(started()), 'seat-b');
    expect(handIds(s, 'seat-b')).toEqual(['b1']);
    expect(s.log.some((e) => e.kind === 'CardShownEvent')).toBe(true);
    s = h.play(s, 'a1');
    expect(askedAbout(s)).toBe('keen-insight');
    expect(handIds(h.use(s), 'seat-a')).toContain('t1');
  });

  it('is not asked for a card of another type', () => {
    let s = h.select(h.use(started()), 'seat-b');
    s = h.play(s, 'a2', 'seat-b');
    expect(askedAbout(s)).toBeNull();
  });
});

describe('Zhang Song: Image Offering', () => {
  const zs = { generals: { 'seat-b': ['zhang-song', 'filler-dong-zhuo'] as [string, string] } };
  const started = () => h.run(table({ 'seat-b:hand': [card('z1', 'sha')], drawPile: pile }, { ...zs, phase: 'Start' }), []);

  it('draws 2, gives 2, and loses 1 HP when that seat killed nobody', () => {
    let s = h.use(started());
    expect(s.pendingSelection!.seatId).toBe('seat-b');
    s = h.select(s, 'z1', 't1');
    expect(handIds(s, 'seat-a')).toEqual(['z1', 't1']);
    expect(hp(s, 'seat-b')).toBe(4);
    s = h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(hp(s, 'seat-b')).toBe(3);
  });

  it('declining gives nothing and costs nothing', () => {
    let s = h.decline(started());
    s = h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(hp(s, 'seat-b')).toBe(4);
    expect(handIds(s, 'seat-b')).toEqual(['z1']);
  });
});

describe('Chen Qun: Production and Justice and Mercy', () => {
  const cq = { generals: { 'seat-a': ['chen-qun', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-b': 2 } };
  const start = (top: ReturnType<typeof card>) => table({ 'seat-a:hand': [card('a1', 'sha'), card('a2', 'crossbow')], drawPile: [top, ...pile] }, cq);
  const judge = (s: GameState) => h.choose(h.select(h.useSkill(s, 'seat-a', 'production'), 'a1'), 'seat-b');

  it('black: the seat draws its lost HP and cannot be chosen again', () => {
    const s = judge(start(card('j', 'sha', 'spade')));
    expect(handIds(s, 'seat-b')).toEqual(['t1', 't2']);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });

  it('red: Chen Qun turns over and his own mercy is asked', () => {
    const s = judge(start(card('j', 'sha', 'heart')));
    expect(s.seats[0].faceDown).toBe(true);
    expect(askedAbout(s)).toBe('justice-and-mercy');
    expect(handIds(h.use(s), 'seat-a')).toContain('t1');
  });

  it('a card type already used this turn is not offered', () => {
    let s = h.play(start(card('j', 'sha')), 'a2');
    s = h.useSkill(s, 'seat-a', 'production');
    expect(s.pendingSelection!.eligibleIds).toEqual(['a1']);
  });
});

describe('Cao Zhen: Enemy Foresight', () => {
  const cz = { generals: { 'seat-b': ['cao-zhen', 'filler-dong-zhuo'] as [string, string] } };
  const dodged = () => h.respond(h.play(table({ 'seat-a:hand': [card('s1', 'sha')], 'seat-b:hand': [card('d1', 'shan')], drawPile: pile }, cz), 's1', 'seat-b'), 'd1');

  it('a Shan of his files the top card face up on his General', () => {
    const s = h.use(dodged());
    expect(ids(s, 'seat-b:stash')).toEqual(['t1']);
  });

  it('spending it at another Play Phase takes 1 Sha from that seat', () => {
    let s = h.run(table({ 'seat-a:hand': [card('s1', 'sha')], 'seat-b:stash': [card('t9', 'shan')], drawPile: pile }, { ...cz, phase: 'Start' }), []);
    expect(askedAbout(s)).toBe('enemy-foresight');
    s = h.choose(h.use(s), 't9');
    expect(ids(s, 'discardPile')).toContain('t9');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's1')).toBe(false);
  });

  it('is not asked with no card on his General', () => {
    expect(askedAbout(h.run(table({ 'seat-a:hand': [card('s1', 'sha')], drawPile: pile }, { ...cz, phase: 'Start' }), []))).toBeNull();
  });
});

describe('Sun Luban: Ruin with Slander', () => {
  const sl = { generals: { 'seat-a': ['sun-luban', 'filler-dong-zhuo'] as [string, string] } };
  const slain = (cards: Record<string, ReturnType<typeof card>[]>, id = 's1') => h.play(h.run(table({ drawPile: pile, ...cards }, { ...sl, phase: 'Start' }), []), id, 'seat-b');
  const offered = { 'seat-a:hand': [card('s1', 'sha')], 'seat-c:hand': [card('c1', 'peach')] };
  const named = () => h.select(h.use(slain(offered)), 'seat-c');

  it('the seat named may be one more target of her Sha', () => {
    const s = h.choose(named(), 'slander-target');
    expect(hp(h.pass(h.pass(s)), 'seat-b')).toBe(hp(s, 'seat-b') - 1);
    expect(hp(h.pass(h.pass(s)), 'seat-c')).toBe(hp(s, 'seat-c') - 1);
  });

  it('or gives her 1 card and becomes the user of the Sha', () => {
    let s = h.choose(named(), 'slander-give');
    s = h.select(s, 'c1');
    expect(handIds(s, 'seat-a')).toEqual(['c1']);
    const before = hp(s, 'seat-b');
    s = h.pass(s);
    expect(hp(s, 'seat-b')).toBe(before - 1);
    const dealt = s.log.find((e) => e.kind === 'DamageDealtEvent');
    expect(dealt && dealt.kind === 'DamageDealtEvent' && dealt.damage.source).toEqual({ kind: 'seat', seatId: 'seat-c' });
  });

  it('a seat with no card can only be a target', () => {
    const s = h.select(h.use(slain({ 'seat-a:hand': [card('s1', 'sha')] })), 'seat-c');
    expect(s.pendingChoice).toBeFalsy();
    expect(s.pendingResponse).toBeTruthy();
  });

  it('is not asked for a red Tool, and declining leaves the Sha as it was', () => {
    expect(askedAbout(slain({ 'seat-a:hand': [card('d1', 'duel', 'heart')] }, 'd1'))).toBeNull();
    const s = h.pass(h.decline(slain(offered)));
    expect(hp(s, 'seat-c')).toBe(4);
  });
});

describe('Sun Luban: Pride', () => {
  const sl = { generals: { 'seat-b': ['sun-luban', 'filler-dong-zhuo'] as [string, string] } };
  const hit = () => h.pass(h.play(table({ 'seat-a:hand': [card('s1', 'sha')], 'seat-b:hand': [card('w1', 'crossbow')] }, sl), 's1', 'seat-b'));

  it('discards an Equipment card to take 1 less from a male', () => {
    let s = hit();
    expect(askedAbout(s)).toBe('pride');
    const before = hp(s, 'seat-b');
    s = h.select(h.use(s), 'w1');
    expect(hp(s, 'seat-b')).toBe(before);
    expect(ids(s, 'discardPile')).toContain('w1');
  });

  it('declined, the damage lands', () => {
    const s = hit();
    expect(hp(h.decline(s), 'seat-b')).toBe(hp(s, 'seat-b') - 1);
  });

  it('is not asked with no Equipment card', () => {
    expect(askedAbout(h.pass(h.play(table({ 'seat-a:hand': [card('s1', 'sha')] }, sl), 's1', 'seat-b')))).toBeNull();
  });
});

describe('Han Hao & Shi Huan: Reckless Abandon', () => {
  const hh = { generals: { 'seat-a': ['han-hao-shi-huan', 'filler-dong-zhuo'] as [string, string] } };
  const hand = [card('b1', 'sha', 'spade'), card('r1', 'shan', 'heart'), card('r2', 'peach', 'heart'), card('r3', 'peach', 'diamond'), card('r4', 'shan', 'diamond')];
  const ended = () => h.act(table({ 'seat-a:hand': hand, drawPile: pile }, hh), { kind: 'EndPhaseAction', seatId: 'seat-a' });
  const discarded = (id: string) => {
    const s = ended();
    return h.act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: id });
  };

  it('places a discarded black Basic card as Starvation on another seat', () => {
    let s = discarded('b1');
    expect(askedAbout(s)).toBe('reckless-abandon');
    s = h.select(h.use(s), 'seat-c');
    expect(ids(s, 'seat-c:judgment')).toEqual(['b1']);
    expect(ids(s, 'discardPile')).not.toContain('b1');
  });

  it('declined, the card goes to the pile', () => {
    const s = h.decline(discarded('b1'));
    expect(ids(s, 'discardPile')).toContain('b1');
  });

  it('is not asked for a red card', () => {
    expect(askedAbout(discarded('r1'))).toBeNull();
  });
});

describe('Han Hao & Shi Huan: Bold Strategy', () => {
  const hh = { generals: { 'seat-b': ['han-hao-shi-huan', 'filler-dong-zhuo'] as [string, string] } };
  const start = () => h.run(table({ 'seat-a:judgment': [card('j1', 'starvation', 'spade')], 'seat-a:hand': [card('s1', 'shan')], drawPile: pile }, { ...hh, phase: 'Start' }), []);

  it('discards the judgment card as a Sha on that seat', () => {
    let s = start();
    expect(askedAbout(s)).toBe('bold-strategy');
    s = h.choose(h.use(s), 'j1');
    expect(ids(s, 'discardPile')).toContain('j1');
    const before = hp(s, 'seat-a');
    s = h.pass(s);
    expect(hp(s, 'seat-a')).toBe(before - 1);
  });

  it('a dodged Sha draws them 1 card', () => {
    const s = h.respond(h.choose(h.use(start()), 'j1'), 's1');
    expect(handIds(s, 'seat-b').length).toBe(1);
  });
});

describe('Lady Cai: Eavesdrop', () => {
  const lc = { generals: { 'seat-b': ['lady-cai', 'filler-dong-zhuo'] as [string, string] } };
  const ended = (cards: Record<string, ReturnType<typeof card>[]> = {}) => h.act(table({ drawPile: pile, ...cards }, lc), { kind: 'EndPhaseAction', seatId: 'seat-a' });

  it('draws 1 when the turn used no card on another seat', () => {
    const s = ended();
    expect(askedAbout(s)).toBe('eavesdrop');
    expect(handIds(h.use(s), 'seat-b')).toEqual(['t1']);
  });

  it('takes a worn card into her empty slot', () => {
    let s = h.use(ended({ 'seat-a:equip': [card('w1', 'crossbow')] }));
    s = h.choose(s, 'w1');
    expect(ids(s, 'seat-b:equip')).toEqual(['w1']);
    expect(ids(s, 'seat-a:equip')).toEqual([]);
  });

  it('is not asked after a Sha on another seat', () => {
    let s = h.pass(h.play(table({ 'seat-a:hand': [card('s1', 'sha')], drawPile: pile }, lc), 's1', 'seat-b'));
    s = h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(askedAbout(s)).toBeNull();
  });
});

describe('Lady Cai: Surrender', () => {
  const lc = { generals: { 'seat-a': ['lady-cai', 'filler-dong-zhuo'] as [string, string] } };
  const start = () => {
    const s = table({ 'seat-a:equip': [card('w1', 'crossbow')], drawPile: pile }, lc);
    s.seats[0].combinedHp = 1;
    return h.select(h.useSkill(s, 'seat-a', 'surrender'), 'seat-b');
  };

  it('the receiver may let her recover X HP', () => {
    const s = h.choose(start(), 'surrender-heal');
    expect(handIds(s, 'seat-b')).toEqual(['w1']);
    expect(hp(s, 'seat-a')).toBe(2);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });

  it('or damage seats she picks in its range', () => {
    let s = h.choose(start(), 'surrender-damage');
    expect(s.pendingSelection!.seatId).toBe('seat-a');
    const before = hp(s, 'seat-c');
    s = h.select(s, 'seat-c');
    expect(hp(s, 'seat-c')).toBe(before - 1);
    const dealt = s.log.find((e) => e.kind === 'DamageDealtEvent');
    expect(dealt && dealt.kind === 'DamageDealtEvent' && dealt.damage.source).toEqual({ kind: 'seat', seatId: 'seat-b' });
  });
});

describe('Wu Yi: Distant Charge', () => {
  const wy = { generals: { 'seat-a': ['wu-yi', 'filler-dong-zhuo'] as [string, string] } };
  const start = () => h.run(table({ 'seat-a:hand': [card('w1', 'crossbow'), card('s1', 'sha')], 'seat-b:equip': [card('a1', 'eight-trigrams')], drawPile: pile }, { ...wy, phase: 'Start' }), []);

  it('each card used brings the others closer, and at distance 1 their Armor is off', () => {
    let s = start();
    expect(askedAbout(s)).toBeNull();
    s = h.play(s, 'w1');
    expect(s.turn.flags?.['armor-off:seat-b']).toBe(true);
    s = h.play(s, 's1', 'seat-b');
    expect(s.pendingChoice).toBeFalsy();
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
  });

  it('nothing before the charge is complete', () => {
    expect(start().turn.flags?.['armor-off:seat-b']).toBeFalsy();
  });
});
