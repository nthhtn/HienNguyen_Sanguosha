import type { CardInstance, GameState, Seat } from 'engine';
import { strengthenedSkillIds } from 'content';
import { dangerOf, generalDanger } from './danger';
import { GENERAL_VALUES } from './general-values';
import { equipmentForAllies, keepRank } from './helpers';
import { ruleBasedPolicy } from './rule-based';
import { seatDanger } from './table';
import { act, card, decideWith, Options, picked, registry, table, useSkill } from './testing';

const LORD = 'kingdomWars:lord-liu-bei';
const COMMAND = 'kingdomWars:bestowed-command';
const EDICT = 'kingdomWars:stirring-edict';
const FILLER = 'filler-meng-huo';
const decide = (s: GameState) => decideWith(ruleBasedPolicy, s);
const withSeat = (s: GameState, seatId: string, over: Partial<Seat>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });

type Cards = Record<string, CardInstance[]>;
// seat-a plays `main` for Shu; seat-c is Lord Liu Bei (`banner` false: a General with no skill), seat-b (Wei) and seat-d (Qun) are foes.
const at = (cards: Cards, main: string, { banner = true, ...o }: Options & { banner?: boolean } = {}): GameState =>
  table(cards, {
    ...o,
    kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun', ...o.kingdoms },
    generals: { 'seat-a': [main, FILLER], 'seat-c': [banner ? LORD : FILLER, FILLER], ...o.generals },
  });

// The cards the bot gives for the conversion it starts, or the kind of any other action it takes.
const spent = (s: GameState): string[] | string => {
  const first = decide(s);
  if (first.kind !== 'UseConversionAction') return first.kind;
  return picked(decide(act(s, first))) as string[];
};

describe('Stirring Edict', () => {
  const dying = (hand: CardInstance[], hp = 0): GameState => {
    const s = table({ 'seat-a:hand': hand }, { generals: { 'seat-a': [LORD, FILLER] }, kingdoms: { 'seat-a': 'Shu' }, hp: { 'seat-a': hp } });
    return { ...s, pendingChoice: { id: 'ask', seatId: 'seat-a', verb: 'use', reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: EDICT }, abilityId: EDICT }, options: [{ id: 'use', shows: { kind: 'use' }, effects: [] }, { id: 'decline', shows: { kind: 'decline' }, effects: [] }] } };
  };
  const peach = (id: string) => card(id, 'peach', 'heart');

  it('is used when his own Peaches and Wine cannot bring him above 0 HP', () => {
    expect(picked(decide(dying([])))).toBe('use');
    expect(picked(decide(dying([card('s', 'sha'), card('w', 'wuxie')])))).toBe('use');
    expect(picked(decide(dying([peach('p')], -1)))).toBe('use');
  });

  it('is kept while they can', () => {
    expect(picked(decide(dying([peach('p')])))).toBe('decline');
    expect(picked(decide(dying([card('w', 'wine')])))).toBe('decline');
    expect(picked(decide(dying([peach('p'), card('w', 'wine')], -1)))).toBe('decline');
  });

  it('counts the cards under his Treasure', () => {
    const s = dying([]);
    const under: GameState = { ...s, seats: s.seats.map((x) => (x.id === 'seat-a' ? { ...x, underTreasure: { zoneId: 'seat-a:treasure' } } : x)), zones: [...s.zones, { id: 'seat-a:treasure', kind: 'pile', ownerSeatId: 'seat-a', secret: true, cards: [peach('p')] }] };
    expect(picked(decide(under))).toBe('decline');
  });

  it('is used with a full hand too', () => {
    expect(picked(decide(dying(['a', 'b', 'c', 'd', 'e'].map((id) => card(id, 'shan', 'diamond')))))).toBe('use');
  });
});

