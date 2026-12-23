import { advanceToDecision, resolve } from './resolve';
import { Action } from './actions';
import { createRng } from '../rng/rng';
import { CardInstance, EquipmentOwner, GameState } from '../domain/types';
import { CardDefinition, ContentRegistry, GameModeDefinition } from '../registry/types';
import { getLegalActions, wornUseKey } from '../rules/legality';
import { EXTRA_PLAY_FLAG } from '../rules/phaseSequence';

const filler: CardDefinition = { id: 'filler', name: 'Filler', category: 'basic', legalPlayTargets: () => [], play: () => [] };
// Test box (once per Play Phase, needs a hand card): discard 1 hand card. Cancellable.
const box: CardDefinition = {
  id: 'test-box',
  name: 'Test Box',
  category: 'equipment',
  equipSlot: 'defensiveMount',
  legalPlayTargets: () => [],
  play: () => [],
  wornActive: {
    usesPerPlayPhase: 1,
    canUse: (state, { seatId }) => (state.zones.find((z) => z.id === `${seatId}:hand`)?.cards.length ?? 0) > 0,
    start: (state, { seatId, owner }) => [{
      kind: 'OpenSelectionEffect',
      selection: {
        id: `test-box-${state.log.length}`, seatId, reason: { kind: 'ability', owner, abilityId: 'test-box' }, of: 'cards',
        eligibleIds: state.zones.find((z) => z.id === `${seatId}:hand`)!.cards.map((c) => c.instanceId), min: 1, max: 1,
        then: { kind: 'discard' }, onCancel: [],
      },
    }],
  },
};
const registry: ContentRegistry = { cards: new Map([[filler.id, filler], [box.id, box]]), generals: new Map() };
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const ctx = { registry, mode };

const card = (instanceId: string, definitionId = 'filler'): CardInstance => ({ instanceId, definitionId, suit: 'club', rank: 5 });
const owner: EquipmentOwner = { kind: 'equipment', seatId: 'seat-a', cardInstanceId: 'box' };
const useBox: Action = { kind: 'UseSkillAction', seatId: 'seat-a', owner };

// Seat a (turn owner) wears the box and holds k1, k2; seat b holds k3.
function table(phase: GameState['phase'] = 'Play', worn: CardInstance[] = [card('box', 'test-box')]): GameState {
  const seat = (id: string, index: number) => ({
    id, index, kingdom: 'Wu' as const, combinedHp: 4, maxCombinedHp: 4, eliminated: false, generals: null,
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
  });
  return {
    seats: [seat('seat-a', 0), seat('seat-b', 1)], players: [], turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] }, phase,
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [card('d1'), card('d2'), card('d3')] },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      { id: 'seat-a:hand', kind: 'hand', ownerSeatId: 'seat-a', cards: [card('k1'), card('k2')] },
      { id: 'seat-a:equip', kind: 'equip', ownerSeatId: 'seat-a', cards: worn },
      { id: 'seat-b:hand', kind: 'hand', ownerSeatId: 'seat-b', cards: [card('k3')] },
      { id: 'seat-b:equip', kind: 'equip', ownerSeatId: 'seat-b', cards: [] },
    ],
    pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const offers = (s: GameState, seatId = 'seat-a') => getLegalActions(s, seatId, registry).filter((a) => a.kind === 'UseSkillAction');
const act = (s: GameState, action: Action) => resolve(s, action, ctx).state;
const endPhase = (s: GameState) => act(s, { kind: 'EndPhaseAction', seatId: s.turn.ownerSeatId });
const confirm = (s: GameState) => act(s, { kind: 'SelectAction', seatId: 'seat-a', selectionId: s.pendingSelection!.id, ids: ['k1'] });

describe('a worn card’s active ability', () => {
  it('is offered to its wearer in its Play Phase, and to no other seat', () => {
    expect(offers(table())).toEqual([useBox]);
    expect(offers(table(), 'seat-b')).toEqual([]);
    expect(offers(table('Discard'))).toEqual([]);
    expect(offers(table('Play', []))).toEqual([]);
  });

  it('a confirmed use is logged and counted for this Play Phase', () => {
    const opened = act(table(), useBox);
    expect(opened.turn.phaseUses).toBeUndefined();
    expect(opened.log).toEqual([]);
    const done = confirm(opened);
    expect(done.log.filter((e) => e.kind === 'AbilityUsedEvent')).toEqual([{ kind: 'AbilityUsedEvent', owner, abilityId: 'test-box', outcome: 'used' }]);
    expect(done.turn.phaseUses).toEqual({ 'seat-a/worn/test-box': 1 });
    expect(wornUseKey('seat-a', 'test-box')).toBe('seat-a/worn/test-box');
    expect(done.turn.abilityUses).toBeUndefined();
    expect(offers(done)).toEqual([]);
  });

  it('cancelling leaves it unused and still offered', () => {
    const opened = act(table(), useBox);
    const cancelled = act(opened, { kind: 'CancelSelectionAction', seatId: 'seat-a', selectionId: opened.pendingSelection!.id });
    expect(cancelled.turn.phaseUses).toBeUndefined();
    expect(cancelled.log).toEqual([]);
    expect(offers(cancelled)).toEqual([useBox]);
  });

  it('is offered again in a second Play Phase of the same turn', () => {
    const extra = advanceToDecision({ ...table('Start'), turn: { ...table().turn, flags: { [EXTRA_PLAY_FLAG]: true } } }, ctx).state;
    expect(extra.phase).toBe('Play');
    let s = confirm(act(extra, useBox));
    expect(offers(s)).toEqual([]);
    // Judgment and Draw pass by themselves: the turn's own Play Phase.
    s = endPhase(s);
    expect(s.phase).toBe('Play');
    expect(s.turn.turnNumber).toBe(1);
    expect('phaseUses' in s.turn).toBe(false);
    expect(offers(s)).toEqual([useBox]);
  });

  it('is refused for a card the seat doesn’t wear', () => {
    expect(() => act(table('Play', []), useBox)).toThrow('can’t use');
    expect(() => act(table(), { kind: 'UseSkillAction', seatId: 'seat-b', owner: { ...owner, seatId: 'seat-b' } })).toThrow('can’t use');
    expect(() => act(table(), { kind: 'UseSkillAction', seatId: 'seat-a', owner: { ...owner, cardInstanceId: 'k1' } })).toThrow('can’t use');
  });

  it('a game without such a card never has phaseUses in its turn', () => {
    let s = advanceToDecision(table('Draw', []), ctx).state;
    expect(s.phase).toBe('Play');
    expect('phaseUses' in s.turn).toBe(false);
    s = endPhase(s);
    expect('phaseUses' in s.turn).toBe(false);
  });
});
