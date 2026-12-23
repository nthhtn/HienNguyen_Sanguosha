import { askedAbout, card, harness, handIds, ids, table } from './skills.testing';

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
