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

  it('damage that takes Dong Zhuo to 0 HP asks at the same point as any other after-damage skill: before the dying round', () => {
    const near = h.run(withRole(table({ drawPile: [card('j', 'sha', 'spade', 4), ...filler(5)], 'seat-b:hand': [card('p', 'peach')] }, { hp: { 'seat-a': 1 }, generals: at('seat-a', 'dong-zhuo') }), 'seat-a', 'lord'), [damage('seat-b', 'seat-a')]);
    expect(askedAbout(near)).toBe('violent-tyrant');
    expect(near.pendingResponse).toBeNull();
    // A spade heals him, so there is nothing left to rescue.
    expect(hp(h.settle(h.use(near)), 'seat-a')).toBe(1);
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

// seat-b takes its own Play Phase; seat-a is the Lord. The skills the volunteer uses for him are offered to seat-b.
const offeredTo = (s: GameState, seatId: string, skillId: string) =>
  h.legal(s, seatId).some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === skillId);

// The AbilityUsedEvents of a skill in the log.
const usedLog = (s: GameState, skillId: string) => s.log.filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === skillId);

describe('Zhang Jiao — Amber Sky', () => {
  const amber = (cards: Record<string, ReturnType<typeof card>[]>, o: { role?: string; owner?: string } = {}) =>
    withRole(table(cards, { owner: o.owner ?? 'seat-b', generals: { 'seat-a': ['zhang-jiao', 'filler-dong-zhuo'] } }), 'seat-a', o.role ?? 'lord');

  it('another seat holding a Shan or a Lightning may use it in its own Play Phase', () => {
    expect(offeredTo(amber({ 'seat-b:hand': [card('s1', 'shan')] }), 'seat-b', 'amber-sky')).toBe(true);
    expect(offeredTo(amber({ 'seat-b:hand': [card('l1', 'lightning', 'spade', 1)] }), 'seat-b', 'amber-sky')).toBe(true);
  });

  it('is hidden when the seat holds neither, from Zhang Jiao himself, and while he is not the Lord', () => {
    expect(offeredTo(amber({ 'seat-b:hand': [card('x', 'sha')] }), 'seat-b', 'amber-sky')).toBe(false);
    expect(offeredTo(amber({ 'seat-a:hand': [card('s1', 'shan')] }, { owner: 'seat-a' }), 'seat-a', 'amber-sky')).toBe(false);
    expect(offeredTo(amber({ 'seat-b:hand': [card('s1', 'shan')] }, { role: 'rebel' }), 'seat-b', 'amber-sky')).toBe(false);
  });

  it('gives the picked Shan to Zhang Jiao\u2019s hand, once per turn, and reveals nothing', () => {
    let s = amber({ 'seat-b:hand': [card('s1', 'shan'), card('s2', 'shan'), card('x', 'sha')] });
    s = h.useSkill(s, 'seat-b', 'amber-sky');
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-b', eligibleIds: ['s1', 's2'] });
    s = h.select(s, 's1');
    expect(handIds(s, 'seat-a')).toEqual(['s1']);
    expect(handIds(s, 'seat-b')).toEqual(['s2', 'x']);
    expect(offeredTo(s, 'seat-b', 'amber-sky')).toBe(false);
  });

  it('a cancelled pick logs no use and leaves the turn\u2019s use unspent', () => {
    let s = amber({ 'seat-b:hand': [card('s1', 'shan')] });
    s = h.cancel(h.useSkill(s, 'seat-b', 'amber-sky'));
    expect(usedLog(s, 'amber-sky')).toEqual([]);
    expect(offeredTo(s, 'seat-b', 'amber-sky')).toBe(true);
    expect(handIds(s, 'seat-b')).toEqual(['s1']);
  });
});

