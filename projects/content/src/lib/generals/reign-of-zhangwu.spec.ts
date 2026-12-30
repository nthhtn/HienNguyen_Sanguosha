import { redactStateForSeat } from 'engine';
import type { CardInstance, CardMovedEvent, Effect, GameState, Seat } from 'engine';
import { reignOfZhangwu } from './kingdom-wars-shu';
import { abilityLog, askedAbout, card, handIds, harness, hp, ids, kwMode, registry, table, TableOptions } from './skills.testing';

// A stand-in for the Lord, until his record exists.
registry.generals.set('t-zhangwu', { id: 't-zhangwu', kingdom: 'Shu', maxHp: 4, skills: [reignOfZhangwu] });

const h = harness(kwMode);
const { play, pass, choose, use, decline, select, run, useSkill, convert, act } = h;
const dp = card('dp', 'dragon-phoenix', 'spade', 2);
const x = card('x', 'peach', 'heart', 3);
const y = card('y', 'shan', 'diamond', 4);
const pile = Array.from({ length: 12 }, (_, i) => card(`d${i}`, 'shan', 'diamond', 9));
type Cards = Record<string, CardInstance[]>;
const LORD = 'seat-a';

// seat-a is the Lord; the turn is seat-b's unless told otherwise.
const at = (cards: Cards, generals: TableOptions['generals'] = {}, o: TableOptions = {}) =>
  table({ drawPile: pile, ...cards }, { owner: 'seat-b', ...o, generals: { [LORD]: ['t-zhangwu', 'filler-meng-huo'], ...generals } });
const withSeat = (s: GameState, seatId: string, over: Partial<Seat>): GameState => ({ ...s, seats: s.seats.map((q) => (q.id === seatId ? { ...q, ...over } : q)) });
const moves = (s: GameState) => s.log.filter((e): e is CardMovedEvent => e.kind === 'CardMovedEvent' && e.cardInstanceId === 'dp');
const uses = (s: GameState) => abilityLog(s).filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === reignOfZhangwu.id);
const drawnByLord = (s: GameState) => s.log.flatMap((e) => (e.kind === 'CardsDrawnEvent' && e.seatId === LORD ? [e.cardInstanceIds.length] : []));
const move = (cardInstanceId: string, toZoneId: string): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId });
const discard = (...cards: string[]) => cards.map((id) => move(id, 'discardPile'));
const hurt = (seatId: string, amount = 1): Effect => ({ kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId }, amount, nature: 'normal' } });
const passAll = (s: GameState): GameState => (s.pendingResponse ? passAll(pass(s)) : s);
const endPhase = (s: GameState) => act(s, { kind: 'EndPhaseAction', seatId: s.turn.ownerSeatId });

// He took it once, straight from `from`.
function expectTaken(s: GameState, from: string): void {
  expect(handIds(s, LORD)).toContain('dp');
  expect(moves(s).filter((e) => e.toZoneId === `${LORD}:hand`)).toEqual([{ kind: 'CardMovedEvent', cardInstanceId: 'dp', fromZoneId: from, toZoneId: `${LORD}:hand` }]);
  expect(moves(s).at(-1)!.toZoneId).toBe(`${LORD}:hand`);
  expect(uses(s)).toHaveLength(1);
  expect(drawnByLord(s)).toEqual([]);
}
// He lost it once, on its way to `heading`: it is at the bottom, and he drew 2.
function expectLost(s: GameState, heading: string): void {
  expect(ids(s, 'drawPile').at(-1)).toBe('dp');
  expect(moves(s)).toEqual([expect.objectContaining({ toZoneId: 'drawPile', insteadOf: heading, card: dp })]);
  expect(uses(s)).toHaveLength(1);
  expect(drawnByLord(s)[0]).toBe(2);
}
function expectLeft(s: GameState, zoneId: string): void {
  expect(ids(s, zoneId)).toContain('dp');
  expect(uses(s)).toEqual([]);
}

it('is compulsory', () => {
  expect(reignOfZhangwu).toMatchObject({ id: 'kingdomWars:reign-of-zhangwu', compulsory: true });
  expect(reignOfZhangwu).not.toHaveProperty('lord');
});

