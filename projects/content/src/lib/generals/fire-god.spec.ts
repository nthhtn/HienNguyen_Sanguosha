import type { GameState } from 'engine';
import { card, handIds, harness, hp, ids, table, TableOptions } from './skills.testing';

const h = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const zhou = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) => table(cards, { generals: at('seat-a', 'god-zhou-yu'), ...o });
const discard = (s: GameState, cardInstanceId: string) => h.act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId });
const six = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].map((n) => card(n, 'shan', 'heart'));

describe('God Zhou Yu — Qin Music', () => {
  const discarded = (n: number, o: TableOptions = {}) => {
    let s = zhou({ 'seat-a:hand': six }, { phase: 'Discard', hp: { 'seat-a': 4, 'seat-b': 2 }, ...o });
    for (let i = 1; i <= n; i++) s = discard(s, `x${i}`);
    return s;
  };

  it('asked after a Discard Phase that discarded 2 cards; Everyone Recovers heals each hurt seat', () => {
    let s = discarded(2);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a' });
    s = h.use(s);
    s = h.choose(s, 'recover');
    expect(hp(s, 'seat-b')).toBe(3);
  });

  it('Everyone Loses 1 HP takes 1 from every living seat, himself included', () => {
    const s = h.choose(h.use(discarded(2)), 'lose');
    expect(hp(s, 'seat-a')).toBe(3);
    expect(hp(s, 'seat-b')).toBe(1);
    expect(hp(s, 'seat-c')).toBe(3);
  });

  it('not asked after a discard of only 1 card', () => {
    const s = zhou({ 'seat-a:hand': six.slice(0, 5) }, { phase: 'Discard', hp: { 'seat-a': 4 } });
    expect(discard(s, 'x1').pendingChoice).toBeFalsy();
  });
});

describe('God Zhou Yu — Searing Flame', () => {
  const suits = [card('sp', 'shan', 'spade', 2), card('he', 'shan', 'heart', 3), card('cl', 'shan', 'club', 4), card('di', 'shan', 'diamond', 5)];
  const start = (cards: Record<string, ReturnType<typeof card>[]>) => h.useSkill(zhou(cards), 'seat-a', 'searing-flame');

  it('deals 1 fire damage each to up to 3 seats, with no cost, and stops at Done', () => {
    let s = start({});
    s = h.choose(s, 'seat-b');
    s = h.choose(s, 'seat-c');
    s = h.choose(s, 'done');
    expect(hp(s, 'seat-b')).toBe(3);
    expect(hp(s, 'seat-c')).toBe(3);
    expect(hp(s, 'seat-a')).toBe(4);
  });

  it('can be used once per game', () => {
    const s = h.choose(h.choose(start({}), 'seat-b'), 'done');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'searing-flame')).toBe(false);
  });

  it('a seat cannot get a second unit without a card of every suit', () => {
    const s = h.choose(start({ 'seat-a:hand': [card('sp', 'shan', 'spade', 2)] }), 'seat-b');
    expect(s.pendingChoice!.options.map((o) => o.id)).not.toContain('seat-b');
  });

  it('stacking 2 units pays one card of each suit and 3 HP first, then deals the damage', () => {
    let s = start({ 'seat-a:hand': suits });
    s = h.choose(s, 'seat-b');
    s = h.choose(s, 'seat-b'); // offered only because he holds every suit
    s = h.choose(s, 'done');
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(ids(s, 'discardPile').sort()).toEqual(['cl', 'di', 'he', 'sp']);
    expect(hp(s, 'seat-a')).toBe(1);
    expect(hp(s, 'seat-b')).toBe(2);
  });
});
