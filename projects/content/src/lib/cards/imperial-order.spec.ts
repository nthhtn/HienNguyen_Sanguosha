import type { GameState } from 'engine';
import { redactStateForSeat } from 'engine';
import { card, handIds, harness, ids, kwMode, registry, table, TableOptions } from '../generals/skills.testing';

// Imperial Order (spec "Imperial Order"): every player with no Kingdom shown reveals a General and draws 1, discards an
// Equipment card, or loses 1 HP.
const { legal, play, pass, respond, choose, select } = harness(kwMode);

const hidden: [string, string, boolean] = ['filler-xu-huang', 'filler-dong-zhuo', false];
const order = (hiddenSeats: string[], more: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) =>
  table(
    { 'seat-a:hand': [card('io', 'imperial-order', 'club', 3)], drawPile: [card('d1', 'shan', 'heart', 1), card('d2', 'shan', 'heart', 2)], ...more },
    { generals: Object.fromEntries(hiddenSeats.map((id) => [id, hidden])), ...o }
  );
const offers = (s: GameState) => legal(s, 'seat-a').flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === 'io' ? [a.targets.map((t) => t.seatId)] : []));
const options = (s: GameState) => s.pendingChoice!.options.map((o) => `${o.id}${o.disabled ? ' (disabled)' : ''}`);
const seatB = (s: GameState) => s.seats[1];

describe('Imperial Order', () => {
  it('is a registered Tool at every player with no Kingdom shown, its user first', () => {
    expect(registry.cards.get('imperial-order')).toMatchObject({ category: 'tool', name: 'Imperial Order' });
    expect(offers(order(['seat-b', 'seat-d']))).toEqual([['seat-b', 'seat-d']]);
    expect(offers(order(['seat-a', 'seat-c']))).toEqual([['seat-a', 'seat-c']]);
    expect(offers(order([]))).toEqual([]);
  });

  it('leaves out an Ambitionist who shows a General', () => {
    const s = order(['seat-b']);
    expect(offers({ ...s, seats: s.seats.map((x) => (x.id === 'seat-c' ? { ...x, allegiance: 'ambitionist' as const } : x)) })).toEqual([['seat-b']]);
  });

  it.each(['main', 'deputy'] as const)('reveals the %s General, then draws 1', (slot) => {
    const open = play(order(['seat-b']), 'io', 'seat-b');
    expect(open.pendingChoice).toMatchObject({ seatId: 'seat-b', secret: true });
    const s = choose(open, `order-reveal-${slot}`);
    expect(seatB(s).generals![slot]!.revealed).toBe(true);
    expect(seatB(s).generals![slot === 'main' ? 'deputy' : 'main']!.revealed).toBe(false);
    expect(handIds(s, 'seat-b')).toContain('d1');
  });

  it('offers no reveal to a player barred from it', () => {
    const s = play(order(['seat-b'], {}, { generals: { 'seat-a': ['kingdomWars:zou-shi', 'filler-dong-zhuo'], 'seat-b': hidden } }), 'io', 'seat-b');
    expect(options(s)).toEqual(['order-discard (disabled)', 'order-lose-hp']);
  });

  it('discards the only Equipment card at once, from the hand or worn', () => {
    const worn = choose(play(order(['seat-b'], { 'seat-b:equip': [card('cb', 'crossbow')], 'seat-b:hand': [card('x', 'sha')] }), 'io', 'seat-b'), 'order-discard');
    expect(worn.pendingSelection ?? null).toBeNull();
    expect(ids(worn, 'discardPile')).toEqual(expect.arrayContaining(['cb', 'io']));
    const held = choose(play(order(['seat-b'], { 'seat-b:hand': [card('cb', 'crossbow'), card('x', 'sha')] }), 'io', 'seat-b'), 'order-discard');
    expect(handIds(held, 'seat-b')).toEqual(['x']);
  });

  it('with several, asks for exactly 1, which cannot be cancelled; cards under a Treasure do not count', () => {
    const cards = { 'seat-b:equip': [card('ox', 'wooden-ox')], 'seat-b:hand': [card('cb', 'crossbow'), card('x', 'sha')], 'seat-b:treasure': [card('u', 'axe')] };
    let s = choose(play(order(['seat-b'], cards, { treasures: true }), 'io', 'seat-b'), 'order-discard');
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-b', of: 'cards', min: 1, max: 1 });
    expect([...s.pendingSelection!.eligibleIds].sort()).toEqual(['cb', 'ox']);
    expect(legal(s, 'seat-b').some((a) => a.kind === 'CancelSelectionAction')).toBe(false);
    s = select(s, 'cb');
    expect(handIds(s, 'seat-b')).toEqual(['x']);
  });

  it('tells nobody else that a player holds no Equipment', () => {
    const s = play(order(['seat-b'], { 'seat-b:hand': [card('x', 'sha')] }), 'io', 'seat-b');
    expect(options(s)).toEqual(['order-reveal-main', 'order-reveal-deputy', 'order-discard (disabled)', 'order-lose-hp']);
    expect(redactStateForSeat(s, 'seat-a').pendingChoice!.options).toEqual([]);
    expect(legal(s, 'seat-b').flatMap((a) => (a.kind === 'ChooseOptionAction' ? [a.optionId] : []))).not.toContain('order-discard');
  });

  it('loses 1 HP, which may bring on dying', () => {
    const lost = choose(play(order(['seat-b']), 'io', 'seat-b'), 'order-lose-hp');
    expect(seatB(lost).combinedHp).toBe(3);
    const dying = choose(play(order(['seat-b'], {}, { hp: { 'seat-b': 1 } }), 'io', 'seat-b'), 'order-lose-hp');
    expect(dying.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', allowedCardIds: expect.arrayContaining(['peach']) });
  });

  it('asks each target in turn, skipping one a Wuxie saves and one who shows a Kingdom by then', () => {
    let s = play(order(['seat-b', 'seat-c', 'seat-d'], { 'seat-a:hand': [card('io', 'imperial-order'), card('w', 'wuxie')] }), 'io', 'seat-b', 'seat-c', 'seat-d');
    s = respond(s, 'w');
    while (s.pendingResponse) s = pass(s);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-c' });
    const shown = { ...s, seats: s.seats.map((x) => (x.id === 'seat-d' ? { ...x, generals: { ...x.generals!, main: { ...x.generals!.main!, revealed: true } } } : x)) };
    const end = choose(shown, 'order-lose-hp');
    expect(end.pendingChoice ?? null).toBeNull();
    expect(end.seats.map((x) => x.combinedHp)).toEqual([4, 4, 3, 4]);
  });
});