describe('the Banner: Warrior Saint', () => {
  const GUAN_YU = 'kingdomWars:guan-yu';
  const hand = (...cards: CardInstance[]) => ({ 'seat-a:hand': cards });

  it('uses a black card as a Sha, only with the Banner', () => {
    const cards = hand(card('l', 'lightning', 'spade', 1));
    const o = { hp: { 'seat-a': 2 } };
    expect(spent(at(cards, GUAN_YU, o))).toEqual(['l']);
    expect(spent(at(cards, GUAN_YU, { ...o, banner: false }))).toBe('EndPhaseAction');
  });

  it('keeps Peach, Shan, Wine and Wuxie', () => {
    const kept = [card('p', 'peach', 'heart'), card('sh', 'shan', 'diamond'), card('wi', 'wine', 'spade', 3), card('wu', 'wuxie', 'club', 12)];
    expect(spent(at(hand(...kept), GUAN_YU))).toBe('EndPhaseAction');
    expect(spent(at(hand(...kept.slice(1), card('l', 'lightning', 'spade', 1)), GUAN_YU, { hp: { 'seat-a': 2 } }))).toEqual(['l']);
  });

  it('plays a better card as itself first', () => {
    expect(decide(at(hand(card('d', 'duel', 'spade', 1)), GUAN_YU))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'd' });
    expect(decide(at(hand(card('k', 'sha', 'club'), card('l', 'lightning', 'spade', 1)), GUAN_YU, { hp: { 'seat-a': 2 } }))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'k' });
  });

  it('gives no black card to a foe Black Shield protects', () => {
    const o = { hp: { 'seat-a': 2 }, kingdoms: { 'seat-d': 'Shu' as const } };
    const shield = { 'seat-b:equip': [card('bs', 'black-shield', 'club', 2)] };
    expect(spent(at({ ...hand(card('l', 'lightning', 'spade', 1)), ...shield }, GUAN_YU, o))).toBe('EndPhaseAction');
    expect(spent(at({ ...hand(card('l', 'lightning', 'spade', 1), card('g', 'lightning', 'heart', 12)), ...shield }, GUAN_YU, o))).toEqual(['g']);
  });

  it('answers a Duel with one, Peach excepted, the cards it keeps last', () => {
    const duel = (...cards: CardInstance[]) => {
      const s = at({ 'seat-b:hand': [card('d', 'duel', 'spade', 1)], ...hand(...cards) }, GUAN_YU, { owner: 'seat-b' });
      const asked = act(s, { kind: 'PlayCardAction', seatId: 'seat-b', cardInstanceId: 'd', targets: [{ kind: 'seat', seatId: 'seat-a' }] });
      return asked.pendingResponse?.reason?.kind === 'wuxie' ? act(asked, { kind: 'PassAction', seatId: asked.pendingResponse.respondingSeatId, pendingResponseId: asked.pendingResponse.id }) : asked;
    };
    expect(spent(duel(card('wi', 'wine', 'spade', 3), card('l', 'lightning', 'spade', 1)))).toEqual(['l']);
    expect(spent(duel(card('p', 'peach', 'heart'), card('wi', 'wine', 'spade', 3)))).toEqual(['wi']);
    expect(spent(duel(card('p', 'peach', 'heart')))).toBe('PassAction');
  });
});

describe('the Banner: Dragon Heart', () => {
  const ZHAO_YUN = 'kingdomWars:zhao-yun';
  const both = [card('s', 'sha', 'club'), card('n', 'shan', 'diamond')];

  it('attacks with a Shan before a real Sha, as it draws a card', () => {
    expect(spent(at({ 'seat-a:hand': both }, ZHAO_YUN))).toEqual(['n']);
    expect(decide(at({ 'seat-a:hand': both }, ZHAO_YUN, { banner: false }))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 's' });
  });

  it('answers with a Sha before a real Shan', () => {
    const attacked = (banner: boolean) =>
      act(at({ 'seat-a:hand': both, 'seat-b:hand': [card('k', 'sha', 'spade')] }, ZHAO_YUN, { banner, owner: 'seat-b' }), { kind: 'PlayCardAction', seatId: 'seat-b', cardInstanceId: 'k', targets: [{ kind: 'seat', seatId: 'seat-a' }] });
    expect(spent(attacked(true))).toEqual(['s']);
    expect(decide(attacked(false))).toMatchObject({ kind: 'RespondAction', cardInstanceId: 'n' });
  });
});