describe('Reign of Zhangwu: Dragon Phoenix enters the discard pile', () => {
  it('discarded in the Discard Phase: the phase goes on', () => {
    const start = at({ 'seat-b:hand': [dp, x, y] }, {}, { hp: { 'seat-b': 1 } });
    const s = act(endPhase(start), { kind: 'DiscardCardAction', seatId: 'seat-b', cardInstanceId: 'dp' });
    expectTaken(s, 'discardPile');
    expect(s.phase).toBe('Discard');
    const done = act(s, { kind: 'DiscardCardAction', seatId: 'seat-b', cardInstanceId: 'x' });
    expect(done.turn.ownerSeatId).toBe('seat-c');
  });

  it.each(['hand', 'equip'])('discarded with a whole zone (%s)', (zone) => {
    const s = run(at({ [`seat-b:${zone}`]: [card('w', 'red-hare', 'heart', 5), dp, card('v', 'black-shield', 'club', 2)] }), [{ kind: 'DiscardZoneEffect', zoneId: `seat-b:${zone}` }]);
    expectTaken(s, 'discardPile');
    expect(ids(s, 'discardPile')).toEqual(['w', 'v']);
  });

  it('replaced by another weapon', () => {
    const s = play(at({ 'seat-b:hand': [card('w', 'crossbow', 'diamond', 1)], 'seat-b:equip': [dp] }), 'w');
    expectTaken(s, 'discardPile');
    expect(ids(s, 'seat-b:equip')).toEqual(['w']);
  });

  it('broken off its wearer', () => {
    const s = passAll(choose(passAll(play(at({ 'seat-b:hand': [card('t', 'break', 'spade', 3)], 'seat-c:equip': [dp], 'seat-c:hand': [x] }), 't', 'seat-c')), 'dp'));
    expectTaken(s, 'discardPile');
  });

  it('used as another card (Surprise): he takes it at once, and the Break goes on', () => {
    const s = select(convert(at({ 'seat-b:equip': [dp], 'seat-c:hand': [x] }, { 'seat-b': ['gan-ning', 'filler-xu-huang'] }), 'seat-b', 'surprise', 'seat-c'), 'dp');
    expectTaken(s, 'discardPile');
    const done = choose(s, s.pendingChoice!.options[0].id);
    expect(ids(done, 'discardPile')).toEqual(['x']);
  });

  it('one of the two cards of a Sha: only it is taken, and the Sha still hits', () => {
    const s = run(at({ 'seat-b:hand': [dp, x] }), [{ kind: 'UseCardEffect', seatId: 'seat-b', card: { as: 'sha', suit: 'spade', colour: 'black', physical: [dp, x] }, targets: [{ kind: 'seat', seatId: 'seat-c' }] }]);
    expectTaken(s, 'discardPile');
    expect(ids(s, 'discardPile')).toEqual(['x']);
    expect(hp(passAll(s), 'seat-c')).toBe(3);
  });

  it('played as another card (Overturned Country): the Sha is dodged', () => {
    const start = at({ 'seat-b:hand': [card('s', 'sha')], 'seat-c:hand': [dp] }, { 'seat-c': ['zhen-ji', 'filler-xu-huang'] });
    const s = select(convert(play(start, 's', 'seat-c'), 'seat-c', 'overturned-country'), 'dp');
    expectTaken(s, 'discardPile');
    expect(hp(s, 'seat-c')).toBe(4);
  });

  it('used as a delayed Tool (Blockade): only once the Tool is over', () => {
    let s = select(convert(at({ 'seat-b:hand': [dp] }, { 'seat-b': ['xu-huang', 'filler-dong-zhuo'] }), 'seat-b', 'blockade', 'seat-c'), 'dp');
    expectLeft(s, 'seat-c:judgment');
    s = passAll(endPhase(s));
    expectTaken(s, 'discardPile');
  });

  it('a judgment card, once it has been read', () => {
    const start = at({ drawPile: [dp, ...pile], 'seat-b:judgment': [card('cap', 'capture', 'club', 6)] }, {}, { phase: 'Judgment' });
    const s = passAll(run(start, [{ kind: 'JudgeEffect', seatId: 'seat-b', reader: { kind: 'card', card: { as: 'capture', suit: 'club', colour: 'black', physical: [card('cap', 'capture', 'club', 6)] } } }]));
    expect(s.log).toContainEqual(expect.objectContaining({ kind: 'JudgmentEvent', card: dp }));
    expectTaken(s, 'discardPile');
  });

  it('a judgment card that is replaced (Devil)', () => {
    const start = at({ drawPile: [dp, ...pile], 'seat-c:hand': [x] }, { 'seat-c': ['sima-yi', 'filler-xu-huang'] }, { phase: 'Judgment' });
    const asked = run(start, [{ kind: 'JudgeEffect', seatId: 'seat-b', reader: { kind: 'card', card: { as: 'capture', suit: 'club', colour: 'black', physical: [] } } }]);
    expectTaken(select(use(asked), 'x'), 'discardPile');
  });

  it('left over from Harvest', () => {
    let s = play(at({ drawPile: [dp, x, y, ...pile], 'seat-b:hand': [card('t', 'harvest', 'heart', 3)] }), 't');
    // seat-a, the last to pick, is gone before its turn comes: the weapon is the one left over.
    s = { ...s, resolutionQueue: s.resolutionQueue!.filter((e) => !(e.kind === 'ToolOnTargetEffect' && e.target.kind === 'seat' && e.target.seatId === LORD)) };
    while (s.pendingResponse || s.pendingChoice) s = s.pendingResponse ? pass(s) : choose(s, s.pendingChoice!.options.find((o) => o.id !== 'dp')!.id);
    expectTaken(s, 'discardPile');
  });

  it('a cost (Reconsider): the skill goes on', () => {
    const s = select(useSkill(at({ 'seat-b:hand': [dp, x] }, { 'seat-b': ['sun-quan', 'filler-xu-huang'] }), 'seat-b', 'reconsider'), 'dp', 'x');
    expectTaken(s, 'discardPile');
    expect(handIds(s, 'seat-b')).toEqual(['d0', 'd1']);
  });

  it('lost with the Treasure it lay under (Wooden Ox)', () => {
    const start = at({ 'seat-b:equip': [card('ox', 'wooden-ox', 'diamond', 5)], 'seat-b:treasure': [dp] }, {}, { treasures: true });
    expectTaken(run(start, discard('ox')), 'discardPile');
  });

  it.each(['hand', 'equip'])('a dead player’s (%s), and he may be the killer', (zone) => {
    const blow: Effect = { kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: LORD }, target: { kind: 'seat', seatId: 'seat-c' }, amount: 1, nature: 'normal' } };
    const s = passAll(run(at({ [`seat-c:${zone}`]: [dp] }, {}, { hp: { 'seat-c': 1 } }), [blow]));
    expect(s.seats[2].eliminated).toBe(true);
    expect(handIds(s, LORD)).toContain('dp');
    expect(moves(s).map((e) => e.toZoneId)).toEqual(['discardPile', `${LORD}:hand`]);
  });
});

