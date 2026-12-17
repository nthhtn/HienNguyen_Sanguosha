import { handLimit } from 'engine';
import { card, handIds, harness, hp, ids, registry, table, TableOptions } from './skills.testing';

const { run, play, convert, select, legal, cancel } = harness();
const at = (seatId: string, general: string, revealed = true): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', revealed] });
const drawPile = (n: number) => Array.from({ length: n }, (_, i) => card(`d${i + 1}`, 'shan', 'heart', i + 1));
const conversionIds = (s: ReturnType<typeof table>, seatId: string) =>
  legal(s, seatId).flatMap((a) => (a.kind === 'UseConversionAction' ? [a.via.conversionId] : []));
// Zhao Yun's seat: 2 HP maximum, `current` now.
const zhao = (current: number, cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) =>
  table(cards, { generals: at('seat-a', 'god-zhao-yun'), hp: { 'seat-a': current }, maxHp: { 'seat-a': 2 }, ...o });

describe('God Zhao Yun — Impasse', () => {
  const drawing = (current: number) => run(zhao(current, { drawPile: drawPile(6) }), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count: 2 }]);

  it('draws one extra card for each HP he has lost, with no question asked', () => {
    const s = drawing(1);
    expect(s.pendingChoice).toBeFalsy();
    expect(handIds(s, 'seat-a')).toHaveLength(3);
    expect(ids(s, 'drawPile')).toHaveLength(3);
  });

  it('draws only the usual 2 at full HP', () => {
    expect(handIds(drawing(2), 'seat-a')).toHaveLength(2);
  });

  it('raises his hand limit by 2', () => {
    expect(handLimit(zhao(1), 'seat-a', registry)).toBe(3);
    expect(handLimit(zhao(2), 'seat-a', registry)).toBe(4);
  });
});

describe('God Zhao Yun — Soul of the Dragon', () => {
  it('at 2 HP two clubs count as a Dodge against a Sha', () => {
    let s = play(zhao(2, { 'seat-a:hand': [card('c1', 'sha', 'club', 3), card('c2', 'peach', 'club', 4)], 'seat-b:hand': [card('s1', 'sha')] }, { owner: 'seat-b' }), 's1', 'seat-a');
    expect(conversionIds(s, 'seat-a')).toContain('soul-shan');
    s = select(convert(s, 'seat-a', 'soul-shan'), 'c1', 'c2');
    expect(hp(s, 'seat-a')).toBe(2);
    expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['c1', 'c2']));
  });

  it('one club is not enough at 2 HP, and is enough at 1 HP (X is at least 1)', () => {
    const sha = (current: number) => play(zhao(current, { 'seat-a:hand': [card('c1', 'sha', 'club', 3)], 'seat-b:hand': [card('s1', 'sha')] }, { owner: 'seat-b' }), 's1', 'seat-a');
    expect(conversionIds(sha(2), 'seat-a')).not.toContain('soul-shan');
    expect(conversionIds(sha(1), 'seat-a')).toContain('soul-shan');
  });

  it('the cards must all be of the one suit of the conversion: a heart is not a club', () => {
    const s = play(zhao(2, { 'seat-a:hand': [card('c1', 'sha', 'club', 3), card('h1', 'sha', 'heart', 4)], 'seat-b:hand': [card('s1', 'sha')] }, { owner: 'seat-b' }), 's1', 'seat-a');
    expect(conversionIds(s, 'seat-a')).not.toContain('soul-shan');
  });

  it('two diamonds are a Fire Attack in his Play Phase', () => {
    const s = convert(zhao(2, { 'seat-a:hand': [card('d1', 'shan', 'diamond', 3), card('d2', 'shan', 'diamond', 4)] }), 'seat-a', 'soul-fire-attack', 'seat-b');
    expect(select(s, 'd1', 'd2').pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
  });

  it('spades answer only, never as a play', () => {
    const s = zhao(2, { 'seat-a:hand': [card('p1', 'shan', 'spade', 3), card('p2', 'shan', 'spade', 4)] });
    expect(conversionIds(s, 'seat-a')).not.toContain('soul-wuxie');
    expect(conversionIds(s, 'seat-a')).not.toContain('soul-shan');
  });

  it('cancelling the pick changes nothing', () => {
    const s = play(zhao(2, { 'seat-a:hand': [card('c1', 'sha', 'club', 3), card('c2', 'sha', 'club', 4)], 'seat-b:hand': [card('s1', 'sha')] }, { owner: 'seat-b' }), 's1', 'seat-a');
    const picked = cancel(convert(s, 'seat-a', 'soul-shan'));
    expect(handIds(picked, 'seat-a')).toHaveLength(2);
  });
});
