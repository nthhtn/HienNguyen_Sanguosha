import type { CardInstance, CardMovedEvent, GameState, SkillDefinition } from 'engine';
import { abilityLog, card, handIds, harness, hp, ids, kwMode, registry, table, TableOptions } from '../generals/skills.testing';
import { resolutionSpans } from '../resolutionSpans';
import { blazeNotice } from '../resolutionNotices/blaze';
import { draw, on } from './skills';

// A stand-in for the Lord's skill, gained by seat-a's Main General: when he loses Dragon Phoenix it goes to the bottom of the
// draw pile instead, and he draws 2.
const keep: SkillDefinition = {
  id: 'zz-keep', compulsory: true,
  lostCard: { definitionId: 'dragon-phoenix', to: 'drawPileBottom' },
  triggers: [on<CardMovedEvent>('after:CardMovedEvent', {
    condition: (_s, event, owner) => !!event.insteadOf && event.fromZoneId.startsWith(`${owner.seatId}:`),
    effect: (_s, _e, owner) => [draw(owner.seatId, 2)],
  })],
};
registry.generals.set('zz-keeper', { id: 'zz-keeper', kingdom: 'Shu', maxHp: 4, skills: [keep] });

const h = harness(kwMode);
const { play, pass, choose, use, select, run, useSkill, convert, act } = h;
const dp = card('dp', 'dragon-phoenix', 'spade', 2);
const pile = Array.from({ length: 12 }, (_, i) => card(`d${i}`, 'shan', 'diamond', 9));
type Cards = Record<string, CardInstance[]>;
// seat-a: the keeper, with `main` as its other General.
const at = (cards: Cards, main = 'filler-xu-huang', o: TableOptions = {}) =>
  table({ drawPile: pile, ...cards }, { ...o, generals: { 'seat-a': [main, 'zz-keeper'], ...o.generals } });
const moved = (s: GameState) => s.log.filter((e): e is CardMovedEvent => e.kind === 'CardMovedEvent' && e.cardInstanceId === 'dp');
const cardsDrawn = (s: GameState) => s.log.flatMap((e) => (e.kind === 'CardsDrawnEvent' && e.seatId === 'seat-a' ? [e.cardInstanceIds.length] : []));

// The weapon was lost once, on its way to `heading`: it lies at the bottom, and he drew 2 for it before anything else.
function expectLost(s: GameState, heading: string): void {
  expect(ids(s, 'drawPile').at(-1)).toBe('dp');
  expect(moved(s)).toHaveLength(1);
  expect(moved(s)[0]).toMatchObject({ toZoneId: 'drawPile', insteadOf: heading, card: dp });
  expect(cardsDrawn(s)[0]).toBe(2);
  expect(ids(s, 'processing')).toEqual([]);
}

