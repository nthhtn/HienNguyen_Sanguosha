import type { Effect, GameState, GeneralOwner, TurnAdvancedEvent } from 'engine';
import { awaitsAcknowledgement, createGame, defaultActionsFor, discardOwed, getActiveSeatId, getLegalActions, handLimit, redactStateForSeat, resolve, skillsInPlay } from 'engine';
import { generalDisplayData } from '../generalDisplay';
import { guozhanMode } from '../modes/guozhan';
import { FORMATION_CALL_OPTIONS, isFormationCallChoice } from '../shared/formation';
import { discardedInTurnBefore, seatDistance } from '../shared/queries';
import { areSynergisticPartners } from '../synergisticPartners';
import { abilityLog, askedAbout, card, handIds, harness, hp, ids, kwMode, registry, table, TableOptions } from './skills.testing';

const h = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const pile = Array.from({ length: 12 }, (_, i) => card(`d${i}`, 'shan', 'spade'));
const hit = (amount: number) => [
  { kind: 'DamageEffect' as const, damage: { source: null, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount, nature: 'normal' as const, cause: {} } },
];
const xunYu = (general: string, own: Record<string, ReturnType<typeof card>[]> = {}, maxHp: Record<string, number> = {}) =>
  table({ drawPile: pile, ...own }, { generals: at('seat-a', general), maxHp });

describe('Kingdom Wars Xun Yu, Eternal Loyalty', () => {
  it('draws up to a max HP of 4 (3 cards from 1)', () => {
    let s = h.run(xunYu('kingdomWars:xun-yu', { 'seat-b:hand': [card('x', 'shan')] }), hit(1));
    s = h.choose(h.use(s), 'seat-b');
    expect(handIds(s, 'seat-b')).toHaveLength(4);
  });

  it('never draws above 5 cards with a max HP of 6', () => {
    let s = h.run(xunYu('kingdomWars:xun-yu', {}, { 'seat-b': 6 }), hit(1));
    s = h.choose(h.use(s), 'seat-b');
    expect(handIds(s, 'seat-b')).toHaveLength(5);
  });

  it('draws nothing when the hand is already at 5 with a max HP of 6', () => {
    const five = ['k1', 'k2', 'k3', 'k4', 'k5'].map((id) => card(id, 'shan', 'heart'));
    let s = h.run(xunYu('kingdomWars:xun-yu', { 'seat-b:hand': five }, { 'seat-b': 6 }), hit(1));
    s = h.choose(h.use(s), 'seat-b');
    expect(handIds(s, 'seat-b')).toHaveLength(5);
    expect(s.log.some((e) => e.kind === 'CardsDrawnEvent')).toBe(false);
  });

  it('asks once per point of damage', () => {
    let s = h.run(xunYu('kingdomWars:xun-yu', {}, { 'seat-b': 6, 'seat-c': 6 }), hit(2));
    s = h.choose(h.use(s), 'seat-b');
    expect(handIds(s, 'seat-b')).toHaveLength(5);
    s = h.choose(h.use(s), 'seat-c');
    expect(handIds(s, 'seat-c')).toHaveLength(5);
    expect(s.pendingChoice).toBeUndefined();
  });

  it('leaves Identity Xun Yu drawing to a max HP of 6', () => {
    let s = h.run(xunYu('xun-yu', {}, { 'seat-b': 6 }), hit(1));
    s = h.choose(h.use(s), 'seat-b');
    expect(handIds(s, 'seat-b')).toHaveLength(6);
  });
});

describe('Kingdom Wars Guo Jia, Bequeathed Strategy', () => {
  const id = 'kingdomWars:bequeathed-strategy';
  const top = Array.from({ length: 8 }, (_, i) => card(`p${i}`, 'shan', 'heart', i + 1));
  const guoJia = (general: string, drawPile = top) => table({ drawPile }, { generals: at('seat-a', general) });
  const dmg = (amount: number) => [
    { kind: 'DamageEffect' as const, damage: { source: null, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount, nature: 'normal' as const, cause: {} } },
  ];
  const pileIds = (s: GameState) => ids(s, 'drawPile');

  it('asks per point; Use shows only him the top 2 cards (no draw), then he gives one to B and the other to himself', () => {
    let s = h.run(guoJia('kingdomWars:guo-jia'), dmg(1));
    expect(askedAbout(s)).toBe(id);
    s = h.use(s);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(pileIds(s).slice(0, 2)).toEqual(['p0', 'p1']);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', secret: true });
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['p0', 'p1']);
    expect(s.pendingChoice!.options.map((o) => o.shows)).toEqual([{ kind: 'card', card: top[0] }, { kind: 'card', card: top[1] }]);
    s = h.choose(s, 'p1');
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', secret: true });
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['seat-a', 'seat-b', 'seat-c', 'seat-d']);
    s = h.choose(s, 'seat-b');
    expect(handIds(s, 'seat-b')).toEqual(['p1']);
    // The remaining card goes to a seat of his choice, himself included.
    expect(s.pendingChoice!.options.map((o) => o.id)).toContain('seat-a');
    s = h.choose(s, 'seat-a');
    expect(handIds(s, 'seat-a')).toEqual(['p0']);
    expect(pileIds(s)[0]).toBe('p2');
    expect(s.pendingChoice).toBeUndefined();
  });

  it('may give both cards to the same player', () => {
    let s = h.choose(h.use(h.run(guoJia('kingdomWars:guo-jia'), dmg(1))), 'p0');
    s = h.choose(h.choose(s, 'seat-c'), 'seat-c');
    expect(handIds(s, 'seat-c')).toEqual(['p0', 'p1']);
  });

  it('asks again per point of damage, with fresh top cards', () => {
    let s = h.run(guoJia('kingdomWars:guo-jia'), dmg(2));
    s = h.choose(h.choose(h.choose(h.use(s), 'p0'), 'seat-b'), 'seat-b');
    expect(askedAbout(s)).toBe(id);
    s = h.use(s);
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['p2', 'p3']);
  });

  it('declining leaves the draw pile intact and nobody draws', () => {
    const s = h.decline(h.run(guoJia('kingdomWars:guo-jia'), dmg(1)));
    expect(pileIds(s)).toEqual(top.map((c) => c.instanceId));
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(s.pendingChoice).toBeUndefined();
  });

  it('does not offer a dead recipient', () => {
    const dead = guoJia('kingdomWars:guo-jia');
    const s0 = { ...dead, seats: dead.seats.map((x) => (x.id === 'seat-c' ? { ...x, eliminated: true } : x)) };
    const s = h.choose(h.use(h.run(s0, dmg(1))), 'p0');
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['seat-a', 'seat-b', 'seat-d']);
  });

  it('with 1 card in the pile he gives that one; with none nothing happens', () => {
    let s = h.use(h.run(guoJia('kingdomWars:guo-jia', [top[0]]), dmg(1)));
    expect(s.pendingChoice!.options.map((o) => o.id)).toContain('seat-b'); // straight to who gets it
    s = h.choose(s, 'seat-b');
    expect(handIds(s, 'seat-b')).toEqual(['p0']);
    expect(s.pendingChoice).toBeUndefined();
    s = h.use(h.run(guoJia('kingdomWars:guo-jia', []), dmg(1)));
    expect(s.pendingChoice).toBeUndefined();
  });

  it('the log says only that he used it', () => {
    const s = h.choose(h.choose(h.choose(h.use(h.run(guoJia('kingdomWars:guo-jia'), dmg(1))), 'p0'), 'seat-b'), 'seat-c');
    expect(abilityLog(s)).toHaveLength(1);
    const picks = s.log.filter((e) => e.kind === 'ChoiceMadeEvent' && e.reason.kind === 'ability' && e.reason.abilityId === id && e.shows.kind !== 'use');
    expect(picks).toHaveLength(3);
    expect(picks.every((e) => e.kind === 'ChoiceMadeEvent' && e.secret)).toBe(true);
    expect(JSON.stringify(picks)).not.toContain('"definitionId":"shan"');
  });

  it('only he sees the cards: another seat\'s view shows no options and the pile stays masked', () => {
    const s = h.use(h.run(guoJia('kingdomWars:guo-jia'), dmg(1)));
    const mine = redactStateForSeat(s, 'seat-a');
    expect(mine.pendingChoice!.options.map((o) => (o.shows.kind === 'card' ? o.shows.card.definitionId : null))).toEqual(['shan', 'shan']);
    const other = redactStateForSeat(s, 'seat-b');
    expect(other.pendingChoice!.options).toEqual([]);
    expect(JSON.stringify(other)).not.toContain('"definitionId":"shan"');
  });

  // The card each seat option carries: its id and its face (definitionId), or null.
  const carried = (s: GameState) => s.pendingChoice!.options.map((o) => (o.card ? { id: o.card.instanceId, face: o.card.definitionId } : null));

  it('the first recipient prompt shows Guo Jia the card he is giving, and the other seats nothing', () => {
    const s = h.choose(h.use(h.run(guoJia('kingdomWars:guo-jia'), dmg(1))), 'p1');
    const mine = redactStateForSeat(s, 'seat-a').pendingChoice!;
    expect(mine.options.map((o) => o.id)).toEqual(['seat-a', 'seat-b', 'seat-c', 'seat-d']);
    expect(mine.options.every((o) => o.card?.instanceId === 'p1' && o.card.definitionId === 'shan' && o.card.rank === 2)).toBe(true);
    for (const other of ['seat-b', 'seat-c', 'seat-d']) {
      const seen = redactStateForSeat(s, other).pendingChoice!;
      expect(seen.options).toEqual([]);
      expect(seen.options.some((o) => o.card)).toBe(false);
      expect(redactStateForSeat(s, other).pendingChoice).not.toHaveProperty('card');
    }
  });

  it('the rest card\'s recipient prompt shows only Guo Jia the other card', () => {
    const s = h.choose(h.choose(h.use(h.run(guoJia('kingdomWars:guo-jia'), dmg(1))), 'p1'), 'seat-b');
    expect(carried(s).every((c) => c?.id === 'p0' && c.face === 'shan')).toBe(true);
    const mine = redactStateForSeat(s, 'seat-a').pendingChoice!;
    expect(mine.options.every((o) => o.card?.instanceId === 'p0' && o.card.definitionId === 'shan')).toBe(true);
    const seen = redactStateForSeat(s, 'seat-b').pendingChoice!;
    expect(seen.options).toEqual([]);
    expect(JSON.stringify(seen)).not.toContain('p0');
  });

  it('with 1 card in the pile its recipient prompt shows him that card', () => {
    const s = h.use(h.run(guoJia('kingdomWars:guo-jia', [top[0]]), dmg(1)));
    expect(redactStateForSeat(s, 'seat-a').pendingChoice!.options.every((o) => o.card?.instanceId === 'p0' && o.card.definitionId === 'shan')).toBe(true);
  });

  it('Identity Guo Jia still draws 2 in the same scenario', () => {
    const s = h.use(h.run(guoJia('guo-jia'), dmg(1)));
    expect(handIds(s, 'seat-a')).toEqual(['p0', 'p1']);
    expect(askedAbout(s)).toBe('bestowed-rouse');
  });
});

