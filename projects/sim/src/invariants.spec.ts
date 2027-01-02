import { buildContentRegistry } from 'content';
import { checkCardPlacement, checkCompulsoryWhileHidden, checkInvariants, checkRestingState } from './invariants';
import type { CardInstance, GameState, PendingArrangement, PendingSelection } from 'engine';

function card(instanceId: string): CardInstance {
  return { instanceId, definitionId: 'sha', suit: 'spade', rank: 1 };
}

function baseState(overrides: Partial<GameState> = {}): GameState {
  return {
    seats: [
      {
        id: 'seat-a', index: 0, kingdom: 'Wei',
        generals: { main: { generalDefinitionId: 'g1', revealed: false }, deputy: { generalDefinitionId: 'g2', revealed: false } },
        combinedHp: 5, maxCombinedHp: 5,
        hand: { zoneId: 'seat-a:hand' }, equipped: { zoneId: 'seat-a:equip' }, judgment: { zoneId: 'seat-a:judgment' }, eliminated: false,
      },
    ],
    players: [], turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] }, phase: 'Play',
    zones: [], pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
    ...overrides,
  };
}

describe('checkInvariants', () => {
  it('reports no violations for a clean state', () => {
    expect(checkInvariants(baseState())).toEqual([]);
  });

  it('flags a Kingdom holding more Kingdom seats than half the table', () => {
    const state = baseState();
    const [a] = state.seats;
    state.seats = ['a', 'b', 'c', 'd'].map((id, i) => ({
      ...a, id: `seat-${id}`, index: i, allegiance: 'kingdom' as const,
      generals: { main: { generalDefinitionId: `m${i}`, revealed: true }, deputy: { generalDefinitionId: `d${i}`, revealed: true } },
    }));
    expect(checkInvariants(state)).toEqual([expect.stringContaining('Wei holds 4 seats, over the cap of 2')]);
  });

  describe('with a Lord', () => {
    // Four seats, so the cap is 2. seat-a is the Lord of Wei; the others are Wei with the allegiances given.
    const lordly = (others: Array<'kingdom' | 'ambitionist' | undefined>, lord: { eliminated?: boolean; revealed?: boolean } = {}): GameState => {
      const state = baseState();
      const [a] = state.seats;
      const shown = (id: string) => ({ generalDefinitionId: id, revealed: true });
      return baseState({
        seats: [
          { ...a, allegiance: 'kingdom', eliminated: !!lord.eliminated, generals: { main: { ...shown('lord'), revealed: lord.revealed ?? true, lord: true }, deputy: shown('d') } },
          ...others.map((allegiance, i) => ({ ...a, id: `seat-${'bcd'[i]}`, index: i + 1, ...(allegiance ? { allegiance } : {}), generals: { main: { generalDefinitionId: `m${i}`, revealed: !!allegiance }, deputy: shown(`d${i}`) } })),
        ],
      });
    };
    const queued = (seatId: string, allegiance: 'kingdom' | 'ambitionist') => ({ resolutionQueue: [{ kind: 'SetAllegianceEffect' as const, seatId, allegiance }] });

    it('sets his Kingdom no cap, living or dead', () => {
      expect(checkInvariants(lordly(['kingdom', 'kingdom', 'kingdom']))).toEqual([]);
      const dead = lordly(['kingdom', 'kingdom', 'ambitionist'], { eliminated: true });
      dead.seats = dead.seats.map((s) => ({ ...s, eliminated: true }));
      expect(checkInvariants(dead)).toEqual([]);
    });

    it('flags a Lord who is face down', () => {
      expect(checkInvariants(lordly(['kingdom'], { revealed: false }))).toEqual([expect.stringContaining('Lord seat-a is face down')]);
    });

    it('flags a living Ambitionist of his Kingdom, unless the change is still queued', () => {
      const state = lordly(['ambitionist', undefined]);
      expect(checkInvariants(state)).toEqual([expect.stringContaining('seat-b is an Ambitionist while the Lord of Wei lives')]);
      expect(checkInvariants({ ...state, ...queued('seat-b', 'kingdom') })).toEqual([]);
    });

    it('flags a living member after his death, unless the change is still queued or the game is over', () => {
      const state = lordly(['kingdom', 'ambitionist', undefined], { eliminated: true });
      expect(checkInvariants(state)).toEqual([expect.stringContaining('seat-b plays for Wei after its Lord died')]);
      expect(checkInvariants({ ...state, ...queued('seat-b', 'ambitionist') })).toEqual([]);
      expect(checkInvariants({ ...state, result: { endedAt: 1, winningSeatIds: ['seat-c'], losingSeatIds: [] } })).toEqual([]);
    });
  });

  it('flags a living seat at 0 HP or below with no rescue round pending', () => {
    const state = baseState();
    state.seats[0].combinedHp = -1;
    expect(checkInvariants(state)).toEqual([expect.stringContaining('no rescue round pending')]);
  });

  it('accepts a finished game only when its end cut the seat\'s rescue round short', () => {
    const hit = { kind: 'DamageDealtEvent' as const, damage: { source: null, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount: 2, nature: 'normal' as const } };
    const dying = { kind: 'SeatDyingEvent' as const, seatId: 'seat-a' };
    const result = { endedAt: 1, winningSeatIds: [], losingSeatIds: ['seat-a'] };
    const at0 = (log: GameState['log']) => baseState({ seats: [{ ...baseState().seats[0], combinedHp: 0 }], log, result });
    expect(checkInvariants(at0([hit, dying]))).toEqual([]);
    expect(checkInvariants(at0([hit, { kind: 'GeneralRevealedEvent', seatId: 'seat-a', slot: 'deputy' }]))).toEqual([]);
    expect(checkInvariants(at0([hit]))).toEqual(['Seat seat-a is living at 0 HP with no rescue round pending']);
    expect(checkInvariants(at0([dying, hit]))).toEqual(['Seat seat-a is living at 0 HP with no rescue round pending']);
  });

  it('allows a seat below 0 HP while its rescue round is asking, or once eliminated', () => {
    const dying = baseState();
    dying.seats[0].combinedHp = -1;
    dying.pendingResponse = {
      id: 'd1', respondingSeatId: dying.seats[0].id, allowedActionKinds: ['RespondAction', 'PassAction'], allowedCardIds: ['peach'],
      reason: { kind: 'dying', seatId: dying.seats[0].id },
      context: { effect: { kind: 'DyingEffect', seatId: dying.seats[0].id, order: [], rescueCardIds: { any: ['peach'], self: [] } } },
    };
    expect(checkInvariants(dying)).toEqual([]);
    const out = baseState();
    out.seats[0].combinedHp = -1;
    out.seats[0].eliminated = true;
    expect(checkInvariants(out).filter((v) => v.includes('HP'))).toEqual([]);
  });

  it('flags a pendingResponse pointing at an eliminated seat', () => {
    const state = baseState();
    state.seats[0].eliminated = true;
    state.pendingResponse = {
      id: 'r1',
      respondingSeatId: 'seat-a',
      allowedActionKinds: ['PassAction'],
      context: { effect: { kind: 'HealEffect', target: { kind: 'seat', seatId: 'seat-a' }, amount: 1 } },
    };
    expect(checkInvariants(state)).toEqual([expect.stringContaining('eliminated seat')]);
  });

  it('flags a GameResult that references an unknown seat', () => {
    const state = baseState({ result: { endedAt: 1, winningSeatIds: ['ghost-seat'], losingSeatIds: [] } });
    expect(checkInvariants(state)).toEqual([expect.stringContaining('unknown seat')]);
  });
  it('flags a judgment area holding two of the same delayed Tool', () => {
    const delayed = (instanceId: string, definitionId: string): CardInstance => ({ instanceId, definitionId, suit: 'spade', rank: 1 });
    const state = baseState({
      zones: [{ id: 'seat-a:judgment', kind: 'judgment', ownerSeatId: 'seat-a', cards: [delayed('c1', 'capture'), delayed('l1', 'lightning'), delayed('c2', 'capture')] }],
    });
    expect(checkInvariants(state)).toEqual(['Judgment zone seat-a:judgment holds two capture cards']);
  });
  it('flags an eliminated seat still holding cards while the game runs', () => {
    const base = baseState();
    const out = { ...base.seats[0], eliminated: true };
    const state = baseState({ seats: [out], zones: [{ id: 'seat-a:judgment', kind: 'judgment', ownerSeatId: 'seat-a', cards: [card('c1')] }] });
    expect(checkInvariants(state)).toContain('Eliminated seat seat-a still holds 1 card(s) in seat-a:judgment');
    expect(checkInvariants({ ...state, result: { endedAt: 1, winningSeatIds: [], losingSeatIds: ['seat-a'] } })).not.toContain(
      'Eliminated seat seat-a still holds 1 card(s) in seat-a:judgment'
    );
  });

  it('accepts a retreating seat at 0 HP or below with no rescue round (Hulao Gate)', () => {
    const retreating = { ...baseState().seats[0], combinedHp: 0, retreat: { turnsLeft: 2 } };
    expect(checkInvariants(baseState({ seats: [retreating] }))).toEqual([]);
    expect(checkInvariants(baseState({ seats: [{ ...retreating, combinedHp: -2 }] }))).toEqual([]);
  });

  it('flags a retreating seat holding a hand, equipment or judgment card (Hulao Gate)', () => {
    const retreating = { ...baseState().seats[0], combinedHp: 0, retreat: { turnsLeft: 1 } };
    const state = baseState({
      seats: [retreating],
      zones: [
        { id: 'seat-a:hand', kind: 'hand', ownerSeatId: 'seat-a', cards: [card('h1')] },
        { id: 'seat-a:equip', kind: 'equip', ownerSeatId: 'seat-a', cards: [] },
        { id: 'seat-a:judgment', kind: 'judgment', ownerSeatId: 'seat-a', cards: [] },
      ],
    });
    expect(checkInvariants(state)).toEqual(['Retreating seat seat-a still holds 1 card(s) in seat-a:hand']);
  });
});

