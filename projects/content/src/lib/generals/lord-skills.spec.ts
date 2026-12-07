import type { GameState } from 'engine';
import { handLimit } from 'engine';
import { RESCUE_CARD_IDS } from '../modes/commonTriggers';
import { askedAbout, card, handIds, harness, hp, kwMode, registry, table, TableOptions } from './skills.testing';

const h = harness();
const kw = harness(kwMode);
const filler = (n: number) => Array.from({ length: n }, (_, i) => card(`f${i}`, 'shan', 'diamond', 1));

// The Lord skills work only while their holder is the Lord (lordSkillInert).
const at = (seatId: string, main: string, deputy = 'filler-dong-zhuo'): TableOptions['generals'] => ({ [seatId]: [main, deputy] });
const withRole = (s: GameState, seatId: string, role: string): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, role } : x)) });
const lord = (s: GameState, seatId = 'seat-a') => withRole(s, seatId, 'lord');
const eliminate = (s: GameState, seatId: string): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, eliminated: true } : x)) });

describe('Yuan Shao — Bloodline', () => {
  const yuanShao = () => table({}, { generals: at('seat-a', 'yuan-shao') });

  it('raises the hand limit by 2 for every other living seat', () => {
    const s = lord(yuanShao());
    expect(handLimit(s, 'seat-a', registry)).toBe(4 + 3 * 2);
    expect(handLimit(eliminate(s, 'seat-d'), 'seat-a', registry)).toBe(4 + 2 * 2);
  });

  it('is inert unless he is the Lord', () => {
    expect(handLimit(withRole(yuanShao(), 'seat-a', 'rebel'), 'seat-a', registry)).toBe(4);
    expect(handLimit(yuanShao(), 'seat-a', registry)).toBe(4);
  });
});

describe('Liu Shan — Seem Foolish', () => {
  // seat-d's End Phase ends, so seat-a's turn starts.
  const startOfTurn = (hp: Record<string, number>, role = 'lord') =>
    h.settle(withRole(table({}, { generals: at('seat-a', 'liu-shan'), owner: 'seat-d', phase: 'End', hp }), 'seat-a', role));
  const fierce = (s: GameState) => (s.seats[0].gainedSkills ?? []).some((g) => g.skillId === 'fierce-general');

  it('at the lowest HP: +1 max HP, +1 HP and Fierce General for good', () => {
    const s = startOfTurn({ 'seat-a': 3 });
    expect(s.seats[0]).toMatchObject({ maxCombinedHp: 5, combinedHp: 4 });
    expect(fierce(s)).toBe(true);
  });

  it('tied for the lowest HP counts', () => {
    const s = startOfTurn({});
    expect(s.seats[0]).toMatchObject({ maxCombinedHp: 5, combinedHp: 5 });
    expect(fierce(s)).toBe(true);
  });

  it('not while another seat has less HP', () => {
    const s = startOfTurn({ 'seat-b': 3 });
    expect(s.seats[0]).toMatchObject({ maxCombinedHp: 4, combinedHp: 4 });
    expect(fierce(s)).toBe(false);
  });

  it('once per game: a second qualifying turn does nothing', () => {
    const first = startOfTurn({ 'seat-a': 3 });
    const again = h.settle({ ...first, seats: first.seats.map((x) => (x.id === 'seat-a' ? { ...x, combinedHp: 1 } : x)), turn: { ...first.turn, ownerSeatId: 'seat-d' }, phase: 'End' });
    expect(again.seats[0]).toMatchObject({ maxCombinedHp: 5, combinedHp: 1 });
  });

  it('is inert unless he is the Lord', () => {
    const s = startOfTurn({ 'seat-a': 3 }, 'rebel');
    expect(s.seats[0]).toMatchObject({ maxCombinedHp: 4, combinedHp: 3 });
    expect(fierce(s)).toBe(false);
  });
});

describe('Cao Pi — Exaltation', () => {
  // seat-b's turn from its Start Phase, judged for a Capture; the top card of the draw pile is the judgment.
  const judged = (flip: ReturnType<typeof card>, o: { judgedGeneral?: string; judgedSeat?: string; role?: string } = {}) => {
    const seatId = o.judgedSeat ?? 'seat-b';
    const s = table({ [`${seatId}:judgment`]: [card('cp', 'capture', 'spade', 6)], drawPile: [flip, ...filler(5)] }, { phase: 'Start', owner: seatId, generals: { 'seat-a': ['cao-pi', 'filler-dong-zhuo'], [seatId]: [o.judgedGeneral ?? 'filler-xu-huang', 'filler-dong-zhuo'] } });
    return kw.settle(withRole(s, 'seat-a', o.role ?? 'lord'));
  };

  it('another Wei seat flips a black card: it is asked, and accepting draws Cao Pi 1 card', () => {
    const s = judged(card('j', 'sha', 'spade', 4));
    expect(askedAbout(s)).toBe('exaltation');
    expect(s.pendingChoice?.seatId).toBe('seat-b');
    expect(handIds(kw.use(s), 'seat-a')).toHaveLength(1);
    expect(handIds(kw.decline(s), 'seat-a')).toHaveLength(0);
  });

  it('a red card asks nobody', () => {
    expect(askedAbout(judged(card('j', 'sha', 'heart', 4)))).not.toBe('exaltation');
  });

  it('a Shu seat is not asked', () => {
    expect(askedAbout(judged(card('j', 'sha', 'spade', 4), { judgedGeneral: 'filler-liu-shan' }))).not.toBe('exaltation');
  });

  it('Cao Pi\u2019s own judgment asks nobody', () => {
    expect(askedAbout(judged(card('j', 'sha', 'spade', 4), { judgedSeat: 'seat-a' }))).not.toBe('exaltation');
  });

  it('is inert unless he is the Lord', () => {
    expect(askedAbout(judged(card('j', 'sha', 'spade', 4), { role: 'rebel' }))).not.toBe('exaltation');
  });
});

