import type { CardMovedEvent, GameState } from 'engine';
import { DECISION_SECONDS, defaultActionsFor, describeDecision, pairHpSum, redactEventsForSeat, redactStateForSeat, skillsInPlay } from 'engine';
import { buildContentRegistry } from '../registry';
import { abilityLog, askedAbout, card, handIds, harness, hp, ids, kwMode, registry, table, TableOptions } from './skills.testing';
import { FORMATION_CALL_OPTIONS, isFormationCallChoice } from '../shared/formation';
import { seatDistance } from '../shared/queries';
import { on, skillStep } from '../shared/skills';
import { cardStep } from '../shared/steps';
import { areSynergisticPartners } from '../synergisticPartners';

const h = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const pile = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'].map((id) => card(id, 'shan', 'spade'));
const hand = ['k1', 'k2', 'k3', 'k4', 'k5'].map((id) => card(id, 'shan', 'heart'));
const offered = (s: GameState, seatId: string, skillId: string) =>
  h.legal(s, seatId).some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === skillId);
const sunQuan = (general: string, maxHp: number, equip = [card('cb', 'crossbow', 'diamond', 1)]) =>
  table({ 'seat-a:hand': hand, 'seat-a:equip': equip, drawPile: pile }, { generals: at('seat-a', general), maxHp: { 'seat-a': maxHp } });

describe('Kingdom Wars Sun Quan, Balance of Power', () => {
  const id = 'kingdomWars:balance-of-power';

  it('offers at most 4 cards with combined max HP 4, and draws the same number', () => {
    let s = h.useSkill(sunQuan('kingdomWars:sun-quan', 4), 'seat-a', id);
    expect(s.pendingSelection).toMatchObject({ min: 1, max: 4 });
    expect(s.pendingSelection!.eligibleIds).toHaveLength(6);
    s = h.select(s, 'k1', 'k2', 'k3', 'k4');
    expect(handIds(s, 'seat-a')).toEqual(['k5', 'd1', 'd2', 'd3', 'd4']);
  });

  it('is limited to 3 with combined max HP 3', () => {
    const s = h.useSkill(sunQuan('kingdomWars:sun-quan', 3), 'seat-a', id);
    expect(s.pendingSelection).toMatchObject({ min: 1, max: 3 });
  });

  it('counts equipment cards toward the limit', () => {
    let s = h.useSkill(sunQuan('kingdomWars:sun-quan', 4), 'seat-a', id);
    s = h.select(s, 'k1', 'k2', 'k3', 'cb');
    expect(handIds(s, 'seat-a')).toEqual(['k4', 'k5', 'd1', 'd2', 'd3', 'd4']);
  });

  it('is capped by the cards held when fewer than the limit', () => {
    const s = h.useSkill(table({ 'seat-a:hand': [card('k1', 'shan')], drawPile: pile }, { generals: at('seat-a', 'kingdomWars:sun-quan'), maxHp: { 'seat-a': 4 } }), 'seat-a', id);
    expect(s.pendingSelection).toMatchObject({ min: 1, max: 1 });
  });

  it('is once per turn', () => {
    const s = h.select(h.useSkill(sunQuan('kingdomWars:sun-quan', 4), 'seat-a', id), 'k1');
    expect(offered(s, 'seat-a', id)).toBe(false);
  });

  it('leaves Identity Sun Quan able to discard every card', () => {
    const s = h.useSkill(sunQuan('sun-quan', 4), 'seat-a', 'reconsider');
    expect(s.pendingSelection).toMatchObject({ min: 1, max: 6 });
  });
});

describe('Kingdom Wars Sun Shangxiang, Warrior Lady', () => {
  const id = 'kingdomWars:warrior-lady';
  const her = (general: string, equip = [card('cb', 'crossbow', 'diamond', 1)], hand: ReturnType<typeof card>[] = []) =>
    table({ 'seat-a:equip': equip, 'seat-a:hand': hand, drawPile: pile }, { generals: at('seat-a', general) });
  const replace = (general: string) => h.play(her(general, undefined, [card('is', 'ice-sword', 'spade', 2)]), 'is');
  const pieces = () => [card('ax', 'axe', 'diamond', 5), card('ar', 'eight-trigrams', 'spade', 2), card('mt', 'chitu', 'heart', 5)];
  // An Axe discard of two other worn pieces, as Rock Cleaving Axe's selection queues it: two moves in a row.
  const twoLeave = (general: string) => {
    const s = her(general, pieces());
    return h.run(s, [
      { kind: 'MoveCardEffect', cardInstanceId: 'ar', toZoneId: 'discardPile' },
      { kind: 'MoveCardEffect', cardInstanceId: 'mt', toZoneId: 'discardPile' },
    ]);
  };

  it('asks when a worn card is replaced; accepting draws 2, declining draws 0', () => {
    const asked = replace('kingdomWars:sun-shangxiang');
    expect(askedAbout(asked)).toBe(id);
    expect(handIds(h.use(asked), 'seat-a')).toEqual(['d1', 'd2']);
    expect(handIds(h.decline(asked), 'seat-a')).toEqual([]);
  });

  it('Identity draws 2 at once with no ask for the same replacement', () => {
    const s = replace('sun-shangxiang');
    expect(s.pendingChoice).toBeUndefined();
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2']);
  });

  it('asks once for two pieces leaving in one resolution and draws 2 in total', () => {
    const asked = twoLeave('kingdomWars:sun-shangxiang');
    expect(askedAbout(asked)).toBe(id);
    const used = h.use(asked);
    expect(used.pendingChoice).toBeUndefined();
    expect(handIds(used, 'seat-a')).toEqual(['d1', 'd2']);
  });

  it('Identity draws 2 for each of the two pieces', () => {
    expect(handIds(twoLeave('sun-shangxiang'), 'seat-a')).toEqual(['d1', 'd2', 'd3', 'd4']);
  });

  it('asks once after the Axe discards two other worn pieces', () => {
    let s = table(
      { 'seat-a:equip': pieces(), 'seat-a:hand': [card('s1', 'sha', 'spade', 7)], 'seat-b:hand': [card('sh', 'shan', 'heart', 2)], drawPile: pile },
      { generals: at('seat-a', 'kingdomWars:sun-shangxiang') }
    );
    s = h.respond(h.play(s, 's1', 'seat-b'), 'sh');
    s = h.use(s);
    s = h.select(s, 'ar', 'mt');
    expect(askedAbout(s)).toBe(id);
    const used = h.use(s);
    expect(used.pendingChoice).toBeUndefined();
    expect(handIds(used, 'seat-a')).toEqual(['d1', 'd2']);
  });

  it('asks once when one effect moves her whole equipment area', () => {
    const asked = h.run(her('kingdomWars:sun-shangxiang', pieces()), [{ kind: 'DiscardZoneEffect', zoneId: 'seat-a:equip' }]);
    expect(askedAbout(asked)).toBe(id);
    const used = h.use(asked);
    expect(used.pendingChoice).toBeUndefined();
    expect(handIds(used, 'seat-a')).toEqual(['d1', 'd2']);
  });

  it('asks again for a second, separate loss', () => {
    const first = h.use(
      h.run(her('kingdomWars:sun-shangxiang', pieces()), [{ kind: 'MoveCardEffect', cardInstanceId: 'ar', toZoneId: 'discardPile' }])
    );
    expect(handIds(first, 'seat-a')).toEqual(['d1', 'd2']);
    const second = h.run(first, [{ kind: 'MoveCardEffect', cardInstanceId: 'mt', toZoneId: 'discardPile' }]);
    expect(askedAbout(second)).toBe(id);
    expect(handIds(h.use(second), 'seat-a')).toEqual(['d1', 'd2', 'd3', 'd4']);
  });
});

describe('Kingdom Wars Lu Xun, Humility', () => {
  const id = 'kingdomWars:humility';
  const zone = (s: GameState, zoneId: string) => s.zones.find((z) => z.id === zoneId)!.cards.map((c) => c.instanceId);
  const targets = (s: GameState, cardId: string) =>
    h.legal(s, s.turn.ownerSeatId).flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === cardId ? [a.targets[0]?.seatId] : []));
  // Seat-a holds Steal and Capture; seat-c holds a Wuxie; seat-b is Lu Xun with a card in hand.
  const tools = (general: string) =>
    table(
      { 'seat-a:hand': [card('st', 'steal', 'spade', 3), card('cp', 'capture', 'spade', 6)], 'seat-b:hand': [card('x', 'peach', 'heart')], 'seat-c:hand': [card('wx', 'wuxie', 'spade')] },
      { generals: at('seat-b', general) }
    );
  const noEffect = (s: GameState, cardId: string) =>
    s.log.filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === id && e.outcome === 'no-effect' && e.targetSeatId === 'seat-a' && e.cardId === cardId);

  it('Identity Lu Xun cannot be chosen by Steal or Capture', () => {
    expect(targets(tools('lu-xun'), 'st')).not.toContain('seat-b');
    expect(targets(tools('lu-xun'), 'cp')).not.toContain('seat-b');
  });

  it('can be chosen by Steal, which is cancelled: no Wuxie asked for, nothing taken', () => {
    const t = tools('kingdomWars:lu-xun');
    expect(targets(t, 'st')).toContain('seat-b');
    const s = h.play(t, 'st', 'seat-b');
    expect(s.pendingResponse).toBeNull();
    expect(s.pendingChoice ?? null).toBeNull();
    expect(handIds(s, 'seat-b')).toEqual(['x']);
    expect(handIds(s, 'seat-a')).toEqual(['cp']);
    expect(zone(s, 'discardPile')).toContain('st');
    expect(noEffect(s, 'steal')).toHaveLength(1);
  });

  it('can be chosen by Capture, which is cancelled: no delayed card is placed, it is discarded', () => {
    const t = tools('kingdomWars:lu-xun');
    expect(targets(t, 'cp')).toContain('seat-b');
    const s = h.play(t, 'cp', 'seat-b');
    expect(zone(s, 'seat-b:judgment')).toEqual([]);
    expect(zone(s, 'discardPile')).toContain('cp');
    expect(handIds(s, 'seat-a')).toEqual(['st']);
    expect(noEffect(s, 'capture')).toHaveLength(1);
  });

  it('Steal and Capture on another seat still work', () => {
    const t = tools('kingdomWars:lu-xun');
    expect(zone(h.play(t, 'cp', 'seat-d'), 'seat-d:judgment')).toEqual(['cp']);
  });
});

