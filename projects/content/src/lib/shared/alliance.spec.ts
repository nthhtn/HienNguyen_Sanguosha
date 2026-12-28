import { isOfferedAction } from 'engine';
import type { Action, CardInstance, GameState } from 'engine';
import { allianceGiftRule } from './alliance';
import { abilityLog, card, handIds, harness, registry, table, TableOptions } from '../generals/skills.testing';

// Giving cards with an alliance mark (spec "Alliance marks"): up to 3, once per Play Phase, to one player of another Kingdom
// (the giver draws as many) or with none shown (no draw).
const { act, legal } = harness();
type Give = Extract<Action, { kind: 'GiveAllianceCardsAction' }>;

const marked = (id: string, definitionId = 'sha'): CardInstance => ({ ...card(id, definitionId, 'spade', 11), alliance: true });
const draws = ['d1', 'd2', 'd3', 'd4'].map((id) => card(id, 'shan', 'heart', 2));
// Six seats: Wei, Shu, Wu, Qun, Wei, Shu.
const six = (hand: CardInstance[] = [marked('m1')], o: TableOptions = {}) => table({ 'seat-a:hand': hand, drawPile: draws }, { seats: 6, ...o });
const withSeat = (s: GameState, seatId: string, change: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...change } : x)) });
const receivers = (s: GameState) => allianceGiftRule.receivers(s, 'seat-a', registry);
const offer = (s: GameState) => legal(s, 'seat-a').find((a): a is Give => a.kind === 'GiveAllianceCardsAction');
const give = (toSeatId: string, ...cardInstanceIds: string[]): Give => ({ kind: 'GiveAllianceCardsAction', seatId: 'seat-a', cardInstanceIds, toSeatId });
const hiddenSeat = { 'seat-c': ['filler-xu-huang', 'filler-dong-zhuo', false] as [string, string, boolean] };

describe('the alliance gift rule', () => {
  it('is in the game’s content: 3 cards, once per Play Phase', () => {
    expect(registry.allianceGift).toBe(allianceGiftRule);
    expect(allianceGiftRule).toMatchObject({ maxCards: 3, usesPerPlayPhase: 1 });
  });

  it('receives: another Kingdom and an Ambitionist (draw), no Kingdom shown (no draw), never an ally or the eliminated', () => {
    let s = six(undefined, { generals: hiddenSeat });
    s = withSeat(withSeat(s, 'seat-d', { eliminated: true }), 'seat-f', { kingdom: 'Wei', allegiance: 'ambitionist' });
    expect(receivers(s)).toEqual([
      { seatId: 'seat-b', draws: true },
      { seatId: 'seat-c', draws: false },
      { seatId: 'seat-f', draws: true },
    ]);
  });

  it('lets an Ambitionist give to everyone else, the players of their General’s Kingdom included', () => {
    const s = withSeat(six(), 'seat-a', { allegiance: 'ambitionist' });
    expect(receivers(s).map((r) => r.seatId)).toEqual(['seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f']);
  });

  it('offers nothing to a giver with no Kingdom shown', () => {
    const s = six(undefined, { generals: { 'seat-a': ['filler-xu-huang', 'filler-dong-zhuo', false] } });
    expect(receivers(s)).toEqual([]);
    expect(offer(s)).toBeUndefined();
  });

  it('lets a player under Lure Tiger receive', () => {
    const away: GameState = { ...six(), turn: { ...six().turn, away: ['seat-b'] } };
    const s = act(away, give('seat-b', 'm1'));
    expect(handIds(s, 'seat-b')).toEqual(['m1']);
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
  });
});

describe('an alliance gift', () => {
  it('to another Kingdom draws as many', () => {
    const s = act(six([marked('m1'), marked('m2'), card('p', 'peach')]), give('seat-b', 'm2', 'm1'));
    expect(handIds(s, 'seat-b')).toEqual(['m2', 'm1']);
    expect(handIds(s, 'seat-a')).toEqual(['p', 'd1', 'd2']);
    expect(offer(s)).toBeUndefined();
  });

  it('to a player with no Kingdom shown draws nothing', () => {
    const s = act(six(undefined, { generals: hiddenSeat }), give('seat-c', 'm1'));
    expect(handIds(s, 'seat-c')).toEqual(['m1']);
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('asks nobody anything, holders of Wuxie included', () => {
    const start = six();
    const s = act({ ...start, zones: start.zones.map((z) => (z.id === 'seat-b:hand' ? { ...z, cards: [card('w', 'wuxie')] } : z)) }, give('seat-b', 'm1'));
    expect([s.pendingResponse, s.pendingChoice, s.pendingSelection]).toEqual([null, undefined, undefined]);
  });

  it('of the last hand card lets Linked Camps draw 1, and the gift draws as well', () => {
    const s = act(six([marked('m1')], { generals: { 'seat-a': ['lu-xun', 'filler-sun-jian'] }, kingdoms: { 'seat-a': 'Wu', 'seat-c': 'Wei' } }), give('seat-b', 'm1'));
    expect(abilityLog(s)).toEqual([expect.objectContaining({ abilityId: 'linked-camps', outcome: 'used' })]);
    expect(handIds(s, 'seat-a').sort()).toEqual(['d1', 'd2']);
  });

  it('to an ally is refused', () => {
    expect(isOfferedAction(give('seat-e', 'm1'), legal(six(), 'seat-a'))).toBe(true); // Filled-in fields are checked on resolve.
    expect(() => act(six(), give('seat-e', 'm1'))).toThrow('can’t receive');
  });
});