describe('judgment notice invariants', () => {
  const view = (settled: boolean): GameState['judgmentView'] => ({
    seatId: 'seat-a', reader: { kind: 'card', card: {} as never }, card: card('j1'), changes: [], settled, rounds: 0,
  });

  it('allows a settled judgment that a living seat can acknowledge', () => {
    expect(checkInvariants(baseState({ judgmentView: view(true) }))).toEqual([]);
  });

  it('does not flag a chain that goes on: its owner is asked, and nobody needs to acknowledge', () => {
    const state = baseState({ judgmentView: { ...view(true), continuing: true as const, aside: [] } as never });
    expect(checkInvariants(state)).not.toContain('A settled judgment has no seat able to acknowledge it');
  });

  it('flags a settled judgment with no seat able to acknowledge it', () => {
    const state = baseState({ judgmentView: view(true) });
    const nobody = { ...state, seats: state.seats.map((s) => ({ ...s, eliminated: true })) };
    expect(checkInvariants(nobody)).toContain('A settled judgment has no seat able to acknowledge it');
  });

  it('flags a finished game that still shows a judgment', () => {
    expect(checkInvariants(baseState({ judgmentView: view(false), result: { endedAt: 1, winningKingdom: 'Wei', winningSeatIds: ['seat-a'], losingSeatIds: [] } as never }))).toContain('A finished game still has a judgment view');
  });
});

