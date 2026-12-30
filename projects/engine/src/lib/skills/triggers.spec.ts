import { gatherTriggeredSkills } from './triggers';
import { CardDefinition, ContentRegistry, GameModeDefinition, GeneralDefinition } from '../registry/types';
import { GameState, Seat } from '../domain/types';
import { createRng } from '../rng/rng';

function seat(id: string, index: number, mainId: string, deputyId: string, eliminated = false): Seat {
  return {
    id,
    index,
    kingdom: 'Wei',
    generals: {
      main: { generalDefinitionId: mainId, revealed: false },
      deputy: { generalDefinitionId: deputyId, revealed: false },
    },
    combinedHp: 7,
    maxCombinedHp: 7,
    hand: { zoneId: `${id}:hand` },
    equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
    eliminated,
  };
}

function stateWithSeats(seats: Seat[]): GameState {
  return {
    seats,
    players: seats.map((s) => ({ id: `p-${s.id}`, seatId: s.id, kind: 'bot' as const, name: s.id })),
    turn: { turnNumber: 1, ownerSeatId: seats[0].id, extraTurnStack: [] },
    phase: 'Play',
    zones: [],
    pendingResponse: null,
    log: [],
    rng: createRng(1),
    result: null, generalSelection: null,
  };
}

function stateWithGenerals(mainId: string, deputyId: string): GameState {
  return stateWithSeats([seat('seat-a', 0, mainId, deputyId)]);
}

function stubMode(extraTriggers: GameModeDefinition['triggers'] = []): GameModeDefinition {
  return {
    id: 'stub',
    setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'],
    checkWinCondition: () => null,
    triggers: extraTriggers,
  };
}

