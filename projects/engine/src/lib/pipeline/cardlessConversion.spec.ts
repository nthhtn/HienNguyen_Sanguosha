import { advanceToDecision, resolve } from './resolve';
import { Action } from './actions';
import { createRng } from '../rng/rng';
import { getLegalActions } from '../rules/legality';
import { AbilityOwner, GameState, PendingResponse } from '../domain/types';
import { CardDefinition, ContentRegistry, GameModeDefinition, SkillDefinition } from '../registry/types';

type UseConversion = Extract<Action, { kind: 'UseConversionAction' }>;
const b = { kind: 'seat' as const, seatId: 'b' };
// Bolt: played at seat b, deals it 1 damage; as an answer it does nothing itself.
const bolt: CardDefinition = {
  id: 'bolt', name: 'Bolt', category: 'basic',
  legalPlayTargets: (state) => ((state.turn.cardPlays?.['bolt'] ?? 0) < 1 ? [[b]] : []),
  play: (_s, ctx) => (ctx.respondingTo ? [] : [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: ctx.seatId }, target: ctx.targets[0], amount: 1, nature: 'normal' } }]),
};
// Poems: a Bolt with no card, paid for by turning face down (only while face up).
const poems: SkillDefinition = {
  id: 'poems',
  conversions: [{
    id: 'poem', as: 'bolt', cards: 0, when: 'both',
    payable: (state, seatId) => !state.seats.find((s) => s.id === seatId)!.faceDown,
    cost: (_state, seatId) => [{ kind: 'TurnFaceDownEffect', seatId }],
  }],
};
const registry: ContentRegistry = {
  cards: new Map([[bolt.id, bolt]]),
  generals: new Map([['g', { id: 'g', kingdom: 'Wei', maxHp: 4, skills: [poems] }]]),
};
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const ctx = { registry, mode };
const owner: AbilityOwner = { kind: 'general', seatId: 'a', slot: 'main', skillId: 'poems' };
const via = { owner, conversionId: 'poem' };

function table(opts: { faceDown?: boolean; pending?: PendingResponse | null } = {}): GameState {
  const seat = (id: string, index: number, general: string) => ({
    id, index, kingdom: 'Wei' as const, combinedHp: 4, maxCombinedHp: 4, eliminated: false,
    generals: { main: { generalDefinitionId: general, revealed: true }, deputy: null },
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
    ...(id === 'a' && opts.faceDown ? { faceDown: true as const } : {}),
  });
  return {
    seats: [seat('a', 0, 'g'), seat('b', 1, 'none')], players: [], turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [] }, { id: 'discardPile', kind: 'discardPile', cards: [] },
      { id: 'a:hand', kind: 'hand', ownerSeatId: 'a', cards: [{ instanceId: 'h1', definitionId: 'bolt', suit: 'heart', rank: 5 }] },
      { id: 'a:equip', kind: 'equip', ownerSeatId: 'a', cards: [] }, { id: 'b:hand', kind: 'hand', ownerSeatId: 'b', cards: [] }, { id: 'b:equip', kind: 'equip', ownerSeatId: 'b', cards: [] },
    ],
    pendingResponse: opts.pending ?? null, log: [], rng: createRng(1), result: null, generalSelection: null,
  } as unknown as GameState;
}
const window: PendingResponse = {
  id: 'w1', respondingSeatId: 'a', allowedActionKinds: ['RespondAction', 'PassAction'], allowedCardIds: ['bolt'],
  context: { effect: { kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId: 'a' }, amount: 1, nature: 'normal' } } },
  onAnswer: [{ kind: 'DamageEffect', damage: { source: null, target: b, amount: 1, nature: 'normal' } }],
};
const conversions = (s: GameState) => getLegalActions(s, 'a', registry).filter((x): x is UseConversion => x.kind === 'UseConversionAction');
const act = (s: GameState, action: Action) => resolve(s, action, ctx).state;
const hp = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!.combinedHp;
const faceDown = (s: GameState) => !!s.seats.find((x) => x.id === 'a')!.faceDown;

describe('a conversion of no cards with a cost', () => {
  it('is offered in the Play Phase while its cost can be paid, with no card needed', () => {
    expect(conversions(table())).toEqual([{ kind: 'UseConversionAction', seatId: 'a', via, targets: [b] }]);
  });

  it('is not offered when the cost cannot be paid (already face down)', () => {
    expect(conversions(table({ faceDown: true }))).toEqual([]);
  });

  it('pays the cost and makes the card at once: no selection, nothing leaves the hand, counted toward the limit', () => {
    const s = act(table(), conversions(table())[0]);
    expect(s.pendingSelection ?? null).toBeNull();
    expect(faceDown(s)).toBe(true);
    expect(hp(s, 'b')).toBe(3);
    expect(s.turn.cardPlays).toEqual({ bolt: 1 });
    expect(s.zones.find((z) => z.id === 'a:hand')!.cards.map((c) => c.instanceId)).toEqual(['h1']);
    expect(s.log.find((e) => e.kind === 'CardPlayedEvent')).toMatchObject({ seatId: 'a', targets: [b], card: { as: 'bolt', physical: [], via: { owner, abilityId: 'poems', conversionId: 'poem' } } });
  });

  it('answers a window that allows the card: cost paid, the window answered, uncounted', () => {
    const open = advanceToDecision(table({ pending: window }), ctx).state;
    expect(conversions(open)).toEqual([{ kind: 'UseConversionAction', seatId: 'a', via, targets: [], pendingResponseId: 'w1' }]);
    const s = act(open, conversions(open)[0]);
    expect(s.pendingSelection ?? null).toBeNull();
    expect(s.pendingResponse).toBeNull();
    expect(faceDown(s)).toBe(true);
    expect(hp(s, 'a')).toBe(4);
    expect(hp(s, 'b')).toBe(3);
    expect(s.turn.cardPlays?.['bolt'] ?? 0).toBe(0);
  });

  it('is refused once the cost cannot be paid', () => {
    expect(() => act(table({ faceDown: true }), { kind: 'UseConversionAction', seatId: 'a', via, targets: [b] })).toThrow('can’t use that conversion');
  });
});
