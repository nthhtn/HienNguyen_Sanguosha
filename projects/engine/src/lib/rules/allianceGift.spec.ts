import { advanceToDecision, resolve } from '../pipeline/resolve';
import { Action } from '../pipeline/actions';
import { createRng } from '../rng/rng';
import { CardInstance, GameState } from '../domain/types';
import { AllianceReceiver, CardDefinition, ContentRegistry, GameModeDefinition } from '../registry/types';
import { getLegalActions } from './legality';
import { isOfferedAction } from './offered';
import { EXTRA_PLAY_FLAG } from './phaseSequence';

type Give = Extract<Action, { kind: 'GiveAllianceCardsAction' }>;

const filler: CardDefinition = { id: 'filler', name: 'Filler', category: 'basic', legalPlayTargets: () => [], play: () => [] };
// Test rule: up to 3 cards once per Play Phase, to seat b (the giver draws) or seat c (it does not); never to seat d.
const RECEIVERS: AllianceReceiver[] = [{ seatId: 'seat-b', draws: true }, { seatId: 'seat-c', draws: false }];
const registryWith = (receivers: AllianceReceiver[] | null): ContentRegistry => ({
  cards: new Map([[filler.id, filler]]),
  generals: new Map(),
  ...(receivers ? { allianceGift: { maxCards: 3, usesPerPlayPhase: 1, receivers: (_state: GameState, seatId: string) => (seatId === 'seat-a' ? receivers : []) } } : {}),
});
const registry = registryWith(RECEIVERS);
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const ctx = { registry, mode };

const plain = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'filler', suit: 'club', rank: 5 });
const marked = (instanceId: string): CardInstance => ({ ...plain(instanceId), alliance: true });

// Seat a's turn, with `hand` in hand and `under` under its Treasure.
function table(hand: CardInstance[] = [marked('m1'), plain('p1'), marked('m2')], under: CardInstance[] = [], phase: GameState['phase'] = 'Play'): GameState {
  const ids = ['seat-a', 'seat-b', 'seat-c', 'seat-d'];
  return {
    seats: ids.map((id, index) => ({
      id, index, kingdom: 'Wu' as const, combinedHp: 4, maxCombinedHp: 4, eliminated: false, generals: null,
      hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, underTreasure: { zoneId: `${id}:treasure` },
    })),
    players: [], turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] }, phase,
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: Array.from({ length: 9 }, (_, i) => plain(`d${i + 1}`)) },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      ...ids.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: id === 'seat-a' ? hand : [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: [] },
        { id: `${id}:treasure`, kind: 'pile' as const, ownerSeatId: id, secret: true as const, cards: id === 'seat-a' ? under : [] },
      ]),
    ],
    pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const offers = (s: GameState, seatId = 'seat-a', reg = registry) => getLegalActions(s, seatId, reg).filter((a): a is Give => a.kind === 'GiveAllianceCardsAction');
const give = (cardInstanceIds: string[], toSeatId = 'seat-b', seatId = 'seat-a'): Give => ({ kind: 'GiveAllianceCardsAction', seatId, cardInstanceIds, toSeatId });
const act = (s: GameState, action: Action) => resolve(s, action, ctx).state;
const handOf = (s: GameState, seatId: string) => s.zones.find((z) => z.id === `${seatId}:hand`)!.cards.map((c) => c.instanceId);

describe('giving marked cards: the offer', () => {
  it('is one template with the marked hand cards, how many may go, and who may receive', () => {
    expect(offers(table())).toEqual([{ ...give([], ''), pick: { cardIds: ['m1', 'm2'], max: 2, receivers: RECEIVERS } }]);
    expect(offers(table(['1', '2', '3', '4'].map(marked)))[0].pick!.max).toBe(3);
  });

  it('is made only to the turn owner, in the Play Phase, with nothing pending', () => {
    expect(offers(table(), 'seat-b')).toEqual([]);
    expect(offers(table(undefined, [], 'Discard'))).toEqual([]);
    const asked: GameState = { ...table(), pendingChoice: { id: 'c', seatId: 'seat-a', reason: { kind: 'partner-reward' }, verb: 'pick', options: [] } };
    expect(offers(asked)).toEqual([]);
  });

  it('needs a marked card in the hand, a receiver and a rule', () => {
    expect(offers(table([plain('p1')]))).toEqual([]);
    expect(offers(table([plain('p1')], [marked('u1')]))).toEqual([]);
    expect(offers(table(), 'seat-a', registryWith([]))).toEqual([]);
    expect(offers(table(), 'seat-a', registryWith(null))).toEqual([]);
  });

  it('leaves out a marked card under a Treasure', () => {
    expect(offers(table(undefined, [marked('u1')]))[0].pick!.cardIds).toEqual(['m1', 'm2']);
  });
});