describe('Reign of Zhangwu: Dragon Phoenix enters another player’s equipment', () => {
  it('equipped by hand; the weapon it replaced stays discarded', () => {
    const s = play(at({ 'seat-b:hand': [dp], 'seat-b:equip': [card('w', 'crossbow', 'diamond', 1)] }), 'dp');
    expectTaken(s, 'seat-b:equip');
    expect(ids(s, 'seat-b:equip')).toEqual([]);
    expect(ids(s, 'discardPile')).toEqual(['w']);
  });

  it('by a skill (Direct Instruction): the skill still draws', () => {
    const s = choose(select(useSkill(at({ 'seat-b:hand': [dp] }, { 'seat-b': ['zhang-zhao-and-zhang-hong', 'filler-xu-huang'] }), 'seat-b', 'direct-instruction'), 'dp'), 'seat-c');
    expectTaken(s, 'seat-c:equip');
    expect(handIds(s, 'seat-b')).toEqual(['d0']);
  });

  it.each(['seat-b', 'seat-c'])('by a skill (Guardian Aid) onto %s', (receiver) => {
    const asked = endPhase(at({ 'seat-b:hand': [dp] }, { 'seat-b': ['kingdomWars:cao-hong', 'filler-xu-huang'] }));
    const s = select(select(use(asked), 'dp'), receiver);
    expectTaken(s, `${receiver}:equip`);
  });

  it('put into his own equipment by another it stays there', () => {
    const asked = endPhase(at({ 'seat-b:hand': [dp] }, { 'seat-b': ['kingdomWars:cao-hong', 'filler-xu-huang'] }));
    expectLeft(select(select(use(asked), 'dp'), LORD), `${LORD}:equip`);
  });
});