describe('the Banner: Berserk and Fearsome Archer', () => {
  it('Berserk aims at a foe whose armor would stop the Sha', () => {
    const o = { kingdoms: { 'seat-d': 'Shu' as const } };
    const cards = { 'seat-a:hand': [card('s', 'sha', 'club')], 'seat-b:equip': [card('bs', 'black-shield', 'club', 2)] };
    expect(decide(at(cards, 'kingdomWars:zhang-fei', o))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 's', targets: [{ seatId: 'seat-b' }] });
    expect(decide(at(cards, 'kingdomWars:zhang-fei', { ...o, banner: false })).kind).toBe('EndPhaseAction');
  });

  it('Fearsome Archer reaches one seat further', () => {
    // Six seats: seat-d, the only foe, is at distance 3; Gender Swords reach 2.
    const o = { seats: 6, kingdoms: { 'seat-b': 'Shu' as const, 'seat-e': 'Shu' as const, 'seat-f': 'Shu' as const } };
    const cards = { 'seat-a:hand': [card('s', 'sha', 'club')], 'seat-a:equip': [card('gs', 'gender-swords', 'spade', 2)] };
    expect(decide(at(cards, 'kingdomWars:huang-zhong', o))).toMatchObject({ kind: 'PlayCardAction', targets: [{ seatId: 'seat-d' }] });
    expect(decide(at(cards, 'kingdomWars:huang-zhong', { ...o, banner: false })).kind).toBe('EndPhaseAction');
  });
});

describe('Dragon Phoenix and the Lord', () => {
  const DP = card('dp', 'dragon-phoenix', 'spade', 2);
  const holder = (kingdom: 'Shu' | 'Wei', lord: Partial<Seat> = {}) =>
    withSeat(table({ 'seat-a:hand': [DP] }, { generals: { 'seat-c': [LORD, FILLER], 'seat-b': [FILLER, FILLER] }, kingdoms: { 'seat-a': kingdom, 'seat-b': kingdom, 'seat-c': 'Shu' } }), 'seat-c', lord);

  it('is not worn while a Lord who is no ally would take it', () => {
    expect(decide(holder('Wei')).kind).toBe('EndPhaseAction');
  });

  it('is worn beside an ally, a dead or a silenced Lord', () => {
    const worn = { kind: 'PlayCardAction', cardInstanceId: 'dp' };
    expect(decide(holder('Shu'))).toMatchObject(worn);
    expect(decide(holder('Wei', { eliminated: true }))).toMatchObject(worn);
    expect(decide(holder('Wei', { silenced: true }))).toMatchObject(worn);
  });

  it('nor is it put on an ally', () => {
    const forAllies = (s: GameState) => equipmentForAllies(s, s.seats[0], registry).map((c) => c.instanceId);
    expect(forAllies(holder('Wei'))).toEqual([]);
    expect(forAllies(holder('Shu'))).toEqual(['dp']);
  });

  it('nor picked for Direct Instruction before a card an ally keeps', () => {
    const placing = (kingdom: 'Shu' | 'Wei') => {
      const s = table(
        { 'seat-a:hand': [DP, card('m', 'di-lu', 'club', 5)] },
        { generals: { 'seat-a': ['kingdomWars:zhang-zhao-and-zhang-hong', FILLER], 'seat-c': [LORD, FILLER] }, kingdoms: { 'seat-a': kingdom, 'seat-b': kingdom, 'seat-c': 'Shu' } },
      );
      return picked(decide(useSkill(s, 'direct-instruction')));
    };
    expect(placing('Wei')).toEqual(['m']);
    expect(placing('Shu')).toEqual(['dp']);
  });

  it('the Lord wears it, and gives it up before any other card', () => {
    const lord = table({ 'seat-a:hand': [DP, card('l', 'lightning')] }, { generals: { 'seat-a': [LORD, FILLER] }, kingdoms: { 'seat-a': 'Shu' } });
    expect(decide(lord)).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'dp' });
    expect(keepRank(lord, registry, 'dp')).toBeLessThan(keepRank(lord, registry, 'l'));
    const other = table({ 'seat-a:hand': [DP] });
    expect(keepRank(other, registry, 'dp')).toBe(1);
  });
});

