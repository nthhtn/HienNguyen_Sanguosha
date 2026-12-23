import { getLegalActions } from 'engine';
import type { CardInstance, GameState, SkillDefinition } from 'engine';
import { withFillers } from '../generals/fillers.testing';
import { buildContentRegistry } from '../registry';

// A test skill: the owner's Sha takes 2 more targets while no weapon is worn. `reach` adds to its attack range.
const skill = (reach: number): SkillDefinition => ({
  id: 'unarmed-test',
  compulsory: true,
  modifiers: { extraTargetsWhenUnarmed: { sha: 2 }, attackRangeBonusTo: (_s, owner, seatId) => (owner === seatId ? reach : 0) },
});

const card = (instanceId: string, definitionId: string): CardInstance => ({ instanceId, definitionId, suit: 'spade', rank: 7 });

function setup(reach: number, equip: CardInstance[] = []) {
  const registry = withFillers(buildContentRegistry());
  registry.generals.set('unarmed-general', { id: 'unarmed-general', kingdom: 'Wei', maxHp: 4, skills: [skill(reach)] });
  const ids = ['seat-a', 'seat-b', 'seat-c', 'seat-d'];
  const state = {
    seats: ids.map((id, index) => ({
      id, index, kingdom: 'Wei' as const, eliminated: false,
      generals: { main: { generalDefinitionId: id === 'seat-a' ? 'unarmed-general' : 'filler-xu-huang', revealed: true }, deputy: null },
      combinedHp: 4, maxCombinedHp: 4,
      hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
    })),
    players: [], turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [] },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      { id: 'processing', kind: 'processing', cards: [] },
      ...ids.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: id === 'seat-a' ? [card('s1', 'sha'), card('k', 'peach')] : [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: id === 'seat-a' ? equip : [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: [] },
      ]),
    ],
    pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  } as unknown as GameState;
  const plays = getLegalActions(state, 'seat-a', registry).filter((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's1');
  return plays.map((a) => (a.kind === 'PlayCardAction' ? { targets: a.targets, pick: a.pickTargets } : null));
}

describe('extraTargetsWhenUnarmed', () => {
  it('allows 3 targets, all in range, with no weapon worn', () => {
    expect(setup(1)).toEqual([{ targets: [], pick: { eligibleIds: ['seat-b', 'seat-c', 'seat-d'], min: 1, max: 3 } }]);
  });

  it('takes only targets within range', () => {
    expect(setup(0)).toEqual([{ targets: [], pick: { eligibleIds: ['seat-b', 'seat-d'], min: 1, max: 2 } }]);
  });

  it('allows one target per play with a weapon worn', () => {
    const plays = setup(1, [card('w', 'crossbow')]);
    expect(plays).toHaveLength(3);
    for (const p of plays) expect(p!.pick).toBeUndefined();
  });
});