describe('Kingdom Wars Zhen Ji, Goddess Luo', () => {
  const id = 'kingdomWars:goddess-luo';
  const stub = harness();
  const kw = harness(kwMode);
  type H = ReturnType<typeof harness>;
  // seat-d's turn ends; seat-a's starts, with `general` beside `partner`.
  const startOfTurn = (general: string, drawPile: ReturnType<typeof card>[], o: { partner?: string; hand?: ReturnType<typeof card>[]; hp?: number; with?: H; notice?: boolean } = {}) =>
    (o.with ?? stub).settle({
      ...table({ drawPile, 'seat-a:hand': o.hand ?? [] }, { generals: { 'seat-a': [general, o.partner ?? 'filler-xun-yu'] }, owner: 'seat-d', phase: 'End', hp: { 'seat-a': o.hp ?? 4 } }),
      // The judgment popup's rule: the judgments of a chain share one view.
      ...(o.notice ? { rules: { judgmentNotice: true } } : {}),
    });
  const b1 = card('b1', 'sha', 'spade', 3);
  const b2 = card('b2', 'shan', 'club', 4);
  const r1 = card('r1', 'peach', 'heart', 5);
  const rest = [card('x1', 'shan', 'diamond', 6), card('x2', 'shan', 'diamond', 7), card('x3', 'shan', 'diamond', 8)];
  // The pending ask rebuilt as an effect, so a death can be queued before it (she dies between judgments).
  const pendingAsk = (s: GameState) => {
    const choice = s.pendingChoice!;
    const reason = choice.reason as Extract<typeof choice.reason, { kind: 'ability' }>;
    const effects = (optionId: string) => choice.options.find((o) => o.id === optionId)!.effects;
    return { kind: 'AskUseEffect' as const, owner: reason.owner as GeneralOwner, abilityId: reason.abilityId, effects: effects('use'), otherwise: effects('decline') };
  };

  it('two black cards then a red: the blacks wait off her hand, then she acquires both; the red is discarded', () => {
    let s = startOfTurn('kingdomWars:zhen-ji', [b1, b2, r1, ...rest]);
    expect(askedAbout(s)).toBe(id);
    s = stub.use(s);
    expect(askedAbout(s)).toBe(id);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(ids(s, 'seat-a:stash')).toEqual(['b1']);
    s = stub.use(s);
    expect(handIds(s, 'seat-a')).toEqual([]);
    s = stub.use(s);
    expect(handIds(s, 'seat-a')).toEqual(['b1', 'b2']);
    expect(ids(s, 'discardPile')).toEqual(['r1']);
    expect(ids(s, 'seat-a:stash')).toEqual([]);
    expect(ids(s, 'processing')).toEqual([]);
    expect(s.pendingChoice).toBeUndefined();
  });

  it('Identity Zhen Ji takes each black card at once in the same scenario', () => {
    let s = stub.use(startOfTurn('zhen-ji', [b1, b2, r1, ...rest]));
    expect(handIds(s, 'seat-a')).toEqual(['b1']);
    s = stub.use(stub.use(s));
    expect(handIds(s, 'seat-a')).toEqual(['b1', 'b2']);
    expect(ids(s, 'discardPile')).toEqual(['r1']);
  });

  it('stopping after one black card acquires that one', () => {
    const s = stub.decline(stub.use(startOfTurn('kingdomWars:zhen-ji', [b1, b2, r1, ...rest])));
    expect(handIds(s, 'seat-a')).toEqual(['b1']);
    expect(ids(s, 'seat-a:stash')).toEqual([]);
    expect(ids(s, 'drawPile')[0]).toBe('b2');
    expect(s.pendingChoice).toBeUndefined();
  });

  it('declining at the first ask does nothing', () => {
    const s = stub.decline(startOfTurn('kingdomWars:zhen-ji', [b1, b2, r1, ...rest]));
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(ids(s, 'drawPile')[0]).toBe('b1');
    expect(s.log.some((e) => e.kind === 'JudgmentEvent')).toBe(false);
  });

  it('with no card left to judge, the process ends and she acquires what she holds', () => {
    const s = stub.use(stub.use(startOfTurn('kingdomWars:zhen-ji', [b1])));
    expect(handIds(s, 'seat-a')).toEqual(['b1']);
    expect(s.pendingChoice).toBeUndefined();
  });

  it('a Sima Yi partner cannot replace her next judgment with a held black card (Identity can)', () => {
    const h = card('h', 'peach', 'heart', 9);
    // Use, decline Devil on b1, judge again: Devil asks on b2; Use opens the hand-card pick.
    const devilPick = (general: string) => {
      let s = startOfTurn(general, [b1, b2, r1, ...rest], { partner: 'sima-yi', hand: [h] });
      s = stub.use(s);
      expect(askedAbout(s)).toBe('devil');
      s = stub.use(stub.decline(s));
      expect(askedAbout(s)).toBe('devil');
      return stub.use(s).pendingSelection?.eligibleIds;
    };
    expect(devilPick('kingdomWars:zhen-ji')).toEqual(['h']);
    expect(devilPick('zhen-ji')).toEqual(['h', 'b1']);
  });

  it('if she dies between judgments, the held cards go to the discard pile (Guozhan elimination)', () => {
    const lethal = { kind: 'DamageEffect' as const, damage: { source: null, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount: 1, nature: 'normal' as const, cause: {} } };
    const before = kw.use(startOfTurn('kingdomWars:zhen-ji', [b1, b2, r1, ...rest], { hp: 1, with: kw }));
    expect(ids(before, 'seat-a:stash')).toEqual(['b1']);
    let s = kw.run({ ...before, pendingChoice: undefined }, [lethal, pendingAsk(before)]);
    while (s.pendingResponse) s = kw.pass(s);
    expect(s.seats.find((x) => x.id === 'seat-a')!.eliminated).toBe(true);
    expect(ids(s, 'discardPile')).toContain('b1');
    expect(handIds(s, 'seat-a')).toEqual([]);
    // Identity: the black card was already in her hand.
    expect(handIds(kw.use(startOfTurn('zhen-ji', [b1, b2, r1, ...rest], { hp: 1, with: kw })), 'seat-a')).toEqual(['b1']);
  });

  it('if she is out when the process ends, the held cards go to the discard pile, not her hand', () => {
    const before = stub.use(startOfTurn('kingdomWars:zhen-ji', [b1, b2, r1, ...rest]));
    const out = { ...before, pendingChoice: undefined, seats: before.seats.map((x) => (x.id === 'seat-a' ? { ...x, eliminated: true as const } : x)) };
    const s = stub.run(out, [pendingAsk(before)]);
    expect(ids(s, 'discardPile')).toEqual(['b1']);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(ids(s, 'seat-a:stash')).toEqual([]);
  });
});

describe('Kingdom Wars Zhen Ji, Goddess Luo: the judgment chain (judgmentNotice)', () => {
  const stub = harness();
  const kw = harness(kwMode);
  const general = 'kingdomWars:zhen-ji';
  const b1 = card('b1', 'sha', 'spade', 3);
  const b2 = card('b2', 'shan', 'club', 4);
  const r1 = card('r1', 'peach', 'heart', 5);
  const rest = [card('x1', 'shan', 'diamond', 6), card('x2', 'shan', 'diamond', 7)];
  const start = (pile: ReturnType<typeof card>[], o: { partner?: string; hand?: ReturnType<typeof card>[]; hp?: number; with?: ReturnType<typeof harness> } = {}) =>
    (o.with ?? stub).settle({
      ...table({ drawPile: pile, 'seat-a:hand': o.hand ?? [] }, { generals: { 'seat-a': [general, o.partner ?? 'filler-xun-yu'] }, owner: 'seat-d', phase: 'End', hp: { 'seat-a': o.hp ?? 4 } }),
      rules: { judgmentNotice: true },
    });
  const close = (s: GameState, h = stub) => h.act(s, { kind: 'AcknowledgeJudgmentAction', seatId: getActiveSeatId(s)!, timeout: true });

  it('black, black, red: one view throughout; the red awaits a close; closing gives her both black cards', () => {
    let s = stub.use(start([b1, b2, r1, ...rest]));
    expect(s.judgmentView).toMatchObject({ settled: true, continuing: true, aside: [b1] });
    expect(ids(s, 'seat-a:stash')).toEqual(['b1']);
    s = stub.use(s);
    expect(s.judgmentView).toMatchObject({ settled: true, continuing: true, aside: [b1, b2] });
    s = stub.use(s);
    expect(s.judgmentView).toMatchObject({ settled: true, card: r1, aside: [b1, b2] });
    expect(awaitsAcknowledgement(s.judgmentView)).toBe(true);
    expect(handIds(s, 'seat-a')).toEqual([]);
    s = close(s);
    expect(s).not.toHaveProperty('judgmentView');
    expect(handIds(s, 'seat-a')).toEqual(['b1', 'b2']);
    expect(ids(s, 'discardPile')).toEqual(['r1']);
    expect(s.pendingChoice).toBeUndefined();
  });

  it('a black card needs no close: the next thing offered is the ask', () => {
    const s = stub.use(start([b1, b2, r1, ...rest]));
    expect(stub.legal(s, 'seat-a').every((a) => a.kind === 'ChooseOptionAction')).toBe(true);
    expect(askedAbout(s)).toBe('kingdomWars:goddess-luo');
  });

  it('stopping after one black card: the view awaits a close, and closing gives her that card', () => {
    let s = stub.decline(stub.use(start([b1, b2, r1, ...rest])));
    expect(s.judgmentView).toMatchObject({ settled: true, ended: true, aside: [b1] });
    expect(awaitsAcknowledgement(s.judgmentView)).toBe(true);
    expect(handIds(s, 'seat-a')).toEqual([]);
    s = close(s);
    expect(s).not.toHaveProperty('judgmentView');
    expect(handIds(s, 'seat-a')).toEqual(['b1']);
    expect(ids(s, 'seat-a:stash')).toEqual([]);
    expect(ids(s, 'drawPile')[0]).toBe('b2');
  });

  it('a changer turns a black card red: the chain ends and the cards set aside are kept', () => {
    const h = card('h', 'peach', 'heart', 9);
    let s = stub.use(start([b1, b2, r1, ...rest], { partner: 'sima-yi', hand: [h] }));
    expect(askedAbout(s)).toBe('devil');
    s = stub.decline(s);
    expect(s.judgmentView).toMatchObject({ continuing: true, aside: [b1] });
    s = stub.use(s);
    expect(askedAbout(s)).toBe('devil');
    s = stub.select(stub.use(s), 'h');
    expect(s.judgmentView).toMatchObject({ settled: true, card: h, aside: [b1] });
    expect(awaitsAcknowledgement(s.judgmentView)).toBe(true);
    s = close(s);
    expect(handIds(s, 'seat-a')).toEqual(['b1']);
    expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['b2', 'h']));
  });

  it('if she dies between judgments, the set-aside cards are discarded and one close ends the chain', () => {
    const lethal = { kind: 'DamageEffect' as const, damage: { source: null, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount: 1, nature: 'normal' as const, cause: {} } };
    const before = kw.use(start([b1, b2, r1, ...rest], { hp: 1, with: kw }));
    const choice = before.pendingChoice!;
    const reason = choice.reason as Extract<typeof choice.reason, { kind: 'ability' }>;
    const effects = (optionId: string) => choice.options.find((o) => o.id === optionId)!.effects;
    const ask = { kind: 'AskUseEffect' as const, owner: reason.owner as GeneralOwner, abilityId: reason.abilityId, effects: effects('use'), otherwise: effects('decline') };
    let s = kw.run({ ...before, pendingChoice: undefined }, [lethal, ask]);
    while (s.pendingResponse) s = kw.pass(s);
    expect(s.seats.find((x) => x.id === 'seat-a')!.eliminated).toBe(true);
    expect(awaitsAcknowledgement(s.judgmentView)).toBe(true);
    s = close(s, kw);
    expect(s).not.toHaveProperty('judgmentView');
    expect(ids(s, 'discardPile')).toContain('b1');
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('with no card left to judge after one black card, the chain ends with one close', () => {
    let s = stub.use(stub.use(start([b1])));
    expect(s.judgmentView).toMatchObject({ settled: true, ended: true, aside: [b1] });
    s = close(s);
    expect(s).not.toHaveProperty('judgmentView');
    expect(handIds(s, 'seat-a')).toEqual(['b1']);
  });

  it('River Goddess (Identity) has no chain: its judgment awaits a close and carries no aside', () => {
    const s = stub.use(
      stub.settle({
        ...table({ drawPile: [b1, b2, r1, ...rest] }, { generals: { 'seat-a': ['zhen-ji', 'filler-xun-yu'] }, owner: 'seat-d', phase: 'End' }),
        rules: { judgmentNotice: true },
      })
    );
    expect(s.judgmentView).toMatchObject({ settled: true, card: b1 });
    expect(s.judgmentView).not.toHaveProperty('aside');
    expect(awaitsAcknowledgement(s.judgmentView)).toBe(true);
  });
});

