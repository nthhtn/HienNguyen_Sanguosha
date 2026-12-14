import { card, handIds, harness, ids, table, TableOptions } from './skills.testing';

const { run, use, decline, choose, select, useSkill, legal } = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const lu = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) => table(cards, { generals: at('seat-a', 'god-lu-meng'), ...o });

describe('God Lu Meng — Study', () => {
  const top = [card('t1', 'sha', 'heart', 3), card('t2', 'shan', 'heart', 4), card('t3', 'peach', 'club', 5), card('t4', 'sha', 'spade', 6), card('t5', 'shan', 'diamond', 7), card('t6', 'sha', 'club', 8)];
  const drawing = () => run(lu({ drawPile: top }), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count: 2 }]);

  it('Use flips 5, asks for one card where a suit repeats, takes one of each suit and discards the rest', () => {
    let s = use(drawing());
    expect(s.pendingChoice!.options.map((o) => o.id).sort()).toEqual(['t1', 't2']); // two hearts, picked by him
    s = choose(s, 't2');
    expect(s.pendingChoice).toBeFalsy();
    expect(handIds(s, 'seat-a').sort()).toEqual(['t2', 't3', 't4', 't5']); // one heart, club, spade, diamond
    expect(ids(s, 'discardPile')).toEqual(['t1']);
    expect(ids(s, 'drawPile')).toEqual(['t6']); // only 5 were flipped
  });

  it('Don’t draws the usual 2', () => {
    const s = decline(drawing());
    expect(handIds(s, 'seat-a')).toEqual(['t1', 't2']);
  });
});

describe('God Lu Meng — Strike at the Heart', () => {
  const base = { 'seat-b:hand': [card('b1', 'sha', 'heart', 3), card('b2', 'shan', 'spade', 4)], drawPile: [card('d1', 'sha', 'club', 9)] };
  const looked = () => select(useSkill(lu(base), 'seat-a', 'strike-at-the-heart'), 'seat-b');

  it('shows the whole hand to him, only a heart can be picked, and picking lets him discard it', () => {
    let s = looked();
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', secret: true });
    expect(s.pendingChoice!.options.map((o) => [o.id, !!o.disabled])).toEqual([['b1', false], ['b2', true], ['done', false]]);
    s = choose(s, 'b1');
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['discard', 'top']);
    s = choose(s, 'discard');
    expect(ids(s, 'discardPile')).toContain('b1');
    expect(handIds(s, 'seat-b')).toEqual(['b2']);
  });

  it('or put it on top of the Draw Pile', () => {
    let s = choose(looked(), 'b1');
    s = choose(s, 'top');
    expect(ids(s, 'drawPile')[0]).toBe('b1');
    expect(handIds(s, 'seat-b')).toEqual(['b2']);
  });

  it('Done picks nothing, and it is still used for the turn', () => {
    const s = choose(looked(), 'done');
    expect(handIds(s, 'seat-b')).toHaveLength(2);
    expect(legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });

  it('is not offered when no other seat has a hand card', () => {
    const s = lu({});
    expect(legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });
});