describe('giving marked cards: the gift', () => {
  it('moves the cards, then the giver draws one for each', () => {
    const s = act(table(), give(['m1', 'm2']));
    expect(handOf(s, 'seat-a')).toEqual(['p1', 'd1', 'd2']);
    expect(handOf(s, 'seat-b')).toEqual(['m1', 'm2']);
    expect(s.log.map((e) => e.kind)).toEqual(['AllianceCardsGivenEvent', 'CardMovedEvent', 'CardMovedEvent', 'CardsDrawnEvent']);
    expect(s.log[0]).toEqual({ kind: 'AllianceCardsGivenEvent', seatId: 'seat-a', toSeatId: 'seat-b', count: 2 });
  });

  it('draws nothing when the receiver makes none', () => {
    const s = act(table(), give(['m1'], 'seat-c'));
    expect(handOf(s, 'seat-a')).toEqual(['p1', 'm2']);
    expect(handOf(s, 'seat-c')).toEqual(['m1']);
    expect(s.log.some((e) => e.kind === 'CardsDrawnEvent')).toBe(false);
  });

  it('is counted for this Play Phase, and offered again in another one', () => {
    const extra = advanceToDecision({ ...table(undefined, [], 'Start'), turn: { ...table().turn, flags: { [EXTRA_PLAY_FLAG]: true } } }, ctx).state;
    expect('phaseUses' in extra.turn).toBe(false);
    let s = act(extra, give(['m1']));
    expect(s.turn.phaseUses).toEqual({ 'seat-a/alliance-gift': 1 });
    expect(offers(s)).toEqual([]);
    expect(() => act(s, give(['m2']))).toThrow('can’t give');
    s = act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    expect(s.phase).toBe('Play');
    expect(offers(s)).toHaveLength(1);
  });

  it.each<[string, Give]>([
    ['an unmarked card', give(['p1'])],
    ['a card under a Treasure', give(['u1'])],
    ['the same card twice', give(['m1', 'm1'])],
    ['too many cards', give(['m1', 'm2', 'm3', 'm4'])],
    ['no cards', give([])],
    ['a seat that may not receive', give(['m1'], 'seat-d')],
    ['an unknown seat', give(['m1'], 'seat-z')],
    ['a value that is no list', give('m1' as unknown as string[])],
    ['nothing at all', { ...give(['m1']), cardInstanceIds: undefined as unknown as string[] }],
    ['someone else’s turn', give(['m1'], 'seat-c', 'seat-b')],
  ])('refuses %s', (_what, action) => {
    const s = table([marked('m1'), plain('p1'), marked('m2'), marked('m3'), marked('m4')], [marked('u1')]);
    const before = JSON.stringify(s);
    expect(() => act(s, action)).toThrow('can’t give');
    expect(JSON.stringify(s)).toBe(before);
  });

  it('trusts its own rule, not the `pick` a player sends back', () => {
    const action = { ...give(['p1'], 'seat-d'), pick: { cardIds: ['p1'], max: 9, receivers: [{ seatId: 'seat-d', draws: true }] } };
    expect(() => act(table(), action)).toThrow('can’t give');
  });

  it('counts as offered once filled in, with or without its pick, for that seat only', () => {
    const legal = offers(table());
    expect(isOfferedAction(give(['m1']), legal)).toBe(true);
    expect(isOfferedAction({ ...legal[0], cardInstanceIds: ['m1'], toSeatId: 'seat-b' }, legal)).toBe(true);
    expect(isOfferedAction(give(['m1'], 'seat-b', 'seat-c'), legal)).toBe(false);
  });
});