describe('Sun Ce — Takeover', () => {
  const takeover = (hands: Record<string, ReturnType<typeof card>[]>, o: { role?: string; marks?: Record<string, number>; volunteer?: string } = {}) => {
    const s = table(hands, { owner: o.volunteer ?? 'seat-b', generals: { 'seat-a': ['sun-ce', 'filler-dong-zhuo'], 'seat-b': ['filler-sun-jian', 'filler-dong-zhuo'], 'seat-c': ['filler-liu-shan', 'filler-dong-zhuo'] } });
    const withMarks = o.marks ? { ...s, seats: s.seats.map((x) => (x.id === 'seat-a' ? { ...x, marks: o.marks } : x)) } : s;
    return withRole(withMarks, 'seat-a', o.role ?? 'lord');
  };
  const hands = (sunCe: number, theirs: number) => ({ 'seat-a:hand': [card('a1', 'sha', 'spade', sunCe), card('a2', 'shan', 'spade', 2)], 'seat-b:hand': [card('b1', 'sha', 'club', theirs), card('b2', 'shan', 'club', 3)] });
  // Both pick, Sun Ce first.
  const compete = (s: GameState) => h.select(h.select(h.useSkill(s, 'seat-b', 'takeover'), 'a1'), 'b1');

  it('is offered to another Wu seat with a hand card when Sun Ce has one too', () => {
    expect(offeredTo(takeover(hands(9, 5)), 'seat-b', 'takeover')).toBe(true);
  });

  it('is hidden from a non-Wu seat, from Sun Ce, when either hand is empty, and while he is not the Lord', () => {
    expect(offeredTo(takeover({ ...hands(9, 5), 'seat-c:hand': [card('c1', 'sha')] }, { volunteer: 'seat-c' }), 'seat-c', 'takeover')).toBe(false);
    expect(offeredTo(takeover(hands(9, 5), { volunteer: 'seat-a' }), 'seat-a', 'takeover')).toBe(false);
    expect(offeredTo(takeover({ 'seat-b:hand': [card('b1', 'sha')] }), 'seat-b', 'takeover')).toBe(false);
    expect(offeredTo(takeover({ 'seat-a:hand': [card('a1', 'sha')] }), 'seat-b', 'takeover')).toBe(false);
    expect(offeredTo(takeover(hands(9, 5), { role: 'rebel' }), 'seat-b', 'takeover')).toBe(false);
  });

  it('when Sun Ce wins, both Compete cards go to his hand', () => {
    const s = compete(takeover(hands(9, 5)));
    expect(handIds(s, 'seat-a').sort()).toEqual(['a1', 'a2', 'b1']);
    expect(handIds(s, 'seat-b')).toEqual(['b2']);
  });

  it('when he loses or ties, nothing moves beyond the Compete', () => {
    for (const theirs of [9, 12]) {
      const s = compete(takeover(hands(9, theirs)));
      expect(handIds(s, 'seat-a')).toEqual(['a2']);
      expect(handIds(s, 'seat-b')).toEqual(['b2']);
    }
  });

  it('after Soul Position he is asked first: declining ends it, costs the volunteer nothing and no cards move', () => {
    let s = h.useSkill(takeover(hands(9, 5), { marks: { 'awakened:soul-position': 1 } }), 'seat-b', 'takeover');
    expect(askedAbout(s)).toBe('takeover');
    expect(s.pendingChoice?.seatId).toBe('seat-a');
    const refused = h.decline(s);
    expect(handIds(refused, 'seat-a')).toEqual(['a1', 'a2']);
    expect(offeredTo(refused, 'seat-b', 'takeover')).toBe(true);
    // A refused Takeover was never used: nothing is logged as used.
    expect(usedLog(refused, 'takeover')).toEqual([]);
    s = h.select(h.select(h.use(s), 'a1'), 'b1');
    expect(handIds(s, 'seat-a').sort()).toEqual(['a1', 'a2', 'b1']);
  });
});

