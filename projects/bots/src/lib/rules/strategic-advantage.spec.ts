import type { Action, GameState } from 'engine';
import { getLegalActions } from 'engine';
import { ALL_CARD_PLAY_RULES, NO_CARD_PLAY_RULES } from '../card-play';
import { HOLD_FIRE, TargetRanker, weakestFirst } from '../helpers';
import { createRuleBasedPolicy, ruleBasedPolicy } from '../rule-based';
import { act, asking, card, decideWith, picked, registry, table } from '../testing';
import { KINGDOM_WARS_RULES } from './kingdom-wars';

const decide = (s: GameState) => decideWith(ruleBasedPolicy, s);
const seatIdsOf = (a: Action) => ('targets' in a ? a.targets.map((t) => (t.kind === 'seat' ? t.seatId : '')) : []);
// The shipped rules with a ranker that holds fire on `held`.
const holdingFire = (s: GameState, ...held: string[]) => {
  const rank: TargetRanker = (view, me, target) => (held.includes(target.id) ? HOLD_FIRE : weakestFirst(view, me, target));
  return decideWith(createRuleBasedPolicy('test', rank, NO_CARD_PLAY_RULES, undefined, undefined, { rules: KINGDOM_WARS_RULES, tableReading: false, noWaste: false, answerRule: false }), s);
};
const chained = (s: GameState, ...ids: string[]): GameState => ({ ...s, seats: s.seats.map((seat) => (ids.includes(seat.id) ? { ...seat, chained: true } : seat)) });
const worn = (seatId: string, count: number) => [card(`${seatId}-w`, 'crossbow'), card(`${seatId}-a`, 'black-shield'), card(`${seatId}-m`, 'di-lu')].slice(0, count);
// `user` plays the hand card `id` at `targets`, on its own turn.
const playAt = (s: GameState, user: string, id: string, targets: string[]): GameState => {
  const action = getLegalActions(s, user, registry).find(
    (a): a is Extract<Action, { kind: 'PlayCardAction' }> => a.kind === 'PlayCardAction' && a.cardInstanceId === id && seatIdsOf(a).join() === targets.join(),
  )!;
  return act(s, action);
};

describe('rules/strategic-advantage: Drowning', () => {
  const hand = { 'seat-a:hand': [card('dr', 'drowning')] };

  it('drowning: at the foe wearing the most cards', () => {
    const s = table({ ...hand, 'seat-b:equip': worn('seat-b', 1), 'seat-c:equip': worn('seat-c', 2) });
    const action = decide(s);
    expect(action).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'dr' });
    expect(seatIdsOf(action)).toEqual(['seat-c']);
  });

  it('drowning: not at a foe the bot holds fire on', () => {
    const s = table({ ...hand, 'seat-b:equip': worn('seat-b', 1), 'seat-c:equip': worn('seat-c', 2) });
    expect(seatIdsOf(holdingFire(s, 'seat-c'))).toEqual(['seat-b']);
  });

  // seat-d is Wei like the bot: its ally. Thunder damage on a chained seat passes to every other chained seat.
  const chains = (equip: Record<string, number>, ...ids: string[]) =>
    chained(
      table({ ...hand, ...Object.fromEntries(Object.entries(equip).map(([id, n]) => [`${id}:equip`, worn(id, n)])) }, { kingdoms: { 'seat-d': 'Wei' } }),
      ...ids,
    );

  it.each(['seat-a', 'seat-d'])('drowning: passes over a chained foe while %s is chained', (own) => {
    expect(seatIdsOf(decide(chains({ 'seat-b': 1, 'seat-c': 2 }, 'seat-c', own)))).toEqual(['seat-b']);
  });

  it('drowning: kept when the only target would chain the damage to an ally', () => {
    expect(decide(chains({ 'seat-c': 2 }, 'seat-c', 'seat-d')).kind).toBe('EndPhaseAction');
  });

  it('drowning: at a chained foe while its own side is unchained', () => {
    expect(seatIdsOf(decide(chains({ 'seat-b': 1, 'seat-c': 2 }, 'seat-c')))).toEqual(['seat-c']);
  });

  it('drowning: kept when only allies wear something', () => {
    const s = table({ ...hand, 'seat-d:equip': worn('seat-d', 2) }, { kingdoms: { 'seat-d': 'Wei' } });
    expect(decide(s).kind).toBe('EndPhaseAction');
  });

  const asTarget = (hp: number, count: number) =>
    playAt(table({ 'seat-b:hand': [card('dr', 'drowning')], 'seat-a:equip': worn('seat-a', count) }, { owner: 'seat-b', hp: { 'seat-a': hp } }), 'seat-b', 'dr', ['seat-a']);

  it.each([
    [['seat-a', 'seat-d'], 'drowning-discard'],
    [['seat-a', 'seat-c'], 'drowning-damage'],
    [['seat-d'], 'drowning-damage'],
  ])('drowning as target: with %j chained picks %s', (ids, option) => {
    const s = playAt(
      table({ 'seat-b:hand': [card('dr', 'drowning')], 'seat-a:equip': worn('seat-a', 2) }, { owner: 'seat-b', kingdoms: { 'seat-d': 'Wei' } }),
      'seat-b', 'dr', ['seat-a'],
    );
    expect(picked(decide(chained(s, ...ids)))).toBe(option);
  });

  it.each([
    [3, 2, 'drowning-damage'],
    [2, 2, 'drowning-discard'],
    [4, 1, 'drowning-discard'],
  ])('drowning as target: at %i HP with %i worn cards picks %s', (hp, count, option) => {
    expect(picked(decide(asTarget(hp, count)))).toBe(option);
  });
});

