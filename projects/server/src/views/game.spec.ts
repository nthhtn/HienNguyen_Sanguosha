import { createPlayer, createSeat, getLegalActions, resolve } from 'engine';
import type { Action, CardInstance, EngineEvent, GameState, Seat } from 'engine';
import { buildContentRegistry, guozhanMode } from 'content';
import { applyMove, IllegalMoveError } from '../game/engineGame';
import { toGameUpdate } from './game';

const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'refusing-death' };

function stateWithHiddenSkillEvent(): GameState {
  const seats = [createSeat('seat-a', 0, 'Wei', 'general-x', 'general-y', () => 4), createSeat('seat-b', 1, 'Shu', 'general-z', 'general-w', () => 4)];
  const event = { kind: 'ChoiceMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'refusing-death' }, verb: 'use', shows: 'none' } as unknown as EngineEvent;
  return {
    seats,
    players: [createPlayer('p1', 'seat-a', 'human', 'P1'), createPlayer('p2', 'seat-b', 'bot', 'P2')],
    turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] },
    phase: 'Play',
    zones: [],
    pendingResponse: null,
    log: [event],
    rng: { seed: 1, counter: 0 },
    result: null,
    generalSelection: null,
  } as unknown as GameState;
}

describe('toGameUpdate', () => {
  const update = (seatId: string) =>
    toGameUpdate({ gameId: 'g', seq: 1, state: stateWithHiddenSkillEvent(), seatId, legalActions: [], logFrom: 0, clock: null, paused: false });

  it('leaves a hidden General’s skill id out of the events for another seat', () => {
    expect(JSON.stringify(update('seat-a').events)).not.toContain('refusing-death');
  });

  it('keeps it in the events for the owner', () => {
    expect(JSON.stringify(update('seat-b').events)).toContain('refusing-death');
  });
});

describe('toGameUpdate: cards under Wooden Ox', () => {
  const registry = buildContentRegistry();
  const card = (instanceId: string, definitionId: string): CardInstance => ({ instanceId, definitionId, suit: 'spade', rank: 7 });
  const seatIds = ['seat-a', 'seat-b', 'seat-c'];
  const table = (): GameState => ({
    seats: seatIds.map((id, i) => ({ ...createSeat(id, i, (['Wei', 'Shu', 'Wu'] as const)[i], 'cao-cao', 'xiahou-dun', () => 4), underTreasure: { zoneId: `${id}:treasure` } })),
    players: seatIds.map((id) => createPlayer(`p-${id}`, id, 'human', id)),
    turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] },
    phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [] },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      { id: 'processing', kind: 'processing', cards: [] },
      ...seatIds.flatMap((id): GameState['zones'] => [
        { id: `${id}:hand`, kind: 'hand', ownerSeatId: id, cards: id === 'seat-a' ? [card('p', 'peach')] : [] },
        { id: `${id}:equip`, kind: 'equip', ownerSeatId: id, cards: id === 'seat-a' ? [card('ox', 'wooden-ox')] : [] },
        { id: `${id}:judgment`, kind: 'judgment', ownerSeatId: id, cards: [] },
        { id: `${id}:treasure`, kind: 'pile', ownerSeatId: id, secret: true, cards: id === 'seat-a' ? [card('u', 'wuxie')] : [] },
      ]),
    ],
    pendingResponse: null,
    log: [],
    rng: { seed: 1, counter: 0 },
    result: null,
    generalSelection: null,
  });
  const act = (s: GameState, action: Action) => resolve(s, action, { registry, mode: guozhanMode }).state;
  const pick = (s: GameState, id: string) => act(s, { kind: 'SelectAction', seatId: 'seat-a', selectionId: s.pendingSelection!.id, ids: [id] });
  const stored = (() => {
    const s = table();
    return pick(act(s, getLegalActions(s, 'seat-a', registry).find((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'equipment')!), 'p');
  })();
  const update = (state: GameState, seatId: string) => toGameUpdate({ gameId: 'g', seq: 1, state, seatId, legalActions: [], logFrom: 0, clock: null, paused: false });
  const pile = (state: GameState, seatId: string, ownerId: string) => update(state, seatId).view.zones.find((z) => z.id === `${ownerId}:treasure`)!.cards;
  const faces = (part: unknown) => ['peach', 'wuxie'].filter((id) => JSON.stringify(part).includes(id));

  it('shows another seat their number and no face, in the view and in the events', () => {
    const { view, events } = update(stored, 'seat-b');
    expect(pile(stored, 'seat-b', 'seat-a')).toHaveLength(2);
    expect(faces(view)).toEqual([]);
    expect(events.some((e) => e.kind === 'CardMovedEvent' && e.cardInstanceId === 'p')).toBe(true);
    expect(faces(events)).toEqual([]);
  });

  it('shows them to the wearer, and to the new wearer alone once the Ox has moved', () => {
    expect(faces(update(stored, 'seat-a').view)).toEqual(['peach', 'wuxie']);
    const moved = pick(stored, 'seat-b');
    expect(faces(update(moved, 'seat-b').view)).toEqual(['peach', 'wuxie']);
    for (const seatId of ['seat-a', 'seat-c']) {
      expect(pile(moved, seatId, 'seat-b')).toHaveLength(2);
      expect(faces(update(moved, seatId).view)).toEqual([]);
    }
    expect(faces(update(moved, 'seat-c').events)).toEqual([]);
  });
});