describe('Kingdom Wars Yue Jin, Dauntless', () => {
  const id = 'kingdomWars:dauntless';
  // Yue Jin is seat-a; the turn is seat-b's, in its Play Phase: ending it reaches the End Phase.
  const endTurn = (s: GameState) => h.act(s, { kind: 'EndPhaseAction', seatId: s.turn.ownerSeatId });
  const yue = (o: { hand?: ReturnType<typeof card>[]; victimHand?: ReturnType<typeof card>[]; victimEquip?: ReturnType<typeof card>[]; owner?: string; hp?: number } = {}) =>
    table(
      { 'seat-a:hand': o.hand ?? [card('b1', 'shan', 'heart'), card('t1', 'dismantle', 'spade')], 'seat-b:hand': o.victimHand ?? [], 'seat-b:equip': o.victimEquip ?? [] },
      { generals: at('seat-a', 'kingdomWars:yue-jin'), phase: 'Play', owner: o.owner ?? 'seat-b', hp: { 'seat-b': o.hp ?? 4 } }
    );
  const pickBasic = (s: GameState) => h.select(h.use(endTurn(s)), 'b1');
  const sword = card('e1', 'crossbow', 'diamond', 1);
  const horse = card('e2', 'ice-sword', 'spade', 2);

  it('is asked in another seat’s End Phase, and only while she holds a Basic hand card', () => {
    expect(askedAbout(endTurn(yue()))).toBe(id);
    expect(askedAbout(endTurn(yue({ hand: [card('t1', 'dismantle', 'spade')] })))).toBeNull();
    expect(askedAbout(endTurn(yue({ hand: [] })))).toBeNull();
  });

  it('is not asked in her own End Phase', () => {
    expect(askedAbout(endTurn(yue({ owner: 'seat-a' })))).toBeNull();
  });

  it('declining does nothing', () => {
    const s = h.decline(endTurn(yue()));
    expect(hp(s, 'seat-b')).toBe(4);
    expect(handIds(s, 'seat-a')).toHaveLength(2);
  });

  it('only a Basic card of her hand can be discarded', () => {
    const s = h.use(endTurn(yue()));
    expect(s.pendingSelection!.eligibleIds).toEqual(['b1']);
  });

  it('a victim with no Equipment card takes 1 damage from her, without a choice', () => {
    const s = pickBasic(yue({ victimHand: [card('v1', 'shan', 'heart')] }));
    expect(ids(s, 'discardPile')).toContain('b1');
    expect(hp(s, 'seat-b')).toBe(3);
    expect(s.pendingSelection).toBeFalsy();
    expect(s.log.some((e) => e.kind === 'DamageDealtEvent' && e.damage.source?.kind === 'seat' && e.damage.source.seatId === 'seat-a')).toBe(true);
  });

  it('the victim may discard an Equipment card from hand, taking no damage', () => {
    let s = pickBasic(yue({ victimHand: [card('v1', 'shan', 'heart'), horse], victimEquip: [sword] }));
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-b', eligibleIds: ['e2', 'e1'] });
    s = h.select(s, 'e2');
    expect(ids(s, 'discardPile')).toContain('e2');
    expect(hp(s, 'seat-b')).toBe(4);
  });

  it('the victim may discard a worn Equipment card, taking no damage', () => {
    const s = h.select(pickBasic(yue({ victimEquip: [sword] })), 'e1');
    expect(ids(s, 'discardPile')).toContain('e1');
    expect(ids(s, 'seat-b:equip')).toEqual([]);
    expect(hp(s, 'seat-b')).toBe(4);
  });

  it('the victim declining takes 1 damage and keeps the card', () => {
    const s = h.cancel(pickBasic(yue({ victimEquip: [sword] })));
    expect(hp(s, 'seat-b')).toBe(3);
    expect(ids(s, 'seat-b:equip')).toEqual(['e1']);
  });

  it('a hidden Yue Jin is asked too (using the skill reveals her)', () => {
    const t = yue();
    const hidden = { ...t, seats: t.seats.map((x) => (x.id === 'seat-a' ? { ...x, generals: { main: { ...x.generals!.main, revealed: false }, deputy: { ...x.generals!.deputy!, revealed: false } } } : x)) };
    expect(askedAbout(endTurn(hidden))).toBe(id);
  });
});

