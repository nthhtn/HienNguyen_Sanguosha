import type { GameState } from 'engine';
import { conversionsOf } from 'engine';
import { bigKingdoms } from '../shared/kingdom';
import { distanceOneFlag, seatDistance } from '../shared/queries';
import { lightningOutcome } from './lightning';
import { card, handIds, harness, kwMode, registry, seat, table, TableOptions } from '../generals/skills.testing';

// Lure Tiger (spec "Lure Tiger"): 1 or 2 other players are away from the table until the end of the turn; then the user draws 1.
const { legal, play, pass, respond, run, choose, useSkill, settle } = harness();
const kw = harness(kwMode);

const draws = [card('d1', 'shan', 'heart', 1), card('d2', 'shan', 'heart', 2), card('d3', 'shan', 'heart', 3)];
const six = (more: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) =>
  table({ 'seat-a:hand': [card('lt', 'lure-tiger', 'heart', 2)], drawPile: draws, ...more }, { seats: 6, ...o });
const away = (s: GameState, ...ids: string[]): GameState => ({ ...s, turn: { ...s.turn, away: ids } });
const offers = (s: GameState, id: string) => legal(s, 'seat-a').flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === id ? [a] : []));
const targetIds = (s: GameState, id: string) => offers(s, id).flatMap((a) => [...a.targets.map((t) => t.seatId), ...(a.pickTargets?.eligibleIds ?? [])]);