describe('general-selection invariants', () => {
  const secondSeat = (generals: GameState['seats'][number]['generals']): GameState['seats'][number] => ({
    id: 'seat-b', index: 1, kingdom: 'Wei', generals,
    combinedHp: 5, maxCombinedHp: 5,
    hand: { zoneId: 'seat-b:hand' }, equipped: { zoneId: 'seat-b:equip' }, judgment: { zoneId: 'seat-b:judgment' }, eliminated: false,
  });

  it('flags a seat with no generals after selection has ended', () => {
    const state = baseState();
    state.seats[0] = { ...state.seats[0], generals: null };
    expect(checkInvariants(state)).toEqual([expect.stringContaining('has no generals after general selection')]);
  });

  it('does not flag unchosen seats during GeneralSelection', () => {
    const state = baseState({ phase: 'GeneralSelection', generalSelection: { candidates: { 'seat-a': ['g1'] } } });
    state.seats[0] = { ...state.seats[0], generals: null };
    expect(checkInvariants(state)).toEqual([]);
  });

  it('flags a leftover generalSelection after the phase has ended', () => {
    expect(checkInvariants(baseState({ generalSelection: { candidates: {} } }))).toEqual([
      expect.stringContaining('generalSelection is still set'),
    ]);
  });

  it('flags a general held by two seats', () => {
    const base = baseState();
    const state = { ...base, seats: [...base.seats, secondSeat(base.seats[0].generals)] };
    expect(checkInvariants(state)).toEqual(expect.arrayContaining([expect.stringContaining('is held by both')]));
  });

  it('flags a seat whose generals do not match its kingdom, when given the registry', () => {
    const registry = {
      cards: new Map(),
      generals: new Map([
        ['g1', { id: 'g1', kingdom: 'Wei' as const, maxHp: 4, skills: [] }],
        ['g2', { id: 'g2', kingdom: 'Shu' as const, maxHp: 4, skills: [] }],
      ]),
    };
    expect(checkInvariants(baseState(), registry)).toEqual([expect.stringContaining('g2')]);
  });
});