describe('Reign of Zhangwu: what is no entry', () => {
  it('a weapon already discarded or worn when he becomes the Lord stays, until it moves again', () => {
    for (const zone of ['discardPile', 'seat-b:equip']) {
      const s = run(at({ [zone]: [dp], 'seat-c:hand': [x] }), [...discard('x'), hurt('seat-b')]);
      expectLeft(s, zone);
      expectTaken(run(s, [move('dp', zone === 'discardPile' ? 'seat-c:equip' : 'discardPile')]), zone === 'discardPile' ? 'seat-c:equip' : 'discardPile');
    }
  });

  it('a move to a hand, a judgment area or a pile', () => {
    for (const zone of ['seat-c:hand', 'seat-c:judgment', 'seat-c:stash', 'drawPile']) expectLeft(run(at({ 'seat-b:hand': [dp] }), [move('dp', zone)]), zone);
  });

  it('a reshuffle, and a draw out of it', () => {
    const s = run(at({ drawPile: [], discardPile: [dp] }), [{ kind: 'DrawCardsEffect', seatId: 'seat-b', count: 1 }]);
    expect(s.log.map((e) => e.kind)).toContain('DiscardPileReshuffledEvent');
    expect(uses(s)).toEqual([]);
    expect(handIds(s, 'seat-b')).toHaveLength(1);
  });

  it('a dead player’s cards that another skill takes first (Unnatural Death)', () => {
    const s = use(passAll(run(at({ 'seat-c:hand': [dp] }, { 'seat-d': ['cao-pi', 'filler-xu-huang'] }, { hp: { 'seat-c': 1 } }), [hurt('seat-c')])));
    expectLeft(s, 'seat-d:hand');
  });

  it('a judgment card its owner keeps (Heaven’s Envy)', () => {
    const asked = run(at({ drawPile: [dp, ...pile] }, { 'seat-b': ['guo-jia', 'filler-xu-huang'] }), [{ kind: 'JudgeEffect', seatId: 'seat-b', reader: { kind: 'card', card: { as: 'capture', suit: 'club', colour: 'black', physical: [] } } }]);
    expectLeft(use(asked), 'seat-b:hand');
  });

  it('any other weapon', () => {
    const s = run(at({ 'seat-b:hand': [card('w', 'crossbow', 'diamond', 1)] }), discard('w'));
    expect(ids(s, 'discardPile')).toEqual(['w']);
    expect(uses(s)).toEqual([]);
  });
});