describe('Kingdom Wars Zhang Zhao and Zhang Hong, Stabilization', () => {
  // seat-b's Discard Phase with `count` cards discarded; seat-a is the General under test.
  const phase = (general: string, count: number) => {
    const cards = Array.from({ length: 4 + count }, (_, i) => card(`k${i + 1}`, 'shan', 'heart', i + 1));
    const s = h.act(table({ 'seat-b:hand': cards }, { generals: at('seat-a', general), owner: 'seat-b' }), { kind: 'EndPhaseAction', seatId: 'seat-b' });
    return Array.from({ length: count }, (_, i) => `k${i + 1}`).reduce((acc, cid) => h.act(acc, { kind: 'DiscardCardAction', seatId: 'seat-b', cardInstanceId: cid }), s);
  };
  const alt = 'kingdomWars:zhang-zhao-and-zhang-hong';

  it('with exactly 1 discarded card is asked, gives it back and takes nothing', () => {
    let s = phase(alt, 1);
    expect(askedAbout(s)).toBe('kingdomWars:stabilization');
    s = h.choose(h.use(s), 'k1');
    expect(handIds(s, 'seat-b')).toContain('k1');
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('with 3 discarded gives 1 back and takes the other 2', () => {
    const s = h.choose(h.use(phase(alt, 3)), 'k2');
    expect(handIds(s, 'seat-b')).toContain('k2');
    expect(handIds(s, 'seat-a')).toEqual(['k1', 'k3']);
  });

  it('is not asked when nothing was discarded', () => {
    const cards = Array.from({ length: 3 }, (_, i) => card(`k${i + 1}`, 'shan', 'heart', i + 1));
    const s = h.act(table({ 'seat-b:hand': cards }, { generals: at('seat-a', alt), owner: 'seat-b' }), { kind: 'EndPhaseAction', seatId: 'seat-b' });
    expect(askedAbout(s)).toBeNull();
  });

  it('Identity Zhang Zhao is not asked at 1 discarded card, but is at 2', () => {
    expect(askedAbout(phase('zhang-zhao-and-zhang-hong', 1))).toBeNull();
    expect(askedAbout(phase('zhang-zhao-and-zhang-hong', 2))).toBe('stubborn');
  });
});

describe('Kingdom Wars Lu Xun, Scrutinize', () => {
  const id = 'scrutinize-amass';
  const zone = (s: GameState, zoneId: string) => s.zones.find((z) => z.id === zoneId)!.cards.map((c) => c.instanceId);
  const pile12 = Array.from({ length: 12 }, (_, i) => card(`p${i}`, 'shan', 'club', i + 1));
  const tableFor = (general: string, hand = [card('r1', 'shan', 'heart', 3), card('r2', 'peach', 'diamond', 4), card('b1', 'shan', 'spade', 5)], more: Record<string, ReturnType<typeof card>[]> = {}) =>
    table({ 'seat-a:hand': hand, drawPile: pile12, ...more }, { generals: at('seat-a', general), kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Qun' } });
  const converts = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction' && a.via.conversionId === id);

  it('Identity Lu Xun has no such conversion; Kingdom Wars Lu Xun has it', () => {
    expect(converts(tableFor('lu-xun'))).toBe(false);
    expect(converts(tableFor('kingdomWars:lu-xun'))).toBe(true);
  });

  it('offers only red hand cards, as an Amass resolving for Kingdom members', () => {
    let s = h.convert(tableFor('kingdomWars:lu-xun', undefined, { 'seat-c:hand': [card('c1', 'peach', 'heart')] }), 'seat-a', id);
    expect(s.pendingSelection?.eligibleIds).toEqual(['r1', 'r2']);
    s = h.select(s, 'r1');
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', min: 2, max: 2 });
    expect(handIds(s, 'seat-a')).toHaveLength(4);
    s = h.select(s, 'p0', 'p1');
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-c', min: 2, max: 2 });
    expect(handIds(s, 'seat-c')).toHaveLength(3);
    s = h.select(s, 'c1', 'p2');
    expect(handIds(s, 'seat-b')).toEqual([]);
    expect(s.pendingSelection ?? null).toBeNull();
    expect(zone(s, 'discardPile')).toContain('r1');
  });

  it('does not take equipment, and is not offered with only black cards', () => {
    const s = tableFor('kingdomWars:lu-xun', [card('b1', 'shan', 'spade')], { 'seat-a:equip': [card('cb', 'crossbow', 'diamond', 1)] });
    expect(converts(s)).toBe(false);
  });

  it('can be done twice in a turn', () => {
    let s = h.convert(tableFor('kingdomWars:lu-xun'), 'seat-a', id);
    s = h.select(h.select(h.select(s, 'r1'), 'p0', 'p1'), 'p2', 'p3');
    expect(converts(s)).toBe(true);
  });

  it('a Wuxie from another seat cancels the Amass for one target', () => {
    const s = h.select(h.convert(tableFor('kingdomWars:lu-xun', undefined, { 'seat-b:hand': [card('wx', 'wuxie', 'spade')] }), 'seat-a', id), 'r1');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', reason: { kind: 'wuxie' } });
  });

  it('is its own skill on the Kingdom Wars General, in place of Linked Camps', () => {
    const skills = buildContentRegistry().generals.get('kingdomWars:lu-xun')!.skills.map((x) => x.id);
    expect(skills).toContain('kingdomWars:scrutinize');
    expect(skills).not.toContain('linked-camps');
  });
});

describe('Kingdom Wars Ding Feng, Close Combat', () => {
  const id = 'kingdomWars:close-combat';
  const six = (equip: ReturnType<typeof card>[] = [], hand = [card('s1', 'sha'), card('pc', 'peach', 'heart')], general = 'kingdomWars:ding-feng') =>
    table({ 'seat-a:hand': hand, 'seat-a:equip': equip }, { seats: 6, generals: at('seat-a', general) });
  const pickOf = (s: GameState) => {
    const play = h.legal(s, 'seat-a').find((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's1');
    return play && play.kind === 'PlayCardAction' ? play : null;
  };

  it('is registered under its Chinese name on the Kingdom Wars General', () => {
    const skills = buildContentRegistry().generals.get('kingdomWars:ding-feng')!.skills.map((x) => x.id);
    expect(skills).toEqual([id, 'kingdomWars:swift-and-deadly']);
  });

  it('unarmed, the Sha may take one or two targets, both at distance 1', () => {
    const play = pickOf(six());
    expect(play?.pickTargets).toEqual({ eligibleIds: ['seat-b', 'seat-f'], min: 1, max: 2 });
  });

  it('both targets are aimed at and resolve', () => {
    let s = h.play(six(), 's1', 'seat-b', 'seat-f');
    expect(s.pendingResponse!.respondingSeatId).toBe('seat-b');
    s = h.pass(s);
    expect(s.pendingResponse!.respondingSeatId).toBe('seat-f');
    s = h.pass(s);
    expect([hp(s, 'seat-b'), hp(s, 'seat-f')]).toEqual([3, 3]);
  });

  it('with a weapon of range 3, a target at distance 2 may be the first but the extra must be at distance 1', () => {
    const s = six([card('gd', 'green-dragon-blade', 'spade', 5)]);
    const play = pickOf(s)!;
    expect(play.pickTargets).toMatchObject({ eligibleIds: ['seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f'], min: 1, max: 2 });
    expect(h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's1' && a.targets.length === 2)).toEqual([]);
    // Two seats beyond distance 1 are not allowed together; a close one beside a far one is.
    expect(() => h.play(s, 's1', 'seat-c', 'seat-d')).toThrow();
    const accepted = h.play(s, 's1', 'seat-c', 'seat-b');
    expect(accepted.pendingResponse!.respondingSeatId).toBe('seat-b');
    const farFirst = h.play(s, 's1', 'seat-e', 'seat-f');
    expect(farFirst.pendingResponse!.respondingSeatId).toBe('seat-e'); // seat order from seat-a: seat-b, c, d, e, f
  });

  it('a target out of weapon range is not offered', () => {
    const s = six([card('gs', 'gender-swords', 'spade', 5)]);
    expect(pickOf(s)!.pickTargets!.eligibleIds).toEqual(['seat-b', 'seat-c', 'seat-e', 'seat-f']);
  });

  it('without the skill, an unarmed Sha has one target per action', () => {
    const s = six([], undefined, 'filler-xu-huang');
    expect(pickOf(s)?.pickTargets).toBeUndefined();
  });

  it('Sky Scorcher’s last-card bonus adds on top', () => {
    const s = six([card('sk', 'sky-scorcher', 'diamond', 12)], [card('s1', 'sha')]);
    expect(pickOf(s)!.pickTargets).toMatchObject({ min: 1, max: 4 });
  });

  it('with Heaven’s Justice lifting the range, a near seat out of range (a mounted neighbour) can’t be the extra target', () => {
    const base = table({ 'seat-a:hand': [card('s1', 'sha'), card('pc', 'peach', 'heart')], 'seat-b:equip': [card('dl', 'di-lu', 'spade', 5)] }, { seats: 6, generals: at('seat-a', 'kingdomWars:ding-feng'), flags: { 'sha-any-distance': true } });
    const pick = pickOf(base)!.pickTargets!;
    expect(pick.eligibleIds).toEqual(['seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f']);
    expect(pick.capped!.ids).toEqual(['seat-b', 'seat-c', 'seat-d', 'seat-e']);
    expect(() => h.play(base, 's1', 'seat-b', 'seat-c')).toThrow();
    expect(h.play(base, 's1', 'seat-b', 'seat-f').pendingResponse!.respondingSeatId).toBe('seat-b');
  });

  it('a seat made near by Swift and Deadly counts as within distance 1', () => {
    const s = { ...six([card('gd', 'green-dragon-blade', 'spade', 5)]), turn: { ...six().turn, flags: { 'distance1:seat-a:seat-d': true } } };
    expect(pickOf(s)!.pickTargets).toMatchObject({ capped: { max: 1 } });
    expect(pickOf(s)!.pickTargets!.capped!.ids).not.toContain('seat-d');
  });
});

describe('Kingdom Wars Ding Feng, Swift and Deadly', () => {
  const id = 'kingdomWars:swift-and-deadly';
  const six = (hand = [card('k1', 'shan', 'heart'), card('st', 'steal', 'spade', 3)], equip: ReturnType<typeof card>[] = []) =>
    table({ 'seat-a:hand': hand, 'seat-a:equip': equip, 'seat-d:hand': [card('x', 'shan')] }, { seats: 6, generals: at('seat-a', 'kingdomWars:ding-feng') });
  const stealTargets = (s: GameState) =>
    h.legal(s, 'seat-a').flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === 'st' ? [a.targets[0]?.seatId] : []));

  it('discards a card and picks a seat; his distance to it becomes 1, only in that direction', () => {
    const reg = buildContentRegistry();
    let s = h.useSkill(six(), 'seat-a', id);
    expect(s.pendingSelection).toMatchObject({ of: 'cards', min: 1, max: 1 });
    s = h.select(s, 'k1');
    expect(s.pendingSelection).toMatchObject({ of: 'seats', eligibleIds: ['seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f'] });
    expect(seatDistance(s, 'seat-a', 'seat-d', reg)).toBe(3);
    s = h.select(s, 'seat-d');
    expect(seatDistance(s, 'seat-a', 'seat-d', reg)).toBe(1);
    expect(seatDistance(s, 'seat-d', 'seat-a', reg)).toBe(3);
    expect(seatDistance(s, 'seat-a', 'seat-c', reg)).toBe(2);
    expect(handIds(s, 'seat-a')).toEqual(['st']);
  });

  it('never tells the others which hand card he is discarding, while he picks the seat', () => {
    const s = h.select(h.useSkill(six(), 'seat-a', id), 'k1');
    expect(JSON.stringify(s.pendingSelection)).toContain('"k1"');
    expect(JSON.stringify(redactStateForSeat(s, 'seat-b').pendingSelection)).not.toContain('"k1"');
    expect(redactStateForSeat(s, 'seat-a').pendingSelection).toEqual(s.pendingSelection);
  });

  it('makes Steal legal on a far seat', () => {
    expect(stealTargets(six())).not.toContain('seat-d');
    const s = h.select(h.select(h.useSkill(six(), 'seat-a', id), 'k1'), 'seat-d');
    expect(stealTargets(s)).toContain('seat-d');
  });

  it('can discard an equipment card', () => {
    const s = h.useSkill(six([card('k1', 'shan')], [card('cb', 'crossbow', 'diamond', 1)]), 'seat-a', id);
    expect(s.pendingSelection!.eligibleIds).toEqual(['k1', 'cb']);
  });

  it('is offered once per Play Phase', () => {
    const s = h.select(h.select(h.useSkill(six(), 'seat-a', id), 'k1'), 'seat-d');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });

  it('is not offered with no card to discard', () => {
    expect(h.legal(six([]), 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });

  it('lasts until the end of the turn: in the next turn the distance is back to normal', () => {
    const reg = buildContentRegistry();
    let s = h.select(h.select(h.useSkill(six(), 'seat-a', id), 'k1'), 'seat-d');
    expect(Object.keys(s.turn.flags ?? {})).toEqual(['distance1:seat-a:seat-d']);
    for (let i = 0; i < 20 && s.turn.ownerSeatId === 'seat-a'; i++) {
      s = h.act(s, h.legal(s, s.turn.ownerSeatId).find((a) => a.kind === 'EndPhaseAction' || a.kind === 'DiscardCardAction')!);
    }
    expect(s.turn.ownerSeatId).not.toBe('seat-a');
    expect(s.turn.flags?.['distance1:seat-a:seat-d']).toBeUndefined();
    expect(seatDistance(s, 'seat-a', 'seat-d', reg)).toBe(3);
  });
});

describe('Kingdom Wars Jiang Qin', () => {
  const QIN = 'kingdomWars:jiang-qin';
  const candour = 'kingdomWars:noble-candour';
  const birds = 'kingdomWars:soaring-birds';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  type Slots = ('main' | 'deputy')[];
  const k = harness(kwMode);
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const faceDown = (s: GameState, seatId: string, ...slots: Slots): GameState => {
    const generals = { ...s.seats.find((x) => x.id === seatId)!.generals! };
    for (const slot of slots) generals[slot] = { ...generals[slot]!, revealed: false };
    return seated(s, seatId, { generals });
  };

  it('is a General of 4 HP with both skills in either slot, and Zhou Tai’s partner', () => {
    for (const pair of [[QIN, 'filler-meng-huo'], ['filler-meng-huo', QIN]] as [string, string][]) {
      expect(skillsInPlay(table({}, { generals: { 'seat-a': pair } }), 'seat-a', registry).map((x) => x.skill.id)).toEqual([candour, birds]);
    }
    expect(registry.generals.get(QIN)).toMatchObject({ kingdom: 'Wu', maxHp: 4, gender: 'male', pack: 'formation' });
    expect(areSynergisticPartners('jiang-qin', 'zhou-tai')).toBe(true);
  });

  describe('Noble Candour', () => {
    const mine = [card('a1', 'peach', 'heart', 4), card('a2', 'sha', 'spade', 8)];
    const theirs = [card('b1', 'shan', 'heart', 2), card('b2', 'duel', 'spade', 1), card('b3', 'wine', 'club', 9)];
    const at = (cards: Cards = {}, o: TableOptions = {}) => table({ 'seat-a:hand': mine, 'seat-b:hand': theirs, ...cards }, { generals: { 'seat-a': [QIN, 'filler-meng-huo'] }, ...o });
    // He picks `seatId`, which looks at his hand; `seen` once it is done.
    const showing = (s: GameState, seatId = 'seat-b') => h.select(h.useSkill(s, 'seat-a', candour), seatId);
    const seen = (s: GameState, seatId = 'seat-b') => h.choose(showing(s, seatId), 'done');
    const outcomes = (s: GameState) => abilityLog(s).map((e) => (e.kind === 'AbilityUsedEvent' ? [e.outcome, e.targetSeatId] : []));

    it('shows his whole hand to the player he picks, on a look’s clock, and moves nothing', () => {
      const picking = h.useSkill(at(), 'seat-a', candour);
      expect(picking.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'seats', eligibleIds: ['seat-b'], min: 1, max: 1 });
      const s = h.select(picking, 'seat-b');
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', verb: 'pick', secret: true, look: true, reason: { abilityId: candour, targetSeatId: 'seat-b' } });
      expect(s.pendingChoice!.options.map((o) => o.shows)).toEqual([{ kind: 'card', card: mine[0] }, { kind: 'card', card: mine[1] }, { kind: 'label', text: 'Done' }]);
      expect(describeDecision(s, 'seat-b', h.legal(s, 'seat-b'), 'x')).toMatchObject({ kind: 'look' });
      expect(DECISION_SECONDS.look).toBe(30);
      expect(handIds(h.choose(s, 'a1'), 'seat-a')).toEqual(['a1', 'a2']);
    });

    it('then he chooses: their hand, of which he may discard a black card', () => {
      let s = seen(faceDown(at(), 'seat-b', 'deputy'));
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'pick', reason: { targetSeatId: 'seat-b' } });
      expect(s.pendingChoice!.options.map((o) => o.shows)).toEqual([{ kind: 'label', text: 'Look at Their Hand' }, { kind: 'label', text: 'Look at Their Generals' }]);
      s = h.choose(s, 'look-hand');
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', secret: true });
      expect(s.pendingChoice!.options.map((o) => [o.shows.kind === 'card' ? o.shows.card.instanceId : 'Done', !!o.disabled])).toEqual([['b1', true], ['b2', false], ['b3', false], ['Done', false]]);
      expect(() => h.choose(s, 'b1')).toThrow(/disabled/);
      const discarded = h.choose(s, 'b3');
      expect(ids(discarded, 'discardPile')).toEqual(['b3']);
      expect(handIds(discarded, 'seat-b')).toEqual(['b1', 'b2']);
      expect(outcomes(discarded)).toEqual([['used', undefined], ['looked-hand', 'seat-b'], ['discarded', 'seat-b']]);
    });

    it('he may discard nothing, and that is what a timeout does', () => {
      const s = seen(at());
      const done = s.pendingChoice!.options.at(-1)!;
      expect(done.shows).toEqual({ kind: 'label', text: 'Done' });
      expect(defaultActionsFor(s, h.legal(s, 'seat-a'), registry)).toMatchObject([{ kind: 'ChooseOptionAction', optionId: done.id }]);
      const after = h.choose(s, done.id);
      expect(handIds(after, 'seat-b')).toEqual(['b1', 'b2', 'b3']);
      expect(outcomes(after)).toEqual([['used', undefined], ['looked-hand', 'seat-b']]);
    });

    // What the clock does at a decision: the engine's default action, unless it leaves it to a bot (none).
    const timedOut = (s: GameState, seatId: string) => {
      const actions = defaultActionsFor(s, h.legal(s, seatId), registry);
      expect(actions).toHaveLength(1);
      return h.act(s, actions![0]);
    };

    it('the player’s look closes by itself when the time is up, and he goes on to choose', () => {
      const s = timedOut(showing(faceDown(at(), 'seat-b', 'deputy')), 'seat-b');
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', options: [{ id: 'look-hand' }, { id: 'look-generals' }] });
      expect(handIds(s, 'seat-a')).toEqual(['a1', 'a2']);
    });

    it('his choice between hand and Generals has a default when the time is up, which moves nothing', () => {
      const choosing = seen(faceDown(at(), 'seat-b', 'deputy'));
      const s = timedOut(choosing, 'seat-a');
      expect(outcomes(s)).toEqual([['used', undefined], ['looked-hand', 'seat-b']]);
      const after = timedOut(s, 'seat-a');
      expect(after.pendingChoice).toBeUndefined();
      expect([handIds(after, 'seat-a'), handIds(after, 'seat-b')]).toEqual([['a1', 'a2'], ['b1', 'b2', 'b3']]);
      expect(after.seats[1].generals!.deputy!.revealed).toBe(false);
      expect(offered(after, 'seat-a', candour)).toBe(false);
    });

    it('a player who is out before he chooses is not looked at, and the use is spent', () => {
      const s = h.choose(seated(showing(faceDown(at(), 'seat-b', 'main')), 'seat-b', { eliminated: true }), 'done');
      expect(s.pendingChoice).toBeUndefined();
      expect(outcomes(s)).toEqual([['used', undefined]]);
      expect(offered(s, 'seat-a', candour)).toBe(false);
    });

    it('or their face-down Generals, all of them, which stay face down', () => {
      let s = h.choose(seen(faceDown(at(), 'seat-b', 'main', 'deputy')), 'look-generals');
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', secret: true, look: true });
      expect(s.pendingChoice!.options.map((o) => o.shows)).toEqual([{ kind: 'general', generalId: 'filler-xu-huang' }, { kind: 'general', generalId: 'filler-dong-zhuo' }, { kind: 'label', text: 'Done' }]);
      s = h.choose(s, 'done');
      expect(s.seats[1].generals).toMatchObject({ main: { revealed: false }, deputy: { revealed: false } });
      expect(outcomes(s)).toEqual([['used', undefined], ['looked-generals', 'seat-b']]);
      const one = h.choose(seen(faceDown(at(), 'seat-b', 'deputy')), 'look-generals');
      expect(one.pendingChoice!.options.map((o) => o.shows)).toEqual([{ kind: 'general', generalId: 'filler-dong-zhuo' }, { kind: 'label', text: 'Done' }]);
    });

    it('offers no choice with nothing to see: the other one follows at once', () => {
      expect(outcomes(seen(at()))).toEqual([['used', undefined], ['looked-hand', 'seat-b']]);
      const noHand = seen(faceDown(at({ 'seat-b:hand': [] }), 'seat-b', 'main'));
      expect(outcomes(noHand)).toEqual([['used', undefined], ['looked-generals', 'seat-b']]);
      expect(noHand.pendingChoice!.options[0].shows).toEqual({ kind: 'general', generalId: 'filler-xu-huang' });
    });

    it('a hand with no black card is shown too, and closes with Done', () => {
      const s = seen(at({ 'seat-b:hand': [theirs[0]] }));
      expect(s.pendingChoice!.options.map((o) => !!o.disabled)).toEqual([true, false]);
      const legal = h.legal(s, 'seat-a');
      expect(legal).toHaveLength(1);
      expect(h.act(s, legal[0]).pendingChoice).toBeUndefined();
    });

    it('reads colours as their holder does: Xiao Qiao’s spades are hearts', () => {
      const s = seen(at({}, { generals: { 'seat-a': [QIN, 'filler-meng-huo'], 'seat-b': ['kingdomWars:xiao-qiao', 'filler-dong-zhuo'] } }));
      expect(s.pendingChoice!.options.slice(0, 3).map((o) => !!o.disabled)).toEqual([true, true, false]);
      // His own do not count.
      const own = seen(at({}, { generals: { 'seat-a': [QIN, 'kingdomWars:xiao-qiao'] } }));
      expect(own.pendingChoice!.options.slice(0, 3).map((o) => !!o.disabled)).toEqual([true, false, false]);
    });

    it('is for a player with a hand card or a face-down General, while he holds a card himself', () => {
      const picks = (s: GameState) => h.useSkill(s, 'seat-a', candour).pendingSelection!.eligibleIds;
      expect(picks(faceDown(at(), 'seat-c', 'deputy'))).toEqual(['seat-b', 'seat-c']);
      expect(picks(seated(faceDown(at(), 'seat-c', 'deputy'), 'seat-b', { eliminated: true }))).toEqual(['seat-c']);
      expect(offered(at({ 'seat-b:hand': [] }), 'seat-a', candour)).toBe(false);
      expect(offered(at({ 'seat-a:hand': [] }), 'seat-a', candour)).toBe(false);
      expect(offered(at({}, { owner: 'seat-c' }), 'seat-a', candour)).toBe(false);
    });

    it('is offered once per Play Phase: anew in another one of the same turn, and a Cancel spends nothing', () => {
      const picking = h.useSkill(at(), 'seat-a', candour);
      expect(offered(h.cancel(picking), 'seat-a', candour)).toBe(true);
      const used = h.choose(seen(at()), 'b2');
      expect(offered(used, 'seat-a', candour)).toBe(false);
      const again = k.act({ ...used, turn: { ...used.turn, flags: { inExtraPlay: true } } }, { kind: 'EndPhaseAction', seatId: 'seat-a' });
      expect(again).toMatchObject({ phase: 'Play', turn: { ownerSeatId: 'seat-a', turnNumber: 1 } });
      expect(offered(again, 'seat-a', candour)).toBe(true);
    });

    it('from a face-down Jiang Qin: using it reveals him alone, then goes on', () => {
      const s = k.select(k.useSkill(faceDown(at(), 'seat-a', 'main', 'deputy'), 'seat-a', candour), 'seat-b');
      expect(s.seats[0].generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', look: true });
    });

    describe('secrecy', () => {
      // The same game with other faces under the same card ids, and other face-down Generals.
      const hands = (other: boolean): Cards => ({
        'seat-a:hand': [other ? card('a1', 'lightning', 'club', 12) : mine[0], mine[1]],
        'seat-b:hand': [other ? card('b1', 'steal', 'diamond', 3) : theirs[0], theirs[1], other ? card('b3', 'peach', 'heart', 6) : theirs[2]],
      });
      const start = (other: boolean) =>
        faceDown(at(hands(other), { generals: { 'seat-a': [QIN, 'filler-meng-huo'], 'seat-b': other ? ['filler-lu-su', 'filler-pang-de'] : ['filler-xu-huang', 'filler-dong-zhuo'] } }), 'seat-b', 'main', 'deputy');
      const steps = (other: boolean, look: 'look-hand' | 'look-generals'): GameState[] => {
        const picking = h.useSkill(start(other), 'seat-a', candour);
        const shown = h.select(picking, 'seat-b');
        const choosing = h.choose(shown, 'done');
        const looking = h.choose(choosing, look);
        return [picking, shown, choosing, looking, h.choose(looking, looking.pendingChoice!.options.at(-1)!.id)];
      };
      // All that a seat is sent: its whole view, log and queue included, and the events, through JSON as after a reconnection.
      const sent = (s: GameState, viewer: string) => JSON.parse(JSON.stringify([redactStateForSeat(s, viewer), redactEventsForSeat(s, s.log, viewer)]));

      it.each(['look-hand', 'look-generals'] as const)('every third seat gets the same whatever was seen, at each step (%s)', (look) => {
        const one = steps(false, look);
        const two = steps(true, look);
        one.forEach((s, i) => {
          for (const viewer of ['seat-c', 'seat-d']) {
            expect(sent(s, viewer)).toEqual(sent(two[i], viewer));
            expect(sent(s, viewer)[0].pendingChoice?.options ?? []).toEqual([]);
          }
        });
        // Which of the two he chose is told to all.
        expect(JSON.stringify(sent(one[4], 'seat-c')[1])).toContain(`looked-${look === 'look-hand' ? 'hand' : 'generals'}`);
      });

      it('neither player learns more than his own look, nor keeps it once it is closed', () => {
        // Names of the two hands and of the face-down Generals that differ between the two games.
        const facesIn = (s: GameState, viewer: string) => {
          const text = JSON.stringify(sent(s, viewer));
          return { mine: text.includes('"peach"'), theirs: text.includes('"wine"'), generals: text.includes('filler-xu-huang') };
        };
        const start2 = steps(false, 'look-hand');
        const table3 = start2.map((s) => [facesIn(s, 'seat-a').theirs, facesIn(s, 'seat-b').mine]);
        expect(table3).toEqual([[false, false], [false, true], [false, false], [true, false], [false, false]]);
        const generals = steps(false, 'look-generals').map((s) => {
          // seat-c and seat-d show the same fillers, so only seat-b's own seat and the look are read.
          const view = redactStateForSeat(s, 'seat-a');
          return [JSON.stringify(view.seats[1]).includes('filler-xu-huang'), JSON.stringify(view.pendingChoice ?? null).includes('filler-xu-huang')];
        });
        expect(generals).toEqual([[false, false], [false, false], [false, false], [false, true], [false, false]]);
      });

      it('at a look nothing waits in the queue but steps that name no card', () => {
        for (const s of steps(false, 'look-hand')) expect(JSON.stringify(s.resolutionQueue ?? [])).not.toMatch(/"[ab]\d"|definitionId/);
      });

      it('a hand without a black card looks the same to the others as one with', () => {
        const looking = (red: boolean) => seen(at({ 'seat-b:hand': [red ? card('b1', 'peach', 'heart') : card('b1', 'duel', 'spade')] }));
        for (const viewer of ['seat-c', 'seat-d']) expect(sent(looking(true), viewer)).toEqual(sent(looking(false), viewer));
      });
    });
  });

  describe('Soaring Birds', () => {
    // seat-a (Jiang Qin) and seat-c, both Wu, besiege seat-b; seat-d to seat-f are of other Kingdoms.
    const KINGDOMS: TableOptions['kingdoms'] = { 'seat-a': 'Wu', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Wei', 'seat-e': 'Qun', 'seat-f': 'Wei' };
    const siege = (attacker: string, o: TableOptions = {}) =>
      table(
        { 'seat-d:hand': [card('y1', 'shan', 'heart', 4)], [`${attacker}:hand`]: [card('s', 'sha'), card('du', 'duel', 'spade', 1)], [`${attacker}:equip`]: [card('lb', 'longbow', 'heart', 5)], 'seat-b:hand': [card('x1', 'shan', 'heart', 2), card('x2', 'shan', 'heart', 3)] },
        { seats: 6, owner: attacker, ...o, generals: { 'seat-a': [QIN, 'filler-meng-huo'], ...o.generals }, kingdoms: { ...KINGDOMS, ...o.kingdoms } }
      );
    // How many Shan the Sha of the turn owner needs.
    const needed = (s: GameState, target = 'seat-b') => {
      const first = h.respond(h.play(s, 's', target), target === 'seat-b' ? 'x1' : 'y1');
      return first.pendingResponse ? 2 : 1;
    };

    it.each(['seat-a', 'seat-c'])('a Sha of the besieger %s at the besieged player needs two Shan', (attacker) => {
      for (const pair of [[QIN, 'filler-meng-huo'], ['filler-meng-huo', QIN]] as [string, string][]) {
        const once = h.respond(h.play(siege(attacker, { generals: { 'seat-a': pair } }), 's', 'seat-b'), 'x1');
        expect(once.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
        expect(hp(h.respond(once, 'x2'), 'seat-b')).toBe(4);
        expect(hp(h.pass(once), 'seat-b')).toBe(3);
      }
    });

    it('an outsider’s Sha needs one, and so does a besieger’s at anyone else', () => {
      expect(needed(siege('seat-d'))).toBe(1);
      expect(needed(siege('seat-a'), 'seat-d')).toBe(1);
      expect(needed(siege('seat-c'), 'seat-d')).toBe(1);
    });

    it('needs a siege he is part of, of a player who shows another Kingdom', () => {
      expect(needed(siege('seat-a', { kingdoms: { 'seat-c': 'Wei' } }))).toBe(1);
      expect(needed(siege('seat-a', { kingdoms: { 'seat-b': 'Wu' } }))).toBe(1);
      expect(needed(faceDown(siege('seat-a'), 'seat-b', 'main', 'deputy'))).toBe(1);
      expect(needed(seated(siege('seat-a'), 'seat-b', { allegiance: 'ambitionist' }))).toBe(2);
      // seat-c and seat-e besiege seat-d without him.
      expect(needed(siege('seat-c', { kingdoms: { 'seat-e': 'Wu' } }), 'seat-d')).toBe(1);
    });

    it('does nothing while he is face down, or with fewer than 4 alive', () => {
      expect(needed(faceDown(siege('seat-a'), 'seat-a', 'main'))).toBe(1);
      const dead = (s: GameState, ...seatIds: string[]) => seatIds.reduce((t, id) => seated(t, id, { eliminated: true }), s);
      expect(needed(dead(siege('seat-a'), 'seat-e', 'seat-f'))).toBe(2);
      expect(needed(dead(siege('seat-a'), 'seat-d', 'seat-e', 'seat-f'))).toBe(1);
    });

    it('is at most two, with Lü Bu’s skill beside it', () => {
      let s = h.play(siege('seat-a', { generals: { 'seat-a': [QIN, 'kingdomWars:lu-bu'] } }), 's', 'seat-b');
      s = h.respond(h.respond(s, 'x1'), 'x2');
      expect(s.pendingResponse).toBeNull();
      expect(hp(s, 'seat-b')).toBe(4);
    });

    it('is about Sha alone, not a Duel', () => {
      const s = h.play({ ...siege('seat-a'), zones: siege('seat-a').zones.map((z) => (z.id === 'seat-b:hand' ? { ...z, cards: [card('z', 'sha')] } : z)) }, 'du', 'seat-b');
      expect(h.respond(s, 'z').pendingResponse).toMatchObject({ respondingSeatId: 'seat-a' });
    });

    it('the formation call asks the player beyond a neighbour of another Kingdom, who joins the siege', () => {
      const base = siege('seat-a', { generals: { 'seat-c': ['filler-lu-su', 'filler-sun-ce', false] } });
      const s = { ...base, seats: base.seats.map((x) => (x.id === 'seat-c' ? x : { ...x, allegiance: 'kingdom' as const })) };
      expect(needed(s)).toBe(1);
      const asked = k.useSkill(s, 'seat-a', birds);
      expect(isFormationCallChoice(asked.pendingChoice!)).toBe(true);
      expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-c', reason: { abilityId: birds } });
      const joined = k.choose(asked, FORMATION_CALL_OPTIONS.main);
      expect(offered(joined, 'seat-a', birds)).toBe(false);
      expect(needed(joined)).toBe(2);
      // Each of his skills has its own limit.
      expect(offered(joined, 'seat-a', candour)).toBe(true);
      expect(offered(faceDown(s, 'seat-a', 'main'), 'seat-a', birds)).toBe(false);
    });
  });
});

describe('Kingdom Wars Xu Sheng, Decoy Walls', () => {
  const XU = 'kingdomWars:xu-sheng';
  const id = 'kingdomWars:decoy-walls';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const k = harness(kwMode);
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const faceDown = (s: GameState, seatId: string): GameState => {
    const { main, deputy } = s.seats.find((x) => x.id === seatId)!.generals!;
    return seated(s, seatId, { generals: { main: { ...main, revealed: false }, deputy: { ...deputy!, revealed: false } } });
  };
  // seat-b has the turn and a Sha. Xu Sheng (seat-a) and seat-c, both Wu, sit next to it; seat-d is a foe.
  const at = (cards: Cards = {}, o: TableOptions = {}) =>
    table(
      { 'seat-b:hand': [card('s', 'sha')], 'seat-b:equip': [card('lb', 'longbow', 'heart', 5)], 'seat-a:hand': [card('a1', 'peach', 'heart')], 'seat-c:hand': [card('c1', 'peach', 'heart')], drawPile: pile, ...cards },
      { owner: 'seat-b', ...o, generals: { 'seat-a': [XU, 'filler-meng-huo'], ...o.generals }, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Qun', ...o.kingdoms } }
    );
  const asks = (s: GameState) => (askedAbout(s) === id && s.pendingChoice?.verb === 'use' && s.pendingChoice.reason.kind === 'ability' ? (s.pendingChoice.reason.targetSeatId ?? null) : null);
  const wallsLog = (s: GameState) => abilityLog(s).flatMap((e) => (e.kind === 'AbilityUsedEvent' && e.abilityId === id ? [[e.outcome, e.targetSeatId]] : []));

  it('is a General of 4 HP with the skill in either slot, and Ding Feng’s partner', () => {
    for (const pair of [[XU, 'filler-meng-huo'], ['filler-meng-huo', XU]] as [string, string][]) {
      expect(skillsInPlay(table({}, { generals: { 'seat-a': pair } }), 'seat-a', registry).map((x) => x.skill.id)).toEqual([id]);
      expect(asks(h.play(at({}, { generals: { 'seat-a': pair } }), 's', 'seat-c'))).toBe('seat-c');
    }
    expect(registry.generals.get(XU)).toMatchObject({ kingdom: 'Wu', maxHp: 4, gender: 'male', pack: 'formation' });
    expect(areSynergisticPartners('xu-sheng', 'ding-feng')).toBe(true);
  });

  it.each(['seat-a', 'seat-c'])('asks him about a Sha at %s, who draws 1, must discard 1 of their choice, then is asked for a Shan', (target) => {
    const asked = h.play(at(), 's', target);
    expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use' });
    expect(asks(asked)).toBe(target);
    const own = target === 'seat-a' ? 'a1' : 'c1';
    const picking = h.use(asked);
    expect(picking.pendingResponse).toBeNull();
    expect(picking.pendingSelection).toMatchObject({ seatId: target, of: 'cards', eligibleIds: [own, 'd1'], min: 1, max: 1 });
    expect(() => h.cancel(picking)).toThrow();
    expect(h.legal(picking, target).some((a) => a.kind === 'CancelSelectionAction')).toBe(false);
    const s = h.select(picking, own);
    expect(handIds(s, target)).toEqual(['d1']);
    expect(ids(s, 'discardPile')).toContain(own);
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: target, allowedCardIds: ['shan'] });
    expect(wallsLog(s)).toEqual([['used', target]]);
    // The Shan it drew works, and nothing asks him again.
    expect(hp(h.respond(s, 'd1'), target)).toBe(4);
    const hit = h.pass(s);
    expect(hp(hit, target)).toBe(3);
    expect(askedAbout(hit)).toBeNull();
  });

  it('declined, the Sha goes on and he is not asked again', () => {
    const s = h.decline(h.play(at(), 's', 'seat-c'));
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
    expect(handIds(s, 'seat-c')).toEqual(['c1']);
    expect(wallsLog(s)).toEqual([]);
  });

  it('the discard cannot be left out by a timeout', () => {
    const picking = h.use(h.play(at(), 's', 'seat-c'));
    const [action] = defaultActionsFor(picking, h.legal(picking, 'seat-c'), registry);
    expect(action).toMatchObject({ kind: 'SelectAction', ids: ['c1'] });
  });

  it('works on a Sha from his own Kingdom, and on his own', () => {
    expect(asks(h.play(at({ 'seat-c:hand': [card('cs', 'sha')] }, { owner: 'seat-c', kingdoms: { 'seat-b': 'Wu' } }), 'cs', 'seat-b'))).toBe('seat-b');
    expect(asks(h.play(at({ 'seat-a:hand': [card('as', 'sha')] }, { owner: 'seat-a', kingdoms: { 'seat-b': 'Wu' } }), 'as', 'seat-b'))).toBe('seat-b');
  });

  it('leaves out a foe, a player with no Kingdom shown and an Ambitionist; as one himself, he keeps it for himself', () => {
    expect(h.play(at(), 's', 'seat-d').pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
    expect(h.play(faceDown(at(), 'seat-c'), 's', 'seat-c').pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
    expect(h.play(seated(at(), 'seat-c', { allegiance: 'ambitionist' }), 's', 'seat-c').pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
    const alone = seated(at(), 'seat-a', { allegiance: 'ambitionist' });
    expect(h.play(alone, 's', 'seat-c').pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
    expect(asks(h.play(alone, 's', 'seat-a'))).toBe('seat-a');
  });

  it('does nothing once he is out', () => {
    expect(h.play(seated(at(), 'seat-a', { eliminated: true }), 's', 'seat-c').pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
  });

  it('comes before the Armor: without Black Shield the black Sha asks for a Shan, with it kept it does nothing', () => {
    const picking = h.use(h.play(at({ 'seat-c:equip': [card('bs', 'black-shield', 'club', 2)] }), 's', 'seat-c'));
    expect(picking.pendingSelection!.eligibleIds).toEqual(['c1', 'd1', 'bs']);
    expect(h.select(picking, 'bs').pendingResponse).toMatchObject({ respondingSeatId: 'seat-c', allowedCardIds: ['shan'] });
    const kept = h.select(picking, 'd1');
    expect(kept.pendingResponse).toBeNull();
    expect(hp(kept, 'seat-c')).toBe(4);
  });

  it('with no card at all after the draw, the Sha goes on', () => {
    // Reached only when a rule keeps the draw away (an empty pile is made up anew), so the step is run by itself.
    const owner = { kind: 'general' as const, seatId: 'seat-a', slot: 'main' as const, skillId: id };
    const sha = { as: 'sha', colour: 'black' as const, physical: [] };
    const s = h.run(at({ 'seat-c:hand': [] }), [skillStep(owner, 'discard', { target: 'seat-c' }), cardStep('sha-armor', sha, 'seat-b', { kind: 'seat', seatId: 'seat-c' })]);
    expect(s.pendingSelection ?? null).toBeNull();
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
  });

  it('asks about each target of one Sha on its own', () => {
    const sha = { as: 'sha', colour: 'black' as const, physical: [card('s', 'sha')] };
    let s = h.run(at(), [cardStep('sha-use', sha, 'seat-b', { kind: 'seat', seatId: 'seat-c' }, { picked: ['seat-a', 'seat-d'] })]);
    expect(asks(s)).toBe('seat-c');
    s = h.pass(h.select(h.use(s), 'c1'));
    s = h.pass(s); // seat-d, a foe: straight to the Shan
    expect(asks(s)).toBe('seat-a');
    s = h.pass(h.decline(s));
    expect(['seat-a', 'seat-c', 'seat-d'].map((x) => hp(s, x))).toEqual([3, 3, 3]);
    expect(wallsLog(s)).toEqual([['used', 'seat-c']]);
  });

  it.each(['sha', 'fire-attack', 'lightning-attack'])('works on a %s', (sha) => {
    expect(asks(h.play(at({ 'seat-b:hand': [card('s', sha)] }), 's', 'seat-c'))).toBe('seat-c');
  });

  it('works on a converted Sha and one with no card, and not on a Duel', () => {
    const saint = at({ 'seat-b:hand': [card('r', 'peach', 'heart')] }, { generals: { 'seat-b': ['kingdomWars:guan-yu', 'filler-meng-huo'] } });
    expect(asks(h.select(h.convert(saint, 'seat-b', 'fighting-saint', 'seat-c'), 'r'))).toBe('seat-c');
    expect(asks(h.run(at(), [cardStep('sha-use', { as: 'sha', colour: 'none', physical: [] }, 'seat-b', { kind: 'seat', seatId: 'seat-c' })]))).toBe('seat-c');
    expect(askedAbout(h.play(at({ 'seat-b:hand': [card('du', 'duel')] }), 'du', 'seat-c'))).toBeNull();
  });

  describe('a Sha moved by Da Qiao', () => {
    // seat-c is Da Qiao; the Sha may go from her to seat-d.
    const qiao = (o: TableOptions = {}, cards: Cards = {}) => at(cards, { ...o, generals: { 'seat-c': ['kingdomWars:da-qiao', 'filler-meng-huo'], ...o.generals }, kingdoms: { 'seat-d': 'Wu', ...o.kingdoms } });
    const move = (s: GameState, cardId: string, to: string) => h.choose(h.select(h.use(s), cardId), to);

    it('asks about the new target, though the first was asked about, and once only', () => {
      let s = h.play(qiao(), 's', 'seat-c');
      expect(asks(s)).toBe('seat-c');
      s = h.select(h.use(s), 'c1');
      expect(askedAbout(s)).toBe('displace');
      s = move(s, 'd1', 'seat-d');
      expect(asks(s)).toBe('seat-d');
      const used = h.select(h.use(s), 'd2');
      expect(used.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
      expect(wallsLog(used)).toEqual([['used', 'seat-c'], ['used', 'seat-d']]);
      const declined = h.decline(s);
      expect(declined.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
      expect(asks(h.pass(declined))).toBeNull();
    });

    it('asks in a game saved at her pick, in the form it was always stored in, and resumed', () => {
      const pick = h.select(h.use(h.decline(h.play(qiao(), 's', 'seat-c'))), 'c1');
      const stored = JSON.stringify(pick);
      expect(stored).toContain('"then":"sha-armor"');
      expect(stored).not.toContain('sha-moved');
      const s = h.choose(JSON.parse(stored) as GameState, 'seat-d');
      expect(asks(s)).toBe('seat-d');
      expect(h.select(h.use(s), 'd1').pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
    });

    it('comes before the new target’s Armor too', () => {
      const s = move(h.decline(h.play(qiao({}, { 'seat-d:equip': [card('bs', 'black-shield', 'club', 2)] }), 's', 'seat-c')), 'c1', 'seat-d');
      expect(h.select(h.use(s), 'bs').pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
      expect(h.select(h.use(s), 'd1').pendingResponse).toBeNull();
    });

    it('asks about himself when a foe moves it to him, and about nobody when it goes to a foe', () => {
      // seat-d is the foe Da Qiao, next to seat-a.
      const foe = at({ 'seat-d:hand': [card('x', 'peach', 'heart')] }, { generals: { 'seat-d': ['kingdomWars:da-qiao', 'filler-meng-huo'] } });
      expect(asks(move(h.play(foe, 's', 'seat-d'), 'x', 'seat-a'))).toBe('seat-a');
      const toFoe = move(h.decline(h.play(qiao({ kingdoms: { 'seat-d': 'Qun' } }), 's', 'seat-c')), 'c1', 'seat-d');
      expect(toFoe.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
    });

    it('lets no other skill of the targeting moment act again', () => {
      const s = h.play(qiao({ generals: { 'seat-b': ['kingdomWars:ma-chao', 'filler-meng-huo'] } }), 's', 'seat-c');
      const moved = move(h.decline(h.decline(s)), 'c1', 'seat-d');
      expect(asks(moved)).toBe('seat-d');
      expect(h.decline(moved).pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
    });
  });

  it('face down, using it reveals him alone first; made an Ambitionist by it, he helps only himself', () => {
    const shown = h.use(h.play(faceDown(at(), 'seat-a'), 's', 'seat-c'));
    expect(shown.seats[0].generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
    expect(shown.pendingSelection).toMatchObject({ seatId: 'seat-c' });

    // seat-c and seat-d already hold both places of Wu.
    const full = ['seat-c', 'seat-d'].reduce((t, x) => seated(t, x, { allegiance: 'kingdom' }), at({}, { kingdoms: { 'seat-d': 'Wu' } }));
    const asked = (target: string) => k.use(k.play(faceDown(full, 'seat-a'), 's', target));
    const mate = asked('seat-c');
    expect(mate.seats[0]).toMatchObject({ allegiance: 'ambitionist' });
    expect(mate.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
    expect(handIds(mate, 'seat-c')).toEqual(['c1']);
    expect(wallsLog(mate)).toEqual([]);
    expect(asked('seat-a').pendingSelection).toMatchObject({ seatId: 'seat-a', reason: { abilityId: id } });
  });

  describe('secrecy', () => {
    const sent = (s: GameState, viewer: string) => JSON.parse(JSON.stringify([redactStateForSeat(s, viewer), redactEventsForSeat(s, s.log, viewer)]));

    it('nobody else learns who he is from the ask, nor from a Don’t, even while the Sha still waits at the target', () => {
      // seat-c is Da Qiao, asked after him while his Don't is still marked on the paused Sha.
      const asked = h.play(faceDown(at({}, { generals: { 'seat-c': ['kingdomWars:da-qiao', 'filler-meng-huo'] } }), 'seat-a'), 's', 'seat-c');
      expect(asks(asked)).toBe('seat-c');
      const declined = h.decline(asked);
      expect(askedAbout(declined)).toBe('displace');
      for (const s of [asked, declined, h.decline(declined)]) {
        for (const viewer of ['seat-b', 'seat-c', 'seat-d']) expect(JSON.stringify(sent(s, viewer))).not.toMatch(/decoy-walls|xu-sheng/);
      }
    });

    it('nobody else learns which hand cards the target chooses from, or drew', () => {
      // The same game with other faces under the same card ids.
      const steps = (other: boolean) => {
        const cards: Cards = { 'seat-c:hand': [other ? card('c1', 'duel', 'spade', 1) : card('c1', 'peach', 'heart')], drawPile: [other ? card('d1', 'wine', 'club', 9) : pile[0], ...pile.slice(1)] };
        const asked = h.play(at({ ...cards, 'seat-c:equip': [card('w', 'crossbow', 'diamond', 1)] }), 's', 'seat-c');
        const picking = h.use(asked);
        return [asked, picking, h.select(picking, 'w')];
      };
      const two = steps(true);
      steps(false).forEach((s, i) => {
        for (const viewer of ['seat-a', 'seat-b', 'seat-d']) {
          expect(sent(s, viewer)).toEqual(sent(two[i], viewer));
          expect(JSON.stringify([sent(s, viewer)[0].pendingSelection ?? null, sent(s, viewer)[0].resolutionQueue ?? null])).not.toMatch(/"(c1|d1)"/);
        }
      });
    });
  });
});

// A stand-in who must lose 1 HP whenever a card of his is discarded.
registry.generals.set('t-frail', {
  id: 't-frail', kingdom: 'Shu', maxHp: 4, gender: 'male',
  skills: [{
    id: 't-frail', compulsory: true,
    triggers: [on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (_state, event, owner) => event.fromZoneId.startsWith(`${owner.seatId}:`) && event.toZoneId === 'discardPile',
      effect: (_state, _event, owner) => [{ kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: 't-frail' }],
    })],
  }],
});

describe('Kingdom Wars Chen Wu and Dong Xi', () => {
  const PAIR = 'kingdomWars:chen-wu-and-dong-xi';
  const shackles = 'kingdomWars:shared-shackles';
  const fight = 'kingdomWars:fight-to-the-death';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const k = harness(kwMode);
  const iron = card('ia', 'iron-armor', 'club', 2);
  const bow = (id: string) => card(id, 'crossbow', 'diamond', 1);
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const chain = (s: GameState, ...seatIds: string[]) => seatIds.reduce((t, id) => seated(t, id, { chained: true }), s);
  const chained = (s: GameState) => s.seats.filter((x) => x.chained).map((x) => x.id);
  const at = (cards: Cards = {}, o: TableOptions = {}) => table({ drawPile: pile, ...cards }, { ...o, generals: { 'seat-a': [PAIR, 'filler-meng-huo'], ...o.generals }, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun', ...o.kingdoms } });
  const faceDown = (s: GameState): GameState => {
    const { main, deputy } = s.seats[0].generals!;
    return seated(s, 'seat-a', { generals: { main: { ...main, revealed: false }, deputy: { ...deputy!, revealed: false } } });
  };
  const sent = (s: GameState, viewer: string) => JSON.parse(JSON.stringify([redactStateForSeat(s, viewer), redactEventsForSeat(s, s.log, viewer)]));

  it('is a General of 4 HP with both skills in either slot, and nobody’s partner', () => {
    for (const pair of [[PAIR, 'filler-meng-huo'], ['filler-meng-huo', PAIR]] as [string, string][]) {
      const s = at({ 'seat-a:hand': [card('a1', 'shan')] }, { generals: { 'seat-a': pair } });
      expect(skillsInPlay(s, 'seat-a', registry).map((x) => x.skill.id)).toEqual([shackles, fight]);
      expect(offered(s, 'seat-a', shackles)).toBe(true);
      expect(askedAbout(k.act(chain(s, 'seat-a'), { kind: 'EndPhaseAction', seatId: 'seat-a' }))).toBe(fight);
    }
    expect(registry.generals.get(PAIR)).toMatchObject({ kingdom: 'Wu', maxHp: 4, gender: 'male', pack: 'momentum' });
  });

  describe('Shared Shackles', () => {
    const picks = (s: GameState) => h.useSkill(s, 'seat-a', shackles).pendingSelection!.eligibleIds;
    const use = (s: GameState, target: string) => h.select(h.useSkill(s, 'seat-a', shackles), target);
    const toggles = (s: GameState) => s.log.flatMap((e) => (e.kind === 'ChainToggledEvent' ? [[e.seatId, e.chained]] : []));

    it('chains another player, then himself', () => {
      const s = use(at(), 'seat-c');
      expect(toggles(s)).toEqual([['seat-c', true], ['seat-a', true]]);
      expect(chained(s)).toEqual(['seat-a', 'seat-c']);
    });

    it('is offered once per Play Phase, anew in another one of the same turn; a Cancel spends nothing', () => {
      const picking = h.useSkill(at(), 'seat-a', shackles);
      expect(offered(h.cancel(picking), 'seat-a', shackles)).toBe(true);
      const s = h.select(picking, 'seat-b');
      expect(offered(s, 'seat-a', shackles)).toBe(false);
      expect(offered({ ...s, turn: { ...s.turn, phaseUses: {} } }, 'seat-a', shackles)).toBe(true);
    });

    it('chained already, he stays so: it never frees him', () => {
      const s = use(chain(at(), 'seat-a'), 'seat-b');
      expect(toggles(s)).toEqual([['seat-b', true]]);
      expect(chained(s)).toEqual(['seat-a', 'seat-b']);
    });

    it('is for a living player who is not chained yet, and not for himself', () => {
      expect(picks(chain(at(), 'seat-b'))).toEqual(['seat-c', 'seat-d']);
      expect(picks(seated(at(), 'seat-b', { eliminated: true }))).toEqual(['seat-c', 'seat-d']);
      expect(offered(chain(at(), 'seat-b', 'seat-c', 'seat-d'), 'seat-a', shackles)).toBe(false);
      expect(offered(at({}, { owner: 'seat-b' }), 'seat-a', shackles)).toBe(false);
    });

    it('leaves out a wearer of Iron Armor who cannot be chained, but not one of a big Kingdom', () => {
      expect(picks(at({ 'seat-c:equip': [iron] }, { kingdoms: { 'seat-b': 'Qun' } }))).toEqual(['seat-b', 'seat-d']);
      expect(picks(at({ 'seat-c:equip': [iron] }, { kingdoms: { 'seat-b': 'Shu' } }))).toEqual(['seat-b', 'seat-c', 'seat-d']);
    });

    it('in his own Iron Armor he may use it: the other is chained and he is not', () => {
      const s = use(at({ 'seat-a:equip': [iron] }, { kingdoms: { 'seat-b': 'Qun' } }), 'seat-c');
      expect(chained(s)).toEqual(['seat-c']);
      expect(abilityLog(s)).toMatchObject([{ abilityId: shackles, outcome: 'used' }, { abilityId: 'iron-armor', outcome: 'not-chained', owner: { seatId: 'seat-a' } }]);
    });

    it('face down, using it reveals him; if that makes his Kingdom big, Iron Armor still refuses the chain, and he is chained', () => {
      const s = faceDown(at({ 'seat-c:equip': [iron] }, { kingdoms: { 'seat-b': 'Wu' } }));
      expect(picks(s)).toContain('seat-c');
      const done = k.select(k.useSkill(s, 'seat-a', shackles), 'seat-c');
      expect(done.seats[0].generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(chained(done)).toEqual(['seat-a']);
    });
  });

  describe('Fight to the Death', () => {
    const endPlay = (s: GameState) => k.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    const two = { 'seat-a:hand': [card('a1', 'shan'), card('a2', 'peach', 'heart')], 'seat-b:hand': [card('b1', 'shan'), card('b2', 'sha')], 'seat-b:equip': [bow('b3')] };
    const asks = (s: GameState) => askedAbout(s) === fight && s.pendingChoice?.verb === 'use';
    const begin = (cards: Cards = two, others = ['seat-b'], o: TableOptions = {}) => k.use(endPlay(chain(at(cards, o), 'seat-a', ...others)));

    it('is asked in his End Phase; he picks his own card, seeing his hand, then one of the other’s, unseen or worn', () => {
      const asked = endPlay(chain(at({ ...two, 'seat-a:equip': [bow('a3')], 'seat-b:judgment': [card('b4', 'capture')] }), 'seat-a', 'seat-b'));
      expect([asked.phase, asks(asked)]).toEqual(['End', true]);
      let s = k.use(asked);
      expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'cards', eligibleIds: ['a1', 'a2', 'a3'], min: 1, max: 1, reason: { abilityId: fight } });
      expect(() => k.cancel(s)).toThrow();
      s = k.select(s, 'a3');
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'discard', reason: { abilityId: fight, targetSeatId: 'seat-b' } });
      // Not the card in the Judgment slot.
      expect(s.pendingChoice!.options.map((o) => o.shows)).toEqual([{ kind: 'hidden-hand', seatId: 'seat-b', count: 2 }, { kind: 'card', card: bow('b3') }]);
      const worn = k.choose(s, 'b3');
      expect(ids(worn, 'discardPile')).toEqual(expect.arrayContaining(['a3', 'b3']));
      expect(handIds(worn, 'seat-b')).toEqual(expect.arrayContaining(['b1', 'b2']));
      const unseen = k.choose(s, 'hand');
      expect(ids(unseen, 'discardPile').filter((id) => id === 'b1' || id === 'b2')).toHaveLength(1);
      expect(ids(unseen, 'seat-b:equip')).toEqual(['b3']);
      // Once: the End Phase goes on.
      expect(askedAbout(worn)).toBeNull();
      expect(chained(worn)).toEqual(['seat-a', 'seat-b']);
      expect(abilityLog(worn)).toMatchObject([{ abilityId: fight, outcome: 'used' }]);
    });

    it('Don’t discards nothing', () => {
      const s = k.decline(endPlay(chain(at(two), 'seat-a', 'seat-b')));
      expect(ids(s, 'discardPile')).toEqual([]);
      expect(abilityLog(s)).toEqual([]);
    });

    it('is not asked unless he is chained and a chained player has a card in hand or worn', () => {
      expect(asks(endPlay(chain(at(two), 'seat-b')))).toBe(false);
      expect(asks(endPlay(chain(at({ 'seat-c:hand': [card('c1', 'sha')], 'seat-b:judgment': [card('b4', 'capture')] }), 'seat-a', 'seat-b')))).toBe(false);
      expect(asks(endPlay(chain(at({ 'seat-b:hand': [card('b1', 'sha')] }), 'seat-a', 'seat-b')))).toBe(true);
      // Alone and chained, he may still throw off a card of his own.
      expect(asks(endPlay(chain(at(two), 'seat-a')))).toBe(true);
      // Another player's End Phase is not his.
      expect(asks(k.act(chain(at(two, { owner: 'seat-b' }), 'seat-a', 'seat-b'), { kind: 'EndPhaseAction', seatId: 'seat-b' }))).toBe(false);
    });

    it('does nothing when, between the ask and Use, he was unchained or nobody chained holds a card any more', () => {
      const asked = endPlay(chain(at({ 'seat-b:hand': [card('b1', 'sha')] }), 'seat-a', 'seat-b'));
      expect(asks(asked)).toBe(true);
      const emptied: GameState = { ...asked, zones: asked.zones.map((z) => (z.id === 'seat-b:hand' ? { ...z, cards: [] } : z)) };
      for (const changed of [seated(asked, 'seat-a', { chained: undefined }), emptied]) {
        const s = k.use(changed);
        expect([askedAbout(s), abilityLog(s), ids(s, 'discardPile')]).toEqual([null, [], []]);
      }
    });

    it('goes round every chained player in turn order from him, allies too, and skips one without cards and the unchained', () => {
      const cards = { 'seat-b:equip': [bow('b1')], 'seat-c:hand': [card('c1', 'sha')], 'seat-d:equip': [bow('d1')], 'seat-e:hand': [card('e1', 'sha')] };
      let s = begin(cards, ['seat-b', 'seat-d', 'seat-e', 'seat-f'], { seats: 6, kingdoms: { 'seat-b': 'Wu' } });
      // He has no card himself, so seat-b, his ally, comes first; there is no way to leave it out.
      expect(s.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-b' }, options: [{ id: 'b1' }] });
      s = k.choose(s, 'b1');
      expect(s.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-d' } });
      s = k.choose(s, 'd1');
      // An unseen hand and nothing else: nothing to choose.
      expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['b1', 'd1', 'e1']));
      expect(handIds(s, 'seat-c')).toEqual(['c1']);
    });

    it('the time running out picks for him, and never leaves a player out', () => {
      const own = begin();
      const timedOut = (s: GameState) => k.act(s, defaultActionsFor(s, k.legal(s, 'seat-a'), registry)![0]);
      const theirs = timedOut(own);
      expect(theirs.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-b' } });
      expect(ids(timedOut(theirs), 'discardPile')).toHaveLength(2);
    });

    it('a player who dies on losing a card does not stop the rest, nor does one who died or was freed before their turn', () => {
      const cards = { 'seat-b:equip': [bow('b1')], 'seat-c:equip': [bow('c1')], 'seat-d:equip': [bow('d1')] };
      let s = begin(cards, ['seat-b', 'seat-c', 'seat-d'], { hp: { 'seat-b': 1 }, generals: { 'seat-b': ['t-frail', 'filler-dong-zhuo'] } });
      s = k.choose(s, 'b1');
      for (let i = 0; i < 4 && s.pendingResponse; i++) s = k.pass(s);
      expect(s.seats[1].eliminated).toBe(true);
      expect(s.pendingChoice).toMatchObject({ reason: { abilityId: fight, targetSeatId: 'seat-c' } });

      const freed = k.choose(seated(begin(cards, ['seat-b', 'seat-c', 'seat-d']), 'seat-c', { chained: undefined }), 'b1');
      expect(freed.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-d' } });
      const gone = k.choose(seated(begin(cards, ['seat-b', 'seat-c', 'seat-d']), 'seat-c', { eliminated: true }), 'b1');
      expect(gone.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-d' } });
      // Chained only after he used it: not one of them.
      const late = k.choose(chain(begin(cards, ['seat-b']), 'seat-c'), 'b1');
      expect(ids(late, 'seat-c:equip')).toEqual(['c1']);
      expect(askedAbout(late)).toBeNull();
    });

    it('if he dies of losing his own card, the others keep theirs', () => {
      let s = begin({ ...two, 'seat-a:hand': [card('a1', 'shan')] }, ['seat-b'], { hp: { 'seat-a': 1 }, generals: { 'seat-a': [PAIR, 't-frail'] } });
      s = k.select(s, 'a1');
      for (let i = 0; i < 4 && s.pendingResponse; i++) s = k.pass(s);
      expect(s.seats[0].eliminated).toBe(true);
      expect(askedAbout(s)).toBeNull();
      expect(handIds(s, 'seat-b')).toEqual(expect.arrayContaining(['b1', 'b2']));
    });

    it('face down, the ask reveals him alone; nobody else learns from it, nor from a Don’t, who he is', () => {
      const asked = endPlay(faceDown(chain(at(two), 'seat-a', 'seat-b')));
      expect(asks(asked)).toBe(true);
      for (const s of [asked, k.decline(asked)]) {
        for (const viewer of ['seat-b', 'seat-c', 'seat-d']) expect(JSON.stringify(sent(s, viewer))).not.toMatch(/fight-to-the-death|chen-wu/);
      }
      const used = k.use(asked);
      expect(used.seats[0].generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(used.pendingSelection).toMatchObject({ seatId: 'seat-a' });
    });

    it('nobody learns a hand card he chooses from or takes one of, in any step', () => {
      // The same game with other faces under the same card ids; only worn cards are discarded.
      const steps = (other: boolean) => {
        const face = (id: string) => (other ? card(id, 'duel', 'spade', 1) : card(id, 'peach', 'heart'));
        const cards = { 'seat-a:hand': [face('a1'), face('a2')], 'seat-a:equip': [bow('a3')], 'seat-b:hand': [face('b1'), face('b2')], 'seat-b:equip': [bow('b3')] };
        const own = begin(cards);
        const theirs = k.select(own, 'a3');
        return [own, theirs, k.choose(theirs, 'b3')];
      };
      const others = steps(true);
      steps(false).forEach((s, i) => {
        for (const viewer of ['seat-c', 'seat-d']) {
          expect(sent(s, viewer)).toEqual(sent(others[i], viewer));
          expect(JSON.stringify([sent(s, viewer)[0].pendingSelection ?? null, sent(s, viewer)[0].pendingChoice ?? null, sent(s, viewer)[0].resolutionQueue ?? null])).not.toMatch(/"(a1|a2|b1|b2)"/);
        }
      });
      // He himself does not see the other's hand either.
      expect(JSON.stringify(sent(steps(false)[1], 'seat-a')[0].pendingChoice)).not.toMatch(/"(b1|b2)"/);
    });
  });
});

describe('Kingdom Wars Sun Ce', () => {
  const CE = 'kingdomWars:sun-ce';
  const passion = 'kingdomWars:passion';
  const eagle = 'kingdomWars:eagles-flight';
  const soul = 'kingdomWars:fallen-soul';
  const FILLER = 'filler-meng-huo';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const k = harness(kwMode);
  const of = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!;
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const faceDown = (s: GameState, seatId: string, ...slots: ('main' | 'deputy')[]): GameState => {
    const generals = { ...of(s, seatId).generals! };
    for (const slot of slots) generals[slot] = { ...generals[slot]!, revealed: false };
    return seated(s, seatId, { generals });
  };
  const at = (cards: Cards = {}, o: TableOptions = {}) =>
    table({ drawPile: pile, ...cards }, { ...o, generals: { 'seat-a': [CE, FILLER], ...o.generals }, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun', ...o.kingdoms } });
  const sent = (s: GameState, viewer: string) => JSON.parse(JSON.stringify([redactStateForSeat(s, viewer), redactEventsForSeat(s, s.log, viewer)]));
  const outcomes = (s: GameState) => abilityLog(s).flatMap((e) => (e.kind === 'AbilityUsedEvent' ? [[e.abilityId, e.outcome]] : []));
  const asks = (s: GameState, id: string) => askedAbout(s) === id && s.pendingChoice?.verb === 'use';
  const others = ['seat-b', 'seat-c', 'seat-d'];

  it('is a Wu General of 4 HP; Fallen Soul exists in the Deputy slot alone, where he counts half an HP less', () => {
    expect(registry.generals.get(CE)).toMatchObject({ kingdom: 'Wu', maxHp: 4, gender: 'male', pack: 'momentum' });
    expect(registry.generals.get(CE)!.skills.map((x) => [x.id, x.slotOnly, x.halfHpCost, x.compulsory])).toEqual([[passion, undefined, undefined, undefined], [eagle, undefined, undefined, undefined], [soul, 'deputy', true, undefined]]);
    const held = (pair: [string, string]) => skillsInPlay(at({}, { generals: { 'seat-a': pair } }), 'seat-a', registry).map((x) => x.skill.id);
    expect(held([CE, FILLER])).toEqual([passion, eagle]);
    expect(held([FILLER, CE])).toEqual([passion, eagle, soul]);
    const [ce, jian, yu] = [CE, 'kingdomWars:sun-jian', 'kingdomWars:zhou-yu'].map((id) => registry.generals.get(id)!);
    // Sums before halving: 4 + 4, 4 + 3, 3 + 3.
    expect([pairHpSum(ce, jian), pairHpSum(jian, ce), pairHpSum(ce, yu), pairHpSum(yu, ce)]).toEqual([8, 7, 7, 6]);
  });

  it('is the partner of Zhou Yu, Taishi Ci and Da Qiao, both ways', () => {
    for (const id of ['zhou-yu', 'taishi-ci', 'da-qiao']) {
      expect([areSynergisticPartners('sun-ce', id), areSynergisticPartners(id, 'sun-ce')]).toEqual([true, true]);
    }
    expect(areSynergisticPartners('sun-ce', 'sun-jian')).toBe(false);
  });

  describe('Passion', () => {
    const red = card('r', 'sha', 'heart');
    const theirs = (...cards: ReturnType<typeof card>[]) => at({ 'seat-b:hand': cards }, { owner: 'seat-b' });
    const drawn = (s: GameState) => handIds(s, 'seat-a').filter((id) => id.startsWith('d'));

    it.each([['red Sha', red], ['red Fire Attack', card('r', 'fire-attack', 'diamond')], ['black Duel', card('r', 'duel')]])('he may draw 1 when he uses a %s, before anyone answers', (_name, used) => {
      const asked = k.play(at({ 'seat-a:hand': [used] }), 'r', 'seat-b');
      expect([asks(asked, passion), asked.pendingResponse]).toEqual([true, null]);
      const s = k.use(asked);
      expect([drawn(s), outcomes(s), s.pendingResponse?.respondingSeatId]).toEqual([['d1'], [[passion, 'drew']], 'seat-b']);
      const none = k.decline(asked);
      expect([drawn(none), outcomes(none), none.pendingResponse?.respondingSeatId]).toEqual([[], [], 'seat-b']);
    });

    it.each([['red Sha', red], ['black Duel', card('r', 'duel')]])('he may draw 1 when he becomes the target of a %s, before he answers', (_name, used) => {
      const asked = k.play(theirs(used), 'r', 'seat-a');
      expect([asks(asked, passion), asked.pendingResponse]).toEqual([true, null]);
      const s = k.use(asked);
      expect([drawn(s), s.pendingResponse?.respondingSeatId]).toEqual([['d1'], 'seat-a']);
      const hit = k.pass(k.decline(asked));
      expect([drawn(hit), hp(hit, 'seat-a'), askedAbout(hit)]).toEqual([[], 3, null]);
    });

    it('not for a black Sha, another Tool, or cards between other players', () => {
      expect(askedAbout(k.play(at({ 'seat-a:hand': [card('b', 'sha')] }), 'b', 'seat-b'))).toBeNull();
      expect(askedAbout(k.play(theirs(card('b', 'sha')), 'b', 'seat-a'))).toBeNull();
      expect(askedAbout(k.play(at({ 'seat-a:hand': [card('b', 'barbarians')] }), 'b'))).toBeNull();
      expect(askedAbout(k.play(theirs(red), 'r', 'seat-c'))).toBeNull();
    });

    it('a converted Sha counts by the colour of its cards: one red, or two; not one of each', () => {
      const saint = at({ 'seat-a:hand': [card('p', 'peach', 'heart')] }, { generals: { 'seat-a': [CE, 'kingdomWars:guan-yu'] } });
      const action = k.legal(saint, 'seat-a').find((a) => a.kind === 'UseConversionAction' && a.targets.some((t) => t.seatId === 'seat-b'));
      expect(asks(k.select(k.act(saint, action!), 'p'), passion)).toBe(true);
      const spear = (suits: ['heart' | 'spade', 'heart' | 'spade']) => {
        const s = at({ 'seat-a:hand': suits.map((suit, i) => card(`p${i}`, 'shan', suit)), 'seat-a:equip': [card('sp', 'serpent-spear', 'spade', 12)] });
        return k.select(k.convert(s, 'seat-a', 'serpent-spear', 'seat-b'), 'p0', 'p1');
      };
      expect(asks(spear(['heart', 'heart']), passion)).toBe(true);
      expect(askedAbout(spear(['heart', 'spade']))).toBeNull();
    });

    it('once for a card at 2 targets, used by him or with him among them', () => {
      const cards = { 'seat-a:hand': [red], 'seat-a:equip': [card('ss', 'sky-scorcher', 'diamond', 12)] };
      const own = k.act(at(cards, { seats: 4 }), { kind: 'PlayCardAction', seatId: 'seat-a', cardInstanceId: 'r', targets: ['seat-b', 'seat-d'].map((seatId) => ({ kind: 'seat' as const, seatId })) });
      const end = k.pass(k.pass(k.use(own)));
      expect([drawn(end), hp(end, 'seat-b'), hp(end, 'seat-d'), askedAbout(end)]).toEqual([['d1'], 3, 3, null]);
      const foe = k.act(at({ 'seat-b:hand': [red], 'seat-b:equip': cards['seat-a:equip'] }, { owner: 'seat-b' }), { kind: 'PlayCardAction', seatId: 'seat-b', cardInstanceId: 'r', targets: ['seat-c', 'seat-a'].map((seatId) => ({ kind: 'seat' as const, seatId })) });
      // Before the first target answers.
      expect([asks(foe, passion), foe.pendingResponse]).toEqual([true, null]);
      const done = k.pass(k.pass(k.use(foe)));
      expect([drawn(done), askedAbout(done)]).toEqual([['d1'], null]);
    });

    it('a Sha he plays in a Duel is not used: only the Duel counts', () => {
      const s = k.use(k.play(at({ 'seat-a:hand': [card('a1', 'sha', 'heart')], 'seat-b:hand': [card('r', 'duel')] }, { owner: 'seat-b' }), 'r', 'seat-a'));
      const fought = k.respond(s, 'a1');
      expect([askedAbout(fought), fought.pendingResponse?.respondingSeatId, drawn(fought)]).toEqual([null, 'seat-b', ['d1']]);
    });

    describe('a red Sha used for Coerce', () => {
      const bow = card('w', 'longbow', 'heart', 5);
      const coerced = (holder: string, victim: string, generals: TableOptions['generals'] = {}, more: Cards = {}) => {
        const user = ['seat-a', 'seat-b', 'seat-c', 'seat-d'].find((id) => id !== holder && id !== victim && id !== 'seat-a')!;
        let s = k.play(at({ [`${user}:hand`]: [card('co', 'coerce', 'club')], [`${holder}:equip`]: [bow], ...more, [`${holder}:hand`]: [red, ...(more[`${holder}:hand`] ?? [])] }, { owner: user, generals }), 'co', holder, victim);
        for (let i = 0; i < 6 && s.pendingResponse?.reason?.kind === 'wuxie'; i++) s = k.pass(s);
        return k.respond(s, 'r');
      };

      it('counts for him as its user and as its target, once', () => {
        for (const [holder, victim] of [['seat-a', 'seat-b'], ['seat-b', 'seat-a']]) {
          const asked = coerced(holder, victim);
          expect([asks(asked, passion), asked.pendingResponse]).toEqual([true, null]);
          const s = k.use(asked);
          expect([drawn(s), s.pendingResponse?.respondingSeatId, askedAbout(s)]).toEqual([['d1'], victim, null]);
          expect(askedAbout(k.decline(asked))).toBeNull();
        }
      });

      it('counts for its user when Da Qiao moves it away, once', () => {
        const qiao: TableOptions['generals'] = { 'seat-b': ['kingdomWars:da-qiao', FILLER] };
        let s = coerced('seat-a', 'seat-b', qiao, { 'seat-b:hand': [card('h', 'shan')] });
        expect(asks(s, passion)).toBe(true);
        s = k.use(s);
        expect(askedAbout(s)).toBe('displace');
        s = k.select(k.use(s), 'h');
        if (s.pendingChoice) s = k.choose(s, 'seat-c');
        expect([drawn(s), askedAbout(s), s.pendingResponse?.respondingSeatId]).toEqual([['d1'], null, 'seat-c']);
      });
    });

    describe('a Sha Da Qiao moves', () => {
      const aimed = (suit: 'heart' | 'spade', targets = ['seat-b']) => {
        const s = at({ 'seat-c:hand': [card('r', 'sha', suit)], 'seat-c:equip': [card('ss', 'sky-scorcher', 'diamond', 12)], 'seat-b:hand': [card('h', 'shan')] }, { owner: 'seat-c', generals: { 'seat-b': ['kingdomWars:da-qiao', FILLER] } });
        return k.act(s, { kind: 'PlayCardAction', seatId: 'seat-c', cardInstanceId: 'r', targets: targets.map((seatId) => ({ kind: 'seat' as const, seatId })) });
      };
      const moved = (s: GameState) => {
        const picked = k.select(k.use(s), 'h');
        return picked.pendingChoice?.reason.kind === 'ability' && askedAbout(picked) === 'displace' ? k.choose(picked, 'seat-a') : picked;
      };

      it('onto him: he may draw, before he answers', () => {
        const asked = moved(aimed('heart'));
        expect([asks(asked, passion), asked.pendingResponse]).toEqual([true, null]);
        const s = k.use(asked);
        expect([drawn(s), s.pendingResponse?.respondingSeatId, askedAbout(s)]).toEqual([['d1'], 'seat-a', null]);
        const none = k.decline(asked);
        expect([drawn(none), none.pendingResponse?.respondingSeatId]).toEqual([[], 'seat-a']);
      });

      it('onto him, a black one: nothing', () => {
        const s = moved(aimed('spade'));
        expect([askedAbout(s), s.pendingResponse?.respondingSeatId]).toEqual([null, 'seat-a']);
      });

      it('onto him, who was a target of it already: no second card', () => {
        let s = k.use(aimed('heart', ['seat-b', 'seat-a']));
        for (let i = 0; i < 2 && s.pendingResponse; i++) s = k.pass(s);
        expect(askedAbout(s)).toBe('displace');
        s = moved(s);
        expect([drawn(s), askedAbout(s), s.pendingResponse?.respondingSeatId]).toEqual([['d1'], null, 'seat-a']);
      });
    });

    it('face down, the ask reveals him alone; nobody else learns from it, nor from a Don’t, who he is', () => {
      const s = faceDown(theirs(red), 'seat-a', 'main', 'deputy');
      const asked = k.play(s, 'r', 'seat-a');
      expect(asked.pendingChoice!.options[0].shows).toEqual({ kind: 'use', reveals: 'main' });
      for (const state of [asked, k.decline(asked)]) for (const viewer of others) expect(JSON.stringify(sent(state, viewer))).not.toMatch(/passion|sun-ce/);
      const used = k.use(asked);
      expect(of(used, 'seat-a').generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(drawn(used)).toEqual(['d1']);
    });

    it('face down, the Sha of a Green Dragon Blade that bars its targets from revealing bars him too', () => {
      const armed = at({ 'seat-b:hand': [red], 'seat-b:equip': [card('gd', 'strategic-green-dragon-blade', 'spade', 5)] }, { owner: 'seat-b' });
      expect(asks(k.play(armed, 'r', 'seat-a'), passion)).toBe(true);
      const s = k.play(faceDown(armed, 'seat-a', 'main', 'deputy'), 'r', 'seat-a');
      expect([askedAbout(s), s.pendingResponse?.respondingSeatId]).toEqual([null, 'seat-a']);
    });
  });

  describe('Eagle’s Flight', () => {
    const justice = 'heavens-justice';
    const CI = 'kingdomWars:taishi-ci';
    const generals = (user: string, mine: string, other = FILLER): TableOptions['generals'] => ({ 'seat-a': user === 'seat-a' ? [CI, mine] : [mine, FILLER], ...(user === 'seat-a' ? {} : { [user]: [CI, other] }) });
    // `user` competes with seat-a (or seat-a, as the user, with seat-b); `own` is seat-a's card, `foe` the other's.
    const competed = (user: 'seat-a' | 'seat-b', own: number, foe: number, mine = CE, down = false) => {
      const slot = user === 'seat-a' ? 'deputy' : 'main';
      const base = at({ 'seat-a:hand': [card('x', 'shan', 'heart', own)], 'seat-b:hand': [card('y', 'peach', 'heart', foe)] }, { owner: user, generals: generals(user, mine) });
      const s = k.useSkill(down ? faceDown(base, 'seat-a', slot) : base, user, justice);
      const chosen = s.pendingSelection?.of === 'seats' ? k.select(s, user === 'seat-a' ? 'seat-b' : 'seat-a') : s;
      return user === 'seat-a' ? k.select(k.select(chosen, 'x'), 'y') : k.select(k.select(chosen, 'y'), 'x');
    };
    const result = (s: GameState) => s.log.find((e) => e.kind === 'AbilityUsedEvent' && e.outcome.startsWith('compete-')) as unknown as { outcome: string; ranks?: { user: number; target: number } } | undefined;

    it.each(['seat-a', 'seat-b'] as const)('is asked once both cards are shown, before the result, when %s started the Compete', (user) => {
      const asked = competed(user, 9, 10);
      expect(asked.log.flatMap((e) => (e.kind === 'CardShownEvent' ? [e.card.instanceId] : [])).sort()).toEqual(['x', 'y']);
      expect([asks(asked, eagle), asked.pendingChoice!.seatId, result(asked), ids(asked, 'discardPile')]).toEqual([true, 'seat-a', undefined, []]);
      const picking = k.use(asked);
      expect(picking.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'pick', options: [{ shows: { kind: 'label', text: 'Raise by 3' } }, { shows: { kind: 'label', text: 'Lower by 3' } }] });
      const won = k.choose(picking, 'rank-up');
      expect(result(won)).toMatchObject(user === 'seat-a' ? { outcome: 'compete-won', ranks: { user: 12, target: 10 } } : { outcome: 'compete-lost', ranks: { user: 10, target: 12 } });
      expect([ids(won, 'discardPile').sort(), askedAbout(won), won.phase]).toEqual([['x', 'y'], null, 'Play']);
      const lost = k.choose(picking, 'rank-down');
      expect(result(lost)).toMatchObject(user === 'seat-a' ? { outcome: 'compete-lost', ranks: { user: 6, target: 10 } } : { outcome: 'compete-won', ranks: { user: 10, target: 6 } });
      expect(outcomes(won).slice(-2)).toEqual([[eagle, 'used'], [justice, user === 'seat-a' ? 'compete-won' : 'compete-lost']]);
    });

    it.each(['seat-a', 'seat-b'] as const)('Don’t leaves the same log and cards as a Compete without him (%s)', (user) => {
      for (const [own, foe] of [[9, 7], [7, 9], [8, 8]]) {
        const s = k.decline(competed(user, own, foe));
        const plain = competed(user, own, foe, 'filler-lu-su');
        expect(askedAbout(plain)).toBeNull();
        // Only the Don't itself is there besides, as for any question.
        const log = s.log.filter((e) => !(e.kind === 'ChoiceMadeEvent' && e.reason.kind === 'ability' && e.reason.abilityId === eagle));
        expect([log, s.zones, s.turn]).toEqual([plain.log, plain.zones, plain.turn]);
        expect(s.log).toHaveLength(plain.log.length + 1);
        expect(result(s)).not.toHaveProperty('ranks');
      }
    });

    it('the number stays between 1 and 13', () => {
      const raised = k.choose(k.use(competed('seat-a', 13, 7)), 'rank-up');
      expect(result(raised)).toMatchObject({ outcome: 'compete-won' });
      // Nothing changed.
      expect(result(raised)).not.toHaveProperty('ranks');
      expect(result(k.choose(k.use(competed('seat-a', 12, 7)), 'rank-up'))!.ranks).toEqual({ user: 13, target: 7 });
      expect(result(k.choose(k.use(competed('seat-a', 2, 7)), 'rank-down'))!.ranks).toEqual({ user: 1, target: 7 });
    });

    it('breaks a tie, or makes one, which the one who started it loses', () => {
      expect(result(k.choose(k.use(competed('seat-a', 8, 8)), 'rank-up'))).toMatchObject({ outcome: 'compete-won', ranks: { user: 11, target: 8 } });
      expect(result(k.choose(k.use(competed('seat-a', 10, 7)), 'rank-down'))).toMatchObject({ outcome: 'compete-lost', ranks: { user: 7, target: 7 } });
      expect(result(k.choose(k.use(competed('seat-b', 5, 8)), 'rank-up'))).toMatchObject({ outcome: 'compete-lost', ranks: { user: 8, target: 8 } });
    });

    it('the skill that competed acts on the changed result', () => {
      // Justice of Heaven lost: no Sha this turn. Won: one at any distance.
      const barred = (s: GameState) => Object.keys(s.turn.flags ?? {}).sort();
      const plainWin = competed('seat-a', 12, 10, 'filler-lu-su');
      const plainLoss = competed('seat-a', 6, 10, 'filler-lu-su');
      const picking = k.use(competed('seat-a', 9, 10));
      expect(barred(k.choose(picking, 'rank-up'))).toEqual(barred(plainWin));
      expect(barred(k.choose(picking, 'rank-down'))).toEqual(barred(plainLoss));
      expect(barred(plainWin)).not.toEqual(barred(plainLoss));
    });

    it('Ignore Formalities, asked after him, keeps the card of whoever lost by the changed number', () => {
      registry.generals.set('t-keeper', { id: 't-keeper', kingdom: 'Shu', maxHp: 4, gender: 'male', skills: [registry.skills?.get('ignore-formalities') ?? { id: 'ignore-formalities' }] });
      const base = at({ 'seat-a:hand': [card('x', 'shan', 'heart', 9)], 'seat-b:hand': [card('y', 'peach', 'heart', 10)] }, { owner: 'seat-b', generals: { 'seat-b': [CI, 't-keeper'] } });
      let s = k.useSkill(base, 'seat-b', justice);
      if (s.pendingSelection?.of === 'seats') s = k.select(s, 'seat-a');
      s = k.choose(k.use(k.select(k.select(s, 'y'), 'x')), 'rank-down');
      expect(askedAbout(s)).toBe('ignore-formalities');
      const kept = k.use(s);
      expect([handIds(kept, 'seat-b'), ids(kept, 'discardPile')]).toEqual([['x'], ['y']]);
    });

    it('two players who have it are asked in turn, the one who started it first', () => {
      registry.generals.set('t-eagle', { id: 't-eagle', kingdom: 'Shu', maxHp: 4, gender: 'male', skills: [registry.generals.get(CE)!.skills[1]] });
      const base = at({ 'seat-a:hand': [card('x', 'shan', 'heart', 9)], 'seat-b:hand': [card('y', 'peach', 'heart', 10)] }, { owner: 'seat-b', generals: { 'seat-b': [CI, 't-eagle'] } });
      let s = k.useSkill(base, 'seat-b', justice);
      if (s.pendingSelection?.of === 'seats') s = k.select(s, 'seat-a');
      s = k.select(k.select(s, 'y'), 'x');
      expect(s.pendingChoice!.seatId).toBe('seat-b');
      s = k.choose(k.use(s), 'rank-down');
      expect([asks(s, eagle), s.pendingChoice!.seatId]).toEqual([true, 'seat-a']);
      const end = k.choose(k.use(s), 'rank-down');
      expect(result(end)).toMatchObject({ outcome: 'compete-won', ranks: { user: 7, target: 6 } });
      expect(result(k.decline(s))).toMatchObject({ outcome: 'compete-lost', ranks: { user: 7, target: 9 } });
    });

    it('the time running out, at either question, leads to a result', () => {
      const timedOut = (s: GameState) => k.act(s, defaultActionsFor(s, k.legal(s, 'seat-a'), registry)![0]);
      const asked = competed('seat-b', 9, 10);
      expect(result(timedOut(asked))).toMatchObject({ outcome: 'compete-won' });
      const late = timedOut(k.use(asked));
      expect([result(late)?.outcome, askedAbout(late), ids(late, 'discardPile').sort()]).toEqual(['compete-lost', null, ['x', 'y']]);
    });

    it('a game saved and loaded at either question goes on the same', () => {
      const again = (s: GameState): GameState => JSON.parse(JSON.stringify(s));
      const asked = competed('seat-a', 9, 10);
      const plain = k.choose(k.use(asked), 'rank-up');
      expect(again(k.choose(again(k.use(again(asked))), 'rank-up'))).toEqual(again(plain));
    });

    it('is not asked when he is not one of the two', () => {
      const base = at({ 'seat-c:hand': [card('x', 'shan', 'heart', 9)], 'seat-b:hand': [card('y', 'peach', 'heart', 10)] }, { owner: 'seat-b', generals: { 'seat-b': [CI, FILLER] } });
      let s = k.useSkill(base, 'seat-b', justice);
      if (s.pendingSelection?.of === 'seats') s = k.select(s, 'seat-c');
      s = k.select(k.select(s, 'y'), 'x');
      expect([askedAbout(s), result(s)?.outcome]).toEqual([null, 'compete-won']);
    });

    it.each(['seat-a', 'seat-b'] as const)('face down (%s started it): he is asked, Use reveals him, and until then the others learn nothing', (user) => {
      const asked = competed(user, 9, 10, CE, true);
      const slot = user === 'seat-a' ? 'deputy' : 'main';
      expect(asked.pendingChoice).toMatchObject({ reason: { abilityId: eagle }, options: [{ shows: { kind: 'use', reveals: slot } }, {}] });
      for (const state of [asked, k.decline(asked)]) {
        for (const viewer of others) {
          expect(JSON.stringify(sent(state, viewer))).not.toMatch(/eagle|flight|sun-ce|rank-|shift/i);
        }
      }
      const picking = k.use(asked);
      expect(of(picking, 'seat-a').generals![slot]!.revealed).toBe(true);
      expect(result(k.choose(picking, 'rank-up'))).toMatchObject({ outcome: user === 'seat-a' ? 'compete-won' : 'compete-lost' });
    });

    it('while he decides, the others see the two shown cards and no other hand card', () => {
      const deciding = (other: boolean) => {
        const spare = (id: string) => (other ? card(id, 'duel') : card(id, 'peach', 'diamond'));
        let s = k.useSkill(at({ 'seat-a:hand': [card('x', 'shan', 'heart', 9), spare('a2')], 'seat-b:hand': [card('y', 'peach', 'heart', 10), spare('b2')] }, { owner: 'seat-b', generals: generals('seat-b', CE) }), 'seat-b', justice);
        if (s.pendingSelection?.of === 'seats') s = k.select(s, 'seat-a');
        s = k.select(k.select(s, 'y'), 'x');
        return [s, k.use(s)];
      };
      const same = deciding(true);
      deciding(false).forEach((s, i) => {
        for (const viewer of ['seat-c', 'seat-d']) expect(sent(s, viewer)).toEqual(sent(same[i], viewer));
        // His own spare card is the other's to miss, and the other way round.
        expect(JSON.stringify(sent(s, 'seat-b'))).not.toMatch(/"a2","definitionId":"(peach|duel)"/);
        expect(JSON.stringify(sent(s, 'seat-a'))).not.toMatch(/"b2","definitionId":"(peach|duel)"/);
      });
    });
  });

  describe('Fallen Soul', () => {
    // His turn begins: seat-d's has just ended.
    const begin = (o: TableOptions = {}, change: (s: GameState) => GameState = (s) => s) =>
      k.settle(change(at({ 'seat-a:hand': [card('a1', 'shan')] }, { owner: 'seat-d', phase: 'End', hp: { 'seat-a': 1 }, maxHp: { 'seat-a': 3 }, ...o, generals: { 'seat-a': [FILLER, CE], ...o.generals } })));
    const inPlay = (s: GameState) => skillsInPlay(s, 'seat-a', registry).map((x) => [x.skill.id, x.owner.slot]);
    const gained = (s: GameState) => s.log.flatMap((e) => (e.kind === 'SkillGainedEvent' ? [e.skillId] : []));
    const held = (s: GameState, id: string) => inPlay(s).filter(([x]) => x === id);

    it('at 1 HP in his Start Phase, he has both skills this turn, and uses Heroic Spirit at once', () => {
      const s = begin();
      expect([s.phase, gained(s), asks(s, 'brave-spirit')]).toEqual(['Start', ['brave-gesture', 'brave-spirit'], true]);
      expect(outcomes(s)).toEqual([[soul, 'used']]);
      // X is the HP he has lost: 2.
      const picked = k.choose(k.use(s), 'seat-c');
      expect(picked.pendingChoice!.options.map((o) => o.shows)).toEqual([{ kind: 'label', text: 'Draw 2, Then Discard 1' }, { kind: 'label', text: 'Draw 1, Then Discard 2' }]);
      const drawing = k.decline(s);
      expect([drawing.phase, asks(drawing, 'brave-gesture')]).toEqual(['Draw', true]);
      expect(handIds(k.use(drawing), 'seat-a')).toHaveLength(4);
      expect(handIds(k.decline(drawing), 'seat-a')).toHaveLength(3);
    });

    it('not with another HP, as Main General, or in another player’s turn', () => {
      for (const s of [begin({ hp: { 'seat-a': 2 } }), begin({ generals: { 'seat-a': [CE, FILLER] } }), begin({ owner: 'seat-a' })]) expect([gained(s), askedAbout(s)]).toEqual([[], null]);
    });

    it('both are gone in the next turn', () => {
      let s = k.decline(k.decline(begin()));
      expect(s.turn.grantedSkills).toHaveLength(2);
      for (let i = 0; i < 6 && s.turn.ownerSeatId === 'seat-a'; i++) {
        const [action] = defaultActionsFor(s, k.legal(s, 'seat-a'), registry) ?? [];
        s = k.act(s, action ?? { kind: 'EndPhaseAction', seatId: 'seat-a' });
      }
      expect([s.turn.ownerSeatId, s.turn.grantedSkills, held(s, 'brave-gesture'), held(s, 'brave-spirit')]).toEqual(['seat-b', undefined, [], []]);
    });

    it.each([['kingdomWars:sun-jian', 'brave-spirit', 'brave-gesture'], ['kingdomWars:zhou-yu', 'brave-gesture', 'brave-spirit']])('beside a face-up %s, who has %s, he gains only the other', (main, own, other) => {
      let s = begin({ generals: { 'seat-a': [main, CE] } });
      expect([held(s, own)]).toEqual([[[own, 'main']]]);
      let spirits = 0;
      for (let i = 0; i < 4 && asks(s, 'brave-spirit'); i++, spirits++) s = k.decline(s);
      expect([spirits, gained(s), held(s, own), held(s, other)]).toEqual([1, [other], [[own, 'main']], [[other, 'deputy']]]);
      let gestures = 0;
      for (let i = 0; i < 4 && asks(s, 'brave-gesture'); i++, gestures++) s = k.use(s);
      expect([gestures, handIds(s, 'seat-a').length]).toEqual([1, 4]);
    });

    it('beside a face-down Sun Jian or Zhou Yu there is no second copy either, and the log shows the same gains as beside anyone else', () => {
      const start = (main: string) => begin({ generals: { 'seat-a': [main, CE] } }, (s) => faceDown(s, 'seat-a', 'main'));
      const asked = start('kingdomWars:sun-jian');
      expect(asked.pendingChoice).toMatchObject({ reason: { abilityId: 'brave-spirit', owner: { slot: 'main' } }, options: [{ shows: { reveals: 'main' } }, {}] });
      const s = k.decline(asked);
      expect([asks(s, 'brave-gesture'), held(s, 'brave-spirit')]).toEqual([true, [['brave-spirit', 'main']]]);
      const yu = start('kingdomWars:zhou-yu');
      expect([asks(yu, 'brave-spirit'), held(yu, 'brave-gesture'), held(yu, 'brave-spirit')]).toEqual([true, [['brave-gesture', 'main']], [['brave-spirit', 'deputy']]]);
      // Only the gains are compared. An ask that does not come a second time may still let the others guess.
      const gainedAs = (x: GameState) => sent(x, 'seat-b')[1].filter((e: { kind: string }) => e.kind === 'SkillGainedEvent');
      expect(gainedAs(start(FILLER))).toHaveLength(2);
      for (const x of [s, yu]) expect(gainedAs(x)).toEqual(gainedAs(start(FILLER)));
      for (const x of [s, yu]) expect(JSON.stringify(sent(x, 'seat-b'))).not.toMatch(/sun-jian|zhou-yu/);
    });

    it('a silenced Main General has lost his: then he gains it', () => {
      const s = begin({ generals: { 'seat-a': ['kingdomWars:sun-jian', CE] } }, (x) => seated(x, 'seat-a', { silencedSlots: ['main'] }));
      expect([gained(s), held(s, 'brave-spirit')]).toEqual([['brave-gesture', 'brave-spirit'], [['brave-spirit', 'deputy']]]);
    });

    it('face down, he is asked to reveal first; until then, or after a Don’t, the others learn nothing', () => {
      const asked = begin({}, (s) => faceDown(s, 'seat-a', 'main', 'deputy'));
      expect(asked.pendingChoice).toMatchObject({ verb: 'use', reason: { abilityId: soul }, options: [{ shows: { kind: 'use', reveals: 'deputy' } }, {}] });
      const no = k.decline(asked);
      expect(gained(no)).toEqual([]);
      for (const state of [asked, no]) for (const viewer of others) expect(JSON.stringify(sent(state, viewer))).not.toMatch(/soul|sun-ce|brave/);
      const s = k.use(asked);
      expect([of(s, 'seat-a').generals!.deputy!.revealed, gained(s), asks(s, 'brave-spirit')]).toEqual([true, ['brave-gesture', 'brave-spirit'], true]);
    });

    it('the others see his asks for both skills the same, whoever lies face down at seat-b and was asked before', () => {
      // seat-b said Don't to a skill of its own General on its turn; the filler stands for any General that asks.
      const own: [string, string][] = [['kingdomWars:zhou-yu', 'brave-gesture'], ['kingdomWars:sun-jian', 'brave-spirit'], [FILLER, 'some-skill']];
      const steps = ([general, skillId]: [string, string]) => {
        const declined = { kind: 'ChoiceMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-b', slot: 'main', skillId }, abilityId: skillId }, verb: 'use', shows: { kind: 'decline' } };
        let s = begin({ generals: { 'seat-b': [general, FILLER, false] }, kingdoms: { 'seat-b': 'Wu' } }, (x) => ({ ...x, log: [...x.log, declined] as GameState['log'] }));
        const seen = [s];
        for (let i = 0; i < 20 && s.phase !== 'Play'; i++) {
          s = s.pendingChoice ? k.choose(s, s.pendingChoice.options[0].id) : k.select(s, ...s.pendingSelection!.eligibleIds.slice(0, s.pendingSelection!.min));
          seen.push(s);
        }
        return seen;
      };
      const [yu, jian, filler] = own.map(steps);
      expect(yu.map((s) => askedAbout(s))).toEqual(expect.arrayContaining(['brave-spirit', 'brave-gesture']));
      yu.forEach((s, i) => {
        for (const viewer of ['seat-c', 'seat-d']) {
          expect(sent(s, viewer)).toEqual(sent(filler[i], viewer));
          expect(sent(jian[i], viewer)).toEqual(sent(filler[i], viewer));
        }
        expect(JSON.stringify(sent(s, 'seat-c')[0].pendingChoice ?? null)).not.toContain('hidden');
      });
    });

    it('looks at his HP again after the reveal: healed by it, he gains nothing', () => {
      const asked = begin({}, (s) => faceDown(s, 'seat-a', 'deputy'));
      const s = k.use(seated(asked, 'seat-a', { combinedHp: 2 }));
      expect([gained(s), outcomes(s), s.phase]).toEqual([[], [], 'Play']);
    });

    it('a Soldier in his place has none of it', () => {
      const s = begin({}, (x) => seated(x, 'seat-a', { generals: { main: of(x, 'seat-a').generals!.main, deputy: { generalDefinitionId: 'kingdomWars:soldier-wu-male', revealed: true, removed: CE } } }));
      expect([gained(s), askedAbout(s)]).toEqual([[], null]);
    });
  });
});