describe('rules/strategic-advantage: Fight Together', () => {
  // seat-b and seat-c (Shu) are the big Kingdom; seat-a (the bot, Wei) and seat-d (Wu) the small ones.
  const fight = () => table({ 'seat-a:hand': [card('ft', 'fight-together')] }, { kingdoms: { 'seat-c': 'Shu', 'seat-d': 'Wu' } });

  it('fight together: at the group of unchained foes', () => {
    const action = decide(fight());
    expect(action).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'ft' });
    expect(seatIdsOf(action)).toEqual(['seat-b', 'seat-c']);
  });

  it('fight together: one unchained foe still outnumbers no ally', () => {
    expect(seatIdsOf(decide(chained(fight(), 'seat-b')))).toEqual(['seat-b', 'seat-c']);
  });

  it('fight together: Recast when neither group has more unchained foes, the bot counted as an ally', () => {
    const action = decide(chained(fight(), 'seat-b', 'seat-c'));
    expect(action).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'ft', targets: [] });
  });
});

describe('rules/strategic-advantage: Alliance Feast', () => {
  // Shu (seat-b, seat-c) comes first in turn order; Wu (seat-d) is the smaller.
  const feast = () => table({ 'seat-a:hand': [card('af', 'alliance-feast')] }, { kingdoms: { 'seat-c': 'Shu', 'seat-d': 'Wu' } });

  it('alliance feast: at the smallest foe Kingdom', () => {
    const action = decide(feast());
    expect(action).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'af' });
    expect(seatIdsOf(action)).toEqual(['seat-a', 'seat-d']);
  });

  it('alliance feast: never at a Kingdom with a player the bot holds fire on', () => {
    expect(seatIdsOf(holdingFire(feast(), 'seat-d'))).toEqual(['seat-a', 'seat-b', 'seat-c']);
    expect(holdingFire(feast(), 'seat-c', 'seat-d').kind).toBe('EndPhaseAction');
  });

  const asTarget = (hp: number) =>
    playAt(table({ 'seat-b:hand': [card('af', 'alliance-feast')], drawPile: [card('d1', 'sha'), card('d2', 'sha')] }, { owner: 'seat-b', hp: { 'seat-a': hp } }), 'seat-b', 'af', ['seat-b', 'seat-a']);

  it('alliance feast as target: recovers when hurt', () => {
    expect(picked(decide(asTarget(3)))).toBe('feast-recover');
  });

  it('alliance feast as target: draws at full HP', () => {
    expect(picked(decide(asTarget(4)))).toBe('feast-draw');
  });
});