describe('Reign of Zhangwu: before any other skill that wants the card', () => {
  const kong = { 'seat-b': ['kingdomWars:kong-rong', 'filler-xu-huang'] as [string, string] };
  const comity = 'kingdomWars:comity';
  const offered = (s: GameState) => {
    expect(askedAbout(s)).toBe(comity);
    return choose(use(s), 'seat-c');
  };

  it('Comity is not asked about it alone, whether its General is shown or hidden', () => {
    for (const shown of [true, false]) {
      const s = run(at({ 'seat-b:hand': [dp, x] }, { 'seat-b': ['kingdomWars:kong-rong', 'filler-xu-huang', shown] }), discard('dp'));
      expectTaken(s, 'discardPile');
      expect(s.pendingChoice ?? null).toBeNull();
    }
  });

  it('Comity’s owner sitting before him changes nothing', () => {
    const seated = (hand: CardInstance[]) => table({ drawPile: pile, 'seat-a:hand': hand }, { generals: { 'seat-a': ['kingdomWars:kong-rong', 'filler-xu-huang'], 'seat-b': ['t-zhangwu', 'filler-meng-huo'] } });
    const alone = run(seated([dp]), discard('dp'));
    expect(alone.pendingChoice ?? null).toBeNull();
    expect(handIds(alone, 'seat-b')).toEqual(['dp']);
    const both = run(seated([x, dp]), [{ kind: 'DiscardZoneEffect', zoneId: 'seat-a:hand' }]);
    expect(handIds(both, 'seat-b')).toEqual(['dp']);
    expect(handIds(offered(both), 'seat-c')).toEqual(['x']);
  });

  it.each([
    ['before it', [x, dp]], ['after it', [dp, x]], ['on both sides of it', [x, dp, y]],
  ])('Comity gives away the cards discarded %s, asked once, by one effect or by moves of their own', (_where, hand) => {
    const rest = hand.filter((c) => c !== dp).map((c) => c.instanceId);
    for (const queue of [[{ kind: 'DiscardZoneEffect' as const, zoneId: 'seat-b:hand' }], discard(...hand.map((c) => c.instanceId))]) {
      const s = offered(run(at({ 'seat-b:hand': hand }, kong), queue));
      expectTaken(s, 'discardPile');
      expect(handIds(s, 'seat-c')).toEqual(rest);
      expect(s.pendingChoice ?? null).toBeNull();
    }
  });

  it('Comity counts a whole hand with the weapon and the worn card discarded after it as one', () => {
    const s = offered(run(at({ 'seat-b:hand': [dp, x], 'seat-b:equip': [card('m', 'red-hare', 'heart', 5)] }, kong), [{ kind: 'DiscardZoneEffect', zoneId: 'seat-b:hand' }, ...discard('m')]));
    expect(handIds(s, 'seat-c')).toEqual(['x', 'm']);
  });

  it('Comity is asked once in a Discard Phase, for the other cards', () => {
    const toss = (s: GameState, id: string) => act(s, { kind: 'DiscardCardAction', seatId: 'seat-b', cardInstanceId: id });
    let s = endPhase(at({ 'seat-b:hand': [x, dp, y, card('z', 'sha')] }, kong, { hp: { 'seat-b': 1 } }));
    s = toss(toss(s, 'x'), 'dp');
    expect(s.pendingChoice ?? null).toBeNull();
    s = offered(toss(s, 'y'));
    expect(handIds(s, 'seat-c')).toEqual(expect.arrayContaining(['x', 'y']));
    expectTaken(s, 'discardPile');
  });

  it('Warrior Lady, whose weapon it was, is asked after he has taken it', () => {
    const asked = run(at({ 'seat-b:equip': [dp] }, { 'seat-b': ['kingdomWars:sun-shangxiang', 'filler-xu-huang'] }), discard('dp'));
    expect(askedAbout(asked)).toBe('kingdomWars:warrior-lady');
    expectTaken(asked, 'discardPile');
    expect(handIds(use(asked), 'seat-b')).toEqual(['d0', 'd1']);
  });

  it('Evil Hero gets nothing of a Sha that was the weapon, and the other card of one that was both', () => {
    const sha = (...physical: CardInstance[]): Effect => ({ kind: 'UseCardEffect', seatId: 'seat-b', card: { as: 'sha', suit: 'spade', colour: 'black', physical }, targets: [{ kind: 'seat', seatId: 'seat-c' }] });
    const start = at({ 'seat-b:hand': [dp, x] }, { 'seat-c': ['cao-cao', 'filler-xu-huang'] });
    const alone = passAll(run(start, [sha(dp)]));
    expect(hp(alone, 'seat-c')).toBe(3);
    expect(alone.pendingChoice ?? null).toBeNull();
    expectTaken(alone, 'discardPile');
    const both = passAll(run(start, [sha(dp, x)]));
    expect(askedAbout(both)).toBe('evil-hero');
    expect(handIds(use(both), 'seat-c')).toEqual(['x']);
    expect(handIds(use(both), LORD)).toEqual(['dp']);
  });
});

