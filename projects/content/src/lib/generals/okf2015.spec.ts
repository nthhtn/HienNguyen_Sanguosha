import { askedAbout, card, harness, handIds, hp, ids, table } from './skills.testing';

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