describe('rules/strategic-advantage: armor', () => {
  it('breastplate: used when asked', () => {
    expect(picked(decide(asking(table(), 'breastplate')))).toBe('use');
  });

  it.each(['iron-armor', 'breastplate'])('armor: %s is worn over an empty slot', (armor) => {
    expect(decide(table({ 'seat-a:hand': [card('ar', armor)] }))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'ar' });
  });

  it.each(['silver-lion', 'eight-trigrams'])('armor: Iron Armor replaces a worn %s', (armor) => {
    const s = table({ 'seat-a:hand': [card('ir', 'iron-armor')], 'seat-a:equip': [card('old', armor)] });
    expect(decide(s)).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'ir' });
  });

  it('armor: Iron Armor goes on an empty slot before another armor in hand', () => {
    const s = table({ 'seat-a:hand': [card('et', 'eight-trigrams'), card('ir', 'iron-armor')] });
    expect(decide(s)).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'ir' });
  });

  it('armor: a second Iron Armor is not played over a worn one', () => {
    const s = table({ 'seat-a:hand': [card('i2', 'iron-armor')], 'seat-a:equip': [card('ir', 'iron-armor')] });
    expect(decide(s).kind).toBe('EndPhaseAction');
  });

  // The order itself, under a policy that swaps every worn armor for a better one.
  it('armor: Eight Trigrams does not replace a worn Iron Armor', () => {
    const swapping = createRuleBasedPolicy('test-swap', weakestFirst, ALL_CARD_PLAY_RULES);
    const s = table({ 'seat-a:hand': [card('et', 'eight-trigrams')], 'seat-a:equip': [card('ir', 'iron-armor')] });
    expect(decideWith(swapping, s).kind).toBe('EndPhaseAction');
  });
});

describe('rules/strategic-advantage: Lure Tiger', () => {
  const six = (hand: ReturnType<typeof card>[], kingdoms: Record<string, 'Wei' | 'Shu'>, more = {}) => table({ 'seat-a:hand': [card('lt', 'lure-tiger'), ...hand], ...more }, { seats: 6, kingdoms });
  const sha = card('s', 'sha');
  // Allies on both sides of the bot; the nearest foes, seat-c and seat-e, sit at distance 2.
  const flanked = { 'seat-b': 'Wei', 'seat-f': 'Wei' } as const;

  it('lure-tiger: takes away the one player that stands between it and a foe', () => {
    const action = decide(six([sha], flanked));
    expect(action).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'lt' });
    expect(seatIdsOf(action)).toEqual(['seat-b']);
  });

  it('lure-tiger: takes two away when one is not enough', () => {
    const action = decide(six([sha], { ...flanked, 'seat-c': 'Wei', 'seat-e': 'Wei' }));
    expect(action).toMatchObject({ cardInstanceId: 'lt' });
    expect(seatIdsOf(action)).toEqual(['seat-b', 'seat-c']);
  });

  it('lure-tiger: kept without a Sha, with a foe already in range, or with its Sha used', () => {
    const lures = (s: GameState) => { const a = decide(s); return a.kind === 'PlayCardAction' && a.cardInstanceId === 'lt'; };
    expect(lures(six([], flanked))).toBe(false);
    expect(lures(six([sha], { 'seat-b': 'Wei' }))).toBe(false);
    const used = six([sha], flanked);
    expect(lures({ ...used, turn: { ...used.turn, cardPlays: { sha: 1 } } })).toBe(false);
  });
});

describe('rules/strategic-advantage: Burning Camps', () => {
  type K = 'Wei' | 'Shu' | 'Wu' | 'Qun';
  const camps = (ks: K[], o: Parameters<typeof table>[1] = {}) =>
    table({ 'seat-a:hand': [card('bc', 'burning-camps')] }, { kingdoms: Object.fromEntries(ks.map((k, i) => [`seat-${'abcdef'[i]}`, k])), seats: ks.length, ...o });
  const burns = (s: GameState) => { const a = decide(s); return a.kind === 'PlayCardAction' && a.cardInstanceId === 'bc'; };

  it('burning-camps: played when more foes than allies burn, itself an ally', () => {
    expect(burns(camps(['Wei', 'Shu', 'Shu', 'Qun']))).toBe(true);
    expect(burns(camps(['Wei', 'Wei', 'Wei', 'Qun']))).toBe(false);
  });

  it('burning-camps: kept when chains would carry the fire to its side, or only a held seat burns', () => {
    expect(burns(chained(camps(['Wei', 'Shu', 'Shu', 'Wei']), 'seat-b', 'seat-d'))).toBe(false);
    const held = holdingFire(camps(['Wei', 'Shu', 'Qun', 'Wu']), 'seat-b');
    expect(held.kind).not.toBe('PlayCardAction');
  });
});

