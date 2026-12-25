import { handLimit } from 'engine';
import { askedAbout, card, harness, handIds, hp, ids, table } from './skills.testing';
import { RESCUE_CARD_IDS } from '../modes/commonTriggers';

const h = harness();
const zz = { generals: { 'seat-a': ['zhu-zhi', 'filler-dong-zhuo'] as [string, string] } };
const pile = [card('t1', 'shan', 'club', 2), card('t2', 'shan', 'club', 3)];

describe('Zhu Zhi: Stabilize the Nation', () => {
  const start = (equip: ReturnType<typeof card>[]) => table({ 'seat-b:equip': equip, drawPile: pile }, zz);
  const back = (equip: ReturnType<typeof card>[], cardId: string) =>
    h.choose(h.select(h.useSkill(start(equip), 'seat-a', 'stabilize-the-nation'), 'seat-b'), cardId);

  it('is not offered when no other seat wears anything', () => {
    const s = table({ 'seat-a:equip': [card('w1', 'crossbow')] }, zz);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });

  it('returns the card to its owner and draws nothing when their reach is unchanged', () => {
    const s = back([card('a1', 'eight-trigrams')], 'a1');
    expect(handIds(s, 'seat-b')).toEqual(['a1']);
    expect(ids(s, 'seat-b:equip')).toEqual([]);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(askedAbout(s)).toBeNull();
  });

  it('draws 1 when fewer players are left in their attack range', () => {
    const s = back([card('w1', 'longbow')], 'w1');
    expect(handIds(s, 'seat-b')).toEqual(['w1']);
    expect(handIds(s, 'seat-a')).toEqual(['t1']);
  });

  it('can be used once per Play Phase', () => {
    const s = back([card('a1', 'eight-trigrams'), card('w1', 'longbow')], 'a1');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });
});

describe('Zhang Yi', () => {
  const zy = { generals: { 'seat-a': ['zhang-yi', 'filler-dong-zhuo'] as [string, string] } };
  const duel = (mine: string, theirs: string) => {
    let s = table({ 'seat-a:hand': [card('a1', mine)], 'seat-b:hand': [card('b1', theirs)], 'seat-b:equip': [card('w1', 'crossbow')], drawPile: pile }, zy);
    s = h.select(h.useSkill(s, 'seat-a', 'warriors-regret'), 'seat-b');
    return h.select(h.select(s, 'a1'), 'b1');
  };

  it('a Sha against no Shan is discarded and deals 1 damage', () => {
    const s = duel('sha', 'peach');
    expect(hp(s, 'seat-b')).toBe(3);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(handIds(s, 'seat-b')).toEqual(['b1']);
  });

  it('no Sha against a Shan is discarded and takes a card', () => {
    const s = h.choose(duel('peach', 'shan'), 'w1');
    expect(ids(s, 'discardPile')).toEqual(['a1']);
    expect(handIds(s, 'seat-a')).toEqual(['w1']);
  });

  it('a Sha against a Shan, or two other cards, does nothing', () => {
    for (const [mine, theirs] of [['sha', 'shan'], ['peach', 'peach']]) {
      const s = duel(mine, theirs);
      expect(handIds(s, 'seat-a')).toEqual(['a1']);
      expect(hp(s, 'seat-b')).toBe(4);
      expect(s.pendingChoice).toBeFalsy();
    }
  });

  it('at 1 HP his Shan is a Sha: it can be used as one and cannot dodge', () => {
    const s = table({ 'seat-a:hand': [card('a1', 'shan')] }, { ...zy, hp: { 'seat-a': 1 } });
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction')).toBe(true);
    const attacked = table({ 'seat-a:hand': [card('a1', 'shan')], 'seat-b:hand': [card('b1', 'sha')] }, { ...zy, hp: { 'seat-a': 1 }, owner: 'seat-b' });
    const hit = h.play(attacked, 'b1', 'seat-a');
    expect(h.legal(hit, 'seat-a').some((a) => a.kind === 'RespondAction')).toBe(false);
  });

  it('above 1 HP his Shan dodges and is no Sha', () => {
    const s = table({ 'seat-a:hand': [card('a1', 'shan')] }, zy);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction')).toBe(false);
  });
});