describe('Kingdom Wars Deng Ai', () => {
  const DENG = 'kingdomWars:deng-ai';
  const raid = 'kingdomWars:swift-raid';
  const supply = 'kingdomWars:grain-supply';
  const main: TableOptions['generals'] = { 'seat-a': [DENG, 'filler-meng-huo'] };
  const deputy: TableOptions['generals'] = { 'seat-a': ['filler-meng-huo', DENG] };
  const farms = (n: number) => Array.from({ length: n }, (_, i) => card(`f${i + 1}`, 'shan', 'spade', i + 1));
  const hidden = (s: GameState, seatId: string): GameState => ({
    ...s,
    seats: s.seats.map((x) => (x.id === seatId ? { ...x, generals: { main: { ...x.generals!.main, revealed: false }, deputy: { ...x.generals!.deputy!, revealed: false } } } : x)),
  });
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const inPlay = (s: GameState) => skillsInPlay(s, 'seat-a', registry).map((x) => x.skill.id);
  // `partner` chosen beside Deng Ai in a real game: his max HP.
  const maxHpOf = (mainId: string, deputyId: string) => {
    const game = createGame(guozhanMode, registry, ['seat-0', 'seat-1'], 3, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
    const dealt: GameState = { ...game, generalSelection: { candidates: { ...game.generalSelection!.candidates, 'seat-0': [mainId, deputyId] } } };
    const chosen = resolve(dealt, { kind: 'ChooseGeneralsAction', seatId: 'seat-0', mainId, deputyId }, { registry, mode: guozhanMode }).state;
    return chosen.seats[0].maxCombinedHp;
  };

  it('is dealt only with the Formation pack', () => {
    const dealtIn = (addOnPackIds: string[]) =>
      Array.from({ length: 40 }, (_, seed) => createGame(guozhanMode, registry, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], seed, { deck: 'kingdomWars', addOnPackIds }))
        .some((g) => Object.values(g.generalSelection!.candidates).flat().includes(DENG));
    expect(dealtIn([])).toBe(false);
    expect(dealtIn(['strategicAdvantage'])).toBe(false);
    expect(dealtIn(['formation'])).toBe(true);
  });

  it('has Military Farm in both slots, Swift Raid as Main only, Grain Supply as Deputy only', () => {
    expect(inPlay(table({}, { generals: main }))).toEqual(['military-farm', raid]);
    expect(inPlay(table({}, { generals: deputy }))).toEqual(['military-farm', supply]);
  });

  it('costs half an HP as Main General only', () => {
    expect(maxHpOf(DENG, 'kingdomWars:yue-jin')).toBe(3); // 3 + 4
    expect(maxHpOf('kingdomWars:yue-jin', DENG)).toBe(4); // 4 + 4
    expect(maxHpOf(DENG, 'kingdomWars:zhen-ji')).toBe(3); // 3 + 3
    expect(maxHpOf('kingdomWars:zhen-ji', DENG)).toBe(3); // 3 + 4
  });

  describe('Military Farm', () => {
    const h6 = (generals: TableOptions['generals']) => table({ 'seat-a:stash': farms(2) }, { seats: 6, generals });
    const toD = (s: GameState) => seatDistance(s, 'seat-a', 'seat-d', registry);

    it('asks once per card lost outside his turn; a card that is not a heart becomes a Farm, a heart does not', () => {
      const pileOf = [card('j1', 'shan', 'spade'), card('j2', 'shan', 'heart')];
      const base = table({ drawPile: pileOf, 'seat-a:hand': [card('a1', 'sha'), card('a2', 'sha')] }, { generals: main, owner: 'seat-b' });
      let s = h.run(base, [{ kind: 'DiscardZoneEffect', zoneId: 'seat-a:hand' }]);
      expect(askedAbout(s)).toBe('military-farm');
      s = h.use(s);
      expect(ids(s, 'seat-a:stash')).toEqual(['j1']);
      expect(askedAbout(s)).toBe('military-farm');
      s = h.use(s);
      expect(ids(s, 'seat-a:stash')).toEqual(['j1']);
      expect(s.pendingChoice).toBeUndefined();
    });

    it('keeps the Farms while he is face down, and counts them again once he is face up', () => {
      const s = h6(main);
      expect(toD(s)).toBe(1);
      const down = h.run(s, [{ kind: 'HideGeneralEffect', seatId: 'seat-a', slot: 'main' }]);
      expect(ids(down, 'seat-a:stash')).toEqual(['f1', 'f2']);
      expect(toD(down)).toBe(3);
      expect(toD(h.run(down, [{ kind: 'RevealGeneralEffect', seatId: 'seat-a', slot: 'main' }]))).toBe(1);
    });
  });

  describe('Swift Raid', () => {
    const offered = (s: GameState) =>
      h.legal(s, 'seat-a').flatMap((a) => (a.kind === 'UseConversionAction' && a.via.conversionId === raid ? a.targets.map((t) => (t.kind === 'seat' ? t.seatId : '')) : []));
    const x = card('x', 'sha');
    const everyoneHolds = { 'seat-b:hand': [card('xb', 'sha')], 'seat-c:hand': [x], 'seat-d:hand': [card('xd', 'sha')] };

    it('uses a Farm as Steal in his Play Phase, with no awakening', () => {
      let s = h.convert(table({ 'seat-a:stash': farms(2), 'seat-b:hand': [x] }, { generals: main }), 'seat-a', raid, 'seat-b');
      expect(s.pendingSelection!.eligibleIds).toEqual(['f1', 'f2']);
      s = h.choose(h.select(s, 'f2'), 'hand');
      expect(handIds(s, 'seat-a')).toEqual(['x']);
      expect(ids(s, 'seat-a:stash')).toEqual(['f1']);
      expect(ids(s, 'discardPile')).toEqual(['f2']);
    });

    it('reads the distance before the Farm leaves: the last Farm reaches a player at distance 2', () => {
      const s = table({ 'seat-a:stash': farms(1), ...everyoneHolds }, { generals: main });
      expect(offered(s)).toEqual(['seat-b', 'seat-c', 'seat-d']);
      const taken = h.choose(h.select(h.convert(s, 'seat-a', raid, 'seat-c'), 'f1'), 'hand');
      expect(handIds(taken, 'seat-a')).toEqual(['x']);
    });

    it('is not offered with no Farm, nor as Deputy General', () => {
      expect(offered(table(everyoneHolds, { generals: main }))).toEqual([]);
      expect(offered(table({ 'seat-a:stash': farms(1), ...everyoneHolds }, { generals: deputy }))).toEqual([]);
    });

    it('from a face-down Deng Ai: his Farms do not bring anyone closer, and the use reveals him', () => {
      const s = hidden(table({ 'seat-a:stash': farms(1), ...everyoneHolds }, { generals: main }), 'seat-a');
      expect(offered(s)).toEqual(['seat-b', 'seat-d']);
      const used = h.select(h.convert(s, 'seat-a', raid, 'seat-b'), 'f1');
      expect(used.seats[0].generals!.main.revealed).toBe(true);
      expect(used.seats[0].generals!.deputy!.revealed).toBe(false);
    });

    it('from the Deputy slot a face-down Deng Ai cannot be revealed with it', () => {
      expect(offered(hidden(table({ 'seat-a:stash': farms(1), ...everyoneHolds }, { generals: deputy }), 'seat-a'))).toEqual([]);
    });
  });

  describe('Grain Supply', () => {
    const k = harness(kwMode);
    const damage = (seatId: string, amount = 1) => ({ kind: 'DamageEffect' as const, damage: { source: null, target: { kind: 'seat' as const, seatId }, amount, nature: 'normal' as const, cause: {} } });
    // seat-a is Deng Ai (Wei), seat-c of his Kingdom, seat-b (Shu) and seat-d (Qun) are not.
    const grain = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) =>
      table({ 'seat-a:stash': farms(2), ...cards }, { generals: deputy, kingdoms: { 'seat-c': 'Wei' }, owner: 'seat-b', ...o });

    it('after a player of his Kingdom takes damage, he may give them a Farm of his choice', () => {
      let s = h.run(grain(), [damage('seat-c')]);
      expect(askedAbout(s)).toBe(supply);
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { targetSeatId: 'seat-c' } });
      s = h.use(s);
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'pick' });
      expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['f1', 'f2']);
      s = h.choose(s, 'f2');
      expect(handIds(s, 'seat-c')).toEqual(['f2']);
      expect(ids(s, 'seat-a:stash')).toEqual(['f1']);
      expect(abilityLog(s)).toMatchObject([{ outcome: 'gave-farm', targetSeatId: 'seat-c' }]);
    });

    it('may give one to himself, and Don’t gives nothing', () => {
      const s = h.run(grain(), [damage('seat-a')]);
      expect(handIds(h.choose(h.use(s), 'f1'), 'seat-a')).toEqual(['f1']);
      expect(ids(h.decline(s), 'seat-a:stash')).toEqual(['f1', 'f2']);
    });

    it('asks once for 2 damage, and once for each damage', () => {
      const once = h.decline(h.run(grain(), [damage('seat-c', 2)]));
      expect(once.pendingChoice).toBeUndefined();
      let twice = h.decline(h.run(grain(), [damage('seat-c'), damage('seat-c')]));
      expect(askedAbout(twice)).toBe(supply);
      twice = h.decline(twice);
      expect(twice.pendingChoice).toBeUndefined();
    });

    it('is not asked for no damage, for HP loss, with no Farm, or as Main General', () => {
      expect(askedAbout(h.run(grain(), [damage('seat-c', 0)]))).toBeNull();
      expect(askedAbout(h.run(grain(), [{ kind: 'LoseHpEffect', seatId: 'seat-c', amount: 1 }]))).toBeNull();
      expect(askedAbout(h.run(grain({ 'seat-a:stash': [] }), [damage('seat-c')]))).toBeNull();
      expect(askedAbout(h.run(grain({}, { generals: main }), [damage('seat-c')]))).toBeNull();
    });

    it('is not asked for a foe, an Ambitionist, or a player with no Kingdom shown', () => {
      expect(askedAbout(h.run(grain(), [damage('seat-b')]))).toBeNull();
      expect(askedAbout(h.run(seated(grain(), 'seat-c', { allegiance: 'ambitionist' }), [damage('seat-c')]))).toBeNull();
      expect(askedAbout(h.run(hidden(grain(), 'seat-c'), [damage('seat-c')]))).toBeNull();
    });

    it('as an Ambitionist he is asked for himself only', () => {
      const s = seated(grain(), 'seat-a', { allegiance: 'ambitionist' });
      expect(askedAbout(h.run(s, [damage('seat-c')]))).toBeNull();
      expect(askedAbout(h.run(s, [damage('seat-a')]))).toBe(supply);
    });

    it('damage that brings to dying asks after the rescue, once', () => {
      let s = k.run(grain({ 'seat-c:hand': [card('p', 'peach', 'heart')] }, { hp: { 'seat-c': 1 } }), [damage('seat-c')]);
      expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-c' });
      expect(s.pendingChoice).toBeUndefined();
      s = k.respond(s, 'p');
      expect(askedAbout(s)).toBe(supply);
      s = k.choose(k.use(s), 'f1');
      expect(handIds(s, 'seat-c')).toEqual(['f1']);
      expect(askedAbout(s)).toBeNull();
    });

    it('is not asked when the damaged player dies', () => {
      const s = k.pass(k.run(grain({}, { hp: { 'seat-c': 1 } }), [damage('seat-c')]));
      expect(s.seats[2].eliminated).toBe(true);
      expect(s.log.some((e) => e.kind === 'ChoiceMadeEvent')).toBe(false);
      expect(askedAbout(s)).toBeNull();
    });

    it('a rescue after HP loss does not ask, even when damage came before it', () => {
      let s = k.decline(k.run(grain({ 'seat-c:hand': [card('p', 'peach', 'heart')] }, { hp: { 'seat-c': 2 } }), [damage('seat-c')]));
      s = k.run(s, [{ kind: 'LoseHpEffect', seatId: 'seat-c', amount: 1 }]);
      expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying' });
      expect(askedAbout(k.respond(s, 'p'))).toBeNull();
    });

    describe('between the damage and the answer', () => {
      // seat-a is a damaged Guo Jia, whose own ask comes first; seat-c is Deng Ai.
      const waiting = () =>
        h.run(
          table({ 'seat-c:stash': farms(1), drawPile: pile }, { generals: { 'seat-a': ['kingdomWars:guo-jia', 'filler-meng-huo'], 'seat-c': ['filler-meng-huo', DENG] }, kingdoms: { 'seat-c': 'Wei' }, owner: 'seat-b' }),
          [damage('seat-a')]
        );

      it('the ask waits its turn', () => {
        const s = waiting();
        expect(askedAbout(s)).toBe('kingdomWars:bequeathed-strategy');
        expect(askedAbout(h.decline(s))).toBe(supply);
      });

      it('is dropped when the player has died, or the last Farm has gone', () => {
        expect(askedAbout(h.decline(seated(waiting(), 'seat-a', { eliminated: true })))).toBeNull();
        const s = waiting();
        const bare = { ...s, zones: s.zones.map((z) => (z.id === 'seat-c:stash' ? { ...z, cards: [] } : z)) };
        expect(askedAbout(h.decline(bare))).toBeNull();
      });

      it('gives nothing when the player died, or the last Farm went, while he was asked', () => {
        const s = h.decline(waiting());
        expect(h.use(seated(s, 'seat-a', { eliminated: true })).pendingChoice).toBeUndefined();
        const bare = { ...s, zones: s.zones.map((z) => (z.id === 'seat-c:stash' ? { ...z, cards: [] } : z)) };
        expect(h.use(bare).pendingChoice).toBeUndefined();
      });
    });

    describe('while he is face down', () => {
      it('is asked, and using it reveals him, then he gives a Farm', () => {
        const s = h.use(h.run(hidden(grain(), 'seat-a'), [damage('seat-c')]));
        expect(s.seats[0].generals!.deputy!.revealed).toBe(true);
        expect(s.seats[0].generals!.main.revealed).toBe(false);
        expect(handIds(h.choose(s, 'f1'), 'seat-c')).toEqual(['f1']);
      });

      it('gives nothing when the reveal makes him an Ambitionist, except to himself', () => {
        // seat-c and seat-d already hold both places of Wei.
        const full = seated(seated(hidden(grain({}, { kingdoms: { 'seat-c': 'Wei', 'seat-d': 'Wei' } }), 'seat-a'), 'seat-c', { allegiance: 'kingdom' }), 'seat-d', { allegiance: 'kingdom' });
        const other = k.use(k.run(full, [damage('seat-c')]));
        expect(other.seats[0].allegiance).toBe('ambitionist');
        expect(other.pendingChoice).toBeUndefined();
        expect(ids(other, 'seat-a:stash')).toEqual(['f1', 'f2']);
        const self = k.use(k.run(full, [damage('seat-a')]));
        expect(self.seats[0].allegiance).toBe('ambitionist');
        expect(handIds(k.choose(self, 'f1'), 'seat-a')).toEqual(['f1']);
      });

      it('in the Main slot he is not asked', () => {
        expect(askedAbout(h.run(hidden(grain({}, { generals: main }), 'seat-a'), [damage('seat-c')]))).toBeNull();
      });
    });
  });

  describe('beside Zhen Ji, whose judged cards wait in the same pile', () => {
    // seat-d's turn ends and seat-a's starts: Goddess Luo judges a black card, then a red one.
    const afterLuo = (generals: [string, string]) => {
      const start = h.settle(
        table({ 'seat-a:stash': farms(1), 'seat-b:hand': [card('x', 'sha')], drawPile: [card('b1', 'sha', 'spade'), card('r1', 'shan', 'heart'), ...pile] }, { generals: { 'seat-a': generals }, owner: 'seat-d', phase: 'End' })
      );
      const waiting = h.use(start);
      expect(ids(waiting, 'seat-a:stash')).toEqual(['f1', 'b1']);
      // While her card waits there, neither skill can be used.
      expect(getLegalActions(waiting, 'seat-a', registry).every((a) => a.kind === 'ChooseOptionAction')).toBe(true);
      const s = h.use(waiting);
      expect(s.phase).toBe('Play');
      expect(handIds(s, 'seat-a')).toContain('b1');
      return s;
    };

    it('Swift Raid uses only Farms', () => {
      expect(h.convert(afterLuo([DENG, 'kingdomWars:zhen-ji']), 'seat-a', raid, 'seat-b').pendingSelection!.eligibleIds).toEqual(['f1']);
    });

    it('Grain Supply gives only Farms', () => {
      const s = h.use(h.run(afterLuo(['kingdomWars:zhen-ji', DENG]), hit(1)));
      expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['f1']);
    });
  });
});

