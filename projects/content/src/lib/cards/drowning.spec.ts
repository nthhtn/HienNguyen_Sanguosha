import { withFillers } from '../generals/fillers.testing';
import { getLegalActions, resolve } from 'engine';
import type { Action, CardInstance, GameModeDefinition, GameState, Kingdom } from 'engine';
import { buildContentRegistry } from '../registry';
import { packCardData } from '../packs';

const registry = withFillers(buildContentRegistry());
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const ctx = { registry, mode };

const card = (instanceId: string, definitionId: string, suit: CardInstance['suit'] = 'spade', rank = 7): CardInstance => ({ instanceId, definitionId, suit, rank });
const pile = (n: number) => Array.from({ length: n }, (_, i) => card(`p${i}`, 'sha', 'club', i + 1));

// Four seats (a, b, c, d) at 4/4 HP; a's Play phase; `kingdoms` per seat.
function table(kingdoms: Kingdom[], cards: Record<string, CardInstance[]> = {}): GameState {
  const ids = ['seat-a', 'seat-b', 'seat-c', 'seat-d'];
  return {
    seats: ids.map((id, index) => ({
      id, index, kingdom: kingdoms[index], eliminated: false,
      generals: { main: { generalDefinitionId: 'filler-xu-huang', revealed: kingdoms[index] !== 'hidden' }, deputy: { generalDefinitionId: 'filler-dong-zhuo', revealed: kingdoms[index] !== 'hidden' } },
      combinedHp: 4, maxCombinedHp: 4,
      hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
    })),
    players: [], turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: cards['drawPile'] ?? pile(12) },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      { id: 'processing', kind: 'processing', cards: [] },
      ...ids.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: cards[`${id}:hand`] ?? [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: cards[`${id}:equip`] ?? [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: [] },
      ]),
    ],
    pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  };
}

const act = (s: GameState, action: Action) => resolve(s, action, ctx).state;
const play = (s: GameState, seatId = 'seat-b') => act(s, { kind: 'PlayCardAction', seatId: 'seat-a', cardInstanceId: 'dr', targets: [{ kind: 'seat', seatId }] });
const pass = (s: GameState) => act(s, { kind: 'PassAction', seatId: s.pendingResponse!.respondingSeatId, pendingResponseId: s.pendingResponse!.id });
const respond = (s: GameState, cardInstanceId: string) =>
  act(s, { kind: 'RespondAction', seatId: s.pendingResponse!.respondingSeatId, pendingResponseId: s.pendingResponse!.id, cardInstanceId });
const choose = (s: GameState, optionId: string) => act(s, { kind: 'ChooseOptionAction', seatId: s.pendingChoice!.seatId, choiceId: s.pendingChoice!.id, optionId });
const cardsIn = (s: GameState, zoneId: string) => s.zones.find((z) => z.id === zoneId)!.cards.map((c) => c.instanceId);
const seat = (s: GameState, id: string) => s.seats.find((x) => x.id === id)!;
const offered = (s: GameState) =>
  getLegalActions(s, 'seat-a', registry).flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === 'dr' ? a.targets.map((t) => (t.kind === 'seat' ? t.seatId : t.kind)) : []));
const patch = (s: GameState, seatId: string, change: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...change } : x)) });

const dr = card('dr', 'drowning', 'heart', 11);
const KINGDOMS: Kingdom[] = ['Wei', 'Shu', 'Wu', 'Qun'];
const worn = () => [card('axe1', 'axe', 'diamond', 5), card('lion1', 'silver-lion', 'club', 1)];
const board = (cards: Record<string, CardInstance[]> = {}) => table(KINGDOMS, { 'seat-a:hand': [dr], 'seat-b:equip': worn(), ...cards });