describe('Lure Tiger', () => {
  it('takes 1 or 2 of the other players', () => {
    expect(offers(six(), 'lt')[0].pickTargets).toEqual({ eligibleIds: ['seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f'], min: 1, max: 2 });
  });

  it('with one other player, is offered at that player', () => {
    expect(offers(six({}, { seats: 2 }), 'lt').map((a) => a.targets)).toEqual([[seat('seat-b')]]);
  });

  it('takes its targets away, in turn order, then the user draws 1', () => {
    const s = play(six(), 'lt', 'seat-d', 'seat-b');
    expect(s.turn.away).toEqual(['seat-b', 'seat-d']);
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
  });

  it('draws 1 after one target, and when Wuxie cancels it, after the last check', () => {
    expect(handIds(play(six(), 'lt', 'seat-b'), 'seat-a')).toEqual(['d1']);
    let s = play(six({ 'seat-f:hand': [card('w', 'wuxie')] }), 'lt', 'seat-b');
    expect(handIds(s, 'seat-a')).toEqual([]);
    s = respond(s, 'w');
    while (s.pendingResponse) s = pass(s);
    expect(s.turn.away).toBeUndefined();
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
  });

  it('ends with the turn', () => {
    let s = kw.play(six({ drawPile: Array.from({ length: 12 }, (_, i) => card(`x${i}`, 'shan', 'heart', 2)) }), 'lt', 'seat-c');
    s = kw.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(s.turn.ownerSeatId).toBe('seat-b');
    expect(s.turn.away).toBeUndefined();
  });

  it('leaves an away seat out of the ring, at no distance from anyone', () => {
    const s = away(six(), 'seat-b');
    expect(seatDistance(s, 'seat-a', 'seat-c', registry)).toBe(1);
    expect(seatDistance(s, 'seat-a', 'seat-b', registry)).toBe(Infinity);
    expect(seatDistance(s, 'seat-b', 'seat-a', registry)).toBe(Infinity);
    const near = { ...s, turn: { ...s.turn, flags: { [distanceOneFlag('seat-a', 'seat-b')]: true } } };
    expect(seatDistance(near, 'seat-a', 'seat-b', registry)).toBe(Infinity);
  });

  it('no card can target an away seat', () => {
    const hand = ['sha', 'duel', 'steal', 'break', 'capture', 'starvation', 'chains', 'blaze', 'drowning', 'lure-tiger'].map((id) => card(id, id));
    const s = away(six({ 'seat-a:hand': hand, 'seat-b:hand': [card('b1', 'shan')], 'seat-b:equip': [card('b2', 'crossbow')], 'seat-c:hand': [card('c1', 'shan')], 'seat-c:equip': [card('c2', 'crossbow')] }), 'seat-b');
    for (const { instanceId } of hand) {
      expect([instanceId, targetIds(s, instanceId).includes('seat-c')]).toEqual([instanceId, true]);
      expect([instanceId, targetIds(s, instanceId).includes('seat-b')]).toEqual([instanceId, false]);
    }
  });

  it('Harvest gives an away seat no card, Peach Garden does not heal it, Lightning passes over it', () => {
    let s = away(six({ 'seat-a:hand': [card('h', 'harvest')], drawPile: Array.from({ length: 8 }, (_, i) => card(`x${i}`, 'shan', 'heart', 2)) }), 'seat-b');
    s = play(s, 'h');
    const choosers: string[] = [];
    while (s.pendingChoice) {
      choosers.push(s.pendingChoice.seatId);
      expect(s.pendingChoice.options).toHaveLength(6 - choosers.length);
      s = choose(s, s.pendingChoice.options[0].id);
    }
    expect(choosers).toEqual(['seat-a', 'seat-c', 'seat-d', 'seat-e', 'seat-f']);

    const garden = play(away(six({ 'seat-a:hand': [card('g', 'peach-garden')] }, { hp: { 'seat-b': 2, 'seat-c': 2 } }), 'seat-b'), 'g');
    expect(garden.seats.map((x) => x.combinedHp)).toEqual([4, 2, 3, 4, 4, 4]);

    const two = six({}, { seats: 2 });
    const judged = card('j', 'shan', 'heart', 2);
    expect(lightningOutcome(two, 'seat-a', judged, registry)).toBe('moves');
    expect(lightningOutcome(away(two, 'seat-b'), 'seat-a', judged, registry)).toBe('stays');
  });

  it('Amass passes over an away ally', () => {
    const kingdoms = { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-e': 'Qun' } as const;
    let s = play(away(six({ 'seat-a:hand': [card('am', 'amass')], drawPile: Array.from({ length: 8 }, (_, i) => card(`x${i}`, 'shan', 'heart', 2)) }, { kingdoms }), 'seat-b'), 'am');
    const discarding: string[] = [];
    while (s.pendingSelection) {
      discarding.push(s.pendingSelection.seatId);
      s = kw.select(s, ...s.pendingSelection.eligibleIds.slice(0, 2));
    }
    expect(discarding).toEqual(['seat-a', 'seat-c']);
  });

  it('Sow Discord: an away seat is neither pick, and it is not offered with only one other man left', () => {
    const her = (seats: number) => away(six({ 'seat-a:hand': [card('k', 'shan')] }, { seats, generals: { 'seat-a': ['diao-chan', 'filler-xu-huang'] } }), 'seat-b');
    let s = kw.select(useSkill(her(4), 'seat-a', 'sow-discord'), 'k');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-c', 'seat-d']);
    s = choose(s, 'seat-c');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-d']);
    expect(legal(her(3), 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });

  it('an away seat is not asked for Wuxie or a rescue, and can convert nothing', () => {
    const s = away(six({ 'seat-a:hand': [card('d', 'draw-two')], 'seat-b:hand': [card('w', 'wuxie')] }), 'seat-b');
    expect(play(s, 'd').pendingResponse).toBeNull();

    const hurt = kw.run(away(six({ 'seat-b:hand': [card('p', 'peach')], 'seat-d:hand': [card('p2', 'peach')] }, { hp: { 'seat-c': 1 } }), 'seat-b'), [{ kind: 'LoseHpEffect', seatId: 'seat-c', amount: 1 }]);
    const asked: string[] = [];
    let t = hurt;
    while (t.pendingResponse) {
      asked.push(t.pendingResponse.respondingSeatId);
      t = kw.pass(t);
    }
    expect(asked).toEqual(expect.arrayContaining(['seat-c', 'seat-d']));
    expect(asked).not.toContain('seat-b');

    const zhaoYun = six({ 'seat-b:hand': [card('x', 'shan')] }, { generals: { 'seat-b': ['zhao-yun', 'filler-dong-zhuo'] } });
    expect(conversionsOf(zhaoYun, 'seat-b', registry).length).toBeGreaterThan(0);
    expect(conversionsOf(away(zhaoYun, 'seat-b'), 'seat-b', registry)).toEqual([]);
  });

  it('nobody can save an away seat that is dying, and the game goes on', () => {
    const peaches = Object.fromEntries(['a', 'b', 'c'].map((x) => [`seat-${x}:hand`, [card(`p${x}`, 'peach'), card(`w${x}`, 'wine')]]));
    const s = kw.run(away(six(peaches, { hp: { 'seat-b': 1 } }), 'seat-b'), [{ kind: 'LoseHpEffect', seatId: 'seat-b', amount: 1 }]);
    expect(s.pendingResponse).toBeNull();
    expect(s.seats[1].eliminated).toBe(true);
    expect(kw.legal(s, 'seat-a').some((a) => a.kind === 'EndPhaseAction')).toBe(true);
  });

  it('counts for big Kingdoms, and damage along a chain reaches it', () => {
    const s = away(six({}, { kingdoms: { 'seat-a': 'Shu', 'seat-e': 'Qun', 'seat-f': 'Wu', 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Shu' } }), 'seat-b');
    expect([...bigKingdoms(s, registry)].sort()).toEqual(['Shu', 'Wei']);
    const chained = { ...s, seats: s.seats.map((x) => (['seat-b', 'seat-c'].includes(x.id) ? { ...x, chained: true as const } : x)) };
    const hit = kw.run(chained, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-c' }, amount: 1, nature: 'fire' } }]);
    expect(hit.seats.map((x) => x.combinedHp)).toEqual([4, 3, 3, 4, 4, 4]);
  });

  describe('a card used by a skill', () => {
    const duel = { as: 'duel', colour: 'none' as const, physical: [] };
    const plays = (s: GameState) => s.log.filter((e) => e.kind === 'CardPlayedEvent');

    it('is not used by an away seat, nor at one alone', () => {
      expect(plays(run(away(six(), 'seat-b'), [{ kind: 'UseCardEffect', seatId: 'seat-b', card: duel, targets: [seat('seat-c')] }]))).toEqual([]);
      expect(plays(run(away(six(), 'seat-b'), [{ kind: 'UseCardEffect', seatId: 'seat-a', card: duel, targets: [seat('seat-b')] }]))).toEqual([]);
    });

    it('leaves the away target out and keeps the others', () => {
      const s = run(away(six(), 'seat-b'), [{ kind: 'UseCardEffect', seatId: 'seat-a', card: { ...duel, as: 'chains' }, targets: [seat('seat-b'), seat('seat-c')] }]);
      expect(plays(s)).toMatchObject([{ targets: [seat('seat-c')] }]);
    });
  });

  it('Descend into Chaos: an away seat gives no Sha and loses 1 HP, and is nobody’s choice', () => {
    let s = away(six({ 'seat-b:hand': [card('s1', 'sha')], drawPile: draws }, { generals: { 'seat-a': ['kingdomWars:jia-xu', 'filler-xu-huang'] } }), 'seat-b');
    s = useSkill(s, 'seat-a', 'kingdomWars:descend-into-chaos');
    for (let i = 0; i < 40 && (s.pendingChoice || s.pendingResponse); i++) {
      if (s.pendingChoice) {
        expect(s.pendingChoice.options.map((o) => o.id)).not.toContain('seat-b');
        const pick = s.pendingChoice.seatId === 'seat-b' && s.pendingChoice.options.find((o) => o.id !== 'pass');
        s = choose(s, pick ? pick.id : 'pass');
      } else {
        expect(legal(s, s.pendingResponse!.respondingSeatId).map((a) => a.kind)).toEqual(['PassAction']);
        s = pass(s);
      }
    }
    expect(settle(s).seats.map((x) => x.combinedHp)).toEqual([4, 3, 3, 3, 3, 3]);
    expect(s.log.some((e) => e.kind === 'CardPlayedEvent')).toBe(false);
  });
});