describe('rules/strategic-advantage: Imperial Order', () => {
  const none: [string, string, boolean] = ['filler-xu-huang', 'filler-dong-zhuo', false];
  const order = (hidden: string[], more = {}, o: Parameters<typeof table>[1] = {}) =>
    table({ 'seat-a:hand': [card('io', 'imperial-order')], ...more }, { generals: Object.fromEntries(hidden.map((id) => [id, none])), ...o });

  it('imperial-order: played at players with no Kingdom shown, unless the bot is one', () => {
    expect(decide(order(['seat-c']))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'io' });
    const a = decide(order(['seat-a', 'seat-c']));
    expect(a.kind === 'PlayCardAction' && a.cardInstanceId === 'io').toBe(false);
  });

  const asked = (more = {}, o: Parameters<typeof table>[1] = {}) => playAt(order(['seat-b'], more, o), 'seat-a', 'io', ['seat-b']);
  it('imperial-order: as a target it reveals', () => {
    expect(decide(asked())).toMatchObject({ kind: 'ChooseOptionAction', optionId: 'order-reveal-main' });
  });

  it('imperial-order: barred from revealing, it discards equipment, else loses HP', () => {
    const barred = { generals: { 'seat-a': ['kingdomWars:zou-shi', 'filler-dong-zhuo'] as [string, string], 'seat-b': none } };
    const s = asked({ 'seat-b:hand': [card('cb', 'crossbow')], 'seat-b:equip': [card('ax', 'axe')] }, barred);
    const discard = decide(s);
    expect(discard).toMatchObject({ optionId: 'order-discard' });
    expect(decide(act(s, discard))).toMatchObject({ kind: 'SelectAction', ids: ['cb'] });
    expect(decide(asked({}, barred))).toMatchObject({ optionId: 'order-lose-hp' });
  });
});

describe('rules/strategic-advantage: Threaten Emperor', () => {
  const court = (...hand: ReturnType<typeof card>[]) => table({ 'seat-a:hand': [card('te', 'threaten-emperor'), ...hand] }, { kingdoms: { 'seat-d': 'Wei' } });
  const threatens = (s: GameState) => { const a = decide(s); return a.kind === 'PlayCardAction' && a.cardInstanceId === 'te'; };

  it('threaten-emperor: played when nothing else is left and a hand card stays', () => {
    expect(threatens(court(card('k', 'shan')))).toBe(true);
    expect(threatens(court())).toBe(false);
    expect(threatens(court(card('s', 'sha'), card('k', 'shan')))).toBe(false);
  });

  it('threaten-emperor: discards its least useful card for the turn', () => {
    const s: GameState = {
      ...court(card('p', 'peach'), card('ax', 'axe')),
      pendingSelection: {
        id: 'x', seatId: 'seat-a', reason: { kind: 'card-effect', card: { as: 'threaten-emperor', colour: 'none', physical: [] }, userSeatId: 'seat-a' },
        of: 'cards', eligibleIds: ['p', 'ax'], min: 1, max: 1, then: { kind: 'discard' }, onCancel: [],
      },
    };
    expect(decide(s)).toMatchObject({ kind: 'SelectAction', ids: ['ax'] });
  });
});

describe('rules/strategic-advantage: Sky Scorcher', () => {
  it('strategic-sky-scorcher: aims at every foe it may, never an ally', () => {
    // Seats a and d Wei; b Shu, c Qun.
    const s = table({ 'seat-a:hand': [card('s', 'sha')], 'seat-a:equip': [card('ss', 'strategic-sky-scorcher')] }, { kingdoms: { 'seat-b': 'Shu', 'seat-c': 'Qun', 'seat-d': 'Wei' } });
    const a = decide(s);
    expect(a).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 's' });
    expect(a.kind === 'PlayCardAction' && a.targets.map((t) => t.kind === 'seat' && t.seatId).sort()).toEqual(['seat-b', 'seat-c']);
  });
});
