import type { Action, CardInstance, GameState } from 'engine';
import { ruleBasedPolicy } from '../rule-based';
import { act, card, decideWith, table } from '../testing';
import type { Options } from '../testing';

const decide = (s: GameState): Action => decideWith(ruleBasedPolicy, s);
const marked = (id: string, definitionId = 'shan', suit: CardInstance['suit'] = 'diamond'): CardInstance => ({ ...card(id, definitionId, suit), alliance: true });
const hand = (cards: CardInstance[], o: Options = {}) => table({ 'seat-a:hand': cards, drawPile: ['d1', 'd2', 'd3'].map((id) => card(id, 'shan')) }, o);
// The four seats show Wei (the bot), Shu, Wu and Qun, all at 4 HP.
const hidden = (...seatIds: string[]): Options => ({ generals: Object.fromEntries(seatIds.map((id) => [id, ['filler-xu-huang', 'filler-dong-zhuo', false] as [string, string, boolean]])) });

describe('rules/alliance-marks', () => {
  it('gives up to 3 marked cards, the least useful first', () => {
    const a = decide(hand([marked('s1'), card('x', 'shan'), marked('ox', 'wuxie'), marked('s2'), marked('s3')]));
    expect(a).toMatchObject({ kind: 'GiveAllianceCardsAction', cardInstanceIds: ['ox', 's1', 's2'] });
    expect('pick' in a).toBe(false);
  });

  it('never gives a Peach', () => {
    const hurtless = [marked('p', 'peach'), marked('s1')];
    expect(decide(hand(hurtless))).toMatchObject({ kind: 'GiveAllianceCardsAction', cardInstanceIds: ['s1'] });
    expect(decide(hand([marked('p', 'peach')])).kind).toBe('EndPhaseAction');
  });

  it('gives only to a player who shows a Kingdom, as it draws in return', () => {
    expect(decide(hand([marked('s1')], hidden('seat-b', 'seat-c')))).toMatchObject({ toSeatId: 'seat-d' });
    expect(decide(hand([marked('s1')], hidden('seat-b', 'seat-c', 'seat-d'))).kind).toBe('EndPhaseAction');
  });

  it('gives nothing when one living player who is not an ally is left', () => {
    expect(decide(hand([marked('s1')], { seats: 2 })).kind).toBe('EndPhaseAction');
    expect(decide(hand([marked('s1')], { seats: 3, kingdoms: { 'seat-b': 'Wei' } })).kind).toBe('EndPhaseAction');
    const s = hand([marked('s1')], { seats: 3 });
    const dead: GameState = { ...s, seats: s.seats.map((x) => (x.id === 'seat-c' ? { ...x, eliminated: true } : x)) };
    expect(decide(dead).kind).toBe('EndPhaseAction');
  });

  it('picks the player it would attack last', () => {
    // The bot attacks a seat it can finish off (1 HP) before the others.
    const at = (hp: Record<string, number>) => (decide(hand([marked('s1')], { hp })) as Extract<Action, { kind: 'GiveAllianceCardsAction' }>).toSeatId;
    expect(at({ 'seat-b': 1, 'seat-c': 1 })).toBe('seat-d');
    expect(at({ 'seat-b': 1, 'seat-d': 1 })).toBe('seat-c');
  });

  it('picks a truce partner before a player of the leading Kingdom', () => {
    // Shu leads with two seats; Wu is a truce partner of the bot, Wei.
    const s = hand([marked('s1')], { kingdoms: { 'seat-c': 'Wu', 'seat-d': 'Shu' } });
    const decided: GameState = { ...s, seats: s.seats.map((x) => ({ ...x, allegiance: 'kingdom' as const })) };
    expect(decide(decided)).toMatchObject({ toSeatId: 'seat-c' });
  });

  it('gives after its other plays, then ends its turn', () => {
    const s = hand([marked('s1'), card('cb', 'crossbow')]);
    expect(decide(s)).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'cb' });
    expect(decide(hand([marked('s1')])).kind).toBe('GiveAllianceCardsAction');
    const given = act(hand([marked('s1')]), decide(hand([marked('s1')])));
    expect(decide(given).kind).toBe('EndPhaseAction');
  });
});