describe('Kingdom Wars Cao Hong', () => {
  const HONG = 'kingdomWars:cao-hong';
  const aid = 'kingdomWars:guardian-aid';
  const wing = 'kingdomWars:crane-wing';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const k = harness(kwMode);
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const faceDown = (s: GameState, ...slots: ('main' | 'deputy')[]): GameState => {
    const generals = { ...s.seats[0].generals! };
    for (const slot of slots) generals[slot] = { ...generals[slot]!, revealed: false };
    return seated(s, 'seat-a', { generals });
  };

  it('is Synergistic Partners with Cao Ren, each naming the other', () => {
    expect(areSynergisticPartners('cao-hong', 'cao-ren')).toBe(true);
    expect(generalDisplayData(HONG, 'vi')!.name).toBe('Tào Hồng');
  });

  describe('Guardian Aid', () => {
    const bow = card('bow', 'longbow', 'heart', 5);
    const red = card('red', 'red-hare', 'heart', 5); // -1 mount
    const loaded: Cards = { 'seat-b:hand': [card('b1', 'sha')], 'seat-c:hand': [card('c1', 'sha')], 'seat-d:hand': [card('d1', 'sha')] };
    // seat-a is Cao Hong; ending his Play Phase with 4 cards or fewer reaches his End Phase.
    const at = (cards: Cards, o: TableOptions = {}) => h.act(table(cards, { generals: { 'seat-a': [HONG, 'filler-meng-huo'] }, ...o }), { kind: 'EndPhaseAction', seatId: o.owner ?? 'seat-a' });
    const eligible = (s: GameState) => s.pendingSelection?.eligibleIds;
    const place = (s: GameState, cardId: string, seatId: string) => h.select(h.select(h.use(s), cardId), seatId);

    it('is asked in his own End Phase only, and only with an Equipment to place', () => {
      expect(askedAbout(at({ 'seat-a:hand': [bow] }))).toBe(aid);
      expect(askedAbout(at({ 'seat-a:equip': [bow] }))).toBe(aid);
      expect(askedAbout(at({ 'seat-a:hand': [card('x', 'sha')], ...loaded }))).toBeNull();
      expect(askedAbout(at({ 'seat-a:hand': [bow] }, { owner: 'seat-b' }))).toBeNull();
    });

    it('works from the Deputy slot too', () => {
      expect(askedAbout(at({ 'seat-a:hand': [bow] }, { generals: { 'seat-a': ['filler-meng-huo', HONG] } }))).toBe(aid);
    });

    it('puts an Equipment from his hand into any free slot, his own included, then discards an unseen hand card', () => {
      let s = h.use(at({ ...loaded, 'seat-a:hand': [bow, card('x', 'sha')], 'seat-a:equip': [red] }));
      expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'cards', eligibleIds: ['bow', 'red'], min: 1, max: 1 });
      s = h.select(s, 'bow');
      expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'seats', eligibleIds: ['seat-a', 'seat-b', 'seat-c', 'seat-d'], min: 1, max: 1 });
      s = h.select(s, 'seat-b');
      expect(ids(s, 'seat-b:equip')).toEqual(['bow']);
      expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'seats', eligibleIds: ['seat-a', 'seat-c'], min: 1, max: 1 });
      s = h.select(s, 'seat-c');
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'discard', reason: { targetSeatId: 'seat-c' } });
      expect(s.pendingChoice!.options).toMatchObject([{ id: 'hand', shows: { kind: 'hidden-hand', count: 1 } }]);
      s = h.choose(s, 'hand');
      expect(ids(s, 'discardPile')).toEqual(['c1']);
      expect(abilityLog(s)).toMatchObject([{ outcome: 'placed', targetSeatId: 'seat-b', cardId: 'bow' }, { outcome: 'discarded', targetSeatId: 'seat-c' }]);
    });

    it('may place it on himself: he is no choice for the discard then', () => {
      const s = place(at({ ...loaded, 'seat-a:hand': [bow, card('x', 'sha')] }), 'bow', 'seat-a');
      expect(ids(s, 'seat-a:equip')).toEqual(['bow']);
      expect(eligible(s)).toEqual(['seat-b', 'seat-d']);
    });

    it('may move an Equipment he wears, to another player only', () => {
      let s = h.select(h.use(at({ 'seat-a:equip': [bow] })), 'bow');
      expect(eligible(s)).toEqual(['seat-b', 'seat-c', 'seat-d']);
      s = h.select(s, 'seat-c');
      expect(ids(s, 'seat-a:equip')).toEqual([]);
      expect(ids(s, 'seat-c:equip')).toEqual(['bow']);
    });

    it('offers no player whose slot is filled, and no card without a free slot', () => {
      const weapon = (id: string) => card(id, 'crossbow', 'club', 1);
      const some = { 'seat-a:hand': [bow], 'seat-b:equip': [weapon('w2')] };
      expect(eligible(h.select(h.use(at(some)), 'bow'))).toEqual(['seat-a', 'seat-c', 'seat-d']);
      const full = { 'seat-a:equip': [weapon('w1')], 'seat-b:equip': [weapon('w2')], 'seat-c:equip': [weapon('w3')], 'seat-d:equip': [weapon('w4')] };
      expect(eligible(h.use(at({ ...full, 'seat-a:hand': [bow, red] })))).toEqual(['red']);
      expect(askedAbout(at({ ...full, 'seat-a:hand': [bow] }))).toBeNull();
    });

    it('may be put down before anything is placed, and may stop after the Equipment', () => {
      const s = at({ ...loaded, 'seat-a:hand': [bow] });
      for (const stopped of [h.decline(s), h.cancel(h.use(s)), h.cancel(h.select(h.use(s), 'bow'))]) {
        expect(handIds(stopped, 'seat-a')).toEqual(['bow']);
        expect(askedAbout(stopped)).toBeNull();
      }
      const placed = h.cancel(place(s, 'bow', 'seat-b'));
      expect(ids(placed, 'seat-b:equip')).toEqual(['bow']);
      expect(ids(placed, 'discardPile')).toEqual([]);
      expect(askedAbout(placed)).toBeNull();
    });

    it('counts the distance from the receiver, once the Equipment is in place', () => {
      // The -1 mount brings seat-d, two seats from seat-b, to distance 1.
      expect(eligible(place(at({ ...loaded, 'seat-a:hand': [red] }), 'red', 'seat-b'))).toEqual(['seat-c', 'seat-d']);
      // His own +1 mount no longer keeps him away once seat-b rides it.
      const own = { ...loaded, 'seat-a:hand': [card('x', 'sha')], 'seat-a:equip': [card('dl', 'di-lu', 'club', 5)] };
      expect(eligible(place(at(own), 'dl', 'seat-b'))).toEqual(['seat-a', 'seat-c']);
      expect(eligible(place(at({ ...own, 'seat-a:hand': [card('x', 'sha'), bow] }), 'bow', 'seat-b'))).toEqual(['seat-c']);
    });

    it('takes a worn card, never one in the Judgment slot; with nobody to discard from it is over', () => {
      const s = place(at({ 'seat-a:hand': [bow], 'seat-c:equip': [card('ar', 'black-shield', 'club', 2)], 'seat-c:judgment': [card('li', 'lightning')], 'seat-d:hand': [card('d1', 'sha')] }), 'bow', 'seat-b');
      const pick = h.select(s, 'seat-c');
      expect(pick.pendingChoice!.options.map((o) => o.id)).toEqual(['ar']);
      expect(ids(h.choose(pick, 'ar'), 'discardPile')).toEqual(['ar']);
      expect(askedAbout(place(at({ 'seat-a:hand': [bow], 'seat-c:judgment': [card('li', 'lightning')] }), 'bow', 'seat-b'))).toBeNull();
    });

    it('from himself he picks among his own cards, which nobody else sees', () => {
      const s = h.select(place(at({ 'seat-a:hand': [bow, card('x', 'sha')], 'seat-a:equip': [red] }), 'bow', 'seat-b'), 'seat-a');
      expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'cards', eligibleIds: ['x', 'red'], min: 1, max: 1 });
      expect(redactStateForSeat(s, 'seat-b').pendingSelection!.eligibleIds).toEqual(['red']);
      expect(ids(h.select(s, 'x'), 'discardPile')).toEqual(['x']);
    });

    it('never tells the others which hand card he is placing, while he picks the receiver', () => {
      const s = h.select(h.use(at({ ...loaded, 'seat-a:hand': [bow, card('x', 'sha')], 'seat-a:equip': [red] })), 'bow');
      expect(JSON.stringify(s.pendingSelection)).toContain('"bow"');
      for (const seatId of ['seat-b', 'seat-c', 'seat-d']) expect(JSON.stringify(redactStateForSeat(s, seatId).pendingSelection)).not.toContain('"bow"');
      expect(redactStateForSeat(s, 'seat-a').pendingSelection).toEqual(s.pendingSelection);
    });

    it('moving his own Silver Lion while hurt heals him first, then the distance is read', () => {
      const hurt = seated(at({ ...loaded, 'seat-a:hand': [card('x', 'sha')], 'seat-a:equip': [card('sl', 'silver-lion', 'club', 1)] }), 'seat-a', { combinedHp: 2 });
      const s = place(hurt, 'sl', 'seat-b');
      expect(hp(s, 'seat-a')).toBe(3);
      expect(ids(s, 'seat-b:equip')).toEqual(['sl']);
      expect(eligible(s)).toEqual(['seat-a', 'seat-c']);
      expect(hp(h.cancel(s), 'seat-a')).toBe(3);
    });

    it('a Wooden Ox moved by it needs a free Treasure slot, and leaves the cards under it behind', () => {
      const ox = card('ox', 'wooden-ox', 'diamond', 5);
      const cards = { 'seat-a:equip': [ox], 'seat-a:treasure': [card('u1', 'sha')], 'seat-c:equip': [card('js', 'jade-seal', 'spade', 1)] };
      const s = h.select(h.use(at(cards, { treasures: true })), 'ox');
      expect(eligible(s)).toEqual(['seat-b', 'seat-d']);
      const moved = h.select(s, 'seat-b');
      expect(ids(moved, 'seat-b:equip')).toEqual(['ox']);
      expect(ids(moved, 'discardPile')).toEqual(['u1']);
      expect(ids(moved, 'seat-b:treasure')).toEqual([]);
    });

    it('from a face-down Cao Hong: using it reveals him alone, then goes on', () => {
      const s = h.use(h.act(faceDown(table({ 'seat-a:hand': [bow] }, { generals: { 'seat-a': [HONG, 'filler-meng-huo'] } }), 'main', 'deputy'), { kind: 'EndPhaseAction', seatId: 'seat-a' }));
      expect(s.seats[0].generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(eligible(s)).toEqual(['bow']);
    });
  });

  describe('Crane Wing', () => {
    // seat-a (Cao Hong) and seat-b show Wei side by side; every other seat shows another Kingdom.
    const row = (cards: Cards = {}, generals: [string, string] = [HONG, 'filler-meng-huo'], kingdoms: TableOptions['kingdoms'] = {}) =>
      table(cards, { seats: 6, generals: { 'seat-a': generals }, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Shu', 'seat-e': 'Qun', 'seat-f': 'Wu', ...kingdoms } });
    const far = (s: GameState, from: string, to: string) => seatDistance(s, from, to, registry);
    const plain = row({}, ['filler-xu-huang', 'filler-meng-huo']);

    it('puts the others of his formation 1 further from everyone, not himself, in either slot', () => {
      expect([far(plain, 'seat-d', 'seat-b'), far(plain, 'seat-a', 'seat-b'), far(plain, 'seat-e', 'seat-a')]).toEqual([2, 1, 2]);
      for (const s of [row(), row({}, ['filler-meng-huo', HONG])]) {
        expect([far(s, 'seat-d', 'seat-b'), far(s, 'seat-a', 'seat-b'), far(s, 'seat-e', 'seat-a')]).toEqual([3, 2, 2]);
        expect(far(s, 'seat-b', 'seat-d')).toBe(2); // one way only
      }
    });

    it('reaches the whole row, and nobody of his Kingdom beyond a gap', () => {
      const s = row({}, undefined, { 'seat-c': 'Wei', 'seat-e': 'Wei' });
      expect(far(s, 'seat-f', 'seat-c')).toBe(4);
      expect(far(s, 'seat-d', 'seat-e')).toBe(1);
    });

    it('adds to a mount', () => {
      expect(far(row({ 'seat-b:equip': [card('dl', 'di-lu', 'club', 5)] }), 'seat-d', 'seat-b')).toBe(4);
    });

    it('keeps a mate out of reach of a Sha', () => {
      const at = (s: GameState) => h.legal({ ...s, turn: { ...s.turn, ownerSeatId: 'seat-c' } }, 'seat-c').flatMap((a) => (a.kind === 'PlayCardAction' ? a.targets.map((t) => (t.kind === 'seat' ? t.seatId : '')) : []));
      const sha = { 'seat-c:hand': [card('s', 'sha')] };
      expect(at(row(sha, ['filler-xu-huang', 'filler-meng-huo']))).toEqual(['seat-b', 'seat-d']);
      expect(at(row(sha))).toEqual(['seat-d']);
    });

    it('does nothing at 3 alive, while he is lured, or while he is face down', () => {
      const dead = (s: GameState, ...seatIds: string[]) => seatIds.reduce((t, id) => seated(t, id, { eliminated: true }), s);
      expect(far(dead(row(), 'seat-e', 'seat-f'), 'seat-c', 'seat-b')).toBe(2);
      expect(far(dead(row(), 'seat-d', 'seat-e', 'seat-f'), 'seat-c', 'seat-b')).toBe(1);
      expect(far({ ...row(), turn: { ...row().turn, away: ['seat-a'] } }, 'seat-d', 'seat-b')).toBe(2);
      // His Deputy General still shows the Kingdom, so the row stands.
      expect(far(faceDown(row(), 'main'), 'seat-d', 'seat-b')).toBe(2);
    });

    describe('the formation call', () => {
      // seat-b plays for Wei and shows nobody yet.
      const calling = (shown = true) => {
        const s = table({}, { seats: 6, generals: { 'seat-a': [HONG, 'filler-meng-huo'], 'seat-b': ['filler-xu-huang', 'filler-meng-huo', false] }, kingdoms: { 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Shu', 'seat-e': 'Qun', 'seat-f': 'Wu' } });
        const allied = { ...s, seats: s.seats.map((x) => (x.id === 'seat-b' ? x : { ...x, allegiance: 'kingdom' as const })) };
        return shown ? allied : faceDown(allied, 'main');
      };
      const offered = (s: GameState) => k.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === wing);

      it('asks the player next to him, who joins and gets the +1; once per Play Phase', () => {
        let s = k.useSkill(calling(), 'seat-a', wing);
        expect(isFormationCallChoice(s.pendingChoice!)).toBe(true);
        expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', reason: { abilityId: wing } });
        expect(far(s, 'seat-d', 'seat-b')).toBe(2);
        s = k.choose(s, FORMATION_CALL_OPTIONS.main);
        expect(s.pendingChoice).toBeUndefined();
        expect(far(s, 'seat-d', 'seat-b')).toBe(3);
        expect(abilityLog(s)).toMatchObject([{ abilityId: wing, outcome: 'used' }]);
        expect(offered(s)).toBe(false);
      });

      it('is not offered while he is face down: a formation skill never reveals its General', () => {
        expect(offered(calling())).toBe(true);
        expect(offered(calling(false))).toBe(false);
      });
    });
  });
});

// Shared by the Momentum pack's Generals.
const kw = harness(kwMode);
// Both Generals of seat-a turned face down.
const seatAFaceDown = (s: GameState): GameState => ({
  ...s, seats: s.seats.map((x) => (x.id === 'seat-a' ? { ...x, generals: { main: { ...x.generals!.main, revealed: false }, deputy: { ...x.generals!.deputy!, revealed: false } } } : x)),
});
const facesSeen = (s: GameState, viewer: string) => JSON.stringify(redactStateForSeat(s, viewer));
const hurts = (from: string | null, to: string, amount = 1, nature: 'normal' | 'thunder' = 'normal') => ({
  kind: 'DamageEffect' as const,
  damage: { source: from ? { kind: 'seat' as const, seatId: from } : null, target: { kind: 'seat' as const, seatId: to }, amount, nature, cause: {}, ...(nature === 'normal' ? {} : { base: amount }) },
});
// Nobody is saved.
const passAll = (s: GameState): GameState => (s.pendingResponse?.reason?.kind === 'dying' ? passAll(kw.pass(s)) : s);

describe('Kingdom Wars Li Dian', () => {
  const LI = 'kingdomWars:li-dian';
  const respect = 'kingdomWars:quiet-respect';
  const grudges = 'kingdomWars:forget-grudges';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  // Six cards no other zone holds, by face, so that a leak shows.
  const top = [card('t1', 'peach', 'heart', 3), card('t2', 'duel', 'club', 1), card('t3', 'lightning', 'spade', 1), card('t4', 'draw-two', 'heart', 7), card('t5', 'shan', 'diamond', 2), card('t6', 'shan', 'diamond', 5)];
  const dian = (cards: Cards = {}, o: TableOptions = {}) => table({ drawPile: top, ...cards }, { generals: { 'seat-a': [LI, 'filler-meng-huo'] }, ...o });

  it('joins only games with the Momentum pack, with 3 HP, partnered with Yue Jin both ways', () => {
    expect(registry.generals.get(LI)).toMatchObject({ kingdom: 'Wei', maxHp: 3, gender: 'male', pack: 'momentum' });
    expect(registry.generals.get(LI)!.skills.map((s) => s.id)).toEqual([respect, grudges]);
    expect(areSynergisticPartners('li-dian', 'yue-jin')).toBe(true);
    expect(generalDisplayData(LI, 'vi')).toMatchObject({ name: 'Lý Điển', skills: [{ name: 'Tuân tuân' }, { name: 'Vong khích' }] });
  });

  describe('Quiet Respect', () => {
    const drawing = (cards: Cards = {}, o: TableOptions = {}, on: (s: GameState) => GameState = (s) => s) =>
      h.run(on(dian(cards, { phase: 'Draw', ...o })), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count: 2 }]);

    it('may give up the draw to take 2 of the top 4 cards and put the other 2 at the bottom, in his order', () => {
      let s = drawing();
      expect(askedAbout(s)).toBe(respect);
      s = h.use(s);
      expect(s.pendingArrangement).toMatchObject({ seatId: 'seat-a', cardInstanceIds: ['t1', 't2', 't3', 't4'], take: 2 });
      s = h.take(s, ['t4', 't1'], ['t3', 't2']);
      expect(handIds(s, 'seat-a')).toEqual(['t4', 't1']);
      expect(ids(s, 'drawPile')).toEqual(['t5', 't6', 't3', 't2']);
      expect(s.log.some((e) => e.kind === 'CardsDrawnEvent')).toBe(false);
      expect(s.log.find((e) => e.kind === 'ArrangementMadeEvent')).toMatchObject({ top: 0, bottom: 2, taken: 2 });
    });

    it('Don’t draws as usual, and other players’ draws do not ask him', () => {
      const s = h.decline(drawing());
      expect(handIds(s, 'seat-a')).toEqual(['t1', 't2']);
      expect(askedAbout(s)).toBeNull();
      expect(askedAbout(h.run(dian({}, { owner: 'seat-b', phase: 'Draw' }), [{ kind: 'DrawPhaseEffect', seatId: 'seat-b', count: 2 }]))).toBeNull();
    });

    it('comes up in the Draw Phase of a real turn, which goes on to his Play Phase', () => {
      let s = kw.act(dian({}, { owner: 'seat-d' }), { kind: 'EndPhaseAction', seatId: 'seat-d' });
      for (let i = 0; i < 6 && askedAbout(s) !== respect; i++) s = kw.act(s, kw.legal(s, getActiveSeatId(s)!).find((a) => a.kind === 'EndPhaseAction')!);
      s = kw.take(kw.use(s), ['t1', 't2'], ['t3', 't4']);
      expect([s.turn.ownerSeatId, s.phase, handIds(s, 'seat-a')]).toEqual(['seat-a', 'Play', ['t1', 't2']]);
    });

    it.each([
      [3, ['t1', 't2', 't3'], ['t3', 't1'], ['t2']],
      [2, ['t1', 't2'], ['t1', 't2'], []],
      [1, ['t1'], ['t1'], []],
    ])('with %i cards in the pile he looks at those and takes up to 2', (count, seen, taken, bottom) => {
      const s = h.use(drawing({ drawPile: top.slice(0, count) }));
      expect(s.pendingArrangement).toMatchObject({ cardInstanceIds: seen, take: taken.length });
      const done = h.take(s, taken, bottom);
      expect(handIds(done, 'seat-a')).toEqual(taken);
      expect(ids(done, 'drawPile')).toEqual(bottom);
    });

    it('is not offered with an empty pile: he draws, from the shuffled discard pile', () => {
      const s = drawing({ drawPile: [], discardPile: [card('x1', 'sha'), card('x2', 'sha')] });
      expect(askedAbout(s)).toBeNull();
      expect(handIds(s, 'seat-a')).toHaveLength(2);
    });

    it('a skill that adds to the draw adds nothing, before or after it', () => {
      const gesture = { generals: { 'seat-a': [LI, 'kingdomWars:zhou-yu'] } } as TableOptions;
      const first = h.take(h.use(drawing({}, gesture)), ['t1', 't2'], ['t3', 't4']);
      expect(askedAbout(first)).toBeNull();
      expect(handIds(first, 'seat-a')).toHaveLength(2);
      let s = drawing({}, { generals: { 'seat-a': ['kingdomWars:zhou-yu', LI] } });
      expect(askedAbout(s)).toBe('brave-gesture');
      s = h.use(s);
      expect(askedAbout(s)).toBe(respect);
      expect(handIds(h.take(h.use(s), ['t1', 't2'], ['t3', 't4']), 'seat-a')).toHaveLength(2);
    });

    it('is not offered once Bare the Chest has cut the draw', () => {
      const s = h.use(drawing({}, { generals: { 'seat-a': ['kingdomWars:xu-chu', LI] } }));
      expect(askedAbout(s)).toBeNull();
      expect(handIds(s, 'seat-a')).toHaveLength(1);
    });

    it('a timeout takes the first 2 and leaves the rest in order', () => {
      const s = h.use(drawing());
      const [action] = defaultActionsFor(s, h.legal(s, 'seat-a'), registry);
      const done = h.act(s, action);
      expect(handIds(done, 'seat-a')).toEqual(['t1', 't2']);
      expect(ids(done, 'drawPile')).toEqual(['t5', 't6', 't3', 't4']);
    });

    it('only he sees the cards; the others learn that he took 2, never which', () => {
      const asked = drawing();
      const looking = h.use(asked);
      const taken = h.take(looking, ['t1', 't4'], ['t2', 't3']);
      for (const s of [asked, looking, taken]) {
        for (const viewer of ['seat-b', 'seat-c', 'seat-d']) for (const { definitionId } of top) expect(facesSeen(s, viewer)).not.toContain(`"${definitionId}"`);
      }
      expect(facesSeen(asked, 'seat-a')).not.toContain('"lightning"');
      expect(facesSeen(looking, 'seat-a')).toContain('"lightning"');
      expect(facesSeen(taken, 'seat-a')).toContain('"draw-two"');
      expect(facesSeen(taken, 'seat-a')).not.toContain('"lightning"');
    });

    it('from a face-down Li Dian: Use reveals him alone, then he looks; if the reveal left no card, he draws', () => {
      const s = drawing({}, {}, seatAFaceDown);
      expect(facesSeen(s, 'seat-b')).not.toContain('quiet-respect');
      const used = h.use(s);
      expect(used.seats[0].generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(used.pendingArrangement).toMatchObject({ seatId: 'seat-a', take: 2 });
      // The pile is empty by the time he may look.
      const [ask] = [s.pendingChoice!.options.find((o) => o.id === 'use')!];
      const late = h.run({ ...dian({ drawPile: [], discardPile: top }, { phase: 'Draw' }) }, ask.effects);
      expect(late.pendingArrangement).toBeUndefined();
      expect(handIds(late, 'seat-a')).toHaveLength(2);
    });
  });

  describe('Forget Grudges', () => {
    const drawn = (s: GameState) => s.log.flatMap((e) => (e.kind === 'CardsDrawnEvent' ? [`${e.seatId} ${e.cardInstanceIds.length}`] : []));

    it.each([['deals', 'seat-a', 'seat-b'], ['takes', 'seat-b', 'seat-a']])('each time he %s 1 damage, he may have both draw 1 card', (_what, from, to) => {
      const s = h.run(dian(), [hurts(from, to)]);
      expect(askedAbout(s)).toBe(grudges);
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { targetSeatId: 'seat-b' } });
      expect(drawn(h.use(s))).toEqual(['seat-a 1', 'seat-b 1']);
      expect(drawn(h.decline(s))).toEqual([]);
    });

    it('asks once per point: Don’t to the first, Use to the second', () => {
      let s = h.decline(h.run(dian(), [hurts('seat-a', 'seat-b', 2)]));
      expect(askedAbout(s)).toBe(grudges);
      s = h.use(s);
      expect(drawn(s)).toEqual(['seat-a 1', 'seat-b 1']);
      expect(askedAbout(s)).toBeNull();
    });

    it('is not asked for damage between others, from himself, without a source, of 0, or for lost HP', () => {
      const quiet = [hurts('seat-b', 'seat-c'), hurts('seat-a', 'seat-a'), hurts(null, 'seat-a', 3, 'thunder'), hurts('seat-b', 'seat-a', 0), { kind: 'LoseHpEffect' as const, seatId: 'seat-a', amount: 1 }];
      for (const effect of quiet) expect(askedAbout(h.run(dian({}, { hp: { 'seat-a': 4 } }), [effect]))).toBeNull();
    });

    it('damage passed along chains counts for its source, player by player', () => {
      const chained = (s: GameState): GameState => ({ ...s, seats: s.seats.map((x) => (['seat-b', 'seat-c'].includes(x.id) ? { ...x, chained: true } : x)) });
      let s = kw.run(chained(dian()), [hurts('seat-a', 'seat-b', 1, 'thunder')]);
      const asked: (string | undefined)[] = [];
      while (askedAbout(s) === grudges) {
        asked.push((s.pendingChoice!.reason as { targetSeatId?: string }).targetSeatId);
        s = kw.use(s);
      }
      expect(asked).toEqual(['seat-b', 'seat-c']);
      expect(drawn(s)).toEqual(['seat-a 1', 'seat-b 1', 'seat-a 1', 'seat-c 1']);
    });

    it('nothing is asked when the victim dies', () => {
      const s = passAll(kw.run(dian({}, { hp: { 'seat-b': 1 } }), [hurts('seat-a', 'seat-b', 2)]));
      expect(s.seats[1].eliminated).toBe(true);
      expect(askedAbout(s)).toBeNull();
      expect(s.log.some((e) => e.kind === 'ChoiceMadeEvent' && e.reason.kind === 'ability' && e.reason.abilityId === grudges)).toBe(false);
    });

    it('nothing is asked when he dies of it himself', () => {
      const s = passAll(kw.run(dian({}, { hp: { 'seat-a': 1 } }), [hurts('seat-b', 'seat-a', 2)]));
      expect(s.seats[0].eliminated).toBe(true);
      expect(askedAbout(s)).toBeNull();
    });

    it('is asked after the rescue when the victim is saved, once per point', () => {
      let s = kw.run(dian({ 'seat-b:hand': [card('p1', 'peach', 'heart'), card('p2', 'peach', 'heart')] }, { hp: { 'seat-b': 1 } }), [hurts('seat-a', 'seat-b', 2)]);
      expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-b' });
      while (s.pendingResponse) s = s.pendingResponse.respondingSeatId === 'seat-b' ? kw.respond(s, handIds(s, 'seat-b')[0]) : kw.pass(s);
      expect(askedAbout(s)).toBe(grudges);
      s = kw.use(s);
      expect(askedAbout(s)).toBe(grudges);
      expect(drawn(kw.use(s))).toEqual(['seat-a 1', 'seat-b 1', 'seat-a 1', 'seat-b 1']);
    });

    it('checks again once used: nobody draws if the other player has died since', () => {
      const s = h.run(dian(), [hurts('seat-a', 'seat-b')]);
      const dead: GameState = { ...s, seats: s.seats.map((x) => (x.id === 'seat-b' ? { ...x, eliminated: true } : x)) };
      expect(drawn(h.use(dead))).toEqual([]);
    });

    it('works from the Deputy slot, and a face-down Li Dian is revealed by Use only, unnamed until then', () => {
      expect(askedAbout(h.run(dian({}, { generals: { 'seat-a': ['filler-meng-huo', LI] } }), [hurts('seat-b', 'seat-a')]))).toBe(grudges);
      const s = h.run(seatAFaceDown(dian()), [hurts('seat-b', 'seat-a', 2)]);
      expect(askedAbout(s)).toBe(grudges);
      for (const viewer of ['seat-b', 'seat-c', 'seat-d']) expect(facesSeen(s, viewer)).not.toMatch(/forget-grudges|li-dian/);
      expect(h.decline(s).seats[0].generals!.main.revealed).toBe(false);
      const used = h.use(s);
      expect(used.seats[0].generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(drawn(used)).toEqual(['seat-a 1', 'seat-b 1']);
      // The second point is asked once he is face up, and both draw again.
      expect(askedAbout(used)).toBe(grudges);
      expect(drawn(h.use(used))).toEqual(['seat-a 1', 'seat-b 1', 'seat-a 1', 'seat-b 1']);
    });

    it('a face-down Li Dian whose victim dies is neither asked nor revealed', () => {
      const s = passAll(kw.run(seatAFaceDown(dian({}, { hp: { 'seat-b': 1 } })), [hurts('seat-a', 'seat-b', 2)]));
      expect(s.seats[1].eliminated).toBe(true);
      expect(askedAbout(s)).toBeNull();
      expect(s.log.some((e) => e.kind === 'ChoiceMadeEvent' && e.reason.kind === 'ability' && e.reason.abilityId === grudges)).toBe(false);
      expect(s.seats[0].generals).toMatchObject({ main: { revealed: false }, deputy: { revealed: false } });
    });
  });
});