describe('a kept card (lostCard) leaving its keeper in the real game', () => {
  it('discarded in the Discard Phase: it counts as the card owed', () => {
    const owing = act(at({ 'seat-a:hand': [dp, card('x', 'sha')] }, undefined, { hp: { 'seat-a': 1 } }), { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(owing.phase).toBe('Discard');
    const s = act(owing, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: 'dp' });
    expectLost(s, 'discardPile');
    expect(handIds(s, 'seat-a')).toEqual(['x', 'd0', 'd1']);
    expect(s.turn.ownerSeatId).toBe('seat-b');
  });

  it('discarded with others as a cost (Reconsider): he draws for all of them', () => {
    const s = select(useSkill(at({ 'seat-a:hand': [card('x', 'sha')], 'seat-a:equip': [dp] }, 'sun-quan'), 'seat-a', 'reconsider'), 'dp', 'x');
    expectLost(s, 'discardPile');
    expect(ids(s, 'discardPile')).toEqual(['x']);
    expect(cardsDrawn(s)).toEqual([2, 2]);
  });

  it('discarded with his whole hand and equipment by one effect (the kill penalty’s)', () => {
    const s = run(at({ 'seat-a:hand': [card('x', 'sha')], 'seat-a:equip': [card('h', 'red-hare', 'heart', 5), dp] }), [
      { kind: 'DiscardZoneEffect', zoneId: 'seat-a:hand' }, { kind: 'DiscardZoneEffect', zoneId: 'seat-a:equip' },
    ]);
    expectLost(s, 'discardPile');
    expect(ids(s, 'discardPile')).toEqual(['x', 'h']);
    expect(handIds(s, 'seat-a')).toEqual(['d0', 'd1']);
  });

  it('discarded with everything he has by Resurrection, which saves him all the same', () => {
    const asked = run(at({ 'seat-a:hand': [dp, card('x', 'sha')] }, 'kingdomWars:pang-tong', { hp: { 'seat-a': 1 } }), [
      { kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } },
    ]);
    const s = use(asked);
    expectLost(s, 'discardPile');
    expect(ids(s, 'discardPile')).toEqual(['x']);
    expect(hp(s, 'seat-a')).toBe(3);
    // 2 for the weapon and the skill's 3.
    expect(handIds(s, 'seat-a')).toHaveLength(5);
  });

  it.each([['break', 'discardPile'], ['steal', 'seat-b:hand']])('picked off his equipment by another player’s %s', (tool, heading) => {
    const base = at({ 'seat-b:hand': [card('t', tool, 'spade', 3)], 'seat-a:equip': [dp], 'seat-a:hand': [card('x', 'sha')] }, undefined, { owner: 'seat-b' });
    const s = choose(play(base, 't', 'seat-a'), 'dp');
    expectLost(s, heading);
    expect(handIds(s, 'seat-b')).toEqual([]);
  });

  it('taken unseen from his hand (Steal)', () => {
    const asked = play(at({ 'seat-b:hand': [card('t', 'steal', 'spade', 3)], 'seat-a:hand': [dp] }, undefined, { owner: 'seat-b' }), 't', 'seat-a');
    const s = choose(asked, asked.pendingChoice!.options[0].id);
    expectLost(s, 'seat-b:hand');
    expect(handIds(s, 'seat-b')).toEqual([]);
  });

  it('handed over for Coerce', () => {
    let s = play(at({ 'seat-b:hand': [card('t', 'coerce', 'club', 12)], 'seat-a:equip': [dp] }, undefined, { owner: 'seat-b' }), 't', 'seat-a', 'seat-c');
    s = pass(s);
    expectLost(s, 'seat-b:hand');
    expect(handIds(s, 'seat-b')).toEqual([]);
  });

  it('given away: it counts as given (Benevolence)', () => {
    const start = at({ 'seat-a:hand': [dp, card('x', 'sha'), card('y', 'sha')] }, 'kingdomWars:liu-bei', { hp: { 'seat-a': 2 } });
    const s = choose(select(useSkill(start, 'seat-a', 'kingdomWars:benevolence'), 'dp', 'x', 'y'), 'seat-b');
    expectLost(s, 'seat-b:hand');
    expect(handIds(s, 'seat-b')).toEqual(['x', 'y']);
    expect(hp(s, 'seat-a')).toBe(3);
  });

  it('in a hand that is swapped (Alliance): the other cards change hands', () => {
    const start = at({ 'seat-a:hand': [dp, card('x', 'sha')], 'seat-c:hand': [card('y', 'sha'), card('z', 'sha')] }, undefined, { owner: 'seat-b' });
    const luSu = { ...start, seats: start.seats.map((x) => (x.id === 'seat-b' ? { ...x, gainedSkills: [{ slot: 'main' as const, skillId: 'alliance' }] } : x)) };
    const swapped = run(luSu, [{ kind: 'SkillStepEffect', owner: { kind: 'general', seatId: 'seat-b', slot: 'main', skillId: 'alliance' }, step: 'swap', data: { first: 'seat-a', second: 'seat-c', picked: [] } }]);
    expectLost(swapped, 'seat-c:hand');
    expect(handIds(swapped, 'seat-c')).toEqual(['x']);
    expect(handIds(swapped, 'seat-a')).toEqual(['d0', 'd1', 'y', 'z']);
  });

  it('replaced by another weapon; wearing it first is no loss', () => {
    const worn = play(at({ 'seat-a:hand': [dp, card('w', 'crossbow', 'diamond', 1)] }), 'dp');
    expect(ids(worn, 'seat-a:equip')).toEqual(['dp']);
    expect(moved(worn)[0]).not.toHaveProperty('insteadOf');
    const s = play(worn, 'w');
    expect(ids(s, 'seat-a:equip')).toEqual(['w']);
    expect(ids(s, 'drawPile').at(-1)).toBe('dp');
    expect(ids(s, 'discardPile')).toEqual([]);
    expect(cardsDrawn(s)).toEqual([2]);
  });

  it('put into another player’s equipment (Direct Instruction)', () => {
    const s = choose(select(useSkill(at({ 'seat-a:hand': [dp] }, 'zhang-zhao-and-zhang-hong'), 'seat-a', 'direct-instruction'), 'dp'), 'seat-b');
    expectLost(s, 'seat-b:equip');
    expect(ids(s, 'seat-b:equip')).toEqual([]);
    expect(cardsDrawn(s)).toEqual([2, 1]);
  });

  it('put under the Wooden Ox, which may still be passed on', () => {
    const start = at({ 'seat-a:hand': [dp], 'seat-a:equip': [card('ox', 'wooden-ox', 'diamond', 5)] }, undefined, { treasures: true });
    const action = h.legal(start, 'seat-a').find((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'equipment')!;
    const s = select(act(start, action), 'dp');
    expectLost(s, 'seat-a:treasure');
    expect(s.pendingSelection).toMatchObject({ of: 'seats' });
    const passed = select(s, 'seat-b');
    expect(ids(passed, 'seat-b:equip')).toEqual(['ox']);
    expect(ids(passed, 'seat-b:treasure')).toEqual([]);
  });

  it('one of the two cards of a Sha (Serpent Spear), or the only one: the Sha goes on', () => {
    const start = at({ 'seat-a:hand': [dp, card('x', 'peach', 'heart')] });
    for (const physical of [[dp, card('x', 'peach', 'heart')], [dp]]) {
      const s = run(start, [{ kind: 'UseCardEffect', seatId: 'seat-a', card: { as: 'sha', suit: 'spade', colour: 'black', physical }, targets: [{ kind: 'seat', seatId: 'seat-b' }] }]);
      expectLost(s, 'discardPile');
      expect(ids(s, 'discardPile')).toEqual(physical.slice(1).map((c) => c.instanceId));
      expect(hp(pass(s), 'seat-b')).toBe(3);
    }
  });

  it('used from his equipment as Break (Surprise): the pick still comes', () => {
    const s = select(convert(at({ 'seat-a:equip': [dp], 'seat-b:hand': [card('b1', 'peach', 'heart')] }, 'gan-ning'), 'seat-a', 'surprise', 'seat-b'), 'dp');
    expectLost(s, 'discardPile');
    const done = choose(s, s.pendingChoice!.options[0].id);
    expect(handIds(done, 'seat-b')).toEqual([]);
  });

  it('played as a Shan (Overturned Country): it dodges', () => {
    const start = at({ 'seat-b:hand': [card('s', 'sha')], 'seat-a:hand': [dp] }, 'zhen-ji', { owner: 'seat-b' });
    const s = select(convert(play(start, 's', 'seat-a'), 'seat-a', 'overturned-country'), 'dp');
    expectLost(s, 'discardPile');
    expect(hp(s, 'seat-a')).toBe(4);
  });

  it('used as a delayed Tool (Blockade): it goes to the bottom, and nothing is judged', () => {
    const s = select(convert(at({ 'seat-a:hand': [dp] }, 'xu-huang'), 'seat-a', 'blockade', 'seat-b'), 'dp');
    expectLost(s, 'seat-b:judgment');
    expect(ids(s, 'seat-b:judgment')).toEqual([]);
    expect(s.zones.some((z) => z.countsAs)).toBe(false);
    const turned = act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(turned.log.some((e) => e.kind === 'JudgmentEvent')).toBe(false);
  });

  it('shown in a competition: it is read, and the winner wins', () => {
    const start = at({ 'seat-a:hand': [dp], 'seat-b:hand': [card('b1', 'shan', 'diamond', 1)] }, 'taishi-ci');
    const s = select(select(select(useSkill(start, 'seat-a', 'heavens-justice'), 'seat-b'), 'dp'), 'b1');
    expectLost(s, 'discardPile');
    expect(ids(s, 'discardPile')).toEqual(['b1']);
    expect(abilityLog(s)).toContainEqual(expect.objectContaining({ outcome: 'compete-won' }));
  });

  it('played to replace a judgment (Devil): the judgment reads it', () => {
    // seat-b judges a Capture; the ♥ that spares it is replaced by the ♠ weapon, and seat-b skips its Play Phase.
    const start = at({ 'seat-a:hand': [dp], 'seat-b:judgment': [card('cap', 'capture')], drawPile: [card('j', 'peach', 'heart', 8), ...pile] }, 'sima-yi', { owner: 'seat-b', phase: 'Judgment' });
    const asked = run(start, [{ kind: 'ToolOnTargetEffect', tool: { as: 'capture', suit: 'spade', colour: 'black', physical: [card('cap', 'capture')] }, userSeatId: 'seat-b', target: { kind: 'seat', seatId: 'seat-b' }, counterCardIds: ['wuxie'] }]);
    const s = select(use(asked), 'dp');
    expectLost(s, 'processing');
    expect(s.log).toContainEqual(expect.objectContaining({ kind: 'JudgmentChangedEvent', card: dp }));
    expect(ids(s, 'discardPile')).toContain('j');
    // With the 2 cards drawn he may change it again.
    expect(h.decline(s).log).toContainEqual(expect.objectContaining({ kind: 'PhaseSkippedEvent', seatId: 'seat-b', phase: 'Play' }));
  });

  it('taken and shown for Sow Revolt: a wrong suit still hurts', () => {
    const picked = choose(select(useSkill(at({ 'seat-a:hand': [dp] }, 'zhou-yu'), 'seat-a', 'sow-revolt'), 'seat-b'), 'heart');
    expectLost(picked, 'seat-b:hand');
    expect(picked.log).toContainEqual(expect.objectContaining({ kind: 'CardShownEvent', card: dp }));
    expect(hp(picked, 'seat-b')).toBe(3);
    const right = choose(select(useSkill(at({ 'seat-a:hand': [dp] }, 'zhou-yu'), 'seat-a', 'sow-revolt'), 'seat-b'), 'spade');
    expect(hp(right, 'seat-b')).toBe(4);
  });

  it('the skills that listen for the discard pile get nothing (Comity), those for the loss still act (Linked Camps)', () => {
    const comity = run(at({ 'seat-a:hand': [dp] }, 'kingdomWars:kong-rong'), [{ kind: 'DiscardZoneEffect', zoneId: 'seat-a:hand' }]);
    expect(comity.pendingChoice).toBeUndefined();
    expectLost(comity, 'discardPile');
    const camps = run(at({ 'seat-a:hand': [dp] }, 'lu-xun'), [{ kind: 'DiscardZoneEffect', zoneId: 'seat-a:hand' }]);
    expect(cardsDrawn(camps).sort()).toEqual([1, 2]);
  });

  describe('with other cards that Comity may give away', () => {
    const [x, y] = [card('x', 'sha'), card('y', 'sha')];
    const kong = (...hand: CardInstance[]) => at({ 'seat-a:hand': hand }, 'kingdomWars:kong-rong');
    const each = (s: GameState, ...cards: CardInstance[]) => run(s, cards.map((c) => ({ kind: 'MoveCardEffect' as const, cardInstanceId: c.instanceId, toZoneId: 'discardPile' })));
    const given = (s: GameState) => {
      expect(s.pendingChoice?.reason).toMatchObject({ abilityId: 'kingdomWars:comity' });
      return choose(use(s), 'seat-b');
    };

    it.each([['before it', [x, dp]], ['after it', [dp, x]], ['on both sides of it', [x, dp, y]]])('offers those discarded %s by one effect', (_where, hand) => {
      const s = given(run(kong(...hand), [{ kind: 'DiscardZoneEffect', zoneId: 'seat-a:hand' }]));
      expect(handIds(s, 'seat-b')).toEqual(hand.filter((c) => c !== dp).map((c) => c.instanceId));
      expectLost(s, 'discardPile');
    });

    it.each([['before it', [x, dp]], ['after it', [dp, x]]])('offers the one discarded %s by its own move', (_where, hand) => {
      const s = given(each(kong(...hand), ...hand));
      expect(handIds(s, 'seat-b')).toEqual(['x']);
      expectLost(s, 'discardPile');
    });

    it('offers those before it and those after it apart when each has its own move', () => {
      const first = given(each(kong(x, dp, y), x, dp, y));
      expect(handIds(first, 'seat-b')).toEqual(['x']);
      const s = given(first);
      expect(handIds(s, 'seat-b')).toEqual(['x', 'y']);
      expectLost(s, 'discardPile');
    });

    it('offers the one discarded before it in the Discard Phase, with more still owed', () => {
      const start = at({ 'seat-a:hand': [x, dp, y, card('z', 'sha')] }, 'kingdomWars:kong-rong', { hp: { 'seat-a': 1 } });
      const discard = (s: GameState, id: string) => act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: id });
      const s = given(discard(discard(act(start, { kind: 'EndPhaseAction', seatId: 'seat-a' }), 'x'), 'dp'));
      expect(handIds(s, 'seat-b')).toEqual(['x']);
      expect(s.phase).toBe('Discard');
      expect(handIds(given(discard(s, 'y')), 'seat-b')).toEqual(expect.arrayContaining(['x', 'y']));
    });
  });

  it('paid for Blaze: its notice names it as the discard', () => {
    const start = at({ 'seat-a:hand': [card('t', 'blaze', 'heart', 2), dp], 'seat-b:hand': [card('b1', 'sha', 'spade', 7)] });
    const s = select(select(play(start, 't', 'seat-b'), 'b1'), 'dp');
    expectLost(s, 'discardPile');
    expect(hp(s, 'seat-b')).toBe(3);
    const [{ span }] = resolutionSpans(s.log, 0, true, (id) => id === 'blaze').spans;
    const notice = blazeNotice.describe(span, s)!;
    expect(notice.steps.map((step) => step.key)).toEqual(['notice.blaze.shown', 'notice.blaze.discarded']);
    expect(notice.cards.map((c) => c.card)).toEqual([expect.objectContaining({ instanceId: 'b1' }), dp]);
  });

  it('taken for Dazzle: nothing is left to give, not even a card taken from that player before', () => {
    const start = table(
      { drawPile: pile, 'seat-a:hand': [card('t', 'steal', 'spade', 3), card('r1', 'peach', 'heart')], 'seat-b:hand': [], 'seat-b:equip': [dp, card('m', 'red-hare', 'heart', 5)] },
      { generals: { 'seat-a': ['fa-zheng', 'filler-xu-huang'], 'seat-b': ['filler-xu-huang', 'zz-keeper'] } },
    );
    const stolen = choose(play(start, 't', 'seat-b'), 'm');
    const s = choose(choose(select(useSkill(stolen, 'seat-a', 'dazzle'), 'r1'), 'seat-b'), 'dp');
    expect(ids(s, 'drawPile').at(-1)).toBe('dp');
    expect(moved(s)).toEqual([expect.objectContaining({ insteadOf: 'seat-a:hand' })]);
    expect(s.pendingChoice).toBeUndefined();
    expect(handIds(s, 'seat-a')).toEqual(['m']);
  });

  it('a dead keeper keeps nothing: his weapon is discarded with the rest', () => {
    let s = run(at({ 'seat-a:hand': [card('x', 'sha')], 'seat-a:equip': [dp] }, undefined, { hp: { 'seat-a': 1 }, owner: 'seat-b' }), [
      { kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } },
    ]);
    while (s.pendingResponse) s = pass(s);
    expect(s.seats[0].eliminated).toBe(true);
    expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['x', 'dp']));
    expect(moved(s)[0]).not.toHaveProperty('insteadOf');
  });

  it('with an empty draw pile he draws it back, and the Sha it was used for goes on', () => {
    const s = run(at({ drawPile: [], 'seat-a:hand': [dp] }), [{ kind: 'UseCardEffect', seatId: 'seat-a', card: { as: 'sha', suit: 'spade', colour: 'black', physical: [dp] }, targets: [{ kind: 'seat', seatId: 'seat-b' }] }]);
    expect(handIds(s, 'seat-a')).toEqual(['dp']);
    const done = pass(s);
    expect(hp(done, 'seat-b')).toBe(3);
    expect(handIds(done, 'seat-a')).toEqual(['dp']);
  });
});