describe('Dong Zhuo — Violent Tyrant', () => {
  const damage = (source: string | null, target: string) => ({ kind: 'DamageEffect' as const, damage: { source: source ? seatTarget(source) : null, target: seatTarget(target), amount: 1, nature: 'normal' as const } });
  const seatTarget = (seatId: string) => ({ kind: 'seat' as const, seatId });
  // seat-a is Dong Zhuo at 2 of 4 HP; the first draw-pile card is his judgment.
  const struck = (flip: ReturnType<typeof card>, source: string | null, o: { role?: string; target?: string } = {}) =>
    h.run(withRole(table({ drawPile: [flip, ...filler(5)] }, { hp: { 'seat-a': 2 }, generals: at('seat-a', 'dong-zhuo') }), 'seat-a', o.role ?? 'lord'), [damage(source, o.target ?? 'seat-c')]);

  it('another seat deals damage: it is asked, and accepting flips a Judgment for Dong Zhuo; a spade heals him 1', () => {
    const s = struck(card('j', 'sha', 'spade', 4), 'seat-b');
    expect(askedAbout(s)).toBe('violent-tyrant');
    expect(s.pendingChoice?.seatId).toBe('seat-b');
    expect(hp(h.settle(h.use(s)), 'seat-a')).toBe(3);
    expect(hp(h.settle(h.decline(s)), 'seat-a')).toBe(2);
  });

  it('a card that is not a spade heals nothing', () => {
    const s = struck(card('j', 'sha', 'club', 4), 'seat-b');
    expect(hp(h.settle(h.use(s)), 'seat-a')).toBe(2);
  });

  it('damage to any player counts, Dong Zhuo\u2019s own and damage with no source do not', () => {
    expect(askedAbout(struck(card('j', 'sha', 'spade', 4), 'seat-b', { target: 'seat-a' }))).toBe('violent-tyrant');
    expect(askedAbout(struck(card('j', 'sha', 'spade', 4), 'seat-a'))).not.toBe('violent-tyrant');
    expect(askedAbout(struck(card('j', 'sha', 'spade', 4), null))).not.toBe('violent-tyrant');
  });

  it('is inert unless he is the Lord', () => {
    expect(askedAbout(struck(card('j', 'sha', 'spade', 4), 'seat-b', { role: 'rebel' }))).not.toBe('violent-tyrant');
  });
});

describe('Sun Quan — Rescued', () => {
  // Sun Quan (seat-a) is at 0 HP and in his dying round, asked from `order`; seat-b is Wu, seat-c Shu.
  const dying = (o: { hand?: Record<string, ReturnType<typeof card>[]>; role?: string; order?: string[]; maxHp?: number } = {}) =>
    h.run(
      withRole(table(o.hand ?? { 'seat-b:hand': [card('p1', 'peach', 'heart', 3)] }, { generals: { 'seat-a': ['sun-quan', 'filler-dong-zhuo'], 'seat-b': ['filler-sun-jian', 'filler-dong-zhuo'], 'seat-c': ['filler-liu-shan', 'filler-dong-zhuo'] }, hp: { 'seat-a': 0 }, ...(o.maxHp ? { maxHp: { 'seat-a': o.maxHp } } : {}) }), 'seat-a', o.role ?? 'lord'),
      [{ kind: 'DyingEffect', seatId: 'seat-a', order: o.order ?? ['seat-b', 'seat-c', 'seat-d', 'seat-a'], rescueCardIds: RESCUE_CARD_IDS, entering: true }]
    );

  it('a Peach from another Wu seat heals him 2', () => {
    expect(hp(h.respond(dying(), 'p1'), 'seat-a')).toBe(2);
  });

  it('a Peach from a Shu seat heals him 1', () => {
    expect(hp(h.respond(dying({ hand: { 'seat-c:hand': [card('p1', 'peach', 'heart', 3)] }, order: ['seat-c', 'seat-b', 'seat-d', 'seat-a'] }), 'p1'), 'seat-a')).toBe(1);
  });

  it('his own Peach heals him 1', () => {
    expect(hp(h.respond(dying({ hand: { 'seat-a:hand': [card('p1', 'peach', 'heart', 3)] }, order: ['seat-a'] }), 'p1'), 'seat-a')).toBe(1);
  });

  it('never heals above his maximum HP', () => {
    expect(hp(h.respond(dying({ maxHp: 1 }), 'p1'), 'seat-a')).toBe(1);
  });

  it('is inert unless he is the Lord', () => {
    expect(hp(h.respond(dying({ role: 'rebel' }), 'p1'), 'seat-a')).toBe(1);
  });
});