describe('a gift of alliance cards', () => {
  const registry = buildContentRegistry();
  const ctx = { registry, mode: guozhanMode };
  const card = (instanceId: string, alliance?: true): CardInstance => ({ instanceId, definitionId: 'sha', suit: 'spade', rank: 11, ...(alliance ? { alliance } : {}) });
  const seatIds = ['seat-a', 'seat-b', 'seat-c'];
  const revealed = (s: Seat): Seat => ({ ...s, generals: { main: { ...s.generals!.main, revealed: true }, deputy: { ...s.generals!.deputy!, revealed: true } } });
  const table = (): GameState => ({
    seats: seatIds.map((id, i) => revealed(createSeat(id, i, (['Wei', 'Shu', 'Wei'] as const)[i], 'cao-cao', 'xiahou-dun', () => 4))),
    players: seatIds.map((id) => createPlayer(`p-${id}`, id, 'human', id)),
    turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] },
    phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [card('d1', true), card('d2', true)] },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      { id: 'processing', kind: 'processing', cards: [] },
      ...seatIds.flatMap((id): GameState['zones'] => [
        { id: `${id}:hand`, kind: 'hand', ownerSeatId: id, cards: id === 'seat-a' ? [card('m', true), card('p')] : [] },
        { id: `${id}:equip`, kind: 'equip', ownerSeatId: id, cards: [] },
        { id: `${id}:judgment`, kind: 'judgment', ownerSeatId: id, cards: [] },
      ]),
    ],
    pendingResponse: null,
    log: [],
    rng: { seed: 1, counter: 0 },
    result: null,
    generalSelection: null,
  });
  const give = (cardInstanceIds: string[], toSeatId: string): Action => ({ kind: 'GiveAllianceCardsAction', seatId: 'seat-a', cardInstanceIds, toSeatId });

  it('is refused for a card or a player the seat was not offered, or a malformed list', () => {
    for (const bad of [give(['p'], 'seat-b'), give(['d1'], 'seat-b'), give(['m'], 'seat-c'), give(['m', 'm'], 'seat-b'), give([], 'seat-b'), give('m' as unknown as string[], 'seat-b'), give([null] as unknown as string[], 'seat-b')]) {
      expect(() => applyMove(ctx, table(), 'seat-a', [bad])).toThrow(IllegalMoveError);
    }
  });

  it('tells another seat how many cards went to whom, and no mark on a card it cannot see', () => {
    const [state] = applyMove(ctx, table(), 'seat-a', [give(['m'], 'seat-b')]);
    const update = (seatId: string) => toGameUpdate({ gameId: 'g', seq: 1, state, seatId, legalActions: [], logFrom: 0, clock: null, paused: false });
    const seen = update('seat-c');
    expect(seen.events[0]).toEqual({ kind: 'AllianceCardsGivenEvent', seatId: 'seat-a', toSeatId: 'seat-b', count: 1 });
    expect(JSON.stringify(seen)).not.toContain('"alliance"');
    const hand = (seatId: string) => update(seatId).view.zones.find((z) => z.id === `${seatId}:hand`)!.cards.filter((c) => c.alliance).map((c) => c.instanceId);
    expect(hand('seat-a')).toEqual(['d1']);
    expect(hand('seat-b')).toEqual(['m']);
  });
});