describe('gatherTriggeredSkills', () => {
  it('collects a matching trigger from a seat general whose condition passes', () => {
    const general: GeneralDefinition = {
      id: 'general-main',
      kingdom: 'Wei',
      maxHp: 4,
      skills: [
        {
          id: 'skill-1',
          triggers: [{ point: 'before:DamageEffect', condition: () => true, effect: () => [] }],
        },
      ],
    };
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['general-main', general]]) };
    const state = stateWithGenerals('general-main', 'general-deputy');
    const found = gatherTriggeredSkills(state, registry, stubMode(), 'before:DamageEffect', {});
    expect(found).toHaveLength(1);
  });

  it('excludes a trigger whose condition returns false', () => {
    const general: GeneralDefinition = {
      id: 'general-main',
      kingdom: 'Wei',
      maxHp: 4,
      skills: [
        {
          id: 'skill-1',
          triggers: [{ point: 'after:DamageDealtEvent', condition: () => false, effect: () => [] }],
        },
      ],
    };
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['general-main', general]]) };
    const state = stateWithGenerals('general-main', 'general-deputy');
    const found = gatherTriggeredSkills(state, registry, stubMode(), 'after:DamageDealtEvent', {});
    expect(found).toHaveLength(0);
  });

  it('includes mode-level triggers alongside general skill triggers, with no owner context', () => {
    const state = stateWithGenerals('unregistered-1', 'unregistered-2');
    const modeTrigger = { point: 'before:DamageEffect' as const, condition: () => true, effect: () => [] };
    const found = gatherTriggeredSkills(
      state,
      { cards: new Map(), generals: new Map() },
      stubMode([modeTrigger]),
      'before:DamageEffect',
      {}
    );
    expect(found).toEqual([{ trigger: modeTrigger }]);
    expect(found[0].owner).toBeUndefined();
  });

  it('puts a mode trigger flagged afterSkills behind the Generals\' skills, and the others before them', () => {
    const general: GeneralDefinition = {
      id: 'general-main',
      kingdom: 'Wei',
      maxHp: 4,
      skills: [{ id: 'skill-1', triggers: [{ point: 'before:DamageEffect', condition: () => true, effect: () => [] }] }],
    };
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['general-main', general]]) };
    const state = stateWithGenerals('general-main', 'general-deputy');
    const early = { point: 'before:DamageEffect' as const, condition: () => true, effect: () => [] };
    const late = { point: 'before:DamageEffect' as const, afterSkills: true as const, condition: () => true, effect: () => [] };
    const found = gatherTriggeredSkills(state, registry, stubMode([late, early]), 'before:DamageEffect', {});
    expect(found.map((f) => (f.trigger === early ? 'early' : f.trigger === late ? 'late' : 'skill'))).toEqual(['early', 'skill', 'late']);
  });

  it('puts a General skill\'s trigger flagged afterSkills behind the other Generals\', before the mode\'s late ones', () => {
    const general = (id: string, over: object = {}): GeneralDefinition => ({
      id, kingdom: 'Wei', maxHp: 4, skills: [{ id: `${id}-skill`, triggers: [{ point: 'before:DamageEffect', condition: () => true, effect: () => [], ...over }] }],
    });
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['waits', general('waits', { afterSkills: true })], ['other', general('other')]]) };
    const state = stateWithSeats([seat('seat-a', 0, 'waits', 'plain'), seat('seat-b', 1, 'other', 'plain')]);
    const late = { point: 'before:DamageEffect' as const, afterSkills: true as const, condition: () => true, effect: () => [] };
    const found = gatherTriggeredSkills(state, registry, stubMode([late]), 'before:DamageEffect', {});
    expect(found.map((f) => (f.trigger === late ? 'mode' : f.owner?.seatId))).toEqual(['seat-b', 'seat-a', 'mode']);
  });

  it('keeps seat order among the General skills that wait', () => {
    const general = (id: string, over: object = {}): GeneralDefinition => ({
      id, kingdom: 'Wei', maxHp: 4, skills: [{ id: `${id}-skill`, triggers: [{ point: 'before:DamageEffect', condition: () => true, effect: () => [], ...over }] }],
    });
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['waits', general('waits', { afterSkills: true })], ['waits-too', general('waits-too', { afterSkills: true })], ['other', general('other')]]) };
    const state = stateWithSeats([seat('seat-a', 0, 'waits-too', 'plain'), seat('seat-b', 1, 'plain', 'waits'), seat('seat-c', 2, 'waits', 'other'), seat('seat-d', 3, 'other', 'plain')]);
    const found = gatherTriggeredSkills(state, registry, stubMode(), 'before:DamageEffect', {});
    expect(found.map((f) => f.owner?.seatId)).toEqual(['seat-c', 'seat-d', 'seat-a', 'seat-b', 'seat-c']);
  });

  it('puts triggers flagged beforeSkills ahead of every other skill and worn card, Generals before worn cards, behind the mode\'s', () => {
    const point = 'before:DamageEffect' as const;
    const trigger = (over: object = {}) => ({ point, condition: () => true, effect: () => [], ...over });
    const general = (id: string, over: object = {}): GeneralDefinition => ({ id, kingdom: 'Wei', maxHp: 4, skills: [{ id: `${id}-skill`, triggers: [trigger(over)] }] });
    const worn = (id: string, over: object = {}): [string, CardDefinition] => [id, { id, name: id, category: 'equipment', equipSlot: 'weapon', play: () => [], abilities: { triggers: [trigger(over)] } }];
    const registry: ContentRegistry = {
      cards: new Map([worn('blade'), worn('first-blade', { beforeSkills: true })]),
      generals: new Map([['first', general('first', { beforeSkills: true })], ['other', general('other')]]),
    };
    const base = stateWithSeats([seat('seat-a', 0, 'other', 'plain'), seat('seat-b', 1, 'plain', 'first')]);
    const equip = (seatId: string, definitionId: string): GameState['zones'][number] => ({
      id: base.seats.find((s) => s.id === seatId)!.equipped.zoneId, kind: 'equip', ownerSeatId: seatId, cards: [{ instanceId: `${seatId}-${definitionId}`, definitionId, suit: 'spade', rank: 2 }],
    });
    const state: GameState = { ...base, zones: [equip('seat-a', 'first-blade'), equip('seat-b', 'blade')] };
    const found = gatherTriggeredSkills(state, registry, stubMode([trigger()]), point, {});
    expect(found.map((f) => (!f.owner ? 'mode' : f.owner.kind === 'equipment' ? f.owner.cardInstanceId : f.owner.skillId))).toEqual(['mode', 'first-skill', 'seat-a-first-blade', 'other-skill', 'seat-b-blade']);
  });

  it('passes the owning seat id and slot to a general trigger, once per holder', () => {
    // The same general is deliberately held by two different seats (seat-a as
    // main, seat-c as deputy) — each holder must be gathered exactly once, with
    // its own owner context.
    const seenOwners: unknown[] = [];
    const general: GeneralDefinition = {
      id: 'shared-general',
      kingdom: 'Wei',
      maxHp: 4,
      skills: [
        {
          id: 'skill-1',
          triggers: [
            {
              point: 'before:DamageEffect',
              condition: (_state, _subject, owner) => {
                seenOwners.push(owner);
                return true;
              },
              effect: () => [],
            },
          ],
        },
      ],
    };
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['shared-general', general]]) };
    const state = stateWithSeats([
      seat('seat-a', 0, 'shared-general', 'other'),
      seat('seat-b', 1, 'other', 'other'),
      seat('seat-c', 2, 'other', 'shared-general'),
    ]);

    const found = gatherTriggeredSkills(state, registry, stubMode(), 'before:DamageEffect', {});

    expect(found).toHaveLength(2);
    expect(found.map((f) => f.owner)).toEqual([
      { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'skill-1' },
      { kind: 'general', seatId: 'seat-c', slot: 'deputy', skillId: 'skill-1' },
    ]);
    expect(seenOwners).toEqual([
      { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'skill-1' },
      { kind: 'general', seatId: 'seat-c', slot: 'deputy', skillId: 'skill-1' },
    ]);
  });

  it('does not gather a trigger for a general held by an eliminated seat', () => {
    const general: GeneralDefinition = {
      id: 'general-main',
      kingdom: 'Wei',
      maxHp: 4,
      skills: [
        {
          id: 'skill-1',
          triggers: [{ point: 'before:DamageEffect', condition: () => true, effect: () => [] }],
        },
      ],
    };
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['general-main', general]]) };
    const state = stateWithSeats([
      seat('seat-a', 0, 'general-main', 'other', true), // eliminated
      seat('seat-b', 1, 'general-main', 'other'),
    ]);

    const found = gatherTriggeredSkills(state, registry, stubMode(), 'before:DamageEffect', {});

    expect(found).toHaveLength(1);
    expect(found[0].owner).toEqual({ kind: 'general', seatId: 'seat-b', slot: 'main', skillId: 'skill-1' });
  });
});

