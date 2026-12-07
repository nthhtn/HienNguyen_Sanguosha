import { resolve } from './resolve';
import { Action } from './actions';
import { createRng } from '../rng/rng';
import { CardInstance, GameState, GeneralOwner } from '../domain/types';
import { CardDefinition, ContentRegistry, GameModeDefinition, SkillDefinition } from '../registry/types';
import { getLegalActions } from '../rules/legality';

// A Lord skill other seats use in their own Play Phase: the user draws 1 for the Lord.
const filler: CardDefinition = { id: 'filler', name: 'Filler', category: 'basic', legalPlayTargets: () => [], play: () => [] };
const tribute: SkillDefinition = {
  id: 'tribute',
  lord: true,
  active: {
    forOthers: true,
    usesPerTurn: 1,
    canUse: (_state, { seatId, owner }) => seatId !== owner.seatId,
    start: (_state, { owner }) => [{ kind: 'DrawCardsEffect', seatId: owner.seatId, count: 1 }],
  },
};
const registry: ContentRegistry = {
  cards: new Map([[filler.id, filler]]),
  generals: new Map([
    ['ruler', { id: 'ruler', kingdom: 'Wei', maxHp: 4, skills: [tribute] }],
    ['plain', { id: 'plain', kingdom: 'Wei', maxHp: 4, skills: [] }],
  ]),
};
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const ctx = { registry, mode };
const card = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'filler', suit: 'club', rank: 5 });
const lordOwner: GeneralOwner = { kind: 'general', seatId: 'lord', slot: 'main', skillId: 'tribute' };
const use = (seatId: string): Action => ({ kind: 'UseSkillAction', seatId, owner: lordOwner });

// 'lord' holds the skill; 'v1' and 'v2' hide a plain General. It is `turnOwner`'s Play Phase.
function table(turnOwner = 'v1', lordRole = 'lord'): GameState {
  const seat = (id: string, index: number, general: string, revealed: boolean, role: string) => ({
    id, index, kingdom: 'Wei' as const, combinedHp: 4, maxCombinedHp: 4, eliminated: false, role,
    generals: { main: { generalDefinitionId: general, revealed } },
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
  });
  const seats = [seat('lord', 0, 'ruler', true, lordRole), seat('v1', 1, 'plain', false, 'rebel'), seat('v2', 2, 'plain', false, 'rebel')];
  return {
    seats, players: [], turn: { turnNumber: 1, ownerSeatId: turnOwner, extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [card('d1'), card('d2'), card('d3')] },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      ...seats.flatMap((s) => [
        { id: `${s.id}:hand`, kind: 'hand' as const, ownerSeatId: s.id, cards: [] },
        { id: `${s.id}:equip`, kind: 'equip' as const, ownerSeatId: s.id, cards: [] },
      ]),
    ],
    pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const offered = (s: GameState, seatId: string) => getLegalActions(s, seatId, registry).filter((a) => a.kind === 'UseSkillAction');
const act = (s: GameState, action: Action) => resolve(s, action, ctx).state;

describe('a seat uses a skill owned by the Lord (forOthers)', () => {
  it('is offered to another seat in its own Play Phase, naming the Lord as owner', () => {
    expect(offered(table('v1'), 'v1')).toEqual([use('v1')]);
    expect(offered(table('v2'), 'v2')).toEqual([use('v2')]);
  });

  it('is not offered to the Lord himself, outside the user\'s own Play Phase, or while the holder is not the Lord', () => {
    expect(offered(table('lord'), 'lord')).toEqual([]);
    expect(offered(table('v1'), 'v2')).toEqual([]);
    expect(offered(table('v1', 'rebel'), 'v1')).toEqual([]);
    expect(offered({ ...table('v1'), phase: 'Discard' }, 'v1')).toEqual([]);
  });

  it('counts the use per user: the user may not use it again, another seat still may', () => {
    const once = act(table('v1'), use('v1'));
    expect(offered(once, 'v1')).toEqual([]);
    expect(offered({ ...once, turn: { ...once.turn, ownerSeatId: 'v2' } }, 'v2')).toEqual([use('v2')]);
  });

  it('runs the skill for the Lord, logs the Lord\'s skill, and does not reveal the user\'s General', () => {
    const next = act(table('v1'), use('v1'));
    expect(next.seats.find((s) => s.id === 'v1')!.generals!.main.revealed).toBe(false);
    expect(next.zones.find((z) => z.id === 'lord:hand')!.cards).toHaveLength(1);
    expect(next.log.filter((e) => e.kind === 'AbilityUsedEvent')).toEqual([{ kind: 'AbilityUsedEvent', owner: lordOwner, abilityId: 'tribute', outcome: 'used' }]);
  });

  it('an action by a seat that is not offered it is refused', () => {
    expect(() => act(table('v1'), use('v2'))).toThrow('can’t use');
    expect(() => act(table('lord'), use('lord'))).toThrow('can’t use');
  });
});