describe('Reign of Zhangwu: he loses it', () => {
  // seat-a's own turn, with `main` as the other General.
  const own = (cards: Cards, deputy = 'filler-meng-huo', o: TableOptions = {}) => at(cards, { [LORD]: ['t-zhangwu', deputy] }, { owner: LORD, ...o });

  it.each(['hand', 'equip'])('discarded from his %s: it is shown, goes to the bottom, and he draws 2; it is never taken from the pile', (zone) => {
    const s = run(at({ [`${LORD}:${zone}`]: [dp] }), discard('dp'));
    expectLost(s, 'discardPile');
    expect(handIds(s, LORD)).toEqual(['d0', 'd1']);
    expect(ids(s, 'discardPile')).toEqual([]);
  });

  it('into another player’s equipment: that player never wears it', () => {
    expectLost(run(at({ [`${LORD}:hand`]: [dp] }), [move('dp', 'seat-b:equip')]), 'seat-b:equip');
  });

  it('with his whole hand and equipment: he draws 2 once, after they are gone', () => {
    const s = run(at({ [`${LORD}:hand`]: [x, dp, y], [`${LORD}:equip`]: [card('m', 'red-hare', 'heart', 5)] }), [{ kind: 'DiscardZoneEffect', zoneId: `${LORD}:hand` }, { kind: 'DiscardZoneEffect', zoneId: `${LORD}:equip` }]);
    expectLost(s, 'discardPile');
    expect(drawnByLord(s)).toEqual([2]);
    expect(ids(s, 'discardPile')).toEqual(['x', 'y', 'm']);
  });

  it('taken by another player (Steal)', () => {
    const s = passAll(choose(passAll(play(at({ 'seat-b:hand': [card('t', 'steal', 'spade', 3)], [`${LORD}:equip`]: [dp], [`${LORD}:hand`]: [x] }), 't', LORD)), 'dp'));
    expectLost(s, 'seat-b:hand');
  });

  it('wearing it from his hand is no loss; replacing it is', () => {
    const worn = play(own({ [`${LORD}:hand`]: [dp, card('w', 'crossbow', 'diamond', 1)] }), 'dp');
    expectLeft(worn, `${LORD}:equip`);
    expect(drawnByLord(worn)).toEqual([]);
    const s = play(worn, 'w');
    expect(ids(s, 'drawPile').at(-1)).toBe('dp');
    expect(drawnByLord(s)).toEqual([2]);
    expect(ids(s, `${LORD}:equip`)).toEqual(['w']);
  });

  it('put under the Wooden Ox it is lost', () => {
    const start = own({ [`${LORD}:hand`]: [dp], [`${LORD}:equip`]: [card('ox', 'wooden-ox', 'diamond', 5)] }, undefined, { treasures: true });
    const s = select(act(start, h.legal(start, LORD).find((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'equipment')!), 'dp');
    expectLost(s, `${LORD}:treasure`);
    expect(ids(s, `${LORD}:treasure`)).toEqual([]);
  });

  it('spent as another card: he draws 2 first, then the Sha still hits', () => {
    const s = run(own({ [`${LORD}:hand`]: [dp] }), [{ kind: 'UseCardEffect', seatId: LORD, card: { as: 'sha', suit: 'spade', colour: 'black', physical: [dp] }, targets: [{ kind: 'seat', seatId: 'seat-b' }] }]);
    expectLost(s, 'discardPile');
    expect(hp(passAll(s), 'seat-b')).toBe(3);
  });

  it('spent as a cost: what it paid for still happens', () => {
    const s = select(useSkill(own({ [`${LORD}:hand`]: [dp] }, 'sun-quan'), LORD, 'reconsider'), 'dp');
    expectLost(s, 'discardPile');
    expect(drawnByLord(s)).toEqual([2, 1]);
  });

  it('given away it counts as given (Benevolence)', () => {
    const start = own({ [`${LORD}:hand`]: [dp, x, y] }, 'kingdomWars:liu-bei', { hp: { [LORD]: 2 } });
    const s = choose(select(useSkill(start, LORD, 'kingdomWars:benevolence'), 'dp', 'x', 'y'), 'seat-b');
    expectLost(s, 'seat-b:hand');
    expect(hp(s, LORD)).toBe(3);
    expect(handIds(s, 'seat-b')).toEqual(['x', 'y']);
  });

  it('drawing 2 comes before another skill of the same loss (Linked Camps)', () => {
    const s = run(at({ [`${LORD}:hand`]: [dp] }, { [LORD]: ['lu-xun', 't-zhangwu'] }), discard('dp'));
    expect(drawnByLord(s)).toEqual([2, 1]);
  });

  it('drawing 2 comes before Warrior Lady is asked, for his own worn weapon', () => {
    const asked = run(at({ [`${LORD}:equip`]: [dp] }, { [LORD]: ['kingdomWars:sun-shangxiang', 't-zhangwu'] }), discard('dp'));
    expect(askedAbout(asked)).toBe('kingdomWars:warrior-lady');
    expect(handIds(asked, LORD)).toEqual(['d0', 'd1']);
    expect(handIds(use(asked), LORD)).toEqual(['d0', 'd1', 'd2', 'd3']);
    expect(handIds(decline(asked), LORD)).toEqual(['d0', 'd1']);
  });

  it.each([[[]], [[card('d', 'shan', 'diamond', 9)]]])('with %j left to draw he may draw it back, and nothing loops', (drawPile) => {
    const s = run(at({ drawPile, [`${LORD}:hand`]: [dp] }), discard('dp'));
    expect(handIds(s, LORD)).toEqual([...drawPile.map((c) => c.instanceId), 'dp']);
    expect(moves(s)).toHaveLength(1);
    expect(uses(s)).toHaveLength(1);
    expect(ids(s, 'drawPile')).toEqual([]);
  });
});

describe('Reign of Zhangwu: both ways in one go', () => {
  it('a Break that is the weapon, at the Lord: he takes it, then loses it to that Break', () => {
    let s = select(convert(at({ 'seat-b:equip': [dp], [`${LORD}:equip`]: [card('m', 'red-hare', 'heart', 5)] }, { 'seat-b': ['gan-ning', 'filler-xu-huang'] }), 'seat-b', 'surprise', LORD), 'dp');
    expect(handIds(s, LORD)).toEqual(['dp']);
    s = passAll(choose(passAll(s), s.pendingChoice!.options[0].id));
    expect(moves(s).map((e) => e.insteadOf ?? e.toZoneId)).toEqual(['discardPile', `${LORD}:hand`, 'discardPile']);
    expect(ids(s, 'drawPile').at(-1)).toBe('dp');
    expect(handIds(s, LORD)).toEqual(['d0', 'd1']);
    expect(uses(s)).toHaveLength(2);
  });

  it('he kills an ally who holds it: he takes it, the penalty for the kill takes it off him, and he keeps the 2 he draws', () => {
    const start = at({ 'seat-c:hand': [dp, y], [`${LORD}:hand`]: [x] }, {}, { hp: { 'seat-c': 1 }, kingdoms: { [LORD]: 'Shu', 'seat-c': 'Shu' } });
    const blow: Effect = { kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: LORD }, target: { kind: 'seat', seatId: 'seat-c' }, amount: 1, nature: 'normal' } };
    const s = passAll(run(start, [blow]));
    expect(moves(s).map((e) => e.insteadOf ?? e.toZoneId)).toEqual(['discardPile', `${LORD}:hand`, 'discardPile']);
    expect(ids(s, 'drawPile').at(-1)).toBe('dp');
    expect(ids(s, 'discardPile').sort()).toEqual(['x', 'y']);
    expect(handIds(s, LORD)).toEqual(['d0', 'd1']);
  });

  it('each entry counts: taken, lost, drawn by another and discarded, taken again', () => {
    const s = run(at({ drawPile: [x, y], 'seat-b:hand': [dp] }), [...discard('dp'), ...discard('dp'), { kind: 'DrawCardsEffect', seatId: 'seat-b', count: 1 }, ...discard('dp')]);
    expect(moves(s).map((e) => e.insteadOf ?? e.toZoneId)).toEqual(['discardPile', `${LORD}:hand`, 'discardPile', 'discardPile', `${LORD}:hand`]);
    expect(handIds(s, LORD)).toEqual(['x', 'y', 'dp']);
  });
});