describe('foes and the Lord’s Dragon Phoenix', () => {
  const DP = card('dp', 'dragon-phoenix', 'spade', 2);
  // seat-c, the Lord, wears it; seat-b and seat-d have nothing to take. seat-a (Wei) has the Tool.
  const facing = (tool: string, cards: Cards = {}, lord = LORD) =>
    table(
      { 'seat-a:hand': [card('t', tool, 'spade', 3)], ...cards, 'seat-c:equip': [DP, ...(cards['seat-c:equip'] ?? [])] },
      { generals: { 'seat-c': [lord, FILLER] }, kingdoms: { 'seat-b': 'Wei', 'seat-d': 'Wei' }, hp: { 'seat-a': 2 } },
    );
  // The card the bot takes once its Tool has passed every Wuxie window.
  const taken = (s: GameState) => {
    let next = act(s, { kind: 'PlayCardAction', seatId: 'seat-a', cardInstanceId: 't', targets: [{ kind: 'seat', seatId: 'seat-c' }] });
    while (next.pendingResponse) next = act(next, { kind: 'PassAction', seatId: next.pendingResponse.respondingSeatId, pendingResponseId: next.pendingResponse.id });
    const option = picked(decide(next));
    const shows = next.pendingChoice!.options.find((o) => o.id === option)!.shows;
    return shows.kind === 'card' ? shows.card.instanceId : shows.kind;
  };

  it('any other card is taken first', () => {
    const tool = 'break';
    expect(taken(facing(tool, { 'seat-c:hand': [card('h', 'shan', 'diamond')] }))).toBe('hidden-hand');
    expect(taken(facing(tool, { 'seat-c:equip': [card('m', 'di-lu', 'club', 5)] }))).toBe('m');
    expect(taken(facing(tool, { 'seat-c:hand': [card('h', 'shan', 'diamond')] }, FILLER))).toBe('dp');
  });

  it('no Tool is played for it alone', () => {
    expect(decide(facing('break')).kind).toBe('EndPhaseAction');
    expect(decide(facing('break', {}, FILLER))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 't' });
    expect(decide(facing('break', { 'seat-c:hand': [card('h', 'shan', 'diamond')] }))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 't' });
  });

  it('nor for it and a harmful delayed Tool in his Judgment slot', () => {
    const judged = (s: GameState): GameState => ({ ...s, zones: s.zones.map((z) => (z.id === 'seat-c:judgment' ? { ...z, cards: [card('cap', 'capture', 'club', 6)] } : z)) });
    expect(decide(judged(facing('break'))).kind).toBe('EndPhaseAction');
    expect(decide(judged(facing('break', {}, FILLER)))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 't' });
  });

  it('it draws no Tool to him over a foe who wears a real one', () => {
    const s = facing('break', { 'seat-c:hand': [card('h', 'shan', 'diamond')], 'seat-d:equip': [card('gs', 'gender-swords', 'spade', 2)] });
    const foes: GameState = { ...s, seats: s.seats.map((x) => (x.id === 'seat-d' ? { ...x, kingdom: 'Qun' as const } : x)) };
    expect(decide(foes)).toMatchObject({ kind: 'PlayCardAction', targets: [{ seatId: 'seat-d' }] });
  });
});