// The Lord is attacked and asked first; other seats of his Force are asked in turn order from him, if they hold the card.
describe.each([
  { name: 'Cao Cao — Escort', lord: 'cao-cao', force: 'Wei', helperGeneral: 'filler-xu-huang', otherGeneral: 'filler-liu-shan', answer: 'shan', attack: 'sha' },
  { name: 'Liu Bei — Fierce General', lord: 'liu-bei', force: 'Shu', helperGeneral: 'filler-liu-shan', otherGeneral: 'filler-xu-huang', answer: 'sha', attack: 'duel' },
])('$name', ({ lord: lordGeneral, helperGeneral, otherGeneral, answer, attack }) => {
  // seat-d plays the attack at the Lord (seat-a); seat-b and seat-c may help, seat-d is the attacker.
  const hand = (...ids: string[]) => ids.map((id) => card(id, answer, 'spade', 5));
  const game = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: { role?: string; generals?: Record<string, string> } = {}) =>
    withRole(
      table({ 'seat-a:hand': hand('l0'), ...cards, 'seat-d:hand': [card('atk', attack, 'spade', 7), ...(cards['seat-d:hand'] ?? [])] }, {
        owner: 'seat-d',
        generals: { 'seat-a': [lordGeneral, 'filler-dong-zhuo'], 'seat-b': [helperGeneral, 'filler-dong-zhuo'], 'seat-c': [helperGeneral, 'filler-dong-zhuo'], 'seat-d': [otherGeneral, 'filler-dong-zhuo'], ...Object.fromEntries(Object.entries(o.generals ?? {}).map(([id, g]) => [id, [g, 'filler-dong-zhuo']])) },
      }),
      'seat-a', o.role ?? 'lord'
    );
  const attacked = (s: GameState) => h.play(s, 'atk', 'seat-a');
  const asker = (s: GameState) => s.pendingResponse?.respondingSeatId;
  const lordHp = (s: GameState) => hp(s, 'seat-a');

  it('asks the Lord first, then the Force\u2019s seats in turn order that hold the card; a seat without it is skipped', () => {
    let s = attacked(game({ 'seat-c:hand': hand('x1') }));
    expect(asker(s)).toBe('seat-a');
    s = h.pass(s);
    expect(asker(s)).toBe('seat-c');
  });

  it('the first helper to answer settles the window, from its own hand, and the Lord is not hit', () => {
    let s = attacked(game({ 'seat-b:hand': hand('x1'), 'seat-c:hand': hand('x2') }));
    s = h.pass(s);
    expect(asker(s)).toBe('seat-b');
    s = h.respond(s, 'x1');
    expect(handIds(s, 'seat-b')).toEqual([]);
    expect(handIds(s, 'seat-c')).toEqual(['x2']);
    expect(lordHp(s)).toBe(4);
    if (attack === 'duel') expect(asker(s)).toBe('seat-d');
  });

  it('a helper\u2019s answer is logged as an answer to the attacker, as the Lord\u2019s own would be', () => {
    const s = h.respond(h.pass(attacked(game({ 'seat-b:hand': hand('x1') }))), 'x1');
    const played = s.log.filter((e) => e.kind === 'CardPlayedEvent' && e.seatId === 'seat-b');
    expect((played[played.length - 1] as { inResponseTo?: { seatId?: string } }).inResponseTo?.seatId).toBe('seat-d');
  });

  it('passing everyone lets the original effect run: the Lord is hit', () => {
    let s = attacked(game({ 'seat-b:hand': hand('x1'), 'seat-c:hand': hand('x2') }));
    s = h.pass(h.pass(h.pass(s)));
    expect(asker(s)).toBeUndefined();
    expect(lordHp(s)).toBe(3);
  });

  it('a seat outside the Force is never asked', () => {
    let s = attacked(game({ 'seat-d:hand': [card('atk', attack, 'spade', 7), ...hand('x1')] }));
    s = h.pass(s);
    expect(asker(s)).toBeUndefined();
    expect(lordHp(s)).toBe(3);
  });

  it('the attacker is never asked to answer for the Lord against its own attack, though it is of his Force', () => {
    let s = attacked(game({ 'seat-d:hand': hand('x1') }, { generals: { 'seat-d': helperGeneral } }));
    expect(asker(s)).toBe('seat-a');
    s = h.pass(s);
    expect(asker(s)).toBeUndefined();
    expect(lordHp(s)).toBe(3);
  });

  it('with no eligible helper no extra window opens', () => {
    const s = attacked(game());
    expect(asker(s)).toBe('seat-a');
    expect(s.pendingResponse!.id).not.toContain('~');
    expect(lordHp(h.pass(s))).toBe(3);
  });

  it('a Rebel of the Force may answer', () => {
    const withRebel = withRole(game({ 'seat-b:hand': hand('x1') }), 'seat-b', 'rebel');
    expect(asker(h.pass(attacked(withRebel)))).toBe('seat-b');
  });

  it('a Zuo Ci holding a Form of the Force is asked, and one with no Form is not', () => {
    const base = game({ 'seat-b:hand': hand('x1') }, { generals: { 'seat-b': 'zuo-ci' } });
    const noForm = h.pass(attacked(base));
    expect(asker(noForm)).toBeUndefined();
    const formed = { ...base, seats: base.seats.map((x) => (x.id === 'seat-b' ? { ...x, forms: { slot: 'main' as const, held: [helperGeneral], chosen: { generalId: helperGeneral, skillId: 'any' } } } : x)) };
    expect(asker(h.pass(attacked(formed)))).toBe('seat-b');
  });

  it('is inert unless he is the Lord', () => {
    const s = attacked(game({ 'seat-b:hand': hand('x1') }, { role: 'rebel' }));
    expect(asker(s)).toBe('seat-a');
    expect(asker(h.pass(s))).toBeUndefined();
  });
});