describe('gatherTriggeredSkills with a seat that has not chosen generals', () => {
  it('skips the seat instead of throwing', () => {
    const skill: GeneralDefinition = {
      id: 'g1', kingdom: 'Wei', maxHp: 4,
      skills: [{ id: 's', triggers: [{ point: 'after:X', condition: () => true, effect: () => [] }] }],
    };
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['g1', skill]]) };
    const mode: GameModeDefinition = { id: 'm', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
    const state = stateWithSeats([{ ...seat('seat-a', 0, 'g1', 'g1'), generals: null }]);
    expect(gatherTriggeredSkills(state, registry, mode, 'after:X', {})).toEqual([]);
  });
});

describe('gatherTriggeredSkills after a seat is eliminated', () => {
  const afterDeathSkill = { id: 'last-words', afterDeath: true as const, triggers: [{ point: 'after:SeatEliminatedEvent' as const, condition: () => true, effect: () => [] }] };
  const registry: ContentRegistry = {
    cards: new Map(),
    generals: new Map<string, GeneralDefinition>([
      ['printed', { id: 'printed', kingdom: 'Wei', maxHp: 4, skills: [] }],
      ['spare', { id: 'spare', kingdom: 'Wei', maxHp: 4, skills: [afterDeathSkill] }],
    ]),
  };
  const gather = (extra: Partial<Seat>) => {
    const state = stateWithSeats([{ ...seat('seat-a', 0, 'printed', 'printed', true), ...extra }]);
    return gatherTriggeredSkills(state, registry, stubMode(), 'after:SeatEliminatedEvent', { seatId: 'seat-a' }).map((f) => f.owner);
  };

  it('gathers an afterDeath skill held as a chosen Form', () => {
    expect(gather({ forms: { slot: 'deputy', held: ['spare'], chosen: { generalId: 'spare', skillId: 'last-words' } } })).toEqual([
      { kind: 'general', seatId: 'seat-a', slot: 'deputy', skillId: 'last-words' },
    ]);
  });

  it('gathers an afterDeath skill gained for good', () => {
    const gained = gather({ gainedSkills: [{ slot: 'main', skillId: 'last-words' }] });
    // `findSkill` finds it through the registry's generals.
    expect(gained).toEqual([{ kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'last-words' }]);
  });
});