describe('Drowning', () => {
  it('is a Tool named as the pack names it', () => {
    expect(registry.cards.get('drowning')).toMatchObject({ id: 'drowning', category: 'tool', name: packCardData('drowning')!.name });
  });

  it('is offered only at other living seats that wear something', () => {
    let s = board({ 'seat-a:equip': [card('e1', 'axe')], 'seat-d:equip': [card('e2', 'crossbow')] });
    expect(offered(s)).toEqual(['seat-b', 'seat-d']);
    s = patch(s, 'seat-d', { eliminated: true });
    expect(offered(s)).toEqual(['seat-b']);
  });

  it('a black one is not offered at a seat protected from black Tools', () => {
    const protect = (black: boolean) => {
      const s = board({ 'seat-a:hand': [black ? card('dr', 'drowning', 'club', 12) : dr] });
      return patch(s, 'seat-b', { generals: { ...seat(s, 'seat-b').generals, main: { generalDefinitionId: 'jia-xu', revealed: true } } });
    };
    expect(offered(protect(true))).toEqual([]);
    expect(offered(protect(false))).toEqual(['seat-b']);
  });

  it('the target chooses between discarding and taking the damage', () => {
    const s = play(board());
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', verb: 'pick', reason: { kind: 'choice', card: { as: 'drowning' }, userSeatId: 'seat-a', targetSeatId: 'seat-b' } });
    expect(s.pendingChoice!.secret).toBeUndefined();
    expect(s.pendingChoice!.options.map((o) => [o.id, o.shows])).toEqual([
      ['drowning-discard', { kind: 'label', text: 'Discard All Your Equipment' }],
      ['drowning-damage', { kind: 'label', text: 'Take 1 Thunder Damage' }],
    ]);
  });

  it('discarding puts every worn card on the discard pile, and a worn Silver Lion heals 1', () => {
    const s = choose(play(patch(board({ 'seat-b:hand': [card('h1', 'peach')] }), 'seat-b', { combinedHp: 3 })), 'drowning-discard');
    expect(cardsIn(s, 'seat-b:equip')).toEqual([]);
    expect(cardsIn(s, 'discardPile')).toEqual(expect.arrayContaining(['axe1', 'lion1', 'dr']));
    expect(cardsIn(s, 'seat-b:hand')).toEqual(['h1']);
    expect(seat(s, 'seat-b').combinedHp).toBe(4);
    expect(s.pendingChoice).toBeFalsy();
  });

  it('the damage is 1 thunder from the user, equipment stays, and a chained target passes it on', () => {
    const s0 = patch(patch(board(), 'seat-b', { chained: true }), 'seat-c', { chained: true });
    const s = choose(play(s0), 'drowning-damage');
    const dealt = s.log.filter((e) => e.kind === 'DamageDealtEvent');
    expect(dealt[0]).toMatchObject({ damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'thunder', cause: { cardInstanceId: 'dr', card: { as: 'drowning' } } } });
    expect(seat(s, 'seat-b').combinedHp).toBe(3);
    expect(seat(s, 'seat-c').combinedHp).toBe(3);
    expect(cardsIn(s, 'seat-b:equip')).toEqual(['axe1', 'lion1']);
  });

  it('Wuxie cancels it with no choice opened', () => {
    let s = play(board({ 'seat-c:hand': [card('w1', 'wuxie')] }));
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c', reason: { kind: 'wuxie' } });
    s = respond(s, 'w1');
    expect(s.pendingChoice).toBeFalsy();
    expect(s.pendingResponse).toBeFalsy();
    expect(cardsIn(s, 'seat-b:equip')).toEqual(['axe1', 'lion1']);
    expect(seat(s, 'seat-b').combinedHp).toBe(4);
  });

  it('does nothing if the target wears nothing by the time it takes effect', () => {
    let s = play(board({ 'seat-c:hand': [card('w1', 'wuxie')] }));
    s = { ...s, zones: s.zones.map((z) => (z.id === 'seat-b:equip' ? { ...z, cards: [] } : z)) };
    s = pass(s);
    expect(s.pendingChoice).toBeFalsy();
    expect(seat(s, 'seat-b').combinedHp).toBe(4);
    expect(cardsIn(s, 'discardPile')).toEqual(['dr']);
  });
});