describe('Fierce General — a Duel answered by a helper', () => {
  it('turns back as the Lord: the attacker must now provide a Sha, and takes the damage from the Lord if it cannot', () => {
    const s = withRole(
      table({ 'seat-a:hand': [card('l0', 'sha', 'spade', 5)], 'seat-d:hand': [card('atk', 'duel', 'spade', 7)], 'seat-b:hand': [card('x1', 'sha', 'spade', 5)] }, {
        owner: 'seat-d',
        generals: { 'seat-a': ['liu-bei', 'filler-dong-zhuo'], 'seat-b': ['filler-liu-shan', 'filler-dong-zhuo'], 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo'] },
      }),
      'seat-a', 'lord'
    );
    let r = h.pass(h.play(s, 'atk', 'seat-a'));
    r = h.respond(r, 'x1');
    expect(r.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d', context: { effect: { damage: { source: { seatId: 'seat-a' }, target: { seatId: 'seat-d' } } } } });
    expect(hp(h.pass(r), 'seat-d')).toBe(3);
  });
});

describe('Fierce General — Barbarians', () => {
  it('a Shu seat\u2019s Sha answers for Liu Bei, who is not hit; the next seat is asked as usual', () => {
    const s = withRole(
      table({ 'seat-a:hand': [card('l0', 'sha', 'spade', 5)], 'seat-d:hand': [card('bb', 'barbarians', 'spade', 7)], 'seat-b:hand': [card('x1', 'sha', 'spade', 5)] }, {
        owner: 'seat-d',
        generals: { 'seat-a': ['liu-bei', 'filler-dong-zhuo'], 'seat-b': ['filler-liu-shan', 'filler-dong-zhuo'], 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo'] },
      }),
      'seat-a', 'lord'
    );
    let r = h.play(s, 'bb');
    expect(r.pendingResponse!.respondingSeatId).toBe('seat-a');
    r = h.respond(h.pass(r), 'x1');
    expect(hp(r, 'seat-a')).toBe(4);
    expect(r.pendingResponse!.respondingSeatId).toBe('seat-b');
  });
});

describe('the helper chain (Escort, Fierce General) hides who holds a card', () => {
  const lordGame = (hands: Record<string, ReturnType<typeof card>[]>, attackCard = 'duel') =>
    withRole(
      table({ ...hands, 'seat-d:hand': [card('atk', attackCard, 'spade', 7)] }, {
        owner: 'seat-d',
        generals: { 'seat-a': ['liu-bei', 'filler-dong-zhuo'], 'seat-b': ['filler-liu-shan', 'filler-dong-zhuo'], 'seat-c': ['filler-liu-shan', 'filler-dong-zhuo'], 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo'] },
      }),
      'seat-a', 'lord'
    );
  const sha = (id: string) => card(id, 'sha', 'spade', 5);

  it('the Lord\u2019s window is the same whichever Force seat holds a Sha', () => {
    const onlyB = h.play(lordGame({ 'seat-a:hand': [sha('l1')], 'seat-b:hand': [sha('x1')] }), 'atk', 'seat-a').pendingResponse!;
    const onlyC = h.play(lordGame({ 'seat-a:hand': [sha('l1')], 'seat-c:hand': [sha('x1')] }), 'atk', 'seat-a').pendingResponse!;
    expect(JSON.stringify(onlyB.context)).toEqual(JSON.stringify(onlyC.context));
  });

  it('a helper without a Sha is skipped when its turn comes, not before', () => {
    const r = h.pass(h.play(lordGame({ 'seat-a:hand': [sha('l1')], 'seat-c:hand': [sha('x1')] }), 'atk', 'seat-a'));
    expect(r.pendingResponse!.respondingSeatId).toBe('seat-c');
  });

  it('the windows carry the hit they stand for, so a client can show its outcome', () => {
    const lordWindow = h.play(lordGame({ 'seat-a:hand': [sha('l1')], 'seat-b:hand': [sha('x1')] }), 'atk', 'seat-a').pendingResponse!;
    expect(lordWindow.outcome).toMatchObject({ kind: 'DamageEffect', damage: { target: { seatId: 'seat-a' } } });
    expect(h.pass(h.play(lordGame({ 'seat-a:hand': [sha('l1')], 'seat-b:hand': [sha('x1')] }), 'atk', 'seat-a')).pendingResponse!.outcome).toMatchObject({ kind: 'DamageEffect', damage: { target: { seatId: 'seat-a' } } });
  });

  it('a helper’s pass is not logged, since only a seat holding a card is asked; the Lord’s own pass is', () => {
    const start = { ...lordGame({ 'seat-a:hand': [sha('l1')], 'seat-b:hand': [sha('x1')], 'seat-c:hand': [sha('x2')] }), rules: { logPasses: true } } as GameState;
    const s = h.pass(h.pass(h.pass(h.play(start, 'atk', 'seat-a'))));
    expect(s.log.filter((e) => e.kind === 'ResponsePassedEvent').map((e) => (e as { seatId: string }).seatId)).toEqual(['seat-a']);
  });

  it('a window a skill opened for its own Sha (Instigate, Upheaval) is not chained', () => {
    const s = lordGame({ 'seat-a:hand': [sha('l1')], 'seat-b:hand': [sha('x1')] });
    const owner = { kind: 'general' as const, seatId: 'seat-d', slot: 'main' as const, skillId: 'instigate' };
    const opened = h.run(s, [{ kind: 'OpenResponseEffect', pendingResponse: { id: 'skill-window', respondingSeatId: 'seat-a', allowedActionKinds: ['RespondAction', 'PassAction'], allowedCardIds: ['sha'], sourceSkill: { owner, step: 'sha' }, context: { effect: { kind: 'SetTurnFlagEffect', flag: 'x' } } } }]);
    expect(opened.pendingResponse!.id).toBe('skill-window');
    expect(h.pass(opened).pendingResponse).toBeNull();
  });
});

describe('clocks of the new decisions', () => {
  const sha = (id: string) => card(id, 'sha', 'spade', 5);
  const lordGame = (hands: Record<string, ReturnType<typeof card>[]>) =>
    withRole(
      table({ ...hands, 'seat-d:hand': [card('atk', 'duel', 'spade', 7)] }, {
        owner: 'seat-d',
        generals: { 'seat-a': ['liu-bei', 'filler-dong-zhuo'], 'seat-b': ['filler-liu-shan', 'filler-dong-zhuo'], 'seat-c': ['filler-liu-shan', 'filler-dong-zhuo'], 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo'] },
      }),
      'seat-a', 'lord'
    );

  it('the Lord who holds the card is asked on the quick clock, and so is each helper', () => {
    const lordWindow = h.play(lordGame({ 'seat-a:hand': [sha('l1')], 'seat-b:hand': [sha('x1')] }), 'atk', 'seat-a').pendingResponse!;
    expect(lordWindow).toMatchObject({ respondingSeatId: 'seat-a', clock: 'quick' });
    expect(h.pass(h.play(lordGame({ 'seat-a:hand': [sha('l1')], 'seat-b:hand': [sha('x1')] }), 'atk', 'seat-a')).pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', clock: 'quick' });
  });

  it('a Lord who holds nothing is not asked: the first helper that holds a card is', () => {
    const s = h.play(lordGame({ 'seat-c:hand': [sha('x1')] }), 'atk', 'seat-a');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c', clock: 'quick' });
    expect(hp(h.pass(s), 'seat-a')).toBe(3);
  });

  it('a Lord who holds nothing, with no helper holding a card, is asked as before', () => {
    const s = h.play(lordGame({}), 'atk', 'seat-a');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-a' });
    expect(s.pendingResponse!.clock).toBeUndefined();
  });

  it('Exaltation and Violent Tyrant ask on the quick clock, Amber Sky\u2019s card pick on the giveCard clock', () => {
    const exaltation = kw.settle(withRole(table({ 'seat-b:judgment': [card('cp', 'capture', 'spade', 6)], drawPile: [card('j', 'sha', 'spade', 4), ...filler(5)] }, { phase: 'Start', owner: 'seat-b', generals: { 'seat-a': ['cao-pi', 'filler-dong-zhuo'] } }), 'seat-a', 'lord'));
    expect(exaltation.pendingChoice).toMatchObject({ clock: 'quick' });
    const tyrant = h.run(withRole(table({ drawPile: [card('j', 'sha', 'spade', 4), ...filler(5)] }, { hp: { 'seat-a': 2 }, generals: at('seat-a', 'dong-zhuo') }), 'seat-a', 'lord'), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-c' }, amount: 1, nature: 'normal' } }]);
    expect(tyrant.pendingChoice).toMatchObject({ clock: 'quick' });
    const amber = h.useSkill(withRole(table({ 'seat-b:hand': [card('s1', 'shan')] }, { owner: 'seat-b', generals: { 'seat-a': ['zhang-jiao', 'filler-dong-zhuo'] } }), 'seat-a', 'lord'), 'seat-b', 'amber-sky');
    expect(amber.pendingSelection).toMatchObject({ clock: 'giveCard' });
  });

  it('Takeover\u2019s Compete picks keep the standard Compete clock', () => {
    const s = withRole(table({ 'seat-a:hand': [card('a1', 'sha', 'spade', 9)], 'seat-b:hand': [card('b1', 'sha', 'club', 5)] }, { owner: 'seat-b', generals: { 'seat-a': ['sun-ce', 'filler-dong-zhuo'], 'seat-b': ['filler-sun-jian', 'filler-dong-zhuo'] } }), 'seat-a', 'lord');
    const picking = h.useSkill(s, 'seat-b', 'takeover');
    expect(picking.pendingSelection!.clock).toBeUndefined();
    expect(h.select(picking, 'a1').pendingSelection!.clock).toBeUndefined();
  });
});
