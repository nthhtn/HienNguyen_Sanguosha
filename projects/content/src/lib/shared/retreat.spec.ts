import type { GameState } from 'engine';
import { card, handIds, harness, hp, table } from '../generals/skills.testing';
import { getSeatDistance, otherLivingSeatTargets } from './queries';
import { otherSeatsInTurnOrder } from './tools';

// A retreating seat (Seat.retreat, Hulao Gate) is out of play for every card: never a target, skipped by
// "all other players", left out of distance. seat-b, next to seat-a, is the one in Retreat.
const h = harness();
const retreatB = (s: GameState): GameState => ({
  ...s,
  seats: s.seats.map((x) => (x.id === 'seat-b' ? { ...x, combinedHp: 0, retreat: { turnsLeft: 2 } } : x)),
});
const targetsOf = (s: GameState, cardId: string) =>
  h.legal(s, 'seat-a').flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === cardId ? a.targets.map((t) => t.seatId) : []));

describe('A retreating seat', () => {
  it('is not a legal target of Sha, even next to the user', () => {
    const s = table({ 'seat-a:hand': [card('s1', 'sha')] });
    expect(targetsOf(s, 's1')).toContain('seat-b');
    expect(targetsOf(retreatB(s), 's1')).not.toContain('seat-b');
  });

  it('is not a legal target of Duel', () => {
    const s = retreatB(table({ 'seat-a:hand': [card('du', 'duel')] }));
    expect(targetsOf(s, 'du')).toEqual(['seat-c', 'seat-d']);
  });

  it('is skipped by an area card: Barbarians asks seat-c first', () => {
    const s = h.play(retreatB(table({ 'seat-a:hand': [card('ba', 'barbarians')] })), 'ba');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-c');
  });

  it('is skipped by Peach Garden, which heals the hurt seats in play', () => {
    const s = h.play(retreatB(table({ 'seat-a:hand': [card('pg', 'peach-garden')] }, { hp: { 'seat-c': 3 } })), 'pg');
    expect(hp(s, 'seat-b')).toBe(0);
    expect(hp(s, 'seat-c')).toBe(4);
  });

  it('is left out of "all other players" and of distance', () => {
    const s = retreatB(table());
    expect(otherSeatsInTurnOrder(s, 'seat-a').map((t) => t.seatId)).toEqual(['seat-c', 'seat-d']);
    expect(otherLivingSeatTargets(s, 'seat-a').map(([t]) => t.seatId)).toEqual(['seat-c', 'seat-d']);
    // Three seats in play: seat-c is next to seat-a, and seat-b is unreachable.
    expect(getSeatDistance(s, 'seat-a', 'seat-c')).toBe(1);
    expect(getSeatDistance(s, 'seat-a', 'seat-b')).toBe(Number.POSITIVE_INFINITY);
  });

  it('draws nothing from Harvest, which turns up one card per seat in play', () => {
    const drawPile = ['h1', 'h2', 'h3', 'h4'].map((id) => card(id, 'sha'));
    const s = h.play(retreatB(table({ 'seat-a:hand': [card('hv', 'harvest')], drawPile })), 'hv');
    expect(s.zones.find((z) => z.kind === 'processing')!.cards).toHaveLength(3);
    expect(handIds(s, 'seat-b')).toEqual([]);
  });
});