describe('Lady Xiahou', () => {
  const lx = { generals: { 'seat-a': ['lady-xiahou', 'filler-dong-zhuo'] as [string, string] } };

  it("Collect Firewood: at another seat's End Phase with equal hands, both draw 1", () => {
    const s = h.act(table({ drawPile: pile }, { ...lx, owner: 'seat-b' }), { kind: 'EndPhaseAction', seatId: 'seat-b' });
    expect(askedAbout(s)).toBe('collect-firewood');
    const after = h.use(s);
    expect(handIds(after, 'seat-a')).toEqual(['t1']);
    expect(handIds(after, 'seat-b')).toContain('t2');
  });

  it('Collect Firewood: not asked when the hands differ', () => {
    const s = h.act(table({ 'seat-a:hand': [card('a1', 'peach')], drawPile: pile }, { ...lx, owner: 'seat-b' }), { kind: 'EndPhaseAction', seatId: 'seat-b' });
    expect(askedAbout(s)).toBeNull();
  });

  const recast = (s: ReturnType<typeof table>, id: string) => h.select(h.useSkill(s, 'seat-a', 'bird-song'), id);
  const hand = { 'seat-a:hand': [card('a1', 'sha'), card('a2', 'sha')], drawPile: pile };

  it('Bird Song: recasts a Sha, and after 2 a male player draws 2 as the Play Phase ends', () => {
    let s = recast(recast(table(hand, lx), 'a1'), 'a2');
    expect(handIds(s, 'seat-a')).toEqual(['t1', 't2']);
    s = h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(askedAbout(s)).toBe('bird-song');
    s = h.use(s);
    expect(s.pendingSelection!.eligibleIds).not.toContain('seat-a');
  });

  it('Bird Song: 1 recast earns nothing', () => {
    const s = h.act(recast(table(hand, lx), 'a1'), { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(askedAbout(s)).toBeNull();
  });
});

describe('Gongsun Yuan: Harbor Suspicion', () => {
  const gy = { generals: { 'seat-a': ['gongsun-yuan', 'filler-dong-zhuo'] as [string, string] } };
  const cards = {
    'seat-a:hand': [card('r1', 'sha', 'heart'), card('r2', 'shan', 'diamond'), card('k1', 'peach', 'spade')],
    'seat-b:equip': [card('w1', 'crossbow')], 'seat-c:equip': [card('w2', 'longbow')], drawPile: pile,
  };
  const used = () => h.useSkill(table(cards, gy), 'seat-a', 'harbor-suspicion');

  it('discards a colour and takes from up to that many seats, losing 1 HP for 2 takes', () => {
    let s = h.choose(used(), 'suspicion-red');
    expect(s.pendingSelection!.max).toBe(2);
    s = h.select(s, 'seat-c', 'seat-b');
    s = h.choose(h.choose(s, 'w1'), 'w2');
    expect(handIds(s, 'seat-a')).toEqual(['k1', 'w1', 'w2']);
    expect(hp(s, 'seat-a')).toBe(3);
  });

  it('1 take costs no HP', () => {
    let s = h.select(h.choose(used(), 'suspicion-black'), 'seat-b');
    s = h.choose(s, 'w1');
    expect(hp(s, 'seat-a')).toBe(4);
    expect(handIds(s, 'seat-a')).toEqual(['r1', 'r2', 'w1']);
  });

  it('a hand of one colour is only shown, and the use is spent', () => {
    const s = h.useSkill(table({ 'seat-a:hand': [card('r1', 'sha', 'heart')] }, gy), 'seat-a', 'harbor-suspicion');
    expect(s.pendingChoice).toBeFalsy();
    expect(handIds(s, 'seat-a')).toEqual(['r1']);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });
});

describe('Liu Chen', () => {
  const lc = { generals: { 'seat-a': ['liu-chen', 'filler-dong-zhuo'] as [string, string] } };
  const duel = (cards: Record<string, ReturnType<typeof card>[]>) => h.select(h.useSkill(table({ drawPile: pile, ...cards }, lc), 'seat-a', 'battles-end'), 'seat-b');

  it("Battle's End: the whole hand is one Duel; a win draws 1 each and keeps the skill", () => {
    let s = duel({ 'seat-a:hand': [card('a1', 'shan'), card('a2', 'peach')] });
    expect(handIds(s, 'seat-a')).toEqual([]);
    s = h.pass(s);
    expect(hp(s, 'seat-b')).toBe(3);
    expect(handIds(s, 'seat-a')).toEqual(['t1']);
    expect(handIds(s, 'seat-b')).toEqual(['t2']);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(true);
  });

  it("Battle's End: losing draws 2 and disables the skill", () => {
    let s = duel({ 'seat-a:hand': [card('a1', 'shan')], 'seat-b:hand': [card('b1', 'sha')] });
    s = h.pass(h.respond(s, 'b1'));
    expect(hp(s, 'seat-a')).toBe(3);
    expect(handIds(s, 'seat-a')).toEqual(['t1', 't2']);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });
});

describe('Cao Rui', () => {
  const cr = { generals: { 'seat-a': ['cao-rui', 'filler-dong-zhuo'] as [string, string] } };
  const red = card('r', 'shan', 'heart', 2);
  const black = card('k', 'shan', 'club', 2);
  const struck = (top: ReturnType<typeof card>, hp: Record<string, number> = {}) =>
    h.pass(h.play(table({ 'seat-b:hand': [card('b1', 'sha')], drawPile: [top, ...pile] }, { ...cr, owner: 'seat-b', hp }), 'b1', 'seat-a'));

  it('Expand and Recover: a black judgment draws the chosen seat as many as the damage', () => {
    let s = struck(black);
    expect(askedAbout(s)).toBe('expand-and-recover');
    s = h.select(h.use(s), 'seat-c');
    expect(handIds(s, 'seat-c')).toEqual(['t1']);
  });

  it('Expand and Recover: a red judgment recovers 1', () => {
    const s = h.select(h.use(struck(red)), 'seat-a');
    expect(hp(s, 'seat-a')).toBe(4);
  });

  it('Clear Insight: the hand is given, his turn ends, and the seat takes a Play Phase alone before the next turn', () => {
    let s = h.run(table({ 'seat-a:hand': [card('a1', 'peach')], 'seat-c:hand': [card('c1', 'shan')], drawPile: [card('d1', 'shan'), card('d2', 'shan'), ...pile] }, { ...cr, owner: 'seat-d' }), [{ kind: 'EndPhaseAction', seatId: 'seat-d' } as never]);
    expect(askedAbout(s)).toBe('clear-insight');
    s = h.select(h.use(s), 'seat-c');
    expect(handIds(s, 'seat-c')).toEqual(expect.arrayContaining(['a1', 'c1']));
    expect([s.turn.ownerSeatId, s.phase]).toEqual(['seat-c', 'Play']);
    s = h.run(s, [{ kind: 'EndPhaseAction', seatId: 'seat-c' } as never]);
    expect(s.turn.ownerSeatId).toBe('seat-b');
  });
});

describe('Cao Rui: Rise and Decline', () => {
  const other = (main: string) => [main, 'filler-dong-zhuo'] as [string, string];
  const lord = { generals: { 'seat-a': other('cao-rui'), 'seat-b': other('filler-liu-shan'), 'seat-c': other('filler-xu-huang'), 'seat-d': other('filler-dong-zhuo') }, owner: 'seat-b' };
  it('a Wei seat heals him out of dying, then takes 1 damage', () => {
    const t = table({ drawPile: pile }, { ...lord, hp: { 'seat-a': 0 } });
    const crowned = { ...t, seats: t.seats.map((seat) => (seat.id === 'seat-a' ? { ...seat, role: 'lord' as const } : seat)) };
    let s = h.run(crowned, [{ kind: 'DyingEffect', seatId: 'seat-a', order: ['seat-b', 'seat-c', 'seat-d', 'seat-a'], rescueCardIds: RESCUE_CARD_IDS, entering: true } as never]);
    expect(askedAbout(s)).toBe('rise-and-decline');
    s = h.choose(h.use(s), 'rise-heal');
    expect(hp(s, 'seat-a')).toBe(1);
    expect(hp(s, 'seat-c')).toBe(3);
    expect(s.pendingResponse).toBeNull();
  });
});

describe('Sun Xiu', () => {
  const sx = { generals: { 'seat-a': ['sun-xiu', 'filler-dong-zhuo'] as [string, string] } };
  const banquet = (cards: Record<string, ReturnType<typeof card>[]>) => h.select(h.useSkill(table(cards, sx), 'seat-a', 'banquet-of-treachery'), 'seat-b');

  it('Banquet of Treachery: the seat may give up its equipment, and the skill is lost', () => {
    const s = h.choose(banquet({ 'seat-b:equip': [card('w1', 'crossbow')] }), 'banquet-give');
    expect(handIds(s, 'seat-a')).toEqual(['w1']);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });

  it('Banquet of Treachery: a seat with no equipment discards a card of its own pick', () => {
    const s = h.select(banquet({ 'seat-b:hand': [card('b1', 'shan'), card('b2', 'peach')] }), 'b1');
    expect(handIds(s, 'seat-b')).toEqual(['b2']);
  });

  it('Promote Learning: each picked seat draws 1, then puts a card on top of the Draw Pile', () => {
    let s = h.run(table({ 'seat-c:hand': [card('c1', 'peach')], drawPile: pile }, sx), [{ kind: 'EndPhaseAction', seatId: 'seat-a' } as never]);
    expect(askedAbout(s)).toBe('promote-learning');
    s = h.select(h.use(s), 'seat-c');
    s = h.select(s, 'c1');
    expect(handIds(s, 'seat-c')).toEqual(['t1']);
    expect(ids(s, 'drawPile')[0]).toBe('c1');
  });

  it('Imperial Command: a seat next to him is in a Wu seat’s range', () => {
    const other = (main: string) => [main, 'filler-dong-zhuo'] as [string, string];
    const t = table({ 'seat-c:hand': [card('s1', 'sha')] }, { generals: { 'seat-a': other('sun-xiu'), 'seat-c': other('filler-sun-jian') }, owner: 'seat-c' });
    const aimsAtB = (s: typeof t) => h.legal(s, 'seat-c').some((a) => a.kind === 'PlayCardAction' && JSON.stringify(a).includes('seat-b'));
    expect(aimsAtB(t)).toBe(true);
    const far = table({ 'seat-d:hand': [card('s1', 'sha')] }, { generals: { 'seat-a': other('sun-xiu'), 'seat-d': other('filler-sun-jian') }, owner: 'seat-d' });
    const hitsB = (s: typeof t) => h.legal(s, 'seat-d').some((a) => a.kind === 'PlayCardAction' && JSON.stringify(a).includes('seat-b'));
    expect(hitsB(far)).toBe(false);
    expect(hitsB({ ...far, seats: far.seats.map((seat) => (seat.id === 'seat-a' ? { ...seat, role: 'lord' as const } : seat)) })).toBe(true);
  });
});

describe('Quan Cong: Inspire Courage', () => {
  const qc = { generals: { 'seat-a': ['quan-cong', 'filler-dong-zhuo'] as [string, string] } };
  const via = (as: string, extra: object) => ({ kind: 'UseConversionAction', seatId: 'seat-a', via: { owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'inspire-courage' }, conversionId: `inspire-courage-${as}` }, targets: [], ...extra }) as never;

  it('answers a Sha as a Shan by swapping hands with a smaller hand, once in the turn', () => {
    let s = h.play(table({ 'seat-a:hand': [card('a1', 'peach'), card('a2', 'duel')], 'seat-b:hand': [card('b1', 'sha')], 'seat-c:hand': [card('c1', 'shan')] }, { ...qc, owner: 'seat-b' }), 'b1', 'seat-a');
    s = h.act(s, via('shan', { pendingResponseId: s.pendingResponse!.id }));
    s = h.select(s, 'seat-c');
    expect(hp(s, 'seat-a')).toBe(4);
    expect(handIds(s, 'seat-a')).toEqual(['c1']);
    expect(handIds(s, 'seat-c')).toEqual(['a1', 'a2']);
    expect(h.legal(s, 'seat-b').length).toBeGreaterThan(0);
  });

  it('is not offered when no seat holds fewer cards', () => {
    const s = table({}, qc);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction')).toBe(false);
  });

  it('uses a Sha with no card', () => {
    let s = h.act(table({ 'seat-a:hand': [card('a1', 'duel')] }, qc), via('sha', { targets: [{ kind: 'seat', seatId: 'seat-b' }] }));
    s = h.select(s, 'seat-c');
    s = h.pass(s);
    expect(hp(s, 'seat-b')).toBe(3);
    expect(handIds(s, 'seat-c')).toEqual(['a1']);
  });
});

describe('Cao Xiu: Trap', () => {
  const cx = { generals: { 'seat-a': ['cao-xiu', 'filler-dong-zhuo'] as [string, string] } };
  const trapped = (theirs: ReturnType<typeof card>) =>
    h.pass(h.use(h.play(table({ 'seat-a:hand': [card('a1', 'sha')], 'seat-b:hand': [theirs], drawPile: pile }, cx), 'a1', 'seat-b')));

  it('borrows a card of the target, and using it costs no HP', () => {
    let s = trapped(card('b1', 'draw-two'));
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 'b1')).toBe(true);
    s = h.play(s, 'b1');
    s = h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(hp(s, 'seat-a')).toBe(4);
    expect(handIds(s, 'seat-b')).toEqual([]);
  });

  it('a borrowed Shan answers a Sha', () => {
    const t = table({ 'seat-a:hand': [], 'seat-b:hand': [card('b1', 'shan'), card('s1', 'sha', 'heart', 5)] }, { ...cx, owner: 'seat-b' });
    const s = h.play({ ...t, turn: { ...t.turn, borrowed: [{ seatId: 'seat-a', ownerSeatId: 'seat-b', cardInstanceId: 'b1' }] } }, 's1', 'seat-a');
    expect(hp(h.respond(s, 'b1'), 'seat-a')).toBe(4);
  });

  it('a card still held as the turn ends costs him 1 HP', () => {
    let s = trapped(card('b1', 'shan'));
    s = h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(hp(s, 'seat-a')).toBe(3);
  });
});

