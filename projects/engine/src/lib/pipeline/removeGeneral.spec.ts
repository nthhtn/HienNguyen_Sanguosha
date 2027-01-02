import { applyEffect, Effect } from './effects';
import { applyRemoveGeneral } from './removeGeneral';
import { advanceToDecision } from './resolve';
import { canBeRemoved, hasDeputyGeneral, printedGeneralId } from '../domain/seatGenerals';
import { createRng } from '../rng/rng';
import { CardInstance, GameState, GeneralOwner, Seat } from '../domain/types';
import { ContentRegistry, GameModeDefinition, SkillDefinition } from '../registry/types';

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
const registry: ContentRegistry = {
  cards: new Map(),
  generals: new Map([
    ['m', { id: 'm', kingdom: 'Wei', maxHp: 4, skills: [{ id: 'own-m' }] }],
    ['d', { id: 'd', kingdom: 'Wei', gender: 'female', maxHp: 4, skills: [{ id: 'own-d' }] }],
    ['shu', { id: 'shu', kingdom: 'Shu', maxHp: 4, skills: [] }],
    ['soldier', { id: 'soldier', kingdom: 'Wei', gender: 'male', maxHp: 0, soldier: true, skills: [] }],
    ['soldier-f', { id: 'soldier-f', kingdom: 'Wei', gender: 'female', maxHp: 0, soldier: true, skills: [] }],
  ]),
  skills: new Map([['gained', { id: 'gained' }]]),
};
const remove = (slot: 'main' | 'deputy' = 'deputy', abilityId?: string): Extract<Effect, { kind: 'RemoveGeneralEffect' }> => ({ kind: 'RemoveGeneralEffect', seatId: 'seat-a', slot, ...(abilityId ? { abilityId } : {}) });
const apply = (state: GameState, effect = remove()) => applyRemoveGeneral(state, effect, registry);

describe('RemoveGeneralEffect', () => {
  it('puts a Soldier in the place, remembers the General and changes nothing else', () => {
    const state = table();
    const removed = apply(state, remove('deputy', 'x'));
    const seat = removed.state.seats[0];
    const event = { kind: 'GeneralRemovedEvent', seatId: 'seat-a', slot: 'deputy', generalId: 'd', abilityId: 'x' };
    expect(seat.generals!.deputy).toEqual({ generalDefinitionId: 'soldier-f', revealed: true, removed: 'd' });
    expect({ ...seat, generals: null }).toEqual({ ...state.seats[0], generals: null });
    expect(seat.generals!.main).toEqual(state.seats[0].generals!.main);
    expect(removed.events).toEqual([event]);
    expect(removed.state.log).toEqual([event]);
    expect(hasDeputyGeneral(seat.generals!)).toBe(false);
    expect(printedGeneralId(seat.generals!.deputy!)).toBe('d');
    expect(canBeRemoved(seat.generals!.deputy)).toBe(false);
  });

  it('removes the Main General in the same way', () => {
    const { state, events } = apply(table(), remove('main'));
    expect(state.seats[0].generals).toEqual({ main: { generalDefinitionId: 'soldier', revealed: true, removed: 'm' }, deputy: { generalDefinitionId: 'd', revealed: true } });
    expect(events).toEqual([{ kind: 'GeneralRemovedEvent', seatId: 'seat-a', slot: 'main', generalId: 'm' }]);
    expect(hasDeputyGeneral(state.seats[0].generals!)).toBe(true);
  });

  const main = { generalDefinitionId: 'm', revealed: true };
  it.each<[string, GameState, 'main' | 'deputy']>([
    ['a Soldier', apply(table()).state, 'deputy'],
    ['a Lord', table({ generals: { main: { ...main, lord: true } } }), 'main'],
    ['an empty slot', table({ generals: { main } }), 'deputy'],
    ['an eliminated seat', table({ eliminated: true }), 'deputy'],
  ])('does nothing for %s', (_name, state, slot) => {
    const after = apply(state, remove(slot));
    expect(after.state).toBe(state);
    expect(after.events).toEqual([]);
  });

  it('refuses a face-down General', () => {
    const state = table({ generals: { main, deputy: { generalDefinitionId: 'd', revealed: false } } });
    expect(() => apply(state)).toThrow('A face-down General is revealed before it is removed');
  });

  it('fails clearly when no Soldier has the Kingdom and gender of the General', () => {
    const state = table({ generals: { main, deputy: { generalDefinitionId: 'shu', revealed: true } } });
    expect(() => apply(state)).toThrow('No Soldier for shu: the registry has none that is Shu and male');
  });

  it('a Soldier cannot be turned face down', () => {
    const { state } = apply(table());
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

describe('a skill that acts after its General’s removal', () => {
  const draws = (id: string, afterRemoval: boolean): SkillDefinition => ({
    id,
    ...(afterRemoval ? { afterRemoval: true as const } : {}),
    triggers: [{
      point: 'after:GeneralRemovedEvent',
      condition: (_state, subject, owner) => owner?.kind === 'general' && owner.seatId === (subject as { seatId: string }).seatId && owner.slot === (subject as { slot: string }).slot,
      effect: (_state, _subject, owner) => [{ kind: 'AskUseEffect', owner: owner!, abilityId: id, effects: [{ kind: 'DrawCardsEffect', seatId: owner!.seatId, count: 1 }] }],
    }],
  });
  const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
  const run = (skill: SkillDefinition, change: Partial<Seat> = {}) => {
    const withSkill: ContentRegistry = { ...registry, generals: new Map(registry.generals).set('d', { ...registry.generals.get('d')!, skills: [skill] }) };
    return advanceToDecision({ ...table({ silencedSlots: undefined, ...change }), resolutionQueue: [remove()] }, { registry: withSkill, mode }).state;
  };

  it('is asked about, for the General that left', () => {
    expect(run(draws('parting', true)).pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { abilityId: 'parting', owner: { slot: 'deputy' } } });
  });

  it('a skill without the flag, one silenced and one lost are not', () => {
    expect(run(draws('parting', false)).pendingChoice ?? null).toBeNull();
    expect(run(draws('parting', true), { silencedSlots: ['deputy'] }).pendingChoice ?? null).toBeNull();
    expect(run(draws('parting', true), { lostSkills: [{ slot: 'deputy', skillId: 'parting' }] }).pendingChoice ?? null).toBeNull();
  });
});

describe('an ask about a skill the player holds, while the seat may not reveal', () => {
  const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
  const run = (ofPlayer: boolean) => {
    const hidden = { main: { generalDefinitionId: 'm', revealed: false }, deputy: { generalDefinitionId: 'd', revealed: false } };
    const base = table({ generals: hidden, silencedSlots: undefined, gainedSkills: [{ slot: 'deputy', skillId: 'gained', ...(ofPlayer ? { ofPlayer: true as const } : {}) }] });
    const ask: Effect = { kind: 'AskUseEffect', owner: { kind: 'general', seatId: 'seat-a', slot: 'deputy', skillId: 'gained' }, abilityId: 'gained', effects: [] };
    return advanceToDecision({ ...base, turn: { ...base.turn, revealBlocks: [{ key: 'k', seatIds: ['seat-a'] }] }, resolutionQueue: [ask] }, { registry, mode }).state.pendingChoice ?? null;
  };

  it('opens, where a face-down General’s does not', () => {
    expect(run(true)).toMatchObject({ seatId: 'seat-a', verb: 'use' });
    expect(run(false)).toBeNull();
  });
});