describe('checkInvariants: card conservation', () => {
  it('reports no violations when every card instance appears exactly once', () => {
    const state = baseState({
      zones: [
        { id: 'drawPile', kind: 'drawPile', cards: [card('c1'), card('c2')] },
        { id: 'discardPile', kind: 'discardPile', cards: [card('c3')] },
        { id: 'seat-a:hand', kind: 'hand', ownerSeatId: 'seat-a', cards: [card('c4')] },
      ],
    });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('flags a card instance present in two zones at once, naming the duplicate', () => {
    const state = baseState({
      zones: [
        { id: 'drawPile', kind: 'drawPile', cards: [card('c1')] },
        { id: 'seat-a:hand', kind: 'hand', ownerSeatId: 'seat-a', cards: [card('c1')] },
      ],
    });
    const violations = checkInvariants(state);
    expect(violations).toEqual([expect.stringContaining('c1')]);
    expect(violations[0]).toContain('more than one zone');
    expect(violations[0]).toContain('drawPile');
    expect(violations[0]).toContain('seat-a:hand');
  });

  it('flags a card instance duplicated inside a single zone, naming the duplicate', () => {
    const state = baseState({
      zones: [{ id: 'discardPile', kind: 'discardPile', cards: [card('c7'), card('c7')] }],
    });
    const violations = checkInvariants(state);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('c7');
    expect(violations[0]).toContain('discardPile');
  });
});

describe('equipment slot invariant', () => {
  const registry = {
    generals: new Map([
      ['g1', { id: 'g1', kingdom: 'Wei' as const, maxHp: 4, skills: [] }],
      ['g2', { id: 'g2', kingdom: 'Wei' as const, maxHp: 4, skills: [] }],
    ]),
    cards: new Map([
      ['blade', { id: 'blade', name: 'Blade', category: 'equipment' as const, equipSlot: 'weapon' as const, play: () => [] }],
      ['lion', { id: 'lion', name: 'Lion', category: 'equipment' as const, equipSlot: 'armor' as const, play: () => [] }],
    ]),
  };
  const equipZone = (ids: string[]) => ({
    id: 'seat-a:equip', kind: 'equip' as const, ownerSeatId: 'seat-a',
    cards: ids.map((d, i) => ({ instanceId: `${d}-${i}`, definitionId: d, suit: 'spade' as const, rank: 1 })),
  });

  it('flags two cards in the same slot', () => {
    expect(checkInvariants(baseState({ zones: [equipZone(['blade', 'blade'])] }), registry)).toEqual([
      expect.stringContaining('two weapon cards'),
    ]);
  });

  it('accepts one card in each of two slots', () => {
    expect(checkInvariants(baseState({ zones: [equipZone(['blade', 'lion'])] }), registry)).toEqual([]);
  });
});

describe('cards under a Treasure', () => {
  const registry = buildContentRegistry();
  const treasureState = (worn: string[], under: number) => {
    const state = baseState({
      zones: [
        { id: 'seat-a:equip', kind: 'equip', ownerSeatId: 'seat-a', cards: worn.map((id) => ({ ...card(id), definitionId: id })) },
        { id: 'seat-a:treasure', kind: 'pile', ownerSeatId: 'seat-a', secret: true, cards: Array.from({ length: under }, (_, i) => card(`under-${i}`)) },
      ],
    });
    state.seats[0].underTreasure = { zoneId: 'seat-a:treasure' };
    return state;
  };

  it('accepts a Wooden Ox with five cards under it, and a seat with no Treasure and nothing there', () => {
    expect(checkCardPlacement(treasureState(['wooden-ox'], 5), registry)).toEqual([]);
    expect(checkCardPlacement(treasureState([], 0), registry)).toEqual([]);
  });

  it('flags six cards under a Treasure', () => {
    expect(checkCardPlacement(treasureState(['wooden-ox'], 6), registry)).toEqual(['Seat seat-a has 6 cards under its Treasure, over the limit of 5']);
  });

  it('flags a card under a seat that wears no Treasure', () => {
    expect(checkCardPlacement(treasureState(['breastplate'], 1), registry)).toEqual(['Seat seat-a has 1 card(s) under a Treasure it does not wear']);
  });

  it('flags cards left under while a Jade Seal is worn: it holds none', () => {
    expect(checkCardPlacement(treasureState(['jade-seal'], 1), registry)).toEqual(['Seat seat-a has 1 card(s) under a Treasure it does not wear']);
    expect(checkCardPlacement(treasureState(['jade-seal'], 0), registry)).toEqual([]);
  });

  it('accepts cards left under in a finished game, which drops what was still queued', () => {
    expect(checkCardPlacement({ ...treasureState([], 1), result: { endedAt: 1, winningSeatIds: ['seat-a'], losingSeatIds: [] } }, registry)).toEqual([]);
  });

  it('accepts cards still on their way out from under a lost Treasure, but only those', () => {
    const state = treasureState([], 2);
    state.resolutionQueue = [{ kind: 'MoveCardEffect', cardInstanceId: 'under-0', toZoneId: 'discardPile' }];
    expect(checkCardPlacement(state, registry)).toEqual(['Seat seat-a has 1 card(s) under a Treasure it does not wear']);
    state.resolutionQueue.push({ kind: 'MoveCardEffect', cardInstanceId: 'under-1', toZoneId: 'discardPile' });
    expect(checkCardPlacement(state, registry)).toEqual([]);
  });

  it('is part of checkInvariants', () => {
    expect(checkInvariants(treasureState(['wooden-ox'], 6), registry)).toContain('Seat seat-a has 6 cards under its Treasure, over the limit of 5');
  });
});

describe('checkRestingState', () => {
  function restingState(phase: GameState['phase'], handSize = 0, combinedHp = 4): GameState {
    const base = baseState();
    return {
      ...base,
      seats: [{ ...base.seats[0], combinedHp, maxCombinedHp: 4 }],
      turn: { turnNumber: 3, ownerSeatId: 'seat-a', extraTurnStack: [] },
      phase,
      zones: [{
        id: 'seat-a:hand', kind: 'hand', ownerSeatId: 'seat-a',
        cards: Array.from({ length: handSize }, (_, i) => card(`c${i}`)),
      }],
    };
  }

  it('accepts Play, an over-limit Discard, and general selection', () => {
    expect(checkRestingState(restingState('Play'))).toEqual([]);
    expect(checkRestingState(restingState('Discard', 6, 4))).toEqual([]);
    expect(checkRestingState(restingState('GeneralSelection'))).toEqual([]);
  });

  it('flags a game resting in a phase with no decision to make', () => {
    expect(checkRestingState(restingState('Draw'))).toEqual([
      "Game is resting in seat-a's Draw phase (turn 3) with no decision to make",
    ]);
    expect(checkRestingState(restingState('Discard', 2, 4))).toHaveLength(1);
  });

  it('accepts any phase once the game has ended', () => {
    expect(checkRestingState({ ...restingState('Draw'), result: { endedAt: 3, winningSeatIds: [], losingSeatIds: [] } })).toEqual([]);
  });
});

describe('checkRestingState: a lured seat and a reveal block', () => {
  const registry = buildContentRegistry();
  const holding = (turn: Partial<GameState['turn']>): GameState => {
    const base = baseState();
    return {
      ...base, phase: 'Play', turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [], ...turn },
      zones: [{ id: 'seat-a:hand', kind: 'hand', ownerSeatId: 'seat-a', cards: [{ instanceId: 'w', definitionId: 'wine', suit: 'spade', rank: 3 }] }],
    };
  };

  it('accepts a lured seat that is offered no card', () => {
    expect(checkRestingState(holding({ away: ['seat-a'] }), registry)).toEqual([]);
  });

  it('flags a reveal block left with nothing resolving', () => {
    expect(checkRestingState(holding({ revealBlocks: [{ key: 'k', seatIds: ['seat-a'] }] }), registry)).toEqual([expect.stringMatching(/1 reveal block\(s\) left/)]);
  });
});

describe('checkRestingState: the resolution queue', () => {
  it('flags a game resting with items still queued and no decision pending', () => {
    const resting = { ...baseState(), phase: 'Play' as const, resolutionQueue: [{ kind: 'SkipNextEffect' as const }] };
    expect(checkRestingState(resting)).toEqual([expect.stringMatching(/1 item\(s\) still queued/)]);
  });

  it('allows queued items while a response is pending', () => {
    const paused = {
      ...baseState(),
      resolutionQueue: [{ kind: 'SkipNextEffect' as const }],
      pendingResponse: { id: 'r', respondingSeatId: baseState().seats[0].id, allowedActionKinds: ['PassAction'], context: { effect: { kind: 'SkipNextEffect' as const } } },
    };
    expect(checkRestingState(paused)).toEqual([]);
  });
});

describe('a pending choice', () => {
  const choiceFor = (seatId: string) => ({
    id: 'c', seatId, verb: 'take' as const, options: [],
    reason: { kind: 'choice' as const, card: { as: 'steal', colour: 'black' as const, physical: [] }, userSeatId: seatId },
  });

  it('counts as a decision, so a game may rest with items queued behind it', () => {
    const s = baseState();
    expect(checkRestingState({ ...s, resolutionQueue: [{ kind: 'SkipNextEffect' }], pendingChoice: choiceFor(s.seats[0].id) })).toEqual([]);
  });

  it('flags a pending choice for an eliminated seat', () => {
    const s = baseState();
    const out = { ...s, seats: s.seats.map((x) => ({ ...x, eliminated: true })), pendingChoice: choiceFor(s.seats[0].id) };
    expect(checkInvariants(out)).toContain(`pendingChoice references eliminated seat ${s.seats[0].id}`);
  });

  it('allows an eliminated seat’s choice for its own skill (an afterDeath skill asks its player)', () => {
    const s = baseState();
    const id = s.seats[0].id;
    const owner = { kind: 'general' as const, seatId: id, slot: 'main' as const, skillId: 'kingdomWars:sorrow' };
    const own = { ...choiceFor(id), verb: 'pick' as const, reason: { kind: 'ability' as const, owner, abilityId: owner.skillId } };
    const out = { ...s, seats: s.seats.map((x) => (x.id === id ? { ...x, eliminated: true } : x)), pendingChoice: own };
    expect(checkInvariants(out).filter((v) => v.startsWith('pendingChoice'))).toEqual([]);
  });
});
describe('a pending selection', () => {
  const selectionFor = (seatId: string): PendingSelection => ({
    id: 's', seatId, of: 'cards', eligibleIds: [], min: 1, max: 1, then: { kind: 'discard' },
    reason: { kind: 'ability', owner: { kind: 'equipment', seatId, cardInstanceId: 'x' }, abilityId: 'x' },
  });

  it('counts as a decision, so a game may rest with items queued behind it', () => {
    const s = baseState();
    expect(checkRestingState({ ...s, resolutionQueue: [{ kind: 'SkipNextEffect' }], pendingSelection: selectionFor(s.seats[0].id) })).toEqual([]);
  });

  it('flags a pending selection for an eliminated seat', () => {
    const s = baseState();
    const out = { ...s, seats: s.seats.map((x) => ({ ...x, eliminated: true })), pendingSelection: selectionFor(s.seats[0].id) };
    expect(checkInvariants(out)).toContain(`pendingSelection references eliminated seat ${s.seats[0].id}`);
  });
});

describe('a pending arrangement', () => {
  const arrangementFor = (seatId: string): PendingArrangement => ({
    id: 'arr', seatId, cardInstanceIds: [],
    reason: { kind: 'ability', owner: { kind: 'general', seatId, slot: 'main', skillId: 'x' }, abilityId: 'x' },
  });

  it('counts as a decision, so a game may rest with items queued behind it', () => {
    const s = baseState();
    expect(checkRestingState({ ...s, resolutionQueue: [{ kind: 'SkipNextEffect' }], pendingArrangement: arrangementFor(s.seats[0].id) })).toEqual([]);
  });

  it('flags a pending arrangement for an eliminated seat', () => {
    const s = baseState();
    const out = { ...s, seats: s.seats.map((x) => ({ ...x, eliminated: true })), pendingArrangement: arrangementFor(s.seats[0].id) };
    expect(checkInvariants(out)).toContain(`pendingArrangement references eliminated seat ${s.seats[0].id}`);
  });
});


describe('checkCompulsoryWhileHidden', () => {
  const registry = buildContentRegistry();
  const owner = { kind: 'general' as const, seatId: 'seat-a', slot: 'main' as const, skillId: 'linked-camps' };
  const fired = { kind: 'AbilityUsedEvent' as const, owner, abilityId: 'linked-camps', outcome: 'used' };
  const luXun = (revealed: boolean, log: GameState['log']) =>
    baseState({
      seats: [{ ...baseState().seats[0], kingdom: 'Wu', generals: { main: { generalDefinitionId: 'lu-xun', revealed }, deputy: { generalDefinitionId: 'filler-sun-jian', revealed: false } } }],
      log,
    });

  it('flags a compulsory skill used while its General was hidden', () => {
    expect(checkCompulsoryWhileHidden(luXun(true, [fired, { kind: 'GeneralRevealedEvent', seatId: 'seat-a', slot: 'main' }]), registry)).toEqual([
      "seat-a's hidden lu-xun fired its compulsory linked-camps",
    ]);
  });

  it('accepts it once revealed, by an event or from the start', () => {
    expect(checkCompulsoryWhileHidden(luXun(true, [{ kind: 'GeneralRevealedEvent', seatId: 'seat-a', slot: 'main' }, fired]), registry)).toEqual([]);
    expect(checkCompulsoryWhileHidden(luXun(true, [fired]), registry)).toEqual([]);
  });
});

describe('Soldiers, who stand in for removed Generals', () => {
  const registry = buildContentRegistry();
  const WEI = 'kingdomWars:soldier-wei-male';
  const shown = (generalDefinitionId: string) => ({ generalDefinitionId, revealed: true });
  const soldier = (removed: string, over: object = {}) => ({ ...shown(WEI), removed, ...over });
  // Wei seats, each with a Main General of its own and the Deputy given.
  const table = (...deputies: NonNullable<GameState['seats'][number]['generals']>['deputy'][]): GameState => {
    const [a] = baseState().seats;
    const mains = ['kingdomWars:cao-cao', 'kingdomWars:xiahou-dun'];
    return baseState({ seats: deputies.map((deputy, i) => ({ ...a, id: `seat-${'ab'[i]}`, index: i, generals: { main: shown(mains[i]), deputy } })) });
  };
  const check = (state: GameState) => checkInvariants(state, registry);

  it('lets two seats hold the same Soldier', () => {
    expect(check(table(soldier('kingdomWars:zhang-liao'), soldier('kingdomWars:xu-chu')))).toEqual([]);
  });

  it('flags the same removed General on two seats, and one removed there and seated here', () => {
    const held = [expect.stringContaining('General kingdomWars:zhang-liao is held by both seat-a and seat-b')];
    expect(check(table(soldier('kingdomWars:zhang-liao'), soldier('kingdomWars:zhang-liao')))).toEqual(held);
    expect(check(table(soldier('kingdomWars:zhang-liao'), shown('kingdomWars:zhang-liao')))).toEqual(held);
  });

  it('flags a Soldier, or a removed General, of another Kingdom than its seat', () => {
    expect(check(table(soldier('kingdomWars:zhang-liao', { generalDefinitionId: 'kingdomWars:soldier-shu-male' })))).toEqual([expect.stringContaining('of kingdom Shu')]);
    expect(check(table(soldier('kingdomWars:zhao-yun')))).toEqual([expect.stringContaining('kingdomWars:zhao-yun of kingdom Shu')]);
  });

  it('flags a Soldier who replaced nobody, and a General removed under one that is no Soldier', () => {
    expect(check(table(shown(WEI)))).toEqual([expect.stringContaining('replaced no General')]);
    expect(check(table({ ...shown('kingdomWars:xu-chu'), removed: 'kingdomWars:zhang-liao' }))).toEqual([expect.stringContaining('is no Soldier')]);
  });

  it('flags a Soldier who is face down or marked as the Lord', () => {
    expect(check(table(soldier('kingdomWars:zhang-liao', { revealed: false })))).toEqual([expect.stringContaining('Soldier of seat-a is face down')]);
    expect(check(table(soldier('kingdomWars:zhang-liao', { lord: true })))).toEqual([expect.stringContaining('Soldier of seat-a is marked as the Lord')]);
  });

  it('still flags a compulsory skill that a General removed later fired before its reveal', () => {
    const owner = { kind: 'general' as const, seatId: 'seat-a', slot: 'deputy' as const, skillId: 'linked-camps' };
    const fired = { kind: 'AbilityUsedEvent' as const, owner, abilityId: 'linked-camps', outcome: 'used' };
    const state = table(soldier('lu-xun'));
    state.log = [fired, { kind: 'GeneralRevealedEvent', seatId: 'seat-a', slot: 'deputy' }, { kind: 'GeneralRemovedEvent', seatId: 'seat-a', slot: 'deputy', generalId: 'lu-xun' }];
    expect(checkCompulsoryWhileHidden(state, registry)).toEqual(["seat-a's hidden lu-xun fired its compulsory linked-camps"]);
  });
});

describe('a seat kept alive below 0 HP', () => {
  it('is fine after Refusing Death says so, and not before', () => {
    const owner = { kind: 'general' as const, seatId: 'seat-a', slot: 'main' as const, skillId: 'refusing-death' };
    const hit = { kind: 'DamageDealtEvent' as const, damage: { source: null, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount: 2, nature: 'normal' as const } };
    const alive = { kind: 'AbilityUsedEvent' as const, owner, abilityId: 'refusing-death', outcome: 'stays-alive' };
    const below = (log: GameState['log']) => baseState({ seats: [{ ...baseState().seats[0], combinedHp: -1 }], log });
    expect(checkInvariants(below([hit, alive]))).toEqual([]);
    expect(checkInvariants(below([alive, hit]))).toEqual(['Seat seat-a is living at -1 HP with no rescue round pending']);
  });
});