describe('Reign of Zhangwu: who has it', () => {
  const kill = (s: GameState) => passAll(run(s, [hurt(LORD)]));

  it('while he is dying he still takes it; once he is dead neither part applies', () => {
    const dying = run(at({ 'seat-b:hand': [dp, x] }, {}, { hp: { [LORD]: 1 } }), [hurt(LORD)]);
    expect(dying.pendingResponse).toBeTruthy();
    const taken = h.settle({ ...dying, pendingResponse: null, resolutionQueue: discard('dp') });
    expectTaken(taken, 'discardPile');
    const dead = kill(at({ [`${LORD}:equip`]: [dp], 'seat-b:hand': [x] }, {}, { hp: { [LORD]: 1 } }));
    expect(dead.seats[0].eliminated).toBe(true);
    expectLeft(dead, 'discardPile');
    expect(drawnByLord(dead)).toEqual([]);
    expectLeft(run(dead, [move('dp', 'seat-b:equip')]), 'seat-b:equip');
  });

  it('dead before his take or his draw comes, he gets nothing', () => {
    const owner = { kind: 'general' as const, seatId: LORD, slot: 'main' as const, skillId: reignOfZhangwu.id };
    const s = withSeat(at({ discardPile: [dp] }), LORD, { eliminated: true });
    const steps: Effect[] = [{ kind: 'SkillStepEffect', owner, step: 'take', data: { cardId: 'dp', from: 'discardPile' } }, { kind: 'SkillStepEffect', owner, step: 'draw', data: {} }];
    const done = run(s, steps);
    expectLeft(done, 'discardPile');
    expect(handIds(done, LORD)).toEqual([]);
  });

  it('a card that has moved on is left alone', () => {
    const owner = { kind: 'general' as const, seatId: LORD, slot: 'main' as const, skillId: reignOfZhangwu.id };
    expectLeft(run(at({ 'seat-c:hand': [dp] }), [{ kind: 'SkillStepEffect', owner, step: 'take', data: { cardId: 'dp', from: 'discardPile' } }]), 'seat-c:hand');
  });

  it.each<[string, Partial<Seat>]>([['silenced', { silenced: true }], ['without this skill', { lostSkills: [{ slot: 'main', skillId: reignOfZhangwu.id }] }]])('%s he neither takes nor keeps it', (_how, over) => {
    expectLeft(run(withSeat(at({ 'seat-b:hand': [dp] }), LORD, over), discard('dp')), 'discardPile');
    expectLeft(run(withSeat(at({ [`${LORD}:hand`]: [dp] }), LORD, over), discard('dp')), 'discardPile');
  });
});

