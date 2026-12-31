import { applyEffect, Effect } from './effects';
import { advanceToDecision } from './resolve';
import { canBeRemoved, hasDeputyGeneral, printedGeneralId } from '../domain/seatGenerals';
import { createRng } from '../rng/rng';
import { CardInstance, GameState, GeneralOwner, Seat } from '../domain/types';
import { ContentRegistry, GameModeDefinition } from '../registry/types';

const seatOf = (id: string, index: number): Seat => ({
  id, index, kingdom: 'Wei', combinedHp: 4, maxCombinedHp: 4, eliminated: false, generals: null,
  hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
});
const card = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'filler', suit: 'club', rank: 5 });

// seat-a: Main 'm' and Deputy 'd', both revealed, HP 3 of 4, a skill gained under the Deputy.
function table(change: Partial<Seat> = {}): GameState {
  return {
    seats: [
      {
        ...seatOf('seat-a', 0), combinedHp: 3,
        generals: { main: { generalDefinitionId: 'm', revealed: true }, deputy: { generalDefinitionId: 'd', revealed: true } },
        gainedSkills: [{ slot: 'deputy', skillId: 'gained' }], silencedSlots: ['deputy'], lostSkills: [{ slot: 'deputy', skillId: 'lost' }],
        allegiance: 'kingdom', ...change,
      },
      seatOf('seat-b', 1),
    ],
    players: [], turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [card('d1'), card('d2')] },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      ...['seat-a', 'seat-b'].map((id) => ({ id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: [] })),
    ],
    pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const remove = (slot: 'main' | 'deputy' = 'deputy', abilityId?: string): Effect => ({ kind: 'RemoveGeneralEffect', seatId: 'seat-a', slot, soldierId: 'soldier', ...(abilityId ? { abilityId } : {}) });

describe('RemoveGeneralEffect', () => {
  it('puts a Soldier in the place, remembers the General and changes nothing else', () => {
    const state = table();
    const removed = applyEffect(state, remove('deputy', 'x'));
    const seat = removed.state.seats[0];
    const event = { kind: 'GeneralRemovedEvent', seatId: 'seat-a', slot: 'deputy', generalId: 'd', abilityId: 'x' };
    expect(seat.generals!.deputy).toEqual({ generalDefinitionId: 'soldier', revealed: true, removed: 'd' });
    expect({ ...seat, generals: null }).toEqual({ ...state.seats[0], generals: null });
    expect(seat.generals!.main).toEqual(state.seats[0].generals!.main);
    expect(removed.events).toEqual([event]);
    expect(removed.state.log).toEqual([event]);
    expect(hasDeputyGeneral(seat.generals!)).toBe(false);
    expect(printedGeneralId(seat.generals!.deputy!)).toBe('d');
    expect(canBeRemoved(seat.generals!.deputy)).toBe(false);
  });

  it('removes the Main General in the same way', () => {
    const { state, events } = applyEffect(table(), remove('main'));
    expect(state.seats[0].generals).toEqual({ main: { generalDefinitionId: 'soldier', revealed: true, removed: 'm' }, deputy: { generalDefinitionId: 'd', revealed: true } });
    expect(events).toEqual([{ kind: 'GeneralRemovedEvent', seatId: 'seat-a', slot: 'main', generalId: 'm' }]);
    expect(hasDeputyGeneral(state.seats[0].generals!)).toBe(true);
  });

  const main = { generalDefinitionId: 'm', revealed: true };
  it.each<[string, GameState, 'main' | 'deputy']>([
    ['a Soldier', applyEffect(table(), remove()).state, 'deputy'],
    ['a Lord', table({ generals: { main: { ...main, lord: true } } }), 'main'],
    ['an empty slot', table({ generals: { main } }), 'deputy'],
    ['an eliminated seat', table({ eliminated: true }), 'deputy'],
  ])('does nothing for %s', (_name, state, slot) => {
    const after = applyEffect(state, remove(slot));
    expect(after.state).toBe(state);
    expect(after.events).toEqual([]);
  });

  it('refuses a face-down General', () => {
    const state = table({ generals: { main, deputy: { generalDefinitionId: 'd', revealed: false } } });
    expect(() => applyEffect(state, remove())).toThrow('A face-down General is revealed before it is removed');
  });

  it('a Soldier cannot be turned face down', () => {
    const { state } = applyEffect(table(), remove());
    const after = applyEffect(state, { kind: 'HideGeneralEffect', seatId: 'seat-a', slot: 'deputy' });
    expect(after.state).toBe(state);
    expect(after.events).toEqual([]);
  });
});

describe('what a seat’s Generals say', () => {
  it('a Deputy counts face up or down, and a seat may have none', () => {
    const main = { generalDefinitionId: 'm', revealed: true };
    expect(hasDeputyGeneral({ main, deputy: { generalDefinitionId: 'd', revealed: false } })).toBe(true);
    expect(hasDeputyGeneral({ main })).toBe(false);
    expect(printedGeneralId(main)).toBe('m');
  });

  it('a General face up or down can be removed; a Lord or nobody cannot', () => {
    expect(canBeRemoved({ generalDefinitionId: 'd', revealed: true })).toBe(true);
    expect(canBeRemoved({ generalDefinitionId: 'd', revealed: false })).toBe(true);
    expect(canBeRemoved({ generalDefinitionId: 'l', revealed: true, lord: true })).toBe(false);
    expect(canBeRemoved(undefined)).toBe(false);
  });
});

describe('a waiting question of a removed General', () => {
  const registry: ContentRegistry = {
    cards: new Map(),
    generals: new Map([
      ['m', { id: 'm', kingdom: 'Wei', maxHp: 4, skills: [{ id: 'own-m' }] }],
      ['d', { id: 'd', kingdom: 'Wei', maxHp: 4, skills: [{ id: 'own-d' }] }],
      ['soldier', { id: 'soldier', kingdom: 'Wei', maxHp: 0, soldier: true, skills: [] }],
    ]),
    skills: new Map([['gained', { id: 'gained' }]]),
  };
  const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
  const run = (skillId: string, slot: 'main' | 'deputy' = 'deputy') => {
    const owner: GeneralOwner = { kind: 'general', seatId: 'seat-a', slot, skillId };
    const ask: Effect = { kind: 'AskUseEffect', owner, abilityId: skillId, effects: [], otherwise: [{ kind: 'DrawCardsEffect', seatId: 'seat-b', count: 1 }] };
    return advanceToDecision({ ...table({ silencedSlots: undefined }), resolutionQueue: [remove(), ask] }, { registry, mode }).state;
  };
  const drawn = (s: GameState) => s.log.filter((e) => e.kind === 'CardsDrawnEvent').length;

  it('is not asked: what happens otherwise goes ahead', () => {
    const s = run('own-d');
    expect(drawn(s)).toBe(1);
    expect(s.log.some((e) => e.kind === 'ChoiceMadeEvent')).toBe(false);
  });

  it('is still asked for a skill gained in that place, and for the other General', () => {
    for (const s of [run('gained'), run('own-m', 'main')]) {
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use' });
      expect(drawn(s)).toBe(0);
    }
  });
});