describe('Zhong Yao', () => {
  const zy = { generals: { 'seat-a': ['zhong-yao', 'filler-dong-zhuo'] as [string, string] } };
  const ink = (as: string, extra: object) => ({ kind: 'UseConversionAction', seatId: 'seat-a', via: { owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'living-ink' }, conversionId: `living-ink-${as}` }, targets: [], ...extra }) as never;

  it('Living Ink: a black Tool goes on the Draw Pile and counts as a Sha, once in the turn', () => {
    let s = h.act(table({ 'seat-a:hand': [card('k1', 'duel', 'spade', 3), card('k2', 'duel', 'club', 4)], drawPile: pile }, zy), ink('sha', { targets: [{ kind: 'seat', seatId: 'seat-b' }] }));
    s = h.pass(h.select(s, 'k1'));
    expect(hp(s, 'seat-b')).toBe(3);
    expect(ids(s, 'drawPile')[0]).toBe('k1');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction' && a.via.conversionId === 'living-ink-sha')).toBe(false);
  });

  it('Living Ink: answers a Sha as a Shan, and is not offered in a Duel', () => {
    let s = h.play(table({ 'seat-a:hand': [card('k1', 'duel', 'spade', 3)], 'seat-b:hand': [card('b1', 'sha', 'heart', 5)] }, { ...zy, owner: 'seat-b' }), 'b1', 'seat-a');
    s = h.select(h.act(s, ink('shan', { pendingResponseId: s.pendingResponse!.id })), 'k1');
    expect(hp(s, 'seat-a')).toBe(4);
    const duel = h.play(table({ 'seat-a:hand': [card('k1', 'duel', 'spade', 3)], 'seat-b:hand': [card('b1', 'duel', 'heart', 5)] }, { ...zy, owner: 'seat-b' }), 'b1', 'seat-a');
    expect(h.legal(duel, 'seat-a').some((a) => a.kind === 'UseConversionAction')).toBe(false);
  });

  it('Secure: after a spade card with no damage in the phase, a target draws 1', () => {
    let s = h.play(table({ 'seat-b:hand': [card('b1', 'sha', 'spade', 5)], drawPile: pile }, { ...zy, owner: 'seat-b' }), 'b1', 'seat-c');
    expect(askedAbout(s)).toBe('secure');
    s = h.select(h.use(s), 'seat-c');
    expect(handIds(s, 'seat-c')).toEqual(['t1']);
  });
});