describe('Reign of Zhangwu: the weapon’s own effects against him', () => {
  // seat-b has worn it since before he became the Lord.
  const struck = (hand: CardInstance[], lordHp = 4) => play(at({ 'seat-b:hand': [card('s', 'sha')], 'seat-b:equip': [dp], [`${LORD}:hand`]: hand }, {}, { hp: { [LORD]: lordHp } }), 's', LORD);

  it('he discards a card, and loses a hand card as he is brought to dying; the weapon stays worn', () => {
    const asked = struck([x, y], 1);
    expect(askedAbout(asked)).toBe('dragon-phoenix');
    const s = pass(select(use(asked), 'x'));
    expect(handIds(s, 'seat-b')).toEqual(['y']);
    expect(handIds(s, LORD)).toEqual([]);
    expectLeft(s, 'seat-b:equip');
    expect(hp(s, LORD)).toBe(0);
  });

  it('the wearer’s own weapon, discarded in the middle of the Sha, is his at once', () => {
    const s = decline(struck([x]));
    const gone = h.settle({ ...s, pendingResponse: null, resolutionQueue: discard('dp') });
    expectTaken(gone, 'discardPile');
  });
});

describe('Reign of Zhangwu: what others see', () => {
  it('the weapon’s face only: it was public where he took it, and his hand and draws stay hidden', () => {
    const taken = run(at({ 'seat-b:hand': [dp], [`${LORD}:hand`]: [x] }), discard('dp'));
    const lost = run(taken, discard('dp'));
    for (const s of [taken, lost]) {
      const view = redactStateForSeat(s, 'seat-b');
      const hand = view.zones.find((z) => z.id === `${LORD}:hand`)!;
      expect(hand.cards.map((c) => c.definitionId)).toEqual(handIds(s, LORD).map(() => 'hidden'));
      // Neither the Peach he held nor the Shan he drew is named anywhere.
      expect(JSON.stringify(view)).not.toMatch(/"definitionId":"(peach|shan)"/);
    }
    // The face is in the moves everyone saw, never in the one into his hand.
    expect(moves(taken).map((e) => !!e.card)).toEqual([true, false]);
    expect(moves(redactStateForSeat(lost, 'seat-b')).at(-1)).toMatchObject({ insteadOf: 'discardPile', card: dp });
  });
});