describe('Kingdom Wars Zang Ba', () => {
  const ZANG = 'kingdomWars:zang-ba';
  const river = 'kingdomWars:bar-the-river';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const pile = Array.from({ length: 20 }, (_, i) => card(`p${i}`, 'shan', 'diamond', 2));
  const hand = (n: number, of = 'b') => Array.from({ length: n }, (_, i) => card(`${of}${i}`, 'shan', 'diamond', 3));
  // Seat-b's turn, Zang Ba in seat-a.
  const ba = (cards: Cards = {}, o: TableOptions = {}) => table({ drawPile: pile, ...cards }, { owner: 'seat-b', generals: { 'seat-a': [ZANG, 'filler-meng-huo'] }, ...o });
  const limit = (s: GameState, seatId = 'seat-b') => handLimit(s, seatId, registry);
  const strike = (s: GameState, amount = 1, from: string | null = 'seat-b') => kw.run(s, [hurts(from, 'seat-a', amount)]);
  const useAll = (s: GameState): GameState => (askedAbout(s) === river ? useAll(kw.use(s)) : s);
  // Goes on, discarding the first cards when some are owed, until the turn after this one has begun.
  const endTurn = (s: GameState): GameState => {
    const { turnNumber } = s.turn;
    let now = s;
    for (let i = 0; i < 30 && now.turn.turnNumber === turnNumber; i++) {
      const legal = kw.legal(now, now.turn.ownerSeatId);
      now = kw.act(now, (now.phase === 'Discard' ? legal.find((a) => a.kind === 'DiscardCardAction') : undefined) ?? legal.find((a) => a.kind === 'EndPhaseAction')!);
    }
    expect(now.turn.turnNumber).toBe(turnNumber + 1);
    return now;
  };
  // What he drew by the skill, one entry per draw.
  const drew = (s: GameState) => abilityLog(s).filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === river && e.outcome === 'drew').length;
  const lowered = (s: GameState) => abilityLog(s).filter((e) => e.kind === 'AbilityUsedEvent' && e.outcome === 'hand-limit-lowered').map((e) => (e as { targetSeatId?: string }).targetSeatId);

  it('joins only games with the Momentum pack, with 4 HP, partnered with Zhang Liao both ways', () => {
    expect(registry.generals.get(ZANG)).toMatchObject({ kingdom: 'Wei', maxHp: 4, gender: 'male', pack: 'momentum' });
    expect(registry.generals.get(ZANG)!.skills.map((s) => s.id)).toEqual([river]);
    expect(areSynergisticPartners('zang-ba', 'zhang-liao')).toBe(true);
    expect(generalDisplayData(ZANG, 'vi')).toMatchObject({ name: 'Tang Bá', skills: [{ name: 'Hoành giang' }] });
  });

  describe('lowering the hand limit', () => {
    it('after he takes 1 damage he may lower the hand limit of the player whose turn it is by 1', () => {
      const s = strike(ba());
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use', reason: { abilityId: river, targetSeatId: 'seat-b' } });
      expect([limit(kw.use(s)), limit(kw.decline(s))]).toEqual([3, 4]);
      expect(lowered(kw.use(s))).toEqual(['seat-b']);
      expect(['seat-a', 'seat-c', 'seat-d'].map((id) => limit(kw.use(s), id))).toEqual([3, 4, 4]);
    });

    it('names the player whose turn it is, whoever dealt the damage, or nobody', () => {
      for (const from of ['seat-c', null]) expect(strike(ba(), 1, from).pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { targetSeatId: 'seat-b' } });
    });

    it('asks once per point: Use, Don’t, Use lowers it by 2', () => {
      let s = kw.decline(kw.use(strike(ba(), 3)));
      expect(askedAbout(s)).toBe(river);
      s = kw.use(s);
      expect(askedAbout(s)).toBeNull();
      expect(limit(s)).toBe(2);
    });

    it('never goes below 0, with 5 damage', () => {
      const s = useAll(strike(ba({ 'seat-b:hand': hand(2) }, { hp: { 'seat-a': 6 }, maxHp: { 'seat-a': 6 } }), 5));
      expect(lowered(s)).toHaveLength(5);
      expect(limit(s)).toBe(0);
      const discarding = kw.act(s, { kind: 'EndPhaseAction', seatId: 'seat-b' });
      expect(discarding).toMatchObject({ phase: 'Discard', turn: { discardsLeft: 2 } });
    });

    it('is not asked for damage to others, damage of 0 or lost HP', () => {
      for (const effect of [hurts('seat-a', 'seat-c'), hurts('seat-b', 'seat-a', 0), { kind: 'LoseHpEffect' as const, seatId: 'seat-a', amount: 1 }]) expect(askedAbout(kw.run(ba(), [effect]))).toBeNull();
    });

    it('his own turn counts, with Lightning', () => {
      const lightning = card('l1', 'lightning', 'spade', 1);
      let s = ba({ drawPile: [card('j1', 'sha', 'spade', 5), ...pile], 'seat-a:judgment': [lightning] }, { owner: 'seat-d', hp: { 'seat-a': 4 } });
      s = kw.act(s, { kind: 'EndPhaseAction', seatId: 'seat-d' });
      for (let i = 0; i < 10 && askedAbout(s) !== river; i++) s = kw.pass(s);
      expect(hp(s, 'seat-a')).toBe(1);
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { targetSeatId: 'seat-a' } });
      s = useAll(s);
      expect([s.turn.ownerSeatId, s.phase, limit(s, 'seat-a')]).toEqual(['seat-a', 'Play', 0]);
      expect(drew(endTurn(s))).toBe(0);
    });

    it('is not asked when he dies of it, and is asked after a rescue, once per point', () => {
      const dead = passAll(strike(ba({}, { hp: { 'seat-a': 1 } }), 2));
      expect(dead.seats[0].eliminated).toBe(true);
      expect(askedAbout(dead)).toBeNull();
      let s = strike(ba({ 'seat-a:hand': [card('h1', 'peach', 'heart'), card('h2', 'peach', 'heart')] }, { hp: { 'seat-a': 1 } }), 2);
      while (s.pendingResponse) s = s.pendingResponse.respondingSeatId === 'seat-a' ? kw.respond(s, handIds(s, 'seat-a')[0]) : kw.pass(s);
      expect(askedAbout(s)).toBe(river);
      expect(limit(useAll(s))).toBe(2);
    });

    it('is not asked once the player whose turn it is is out, and does nothing if they died since', () => {
      const gone = (s: GameState): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === 'seat-b' ? { ...x, eliminated: true } : x)) });
      expect(askedAbout(h.run(gone(ba()), [hurts('seat-c', 'seat-a')]))).toBeNull();
      expect(lowered(h.use(gone(h.run(ba(), [hurts('seat-c', 'seat-a')]))))).toEqual([]);
    });

    it('works from the Deputy slot; a face-down Zang Ba is revealed by Use only, unnamed until then', () => {
      expect(askedAbout(strike(ba({}, { generals: { 'seat-a': ['filler-meng-huo', ZANG] } })))).toBe(river);
      const s = strike(seatAFaceDown(ba()), 2);
      expect(askedAbout(s)).toBe(river);
      expect(s.pendingChoice!.options[0].shows).toEqual({ kind: 'use', reveals: 'main' });
      for (const x of [s, kw.decline(s)]) for (const viewer of ['seat-b', 'seat-c', 'seat-d']) expect(facesSeen(x, viewer)).not.toMatch(/bar-the-river|zang-ba/);
      const once = kw.use(s);
      expect(once.seats[0].generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(askedAbout(once)).toBe(river);
      // The lowered limit is open to all.
      const done = kw.use(once);
      for (const viewer of ['seat-a', 'seat-b', 'seat-c']) expect(limit(redactStateForSeat(done, viewer))).toBe(2);
    });
  });

  describe('drawing as the turn ends', () => {
    it('if the player discarded nothing he draws 1 without being asked, and the limit is back', () => {
      const s = endTurn(useAll(strike(ba({ 'seat-b:hand': hand(3) }))));
      expect(askedAbout(s)).toBeNull();
      expect(drew(s)).toBe(1);
      expect(handIds(s, 'seat-a')).toHaveLength(1);
      expect([s.turn.ownerSeatId, limit(s)]).toEqual(['seat-c', 4]);
      // Drawing is no new use: the next turn's end draws nothing more.
      expect(drew(endTurn(s))).toBe(1);
    });

    it('if the lowered limit made them discard, he draws nothing', () => {
      const s = endTurn(useAll(strike(ba({ 'seat-b:hand': hand(4) }))));
      expect(ids(s, 'discardPile')).toEqual(['b0']);
      expect(drew(s)).toBe(0);
    });

    it('draws 1 card however often he used it, and none when he did not', () => {
      expect(drew(endTurn(useAll(strike(ba(), 3))))).toBe(1);
      expect(drew(endTurn(kw.decline(strike(ba()))))).toBe(0);
      expect(drew(endTurn(ba()))).toBe(0);
    });

    it('cards discarded outside the Discard Phase do not count', () => {
      const s = useAll(strike(ba({ 'seat-b:hand': hand(2) })));
      expect(drew(endTurn(kw.run(s, [{ kind: 'MoveCardEffect', cardInstanceId: 'b0', toZoneId: 'discardPile', discard: true }])))).toBe(1);
    });

    it('a card discarded in the phase counts even when a skill put it elsewhere', () => {
      const s = endTurn(useAll(strike(ba({ 'seat-b:hand': hand(4) }))));
      const at = s.log.findIndex((e) => e.kind === 'CardMovedEvent' && e.cardInstanceId === 'b0');
      const log = s.log.map((e, i) => (i === at && e.kind === 'CardMovedEvent' ? { ...e, toZoneId: 'drawPile', insteadOf: 'discardPile' } : e));
      const began = log.find((e) => e.kind === 'TurnAdvancedEvent')! as TurnAdvancedEvent;
      expect(discardedInTurnBefore({ ...s, log }, began)).toBe(true);
    });

    it('a skipped Discard Phase means nothing was discarded', () => {
      const s = endTurn(useAll(strike(ba({ 'seat-b:hand': hand(6) }, { flags: { skipDiscard: true } }))));
      expect(handIds(s, 'seat-b')).toHaveLength(6);
      expect(drew(s)).toBe(1);
    });

    it('if the player whose turn it is dies, the turn ends and he draws', () => {
      const used = useAll(strike(ba({ 'seat-b:hand': hand(3) }, { hp: { 'seat-b': 1 } })));
      const s = passAll(kw.run(used, [hurts('seat-c', 'seat-b')]));
      expect(s.seats[1].eliminated).toBe(true);
      expect(s.turn.ownerSeatId).toBe('seat-c');
      expect(drew(s)).toBe(1);
    });

    it('the cards a player loses by dying in their Discard Phase are not discarded by them', () => {
      const discarding = kw.act(useAll(strike(ba({ 'seat-b:hand': hand(5) }, { hp: { 'seat-b': 2 } }))), { kind: 'EndPhaseAction', seatId: 'seat-b' });
      expect(discarding.phase).toBe('Discard');
      expect(drew(passAll(kw.run(discarding, [hurts('seat-c', 'seat-b', 2)])))).toBe(1);
      const paid = kw.act(discarding, { kind: 'DiscardCardAction', seatId: 'seat-b', cardInstanceId: 'b0' });
      expect(drew(passAll(kw.run(paid, [hurts('seat-c', 'seat-b', 2)])))).toBe(0);
    });

    it('damage in the Discard Phase itself: what is owed was counted as the phase began, and a use there draws too', () => {
      const discarding = kw.act(ba({ 'seat-b:hand': hand(5) }), { kind: 'EndPhaseAction', seatId: 'seat-b' });
      expect(discarding).toMatchObject({ phase: 'Discard', turn: { discardsLeft: 1 } });
      const s = useAll(strike(discarding));
      expect([limit(s), discardOwed(s, 'seat-b', registry)]).toEqual([3, 1]);
      const done = endTurn(s);
      expect(handIds(done, 'seat-b')).toHaveLength(4);
      expect(drew(done)).toBe(0);
      // A use as the turn is in its End Phase, after a phase that owed nothing.
      expect(drew(useAll(strike(ba({}, { phase: 'End' }))))).toBe(1);
    });

    it('an extra turn is a turn of its own: he draws for the turn he used it in, and the limit is back in the extra one', () => {
      const s = ba({ 'seat-b:hand': hand(1) });
      const extra = endTurn(useAll(strike({ ...s, turn: { ...s.turn, extraTurnStack: ['seat-b'] } })));
      expect([extra.turn.ownerSeatId, limit(extra), drew(extra)]).toEqual(['seat-b', 4, 1]);
      const again = endTurn(useAll(strike(extra)));
      expect(drew(again)).toBe(2);
      expect(drew(endTurn(again))).toBe(2);
    });

    it('a player lying face down, whose turn is passed over, neither hides the use nor repeats the draw', () => {
      const s = ba();
      const over = useAll(strike({ ...s, seats: s.seats.map((x) => (x.id === 'seat-c' ? { ...x, faceDown: true } : x)) }));
      const next = kw.act(over, { kind: 'EndPhaseAction', seatId: 'seat-b' });
      expect(next.turn).toMatchObject({ ownerSeatId: 'seat-d', turnNumber: 3 });
      expect(drew(next)).toBe(1);
    });

    it.each<[string, Effect]>([
      ['turned face down', { kind: 'HideGeneralEffect', seatId: 'seat-a', slot: 'main' }],
      ['silenced', { kind: 'SilenceSeatEffect', seatId: 'seat-a', slot: 'main' }],
      ['removed', { kind: 'RemoveGeneralEffect', seatId: 'seat-a', slot: 'main' }],
    ])('%s before the turn ends, he draws nothing and is asked nothing; the limit stays lowered', (_what, effect) => {
      const s = kw.run(useAll(strike(ba())), [effect]);
      expect(limit(s)).toBe(3);
      const done = endTurn(s);
      expect(askedAbout(done)).toBeNull();
      expect(drew(done)).toBe(0);
      expect(handIds(done, 'seat-a')).toEqual([]);
    });
  });
});