describe('Guo Tu & Pang Ji', () => {
  const gp = { generals: { 'seat-a': ['guo-tu-and-pang-ji', 'filler-dong-zhuo'] as [string, string] } };
  const attacked = (extra: Record<string, ReturnType<typeof card>[]>) =>
    h.play(table({ 'seat-b:hand': [card('b1', 'sha', 'heart', 5)], drawPile: pile, ...extra }, { ...gp, owner: 'seat-b' }), 'b1', 'seat-a');

  it('Feign Innocence: the turn player draws, a card of the largest hand is discarded, and the Sha is dodged', () => {
    let s = attacked({ 'seat-c:hand': [card('c1', 'peach'), card('c2', 'peach')] });
    s = h.choose(h.select(h.use(s), 'seat-c'), 'hand');
    expect(hp(s, 'seat-a')).toBe(4);
    expect(handIds(s, 'seat-b')).toEqual(['t1']);
    expect(handIds(s, 'seat-c')).toHaveLength(1);
  });

  it('Feign Innocence: no Shan when the turn player then holds the most cards', () => {
    const s = h.use(attacked({}));
    expect(handIds(s, 'seat-b')).toEqual(['t1']);
    expect(hp(h.pass(s), 'seat-a')).toBe(3);
  });

  it('Fierce Assault: with no damage dealt, the hand limit is 0', () => {
    let s = table({ 'seat-a:hand': [card('a1', 'peach')], drawPile: pile }, gp);
    s = h.run(s, [{ kind: 'AskUseEffect', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'fierce-assault' }, abilityId: 'fierce-assault', effects: [{ kind: 'SetTurnFlagEffect', flag: 'fierce-assault:seat-a' }], otherwise: [] }]);
    s = h.use(s);
    expect(handLimit(s, 'seat-a', h.ctx.registry)).toBe(0);
  });
});
