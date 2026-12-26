import type { GameState } from 'engine';
import { card, handIds, harness, ids, kwMode, registry, seat, table, TableOptions } from '../generals/skills.testing';

// Threaten Emperor (spec "Threaten Emperor"): a player of a big Kingdom ends their Play Phase; at the start of the End
// Phase they may discard a hand card for an extra turn after this one.
const { act, legal, play, pass, respond, select, cancel } = harness(kwMode);

const pile = Array.from({ length: 40 }, (_, i) => card(`x${i}`, 'shan', 'heart', 2));
// Seats a and b Wei (big), c Shu, d Qun.
const court = (hand: ReturnType<typeof card>[] = [card('k', 'shan'), card('k2', 'shan')], o: TableOptions = {}, more: Record<string, ReturnType<typeof card>[]> = {}) =>
  table({ 'seat-a:hand': [card('te', 'threaten-emperor', 'diamond', 4), ...hand], drawPile: pile, ...more }, { kingdoms: { 'seat-b': 'Wei', 'seat-c': 'Shu' }, ...o });
const offers = (s: GameState, seatId = 'seat-a') => legal(s, seatId).flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === 'te' ? [a.targets] : []));
// Ends turns until `seatId`'s has begun, discarding down where owed.
const owners = (s: GameState, turns: number): string[] => {
  const seen = [s.turn.ownerSeatId];
  let turn = s.turn.turnNumber;
  for (let i = 0; i < 200 && seen.length <= turns; i++) {
    const owner = s.turn.ownerSeatId;
    const actions = legal(s, owner);
    const next = actions.find((a) => a.kind === 'EndPhaseAction') ?? actions.find((a) => a.kind === 'DiscardCardAction') ?? actions[0];
    s = act(s, next);
    if (s.turn.turnNumber !== turn) {
      turn = s.turn.turnNumber;
      seen.push(s.turn.ownerSeatId);
    }
  }
  return seen;
};

describe('Threaten Emperor', () => {
  it('is a registered Tool a player of a big Kingdom uses on themself', () => {
    expect(registry.cards.get('threaten-emperor')).toMatchObject({ category: 'tool', name: 'Threaten Emperor' });
    expect(offers(court())).toEqual([[seat('seat-a')]]);
  });

  it('is not offered to a small Kingdom, to a player with none shown, or while no Kingdom is big', () => {
    expect(offers(court([], { kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Shu' } }))).toEqual([]);
    expect(offers(court([], { generals: { 'seat-a': ['filler-xu-huang', 'filler-dong-zhuo', false] } }))).toEqual([]);
    expect(offers(court([], { kingdoms: { 'seat-b': 'Wu', 'seat-c': 'Shu' } }))).toEqual([]);
  });

  it('is offered to a lone player who wears Jade Seal', () => {
    expect(offers(court([], { kingdoms: { 'seat-b': 'Wu', 'seat-c': 'Shu' } }, { 'seat-a:equip': [card('js', 'jade-seal')] }))).toHaveLength(1);
  });

  it('ends the Play Phase and, after the discards, asks for a hand card', () => {
    const s = play(court(), 'te', 'seat-a');
    expect(s.phase).toBe('End');
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'cards', eligibleIds: ['k', 'k2'], min: 1, max: 1 });
    // Over the hand limit, the Discard Phase comes first.
    const over = play(court([1, 2, 3, 4, 5].map((n) => card(`k${n}`, 'shan'))), 'te', 'seat-a');
    expect(over.phase).toBe('Discard');
    expect(over.pendingSelection ?? null).toBeNull();
  });

  it('a hand card buys one extra turn, after which the order goes on as before', () => {
    const s = select(play(court(), 'te', 'seat-a'), 'k');
    expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['te', 'k']));
    expect(s.turn).toMatchObject({ turnNumber: 2, ownerSeatId: 'seat-a' });
    expect(s.turn.flags).toBeUndefined();
    expect(s.log).toContainEqual({ kind: 'ExtraTurnGrantedEvent', seatId: 'seat-a', cardId: 'threaten-emperor' });
    expect(owners(s, 2)).toEqual(['seat-a', 'seat-b', 'seat-c']);
  });

  it('may be played again in the extra turn', () => {
    let s = select(play(court([card('te2', 'threaten-emperor'), card('k', 'shan'), card('k2', 'shan')]), 'te', 'seat-a'), 'k');
    s = select(play(s, 'te2', 'seat-a'), 'k2');
    expect(s.turn).toMatchObject({ turnNumber: 3, ownerSeatId: 'seat-a' });
    expect(owners(s, 2)).toEqual(['seat-a', 'seat-b', 'seat-c']);
  });

  it('declined, or with an empty hand, gives no extra turn', () => {
    const declined = cancel(play(court(), 'te', 'seat-a'));
    expect(declined.turn.ownerSeatId).toBe('seat-b');
    expect(handIds(declined, 'seat-a')).toEqual(['k', 'k2']);
    expect(play(court([]), 'te', 'seat-a').turn.ownerSeatId).toBe('seat-b');
  });

  it('a card under Wooden Ox is no hand card to discard', () => {
    const s = play(court([], { treasures: true }, { 'seat-a:equip': [card('ox', 'wooden-ox')], 'seat-a:treasure': [card('u', 'shan')] }), 'te', 'seat-a');
    expect(s.turn.ownerSeatId).toBe('seat-b');
  });

  it('cancelled by Wuxie, the Play Phase goes on and nothing is asked', () => {
    let s = respond(play(court([card('k', 'shan')], {}, { 'seat-d:hand': [card('w', 'wuxie')] }), 'te', 'seat-a'), 'w');
    while (s.pendingResponse) s = pass(s);
    expect(s).toMatchObject({ phase: 'Play', turn: { ownerSeatId: 'seat-a' } });
    expect(act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' }).turn.ownerSeatId).toBe('seat-b');
  });

  it('losing the big Kingdom afterwards changes nothing', () => {
    let s = play(court(undefined, {}, { 'seat-d:hand': [card('w', 'wuxie')] }), 'te', 'seat-a');
    s = { ...s, seats: s.seats.map((x) => (x.id === 'seat-b' ? { ...x, eliminated: true } : x)) };
    s = pass(s);
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a' });
  });
});