describe('holding Dragon Phoenix beside a Lord who would take it', () => {
  const hand = [card('dp', 'dragon-phoenix', 'spade', 2), card('s', 'sha', 'club'), card('n', 'shan', 'diamond'), card('p', 'peach', 'heart')];
  const discarding = (kingdom: 'Shu' | 'Wei', hp: number, lord = LORD): GameState => ({
    ...table({ 'seat-a:hand': hand }, { generals: { 'seat-c': [lord, FILLER] }, kingdoms: { 'seat-a': kingdom, 'seat-c': 'Shu' }, hp: { 'seat-a': hp } }),
    phase: 'Discard',
  });
  const order = (s: GameState) => hand.map((c) => c.instanceId).sort((a, b) => keepRank(s, registry, a) - keepRank(s, registry, b));

  it('keeps it over all but a Peach above 2 HP', () => {
    expect(order(discarding('Wei', 3))).toEqual(['s', 'n', 'dp', 'p']);
    expect(decide(discarding('Wei', 3))).toMatchObject({ kind: 'DiscardCardAction', cardInstanceId: 's' });
  });

  it('at 2 HP or less keeps it over other equipment only, so not over Wine', () => {
    const near = (hp: number, ...rest: CardInstance[]): GameState => {
      const s = discarding('Wei', hp);
      return { ...s, zones: s.zones.map((z) => (z.id === 'seat-a:hand' ? { ...z, cards: [hand[0], ...rest] } : z)) };
    };
    const wine = card('w', 'wine', 'spade', 3);
    expect(decide(near(1, wine))).toMatchObject({ kind: 'DiscardCardAction', cardInstanceId: 'dp' });
    expect(decide(near(2, wine, hand[3]))).toMatchObject({ kind: 'DiscardCardAction', cardInstanceId: 'dp' });
    expect(decide(near(2, card('ax', 'axe', 'diamond', 5), wine))).toMatchObject({ kind: 'DiscardCardAction', cardInstanceId: 'ax' });
  });

  it('gives it up freely as his ally, or with no Lord', () => {
    expect(decide(discarding('Shu', 3))).toMatchObject({ kind: 'DiscardCardAction', cardInstanceId: 'dp' });
    expect(decide(discarding('Wei', 3, FILLER))).toMatchObject({ kind: 'DiscardCardAction', cardInstanceId: 'dp' });
  });
});

describe('Benevolence gained by the Edict', () => {
  // He has used the Edict: 2 HP, three cards, an ally.
  const after = (hand: number) =>
    withSeat(
      table(
        { 'seat-a:hand': Array.from({ length: hand }, (_, i) => card(`k${i}`, 'shan', 'diamond')) },
        { generals: { 'seat-a': [LORD, FILLER], 'seat-b': [FILLER, FILLER] }, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu' }, hp: { 'seat-a': 2 } },
      ),
      'seat-a',
      { lostSkills: [{ slot: 'main', skillId: COMMAND }], gainedSkills: [{ slot: 'main', skillId: 'kingdomWars:benevolence' }] },
    );

  it('is used as Liu Bei’s is: Three cards to an ally, and 1 HP back', () => {
    let s = after(3);
    expect(decide(s)).toMatchObject({ kind: 'UseSkillAction', owner: { skillId: 'kingdomWars:benevolence', slot: 'main' } });
    s = act(s, decide(s));
    expect(picked(decide(s))).toHaveLength(3);
    s = act(s, decide(s));
    expect(picked(decide(s))).toBe('seat-b');
    s = act(s, decide(s));
    expect(s.seats[0].combinedHp).toBe(3);
  });

  it('is left alone with too few cards', () => {
    expect(decide(after(2)).kind).toBe('EndPhaseAction');
  });
});

describe('danger', () => {
  const danger = (s: GameState, seatId: string) => seatDanger(s, s.seats.find((x) => x.id === seatId)!, registry, dangerOf(registry));

  it('gives the Lord General the value of the General he replaces', () => {
    expect(generalDanger(LORD, registry)).toBeCloseTo(1 + 10 * GENERAL_VALUES['liu-bei'], 10);
  });

  it('does not count a skill the seat has lost', () => {
    const s = at({}, FILLER);
    const all = ['kingdomWars:reign-of-zhangwu', COMMAND, EDICT].map((skillId) => ({ slot: 'main' as const, skillId }));
    expect(danger(withSeat(s, 'seat-c', { lostSkills: all }), 'seat-c')).toBeCloseTo(danger(s, 'seat-c') - 1, 10);
  });

  it('weighs a strengthened skill one step more', () => {
    for (const id of ['guan-yu', 'zhang-fei', 'huang-zhong', 'ma-chao', 'zhao-yun'].map((x) => `kingdomWars:${x}`)) {
      const s = at({}, id);
      expect(strengthenedSkillIds(s, 'seat-a', registry)).toHaveLength(1);
      expect(danger(s, 'seat-a')).toBeCloseTo(danger(at({}, id, { banner: false }), 'seat-a') + 1, 10);
    }
  });
});
