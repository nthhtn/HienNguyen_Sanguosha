import { isFaceUpZone, redactEventsForSeat, redactStateForSeat } from './redact';
import type { EngineEvent } from '../pipeline/events';
import { createSeat, createPlayer } from './factories';
import { getActingSeatIds } from '../rules/activeSeat';
import { GameState, CardZone, ChoiceOption, PendingChoice } from './types';

function makeZones(): CardZone[] {
  return [
    {
      id: 'hand-a',
      kind: 'hand',
      ownerSeatId: 'seat-a',
      cards: [{ instanceId: 'card-1', definitionId: 'sha', suit: 'spade', rank: 7 }],
    },
    {
      id: 'hand-b',
      kind: 'hand',
      ownerSeatId: 'seat-b',
      cards: [
        { instanceId: 'card-2', definitionId: 'shan', suit: 'heart', rank: 3 },
        { instanceId: 'card-3', definitionId: 'peach', suit: 'club', rank: 9 },
      ],
    },
    {
      id: 'draw-pile',
      kind: 'drawPile',
      cards: [{ instanceId: 'card-4', definitionId: 'duel', suit: 'diamond', rank: 5 }],
    },
    {
      id: 'discard-pile',
      kind: 'discardPile',
      cards: [{ instanceId: 'card-5', definitionId: 'wuxie', suit: 'spade', rank: 2 }],
    },
    {
      id: 'equip-a',
      kind: 'equip',
      ownerSeatId: 'seat-a',
      cards: [{ instanceId: 'card-6', definitionId: 'silver-lion', suit: 'club', rank: 11 }],
    },
    { id: 'judgment-b', kind: 'judgment', ownerSeatId: 'seat-b', cards: [] },
  ];
}

function makeState(): GameState {
  const maxHp = () => 4;
  const seatA = createSeat('seat-a', 0, 'Wei', 'general-x', 'general-y', maxHp);
  const seatB = createSeat('seat-b', 1, 'Shu', 'general-z', 'general-w', maxHp);
  return {
    seats: [seatA, seatB],
    players: [createPlayer('p1', 'seat-a', 'human', 'P1'), createPlayer('p2', 'seat-b', 'bot', 'P2')],
    turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] },
    phase: 'Play',
    zones: makeZones(),
    pendingResponse: null,
    log: [],
    rng: { seed: 1, counter: 0 },
    result: null, generalSelection: null,
  };
}

describe('redactStateForSeat', () => {
  it('hides unrevealed generals from other seats but keeps them visible to the owner', () => {
    const state = makeState();
    const viewFromA = redactStateForSeat(state, 'seat-a');

    const ownSeat = viewFromA.seats.find((s) => s.id === 'seat-a')!;
    expect(ownSeat.generals!.main.generalDefinitionId).toBe('general-x');

    const otherSeat = viewFromA.seats.find((s) => s.id === 'seat-b')!;
    expect(otherSeat.generals!.main.generalDefinitionId).toBe('hidden');
    expect(otherSeat.generals!.deputy!.generalDefinitionId).toBe('hidden');
  });

  it('reveals a general to everyone once revealed is true', () => {
    const state = makeState();
    state.seats[1].generals!.main.revealed = true;
    const viewFromA = redactStateForSeat(state, 'seat-a');

    const otherSeat = viewFromA.seats.find((s) => s.id === 'seat-b')!;
    expect(otherSeat.generals!.main.generalDefinitionId).toBe('general-z');
    expect(otherSeat.generals!.deputy!.generalDefinitionId).toBe('hidden');
  });

  it("masks another seat's hand contents but preserves card count and instance ids", () => {
    const state = makeState();
    const viewFromA = redactStateForSeat(state, 'seat-a');

    const handB = viewFromA.zones.find((z) => z.id === 'hand-b')!;
    expect(handB.cards).toHaveLength(2);
    expect(handB.cards.map((c) => c.instanceId)).toEqual(['card-2', 'card-3']);
    expect(handB.cards.every((c) => c.definitionId === 'hidden')).toBe(true);
    expect(handB.cards.every((c) => c.suit === 'spade' && c.rank === 0)).toBe(true);
  });

  it('never masks the viewer\'s own hand', () => {
    const state = makeState();
    const viewFromA = redactStateForSeat(state, 'seat-a');

    const handA = viewFromA.zones.find((z) => z.id === 'hand-a')!;
    expect(handA.cards[0].definitionId).toBe('sha');
  });

  it('masks the draw pile for every viewer, including seat-a', () => {
    const state = makeState();

    for (const viewerSeatId of ['seat-a', 'seat-b']) {
      const view = redactStateForSeat(state, viewerSeatId);
      const drawPile = view.zones.find((z) => z.id === 'draw-pile')!;
      expect(drawPile.cards[0].definitionId).toBe('hidden');
    }
  });

  it('leaves discard pile, equip zones, and judgment zones untouched', () => {
    const state = makeState();
    const viewFromA = redactStateForSeat(state, 'seat-a');

    expect(viewFromA.zones.find((z) => z.id === 'discard-pile')!.cards[0].definitionId).toBe('wuxie');
    expect(viewFromA.zones.find((z) => z.id === 'equip-a')!.cards[0].definitionId).toBe('silver-lion');
  });

  it("masks another seat's kingdom while both generals are hidden", () => {
    const state = makeState();
    const viewFromA = redactStateForSeat(state, 'seat-a');

    expect(viewFromA.seats.find((s) => s.id === 'seat-b')!.kingdom).toBe('hidden');
  });

  it('reveals a kingdom once either of that seat\'s generals is revealed', () => {
    const state = makeState();
    state.seats[1].generals!.deputy!.revealed = true;
    const viewFromA = redactStateForSeat(state, 'seat-a');

    expect(viewFromA.seats.find((s) => s.id === 'seat-b')!.kingdom).toBe('Shu');
  });

  it("never masks the viewer's own kingdom", () => {
    const state = makeState();
    const viewFromA = redactStateForSeat(state, 'seat-a');

    expect(viewFromA.seats.find((s) => s.id === 'seat-a')!.kingdom).toBe('Wei');
  });
});

describe('redactStateForSeat once the game has a result', () => {
  const result = { endedAt: 1, winningKingdom: 'Wei' as const, winningSeatIds: ['seat-a'], losingSeatIds: ['seat-b'] };

  it("shows every seat's Generals, Kingdom and allegiance once the game has a result", () => {
    const state = makeState();
    state.seats[1].allegiance = 'ambitionist';
    state.result = result;
    const view = redactStateForSeat(state, 'seat-a');

    for (const seat of state.seats) {
      const shown = view.seats.find((s) => s.id === seat.id)!;
      expect(shown.generals).toEqual(seat.generals);
      expect(shown.kingdom).toBe(seat.kingdom);
      expect(shown.allegiance).toBe(seat.allegiance);
    }
    expect(view.seats[1].generals!.main.generalDefinitionId).toBe('general-z');
    expect(view.seats[1].kingdom).toBe('Shu');
    expect(view.seats[1].allegiance).toBe('ambitionist');
  });

  it("still masks another seat's hand once the game has a result", () => {
    const state = makeState();
    state.result = result;
    const view = redactStateForSeat(state, 'seat-a');

    expect(view.zones.find((z) => z.id === 'hand-b')!.cards.every((c) => c.definitionId === 'hidden')).toBe(true);
  });

  it("still masks another seat's spare Generals once the game has a result", () => {
    const state = makeState();
    state.seats[1].forms = { slot: 'main', held: ['spare-1', 'spare-2'] } as never;
    state.result = result;
    const view = redactStateForSeat(state, 'seat-a');

    expect(view.seats[1].forms!.held).toEqual(['hidden', 'hidden']);
    expect(JSON.stringify(view)).not.toContain('spare-1');
  });

  it('still hides the spare Generals and other seats\' candidates once the game has a result', () => {
    const state = makeState();
    state.spareGenerals = ['spare-x'];
    state.generalSelection = { candidates: { 'seat-a': ['mine'], 'seat-b': ['theirs'] } };
    state.result = result;
    const view = redactStateForSeat(state, 'seat-a');

    expect(view.spareGenerals).toEqual([]);
    expect(view.generalSelection!.candidates).toEqual({ 'seat-a': ['mine'], 'seat-b': ['hidden'] });
  });

  it('still hides Generals while there is no result', () => {
    const state = makeState();
    state.result = null;
    const view = redactStateForSeat(state, 'seat-a');

    expect(view.seats[1].generals!.main.generalDefinitionId).toBe('hidden');
    expect(view.seats[1].kingdom).toBe('hidden');
  });
});

describe('redactStateForSeat with seats that have not chosen generals', () => {
  it('passes an unchosen seat through without masking', () => {
    const state = makeState();
    state.seats[1] = { ...state.seats[1], generals: null, kingdom: 'hidden' };
    const redacted = redactStateForSeat(state, 'seat-a');
    expect(redacted.seats[1].generals).toBeNull();
    expect(redacted.seats[1].kingdom).toBe('hidden');
  });
});

describe('redactStateForSeat: hidden cards in the queue and pending decisions (Review Focus 3)', () => {
  const secret = { instanceId: 'b-secret', definitionId: 'peach', suit: 'heart' as const, rank: 3 };
  const used = { as: 'mystery', colour: 'red' as const, physical: [secret] };
  const leaky: GameState = {
    seats: [], players: [], turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'a:hand', kind: 'hand', ownerSeatId: 'a', cards: [] },
      { id: 'b:hand', kind: 'hand', ownerSeatId: 'b', cards: [secret] },
    ],
    pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
    resolutionQueue: [{ kind: 'ToolRuleEffect', tool: used, userSeatId: 'b', target: { kind: 'seat', seatId: 'b' } }],
    pendingChoice: {
      id: 'c', seatId: 'a', verb: 'take', reason: { kind: 'choice', card: used, userSeatId: 'b' },
      options: [{ id: 'x', shows: { kind: 'card', card: secret }, effects: [] }],
    },
  };

  it('masks another seat’s hand card wherever the queue or a pending choice mentions it', () => {
    const forA = redactStateForSeat(leaky, 'a');
    expect(JSON.stringify(forA.resolutionQueue)).not.toContain('"definitionId":"peach"');
    expect(forA.pendingChoice!.options[0].shows).toEqual({ kind: 'card', card: { instanceId: 'b-secret', definitionId: 'hidden', suit: 'spade', rank: 0 } });
  });

  it('leaves the card visible to its owner', () => {
    const forB = redactStateForSeat(leaky, 'b');
    expect(forB.resolutionQueue).toEqual(leaky.resolutionQueue);
    expect(forB.pendingChoice).toEqual(leaky.pendingChoice);
  });
});

describe('redactStateForSeat: a hidden General’s decision seen by another seat (final review #2)', () => {
  const owner = { kind: 'general' as const, seatId: 'b', slot: 'main' as const, skillId: 'dragon-courage' };
  const black = { instanceId: 'b-black', definitionId: 'sha', suit: 'club' as const, rank: 4 };
  const red = { instanceId: 'b-red', definitionId: 'peach', suit: 'heart' as const, rank: 3 };
  const seatOf = (id: string, mainRevealed: boolean) => ({
    id, index: id === 'a' ? 0 : 1, kingdom: 'Shu' as const, eliminated: false, combinedHp: 4, maxCombinedHp: 4,
    generals: { main: { generalDefinitionId: 'zhao-yun', revealed: mainRevealed }, deputy: { generalDefinitionId: 'x', revealed: false } },
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
  });
  const state = (mainRevealed: boolean): GameState => ({
    seats: [seatOf('a', true), seatOf('b', mainRevealed)], players: [], turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'a:hand', kind: 'hand', ownerSeatId: 'a', cards: [] },
      { id: 'b:hand', kind: 'hand', ownerSeatId: 'b', cards: [black, red] },
    ],
    pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
    pendingSelection: {
      id: 's', seatId: 'b', reason: { kind: 'ability', owner, abilityId: 'dragon-courage' }, of: 'cards', eligibleIds: ['b-black'], min: 1, max: 1,
      then: { kind: 'use-card', as: 'shan', via: { owner, abilityId: 'dragon-courage', conversionId: 'sha-as-shan' }, targets: [], counted: false },
      onCancel: [], onSelect: [{ kind: 'RevealGeneralEffect', seatId: 'b', slot: 'main', forAbilityId: 'dragon-courage' }],
    },
  });

  it('hides which skill it is, and which hand cards it may use', () => {
    const forA = redactStateForSeat(state(false), 'a');
    expect(JSON.stringify(forA.pendingSelection)).not.toContain('dragon-courage');
    expect(JSON.stringify(forA.pendingSelection)).not.toContain('sha-as-shan');
    expect(forA.pendingSelection!.reason).toEqual({ kind: 'ability', owner: { ...owner, skillId: 'hidden' }, abilityId: 'hidden' });
    expect(forA.pendingSelection!.eligibleIds).toEqual([]);
  });

  it('shows it all to its own seat, and to others once the General is revealed', () => {
    expect(redactStateForSeat(state(false), 'b').pendingSelection).toEqual(state(false).pendingSelection);
    expect(redactStateForSeat(state(true), 'a').pendingSelection!.reason).toEqual({ kind: 'ability', owner, abilityId: 'dragon-courage' });
  });
});

describe('redactStateForSeat: skill ids inside id strings', () => {
  const ownerOf = (skillId: string) => ({ kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId });
  const build = (skillId: string, ids: { choice?: string; selection?: string; other?: string }, revealed = false): GameState => {
    const state = makeState();
    state.seats[1].generals!.main.revealed = revealed;
    const reason = { kind: 'ability', owner: ownerOf(skillId), abilityId: skillId };
    if (ids.choice) state.pendingChoice = { id: ids.choice, seatId: 'seat-b', reason, options: [] } as unknown as GameState['pendingChoice'];
    if (ids.selection) state.pendingSelection = { id: ids.selection, seatId: 'seat-b', reason, of: 'cards', eligibleIds: [], min: 1, max: 1, then: { kind: 'use-card', targets: [] }, onCancel: [], onSelect: [] } as unknown as GameState['pendingSelection'];
    if (ids.other) state.pendingArrangement = { id: ids.other, seatId: 'seat-b', cardInstanceIds: [] } as unknown as GameState['pendingArrangement'];
    return state;
  };

  it('masks a hidden skill id inside a pending choice id', () => {
    const view = redactStateForSeat(build('refusing-death', { choice: 'ask-refusing-death-seat-b-12' }), 'seat-a');
    expect(view.pendingChoice!.id).toBe('ask-hidden-seat-b-12');
  });

  it('masks it inside a pending selection id', () => {
    const view = redactStateForSeat(build('refusing-death', { selection: 'convert-refusing-death-seat-b-3' }), 'seat-a');
    expect(view.pendingSelection!.id).toBe('convert-hidden-seat-b-3');
  });

  it('leaves the owner’s own view unchanged', () => {
    const view = redactStateForSeat(build('refusing-death', { choice: 'ask-refusing-death-seat-b-12' }), 'seat-b');
    expect(view.pendingChoice!.id).toBe('ask-refusing-death-seat-b-12');
  });

  it('leaves a revealed General’s skill id visible', () => {
    const view = redactStateForSeat(build('refusing-death', { choice: 'ask-refusing-death-seat-b-12' }, true), 'seat-a');
    expect(view.pendingChoice!.id).toBe('ask-refusing-death-seat-b-12');
  });

  it('does not rewrite a skill id inside a longer word', () => {
    const view = redactStateForSeat(build('fire', { choice: 'ask-fire-seat-b-1', other: 'firewall-3' }), 'seat-a');
    expect(view.pendingChoice!.id).toBe('ask-hidden-seat-b-1');
    expect((view.pendingArrangement as unknown as { id: string }).id).toBe('firewall-3');
  });
});

describe('redactEventsForSeat', () => {
  const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'refusing-death' };
  const event = (): EngineEvent =>
    ({ kind: 'ChoiceMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'refusing-death' }, verb: 'use', shows: 'none' }) as unknown as EngineEvent;

  it('masks a hidden General’s skill in a ChoiceMadeEvent for other seats', () => {
    const [masked] = redactEventsForSeat(makeState(), [event()], 'seat-a') as unknown as { reason: { owner: { skillId: string }; abilityId: string } }[];
    expect(masked.reason.owner.skillId).toBe('hidden');
    expect(masked.reason.abilityId).toBe('hidden');
    const [own] = redactEventsForSeat(makeState(), [event()], 'seat-b') as unknown as { reason: { owner: { skillId: string }; abilityId: string } }[];
    expect(own.reason.owner.skillId).toBe('refusing-death');
    expect(own.reason.abilityId).toBe('refusing-death');
  });

  it('does not change the events passed in', () => {
    const events = [event()];
    redactEventsForSeat(makeState(), events, 'seat-a');
    expect(events).toEqual([event()]);
  });
});

describe('redactStateForSeat: the log', () => {
  it('leaves a hidden skill id out of the whole view, log included, but not the owner’s', () => {
    const state = makeState();
    const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'refusing-death' };
    state.log = [{ kind: 'ChoiceMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'refusing-death' }, verb: 'use', shows: 'none' } as unknown as EngineEvent];
    expect(JSON.stringify(redactStateForSeat(state, 'seat-a'))).not.toContain('refusing-death');
    expect(JSON.stringify(redactStateForSeat(state, 'seat-b'))).toContain('refusing-death');
  });
});

describe('redactStateForSeat: ability keys in `acted` lists and use counters (final-fix F1, F2)', () => {
  const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'refusing-death' };
  const dying = () => ({ kind: 'DyingEffect', seatId: 'seat-b', order: [], rescueCardIds: { any: [], self: [] }, acted: ['seat-b:main:refusing-death'] });
  const asked = () => ({ kind: 'ChoiceMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'refusing-death' }, verb: 'use', shows: 'none' }) as unknown as EngineEvent;
  const views = (state: GameState) => [JSON.stringify(redactStateForSeat(state, 'seat-a')), JSON.stringify(redactStateForSeat(state, 'seat-b'))];

  it('masks the ask’s options, which carry the skill’s `acted` key', () => {
    const state = makeState();
    state.pendingChoice = {
      id: 'ask-refusing-death-seat-b-3', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'refusing-death' }, verb: 'use',
      options: [{ id: 'use', shows: { kind: 'label', text: 'Use' }, effects: [] }, { id: 'no', shows: { kind: 'label', text: "Don't" }, effects: [dying()] }],
    } as unknown as GameState['pendingChoice'];
    const [forA, forB] = views(state);
    expect(forA).not.toContain('refusing-death');
    expect(forA).toContain('seat-b:main:hidden');
    expect(forB).toContain('seat-b:main:refusing-death');
  });

  it('masks a queued DyingEffect’s `acted` key after a declined ask (the log holds the choice)', () => {
    const state = makeState();
    state.log = [asked()];
    state.resolutionQueue = [dying()] as unknown as GameState['resolutionQueue'];
    const [forA, forB] = views(state);
    expect(forA).not.toContain('refusing-death');
    expect(forB).toContain('seat-b:main:refusing-death');
  });

  it('masks the `acted` key even when nothing else names the skill', () => {
    const state = makeState();
    state.resolutionQueue = [dying()] as unknown as GameState['resolutionQueue'];
    const [forA, forB] = views(state);
    expect(forA).not.toContain('refusing-death');
    expect(forB).toContain('seat-b:main:refusing-death');
  });

  it('masks the `acted` key of a skill whose id has a colon (a Kingdom Wars variant)', () => {
    const state = makeState();
    state.resolutionQueue = [{ ...dying(), acted: ['seat-b:main:kingdomWars:decoy'] }] as unknown as GameState['resolutionQueue'];
    const [forA, forB] = views(state);
    expect(forA).toContain('"seat-b:main:hidden"');
    expect(forB).toContain('seat-b:main:kingdomWars:decoy');
  });

  it('masks the skill that a queued reveal is for while nothing else names it, and no longer once that General is shown', () => {
    const state = makeState();
    state.resolutionQueue = [{ kind: 'RevealGeneralEffect', seatId: 'seat-b', slot: 'main', forAbilityId: 'roar' }];
    const before = JSON.stringify(state);
    const [forA, forB] = views(state);
    expect(forA).not.toContain('roar');
    expect(forA).toContain('"forAbilityId":"hidden"');
    expect(forB).toContain('"forAbilityId":"roar"');
    expect(JSON.stringify(state)).toBe(before);
    const seatB = state.seats.find((s) => s.id === 'seat-b')!;
    const shown = { ...state, seats: state.seats.map((s) => (s === seatB ? { ...s, generals: { ...s.generals!, main: { ...s.generals!.main, revealed: true } } } : s)) };
    expect(views(shown)[0]).toContain('"forAbilityId":"roar"');
  });

  it('masks the use counter key in a cancellable active skill’s onSelect', () => {
    const state = makeState();
    const benevolence = { ...owner, skillId: 'benevolence' };
    state.pendingSelection = {
      id: 'sel-1', seatId: 'seat-b', reason: { kind: 'ability', owner: benevolence, abilityId: 'benevolence' }, of: 'cards', eligibleIds: [], min: 1, max: 2, then: { kind: 'discard' }, onCancel: [],
      onSelect: [
        { kind: 'RevealGeneralEffect', seatId: 'seat-b', slot: 'main', forAbilityId: 'benevolence' },
        { kind: 'IncrementEffect', scope: 'turn', key: 'seat-b/main/benevolence', by: 1 },
        { kind: 'AbilityUsedEffect', owner: benevolence, abilityId: 'benevolence', outcome: 'used' },
      ],
    } as unknown as GameState['pendingSelection'];
    const [forA, forB] = views(state);
    expect(forA).not.toContain('benevolence');
    expect(forA).toContain('seat-b/main/hidden');
    expect(forB).toContain('seat-b/main/benevolence');
  });
});

describe('redactStateForSeat: card and General ids are not skill tokens (final-fix F3)', () => {
  it('leaves another seat’s Wine card intact while hidden Dong Zhuo’s Wine skill is masked', () => {
    const state = makeState();
    const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'wine' };
    state.log = [
      { kind: 'CardPlayedEvent', seatId: 'seat-a', cardInstanceId: 'card-9', definitionId: 'wine', targets: [] },
      { kind: 'SelectionMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'wine' }, cancelled: true },
    ] as unknown as EngineEvent[];
    const log = redactStateForSeat(state, 'seat-a').log as unknown as { definitionId?: string; reason?: { abilityId: string } }[];
    expect(log[0].definitionId).toBe('wine');
    expect(log[1].reason!.abilityId).toBe('hidden');
  });
});

describe('redactStateForSeat: overlapping skill ids (final-fix F4)', () => {
  it('masks the longer of two hidden skill ids whole, not its prefix', () => {
    const state = makeState();
    const ownerOf = (slot: 'main' | 'deputy', skillId: string) => ({ kind: 'general' as const, seatId: 'seat-b', slot, skillId });
    state.log = [
      { kind: 'ChoiceMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner: ownerOf('main', 'fire'), abilityId: 'fire' }, verb: 'use', shows: 'none' },
      { kind: 'ChoiceMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner: ownerOf('deputy', 'fire-attack'), abilityId: 'fire-attack' }, verb: 'use', shows: 'none' },
    ] as unknown as EngineEvent[];
    state.pendingResponse = { reason: { kind: 'ability', owner: ownerOf('main', 'fire'), abilityId: 'fire' } } as unknown as GameState['pendingResponse'];
    state.pendingChoice = { id: 'ask-fire-attack-seat-b-1', seatId: 'seat-b', reason: { kind: 'ability', owner: ownerOf('deputy', 'fire-attack'), abilityId: 'fire-attack' }, options: [] } as unknown as GameState['pendingChoice'];
    expect(redactStateForSeat(state, 'seat-a').pendingChoice!.id).toBe('ask-hidden-seat-b-1');
  });
});

describe('redactStateForSeat: turn flags named after a skill (final-fix F5)', () => {
  it('masks a hidden skill’s turn flag in the ask’s options', () => {
    const state = makeState();
    const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'decentralization' };
    state.pendingChoice = {
      id: 'ask-decentralization-seat-b-2', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'decentralization' }, verb: 'use',
      options: [{ id: 'use', shows: { kind: 'label', text: 'Use' }, effects: [{ kind: 'SetTurnFlagEffect', flag: 'decentralization' }, { kind: 'SetTurnFlagEffect', flag: 'skip-Play' }] }],
    } as unknown as GameState['pendingChoice'];
    const forA = redactStateForSeat(state, 'seat-a');
    expect(JSON.stringify(forA)).not.toContain('decentralization');
    expect(forA.pendingChoice!.options[0].effects).toEqual([{ kind: 'SetTurnFlagEffect', flag: 'hidden' }, { kind: 'SetTurnFlagEffect', flag: 'skip-Play' }]);
    expect(JSON.stringify(redactStateForSeat(state, 'seat-b'))).toContain('"flag":"decentralization"');
  });
});

describe('redactStateForSeat: a give selection’s tally key (final-fix F5)', () => {
  it('masks a hidden skill inside the tally counter key', () => {
    const state = makeState();
    const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'deputy' as const, skillId: 'kindness' };
    state.pendingSelection = {
      id: 'sel-2', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'kindness' }, of: 'cards', eligibleIds: [], min: 1, max: 2,
      then: { kind: 'give', toSeatIds: ['seat-a'], tally: 'seat-b/deputy/kindness/given' }, onCancel: [], onSelect: [],
    } as unknown as GameState['pendingSelection'];
    const forA = redactStateForSeat(state, 'seat-a');
    expect(JSON.stringify(forA)).not.toContain('kindness');
    expect((forA.pendingSelection!.then as { tally?: string }).tally).toBe('seat-b/deputy/hidden/given');
    expect((redactStateForSeat(state, 'seat-b').pendingSelection!.then as { tally?: string }).tally).toBe('seat-b/deputy/kindness/given');
  });
});

describe('redactStateForSeat: a judgment on show', () => {
  const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'refusing-death' };
  const judged = { instanceId: 'j1', definitionId: 'x', suit: 'club' as const, rank: 3 };
  const withView = (): GameState => ({
    ...makeState(),
    judgmentView: { seatId: 'seat-a', reader: { kind: 'skill', owner }, card: judged, changes: [{ owner, abilityId: 'refusing-death', card: judged, replaced: { ...judged, instanceId: 'j0' } }], settled: true, rounds: 0 },
  });

  it('does not reveal another seat’s hidden skill through the reader or a change', () => {
    const forA = redactStateForSeat(withView(), 'seat-a');
    expect(JSON.stringify(forA.judgmentView)).not.toContain('refusing-death');
    expect(forA.judgmentView).toMatchObject({ settled: true, card: judged });
  });

  it('shows the owner their own skill', () => {
    expect(JSON.stringify(redactStateForSeat(withView(), 'seat-b').judgmentView)).toContain('refusing-death');
  });

  it('keeps the cards set aside in a chain for every seat, without revealing the skill', () => {
    const chained = (): GameState => ({ ...withView(), judgmentView: { ...withView().judgmentView!, aside: [judged], continuing: true } });
    for (const viewer of ['seat-a', 'seat-b']) {
      const view = redactStateForSeat(chained(), viewer).judgmentView!;
      expect(view.aside).toEqual([judged]);
      expect(view.continuing).toBe(true);
    }
    expect(JSON.stringify(redactStateForSeat(chained(), 'seat-a').judgmentView)).not.toContain('refusing-death');
  });
});


describe('redactStateForSeat: a secret look at another seat’s hand and hidden General (Review Focus 3)', () => {
  const peach = { instanceId: 'b-1', definitionId: 'peach', suit: 'heart' as const, rank: 3 };
  const duel = { instanceId: 'b-2', definitionId: 'duel', suit: 'club' as const, rank: 9 };
  const used = { as: 'mystery', colour: 'black' as const, physical: [] };
  const look = (seatId: string, shows: ChoiceOption['shows'][]): PendingChoice => ({
    id: 'look', seatId, verb: 'pick', secret: true, reason: { kind: 'choice', card: used, userSeatId: 'seat-a', targetSeatId: 'seat-b' },
    options: [...shows.map((s, i) => ({ id: `o${i}`, shows: s, effects: [] })), { id: 'done', shows: { kind: 'label', text: 'Done' }, effects: [] }],
  });
  const withC = (state: GameState): GameState => ({
    ...state,
    seats: [...state.seats, createSeat('seat-c', 2, 'Wu', 'general-c', 'general-d', () => 4)],
    zones: [...state.zones.filter((z) => z.id !== 'hand-b'), { id: 'hand-b', kind: 'hand', ownerSeatId: 'seat-b', cards: [peach, duel] }, { id: 'hand-c', kind: 'hand', ownerSeatId: 'seat-c', cards: [] }],
  });
  const lookState = withC({
    ...makeState(),
    pendingChoice: look('seat-a', [{ kind: 'card', card: peach }, { kind: 'card', card: duel }, { kind: 'general', generalId: 'general-w' }]),
  });

  it('shows its chooser the real cards and the General', () => {
    const forA = redactStateForSeat(lookState, 'seat-a');
    expect(forA.pendingChoice!.options.map((o) => o.shows)).toEqual([
      { kind: 'card', card: peach },
      { kind: 'card', card: duel },
      { kind: 'general', generalId: 'general-w' },
      { kind: 'label', text: 'Done' },
    ]);
    // The hand itself stays masked: only the look shows the cards.
    expect(forA.zones.find((z) => z.id === 'hand-b')!.cards.map((c) => c.definitionId)).toEqual(['hidden', 'hidden']);
  });

  it('shows every other seat none of it, the looked-at seat included', () => {
    for (const viewer of ['seat-b', 'seat-c']) {
      const view = redactStateForSeat(lookState, viewer);
      expect(view.pendingChoice!.options).toEqual([]);
      expect(JSON.stringify(view.pendingChoice)).not.toContain('Done');
    }
    // seat-b knows its own Generals and hand; seat-c learns none of them anywhere in its view.
    const forC = JSON.stringify(redactStateForSeat(lookState, 'seat-c'));
    expect(forC).not.toContain('general-w');
    expect(forC).not.toContain('"peach"');
    expect(forC).not.toContain('"duel"');
  });

  it('hides a queued secret choice from other seats too', () => {
    const queued: GameState = { ...lookState, pendingChoice: undefined, resolutionQueue: [{ kind: 'OpenChoiceEffect', choice: look('seat-a', [{ kind: 'general', generalId: 'general-w' }]) }] };
    const forC = redactStateForSeat(queued, 'seat-c');
    expect(JSON.stringify(forC)).not.toContain('general-w');
    expect(JSON.stringify(redactStateForSeat(queued, 'seat-a'))).toContain('general-w');
  });
});

describe('redactStateForSeat allegiance', () => {
  it('a seat with no revealed General shows no allegiance to other viewers; the owner still sees it', () => {
    const state = makeState();
    const seats = state.seats.map((s) => (s.id === 'seat-b' ? { ...s, allegiance: 'ambitionist' as const } : s));
    const withAllegiance = { ...state, seats };
    expect(redactStateForSeat(withAllegiance, 'seat-a').seats.find((s) => s.id === 'seat-b')!.allegiance).toBeUndefined();
    expect(redactStateForSeat(withAllegiance, 'seat-b').seats.find((s) => s.id === 'seat-b')!.allegiance).toBe('ambitionist');
  });
});

describe('redactStateForSeat roles', () => {
  const withRoles = (): GameState => {
    const state = makeState();
    state.seats[0].role = 'lord';
    state.seats[1].role = 'rebel';
    return state;
  };

  it('a viewer sees its own role and a revealed role, not the rest', () => {
    const state = withRoles();
    const view = redactStateForSeat(state, 'seat-a');
    expect(view.seats[0].role).toBe('lord');
    expect('role' in view.seats[1]).toBe(false);
    expect(JSON.stringify(view)).not.toContain('rebel');

    state.seats[1].roleRevealed = true;
    const revealed = redactStateForSeat(state, 'seat-a');
    expect(revealed.seats[1].role).toBe('rebel');
  });

  it('after the game ends every role is shown', () => {
    const state = withRoles();
    state.result = { endedAt: 1, winningKingdom: 'Wei' as const, winningSeatIds: ['seat-a'], losingSeatIds: ['seat-b'] };
    const view = redactStateForSeat(state, 'seat-a');
    expect(view.seats.map((s) => s.role)).toEqual(['lord', 'rebel']);
  });

  it('keeps the role out of every event and pending field', () => {
    const state = withRoles();
    const view = redactStateForSeat(state, 'seat-b');
    expect(view.seats[1].role).toBe('rebel');
    expect(JSON.stringify({ ...view, seats: [] })).not.toContain('lord');
  });

  it('a table with no roles is unchanged', () => {
    const state = makeState();
    for (const viewer of ['seat-a', 'seat-b']) {
      const view = redactStateForSeat(state, viewer);
      expect(JSON.stringify(view)).not.toContain('"role"');
    }
  });

  it('keeps the public selection fields, so the acting seats still show in a redacted view', () => {
    const state = makeState();
    state.generalSelection = { candidates: { 'seat-a': ['x'], 'seat-b': ['y'] }, generalsPerSeat: 1, firstSeatId: 'seat-a' };
    const view = redactStateForSeat(state, 'seat-b');

    expect(view.generalSelection!.generalsPerSeat).toBe(1);
    expect(view.generalSelection!.firstSeatId).toBe('seat-a');
    expect(getActingSeatIds(view)).toEqual(['seat-a']);
  });

  it('adds no keys to a Guozhan-shaped selection', () => {
    const state = makeState();
    state.generalSelection = { candidates: { 'seat-a': ['x'], 'seat-b': ['y'] } };
    const view = redactStateForSeat(state, 'seat-b');

    expect(Object.keys(view.generalSelection!)).toEqual(['candidates']);
  });
  describe('one-General selection hides every pick but the viewer\'s own', () => {
    function pickedState(): GameState {
      const state = makeState();
      const chosen = (id: string, index: number, kingdom: 'Wei' | 'Shu' | 'Wu', general: string) => {
        const seat = createSeat(id, index, kingdom, general, general, () => 4);
        return { ...seat, generals: { main: { generalDefinitionId: general, revealed: true } }, kingdom, combinedHp: 4, maxCombinedHp: 4 };
      };
      state.seats = [
        { ...chosen('seat-a', 0, 'Wei', 'lord-gen'), role: 'lord', roleRevealed: true as const },
        { ...chosen('seat-b', 1, 'Shu', 'b-gen'), role: 'rebel' },
        { ...chosen('seat-c', 2, 'Wu', 'c-gen'), role: 'spy' },
        { ...createSeat('seat-d', 3, 'Wei', 'x', 'y', () => 4), role: 'loyalist', generals: null, kingdom: 'hidden' as const, combinedHp: 0, maxCombinedHp: 0 },
      ];
      state.generalSelection = { candidates: { 'seat-d': ['d1', 'd2'] }, generalsPerSeat: 1 };
      return state;
    }

    it("a viewer sees its own pick, not the Lord's or the others'", () => {
      const view = redactStateForSeat(pickedState(), 'seat-b');
      expect(view.seats[0].generals!.main.generalDefinitionId).toBe('hidden');
      expect(view.seats[1].generals!.main.generalDefinitionId).toBe('b-gen');
      expect(view.seats[2].generals!.main.generalDefinitionId).toBe('hidden');
      expect(JSON.stringify(view)).not.toContain('c-gen');
      expect(JSON.stringify(view)).not.toContain('lord-gen');
      // The Lord's own view of it shows the pick.
      expect(redactStateForSeat(pickedState(), 'seat-a').seats[0].generals!.main.generalDefinitionId).toBe('lord-gen');
    });

    it("masked seats show general id 'hidden', kingdom 'hidden' and zero HP", () => {
      const view = redactStateForSeat(pickedState(), 'seat-b');
      expect(view.seats[2].kingdom).toBe('hidden');
      expect(view.seats[2].combinedHp).toBe(0);
      expect(view.seats[2].maxCombinedHp).toBe(0);
      expect(view.seats[2].generals!.main.revealed).toBe(false);
      expect(view.seats[1].kingdom).toBe('Shu');
      expect(view.seats[1].combinedHp).toBe(4);
      expect(view.seats[0].kingdom).toBe('hidden');
      expect(view.seats[0].combinedHp).toBe(0);
    });

    it("a seat the mode fixed (publicSeatIds) shows its General, Kingdom and HP to every viewer during selection", () => {
      const state = pickedState();
      state.generalSelection = { ...state.generalSelection!, publicSeatIds: ['seat-a'] };
      const view = redactStateForSeat(state, 'seat-b');
      expect(view.seats[0].generals!.main.generalDefinitionId).toBe('lord-gen');
      expect(view.seats[0].kingdom).toBe('Wei');
      expect(view.seats[0].combinedHp).toBe(4);
      // The others stay masked.
      expect(view.seats[2].generals!.main.generalDefinitionId).toBe('hidden');
    });

    it('after selection ends every pick shows', () => {
      const state = pickedState();
      state.generalSelection = null;
      const view = redactStateForSeat(state, 'seat-b');
      expect(view.seats[0].generals!.main.generalDefinitionId).toBe('lord-gen');
      expect(view.seats[2].generals!.main.generalDefinitionId).toBe('c-gen');
      expect(view.seats[2].kingdom).toBe('Wu');
      expect(view.seats[2].combinedHp).toBe(4);
    });

    it('a Guozhan selection state is unchanged (no new masking)', () => {
      const state = pickedState();
      state.generalSelection = { candidates: { 'seat-d': ['d1'] } };
      const view = redactStateForSeat(state, 'seat-b');
      expect(view.seats[2].generals!.main.generalDefinitionId).toBe('c-gen');
      expect(view.seats[2].kingdom).toBe('Wu');
      expect(view.seats[2].combinedHp).toBe(4);
    });

    describe('skill ids of a masked pick', () => {
      const ownerOf = (seatId: string) => ({ kind: 'general' as const, seatId, slot: 'main' as const, skillId: 'secret-skill' });
      const eventOf = (seatId: string) =>
        ({ kind: 'ChoiceMadeEvent', seatId, reason: { kind: 'ability', owner: ownerOf(seatId), abilityId: 'secret-skill' }, verb: 'use', shows: 'none' }) as unknown as EngineEvent;
      const withWindow = (seatId: string): GameState => {
        const state = pickedState();
        state.pendingChoice = {
          id: 'c', seatId, reason: { kind: 'ability', owner: ownerOf(seatId), abilityId: 'secret-skill' }, options: [], min: 1, max: 1,
        } as unknown as PendingChoice;
        return state;
      };

      it("is hidden in a pending window during selection", () => {
        const view = redactStateForSeat(withWindow('seat-c'), 'seat-b');
        expect(JSON.stringify(view)).not.toContain('secret-skill');
      });

      it('is hidden in events passed to redactEventsForSeat', () => {
        const [masked] = redactEventsForSeat(pickedState(), [eventOf('seat-c')], 'seat-b') as unknown as { reason: { abilityId: string } }[];
        expect(masked.reason.abilityId).toBe('hidden');
      });

      it("does not hide the viewer's own pick's skills, but hides the Lord's", () => {
        expect(JSON.stringify(redactStateForSeat(withWindow('seat-b'), 'seat-b'))).toContain('secret-skill');
        expect(JSON.stringify(redactStateForSeat(withWindow('seat-a'), 'seat-b'))).not.toContain('secret-skill');
      });

      it('is not hidden once selection ends', () => {
        const state = withWindow('seat-c');
        state.generalSelection = null;
        expect(JSON.stringify(redactStateForSeat(state, 'seat-b'))).toContain('secret-skill');
      });

      it('is not hidden in a Guozhan state (revealed General, no one-General selection)', () => {
        const state = withWindow('seat-c');
        state.generalSelection = { candidates: { 'seat-d': ['d1'] } };
        expect(JSON.stringify(redactStateForSeat(state, 'seat-b'))).toContain('secret-skill');
      });
    });

    it('a seat that has not chosen yet has nothing to mask (generals null)', () => {
      const view = redactStateForSeat(pickedState(), 'seat-b');
      expect(view.seats[3].generals).toBeNull();
      expect(view.seats[3].kingdom).toBe('hidden');
      expect(view.seats[3].combinedHp).toBe(0);
    });
  });
});

describe('a secret pile', () => {
  const peach = { instanceId: 'p', definitionId: 'peach', suit: 'heart' as const, rank: 4 };
  const moved: EngineEvent = { kind: 'CardMovedEvent', cardInstanceId: 'p', fromZoneId: 'seat-a:hand', toZoneId: 'seat-a:stars', card: peach };
  const state: GameState = { ...makeState(), zones: [...makeZones(), { id: 'seat-a:stars', kind: 'pile', ownerSeatId: 'seat-a', secret: true, cards: [peach] }] };

  it('is not a face-up zone, though a pile without the secret flag is', () => {
    expect(isFaceUpZone({ kind: 'pile', secret: true })).toBe(false);
    expect(isFaceUpZone({ kind: 'pile' })).toBe(true);
    expect(isFaceUpZone({ kind: 'hand' })).toBe(false);
  });

  it('names a card moved into a secret pile to its owner only', () => {
    const [own] = redactEventsForSeat(state, [moved], 'seat-a');
    const [other] = redactEventsForSeat(state, [moved], 'seat-b');
    expect(own).toEqual(moved);
    expect(other).toEqual({ kind: 'CardMovedEvent', cardInstanceId: 'p', fromZoneId: 'seat-a:hand', toZoneId: 'seat-a:stars' });
    expect(moved.kind === 'CardMovedEvent' && moved.card).toBeDefined();
  });

  it('hides it in the log of the state as well', () => {
    const log = redactStateForSeat({ ...state, log: [moved] }, 'seat-b').log;
    expect(JSON.stringify(log)).not.toContain('peach');
  });
});

describe('an alliance mark', () => {
  // Every card of the table marked, a card in seat a's secret pile and a queued effect naming a hidden hand card.
  const markedState = (): GameState => {
    const s = makeState();
    const zones = [...s.zones, { id: 'secret-a', kind: 'pile' as const, ownerSeatId: 'seat-a', secret: true as const, cards: [{ instanceId: 'card-7', definitionId: 'wine', suit: 'club' as const, rank: 9 }] }].map((z) => ({
      ...z,
      cards: z.cards.map((c) => ({ ...c, alliance: true as const })),
    }));
    const handCard = zones.find((z) => z.id === 'hand-a')!.cards[0];
    return { ...s, zones, resolutionQueue: [{ kind: 'CardStepEffect', step: 'x', userSeatId: 'seat-a', target: { kind: 'seat', seatId: 'seat-b' }, card: { as: 'sha', colour: 'black', physical: [handCard] } }] };
  };
  const markedIds = (value: unknown): string[] => [...new Set([...JSON.stringify(value).matchAll(/"instanceId":"(card-\d)"[^{}]*"alliance"/g)].map((m) => m[1]))].sort();

  it('is dropped, key and all, from every card the viewer cannot see', () => {
    // Seat b sees its own hand, the discard pile and what seat a wears.
    expect(markedIds(redactStateForSeat(markedState(), 'seat-b'))).toEqual(['card-2', 'card-3', 'card-5', 'card-6']);
  });

  it('stays for the owner of the hand and of the secret pile', () => {
    expect(markedIds(redactStateForSeat(markedState(), 'seat-a'))).toEqual(['card-1', 'card-5', 'card-6', 'card-7']);
  });
});

describe('redactStateForSeat: bare ids of hidden cards', () => {
  const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'aid' };
  const reason = { kind: 'ability', owner, abilityId: 'aid' };
  // seat-b has chosen card-2 of its hand; card-6 lies face up.
  const step = { kind: 'SkillStepEffect', owner, step: 'place', data: { card: 'card-2', cards: ['card-2', 'card-6'], worn: 'card-6', target: 'seat-a' } };
  const move = (cardInstanceId: string) => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: 'equip-a' });
  const selection = {
    id: 'sel-1', seatId: 'seat-b', reason, of: 'seats', eligibleIds: ['seat-a'], min: 1, max: 1,
    then: { kind: 'skill-step', step }, onCancel: [move('card-3')], onSelect: [],
  };

  it('leaves none in what another seat’s selection leads to; its own view keeps them', () => {
    const state = { ...makeState(), pendingSelection: selection } as unknown as GameState;
    const before = JSON.stringify(state);
    const forA = redactStateForSeat(state, 'seat-a').pendingSelection!;
    expect(forA.then).toMatchObject({ kind: 'skill-step', step: { step: 'place', data: { card: 'hidden', cards: ['card-6'], worn: 'card-6', target: 'seat-a' } } });
    expect(forA.onCancel).toEqual([move('hidden')]);
    expect(forA.eligibleIds).toEqual(['seat-a']);
    expect(redactStateForSeat(state, 'seat-b').pendingSelection).toEqual(selection);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('leaves none in another seat’s choice: its options, their effects and the picks they open', () => {
    const card = { instanceId: 'card-3', definitionId: 'peach', suit: 'club', rank: 9 };
    const choice = {
      id: 'choice-1', seatId: 'seat-b', reason, verb: 'pick',
      options: [
        { id: 'card-3', shows: { kind: 'card', card }, effects: [move('card-3')] },
        { id: 'use', shows: { kind: 'use' }, effects: [{ kind: 'OpenSelectionEffect', selection: { ...selection, of: 'cards', eligibleIds: ['card-2', 'card-6'] } }] },
      ],
    };
    const state = { ...makeState(), pendingChoice: choice } as unknown as GameState;
    const forA = JSON.stringify(redactStateForSeat(state, 'seat-a').pendingChoice);
    expect(forA).not.toMatch(/card-[23]/);
    expect(forA).toContain('"eligibleIds":["card-6"]');
    expect(redactStateForSeat(state, 'seat-b').pendingChoice).toEqual(choice);
  });

  it('leaves none in the queue', () => {
    const state = { ...makeState(), resolutionQueue: [move('card-2'), move('card-6'), step] } as unknown as GameState;
    expect(redactStateForSeat(state, 'seat-a').resolutionQueue).toMatchObject([move('hidden'), move('card-6'), { data: { card: 'hidden', cards: ['card-6'] } }]);
    expect(redactStateForSeat(state, 'seat-b').resolutionQueue).toEqual(state.resolutionQueue);
  });
});

describe('redactStateForSeat: a hidden skill id that stands inside a longer known one', () => {
  const ownerOf = (seatId: string, slot: 'main' | 'deputy', skillId: string) => ({ kind: 'general' as const, seatId, slot, skillId });
  const asked = (owner: ReturnType<typeof ownerOf>) => ({ kind: 'ChoiceMadeEvent', seatId: owner.seatId, reason: { kind: 'ability', owner, abilityId: owner.skillId }, verb: 'use', shows: { kind: 'decline' } });

  // seat-b's hidden Main was asked about `short`; seat-c's shown Main uses `long`.
  function tableOf(short: string, long: string): GameState {
    const state = makeState();
    const seatC = createSeat('seat-c', 2, 'Wei', 'general-u', 'general-v', () => 4);
    seatC.generals!.main.revealed = true;
    const user = ownerOf('seat-c', 'main', long);
    return {
      ...state,
      seats: [...state.seats, seatC],
      log: [
        asked(ownerOf('seat-b', 'main', short)),
        { kind: 'AbilityUsedEvent', owner: user, abilityId: long, outcome: 'used' },
        { kind: 'SkillGainedEvent', seatId: 'seat-c', skillId: long },
        { kind: 'CardPlayedEvent', seatId: 'seat-c', card: { as: 'steal', colour: 'black', physical: [], via: { owner: user, abilityId: long, conversionId: long } }, targets: [] },
      ],
      pendingChoice: {
        id: `ask-${long}-seat-c-4`, seatId: 'seat-c', reason: { kind: 'ability', owner: user, abilityId: long }, verb: 'use',
        options: [{ id: 'use', shows: { kind: 'use' }, effects: [{ kind: 'IncrementEffect', scope: 'turn', key: `seat-c/main/${long}`, by: 1 }, { kind: 'SetTurnFlagEffect', flag: `${long}:card-1` }] }],
      },
      resolutionQueue: [{ kind: 'DyingEffect', seatId: 'seat-c', order: [], rescueCardIds: { any: [], self: [] }, acted: [`seat-c:main:${long}`, `seat-b:main:${short}`] }],
    } as unknown as GameState;
  }

  it.each([
    ['raid', 'kingdomWars:swift-raid'],
    ['wine', 'strong-wine'],
    ['wine', 'wine-poems'],
  ])('hides %s and leaves %s whole everywhere', (short, long) => {
    const state = tableOf(short, long);
    const view = redactStateForSeat(state, 'seat-a');
    expect(JSON.stringify(view.log[0])).not.toContain(short);
    expect(view.log.slice(1)).toEqual(state.log.slice(1));
    expect(view.pendingChoice).toEqual(state.pendingChoice);
    expect(view.resolutionQueue![0]).toMatchObject({ acted: [`seat-c:main:${long}`, 'seat-b:main:hidden'] });
    expect(redactEventsForSeat(state, state.log, 'seat-a')).toEqual(view.log);
  });

  it('still masks a string that holds the hidden id itself, beside the longer one too', () => {
    const state = tableOf('raid', 'kingdomWars:swift-raid');
    state.resolutionQueue = [{ kind: 'SetTurnFlagEffect', flag: 'raid:kingdomWars:swift-raid/raid-1' }] as unknown as GameState['resolutionQueue'];
    expect(redactStateForSeat(state, 'seat-a').resolutionQueue).toEqual([{ kind: 'SetTurnFlagEffect', flag: 'hidden:kingdomWars:swift-raid/hidden-1' }]);
  });

  it('masks a conversion of a hidden skill in its step’s data and in the pick’s id', () => {
    const state = makeState();
    const owner = ownerOf('seat-b', 'main', 'bewilder');
    state.pendingSelection = {
      id: 'convert-bewilder-wine-seat-b-3', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'bewilder' }, of: 'cards', eligibleIds: [], min: 1, max: 1, onCancel: [],
      then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner, step: 'claim', data: { as: 'wine', conversionId: 'bewilder-wine', targets: [] } } },
    } as unknown as GameState['pendingSelection'];
    expect(JSON.stringify(redactStateForSeat(state, 'seat-a'))).not.toContain('bewilder');
  });
});

describe('a logged pick of cards the viewer cannot see', () => {
  const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'aid' };
  // seat-b picked card-2 of its hand and card-6, which lies face up.
  const picked = { kind: 'SelectionMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'aid' }, of: 'cards', ids: ['card-2', 'card-6'] } as EngineEvent;
  const idsFor = (state: GameState, seatId: string) => {
    const [inLog] = redactStateForSeat(state, seatId).log;
    const [sent] = redactEventsForSeat(state, state.log, seatId);
    expect(sent).toEqual(inLog);
    return (inLog as { ids: string[] }).ids;
  };

  it('hides the hidden card’s id and keeps the count, in the log and in the events sent', () => {
    const state: GameState = { ...makeState(), log: [picked] };
    const before = JSON.stringify(state);
    expect(idsFor(state, 'seat-a')).toEqual(['hidden', 'card-6']);
    expect(idsFor(state, 'seat-b')).toEqual(['card-2', 'card-6']);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('names the card once it lies face up', () => {
    const base = makeState();
    const card = base.zones.find((z) => z.id === 'hand-b')!.cards[0];
    const zones = base.zones.map((z) => (z.id === 'hand-b' ? { ...z, cards: z.cards.slice(1) } : z.id === 'discard-pile' ? { ...z, cards: [...z.cards, card] } : z));
    // Seen hidden first: what an earlier view remembered must not stick.
    expect(idsFor({ ...base, log: [picked] }, 'seat-a')).toEqual(['hidden', 'card-6']);
    expect(idsFor({ ...base, zones, log: [picked] }, 'seat-a')).toEqual(['card-2', 'card-6']);
  });

  it('leaves a pick of seats alone', () => {
    const state: GameState = { ...makeState(), log: [{ ...picked, of: 'seats', ids: ['seat-a'] } as EngineEvent] };
    expect(idsFor(state, 'seat-a')).toEqual(['seat-a']);
  });
});

describe('redactStateForSeat: a skill gained beside a hidden General that has it', () => {
  const gained = { kind: 'SkillGainedEvent', seatId: 'seat-b', slot: 'deputy', skillId: 'brave-spirit' } as const;
  const owner = { kind: 'general', seatId: 'seat-b', slot: 'main', skillId: 'brave-spirit' } as const;
  const tableOf = (deputyShown: boolean): GameState => {
    const state = makeState();
    return {
      ...state,
      seats: state.seats.map((s) => (s.id === 'seat-b' ? { ...s, generals: { main: { ...s.generals!.main, revealed: false }, deputy: { ...s.generals!.deputy!, revealed: deputyShown } } } : s)),
      log: [{ kind: 'ChoiceMadeEvent', seatId: 'seat-b', reason: { kind: 'ability', owner, abilityId: 'brave-spirit' }, verb: 'use', shows: { kind: 'decline' } }, gained],
    } as GameState;
  };

  it('is named when a face-up General gained it, and the hidden one’s own ask is not', () => {
    const view = redactStateForSeat(tableOf(true), 'seat-a');
    expect(view.log[1]).toEqual(gained);
    expect(JSON.stringify(view.log[0])).not.toContain('brave-spirit');
  });

  it('stays hidden while the General that gained it is face down', () => {
    expect(redactStateForSeat(tableOf(false), 'seat-a').log[1]).toMatchObject({ skillId: 'hidden' });
  });
});

describe('redactStateForSeat: a skill a player holds', () => {
  const owner = { kind: 'general', seatId: 'seat-b', slot: 'main', skillId: 'lore' } as const;
  const gained = { kind: 'SkillGainedEvent', seatId: 'seat-b', slot: 'main', skillId: 'lore' } as const;
  const used = { kind: 'AbilityUsedEvent', owner, abilityId: 'lore', outcome: 'used' } as const;
  const tableOf = (ofPlayer: boolean): GameState => {
    const state = makeState();
    const hidden = (g: { generalDefinitionId: string }) => ({ ...g, revealed: false });
    return {
      ...state,
      seats: state.seats.map((s) => (s.id === 'seat-b' ? { ...s, generals: { main: hidden(s.generals!.main), deputy: hidden(s.generals!.deputy!) }, gainedSkills: [{ slot: 'main', skillId: 'lore', ...(ofPlayer ? { ofPlayer: true } : {}) }] } : s)),
      log: [gained, used],
      resolutionQueue: [{ kind: 'SkillStepEffect', owner, step: 'x', data: {} }],
    } as GameState;
  };

  it('is public with both Generals face down, and they and the Kingdom stay hidden', () => {
    const view = redactStateForSeat(tableOf(true), 'seat-a');
    expect(view.log).toEqual([gained, used]);
    expect(view.resolutionQueue).toEqual([{ kind: 'SkillStepEffect', owner, step: 'x', data: {} }]);
    const seat = view.seats[1];
    expect(seat.gainedSkills).toEqual([{ slot: 'main', skillId: 'lore', ofPlayer: true }]);
    expect([seat.kingdom, seat.generals!.main.generalDefinitionId, seat.generals!.deputy!.generalDefinitionId]).toEqual(['hidden', 'hidden', 'hidden']);
  });

  it('one a face-down General gained is still masked', () => {
    const view = redactStateForSeat(tableOf(false), 'seat-a');
    expect(JSON.stringify([view.log, view.resolutionQueue])).not.toContain('lore');
  });
});

describe('redactStateForSeat: a skill of a face-up General that a hidden General has too', () => {
  const ownerOf = (seatId: string, skillId = 'raid') => ({ kind: 'general' as const, seatId, slot: 'main' as const, skillId });
  const asked = (seatId: string) => ({ kind: 'ChoiceMadeEvent', seatId, reason: { kind: 'ability', owner: ownerOf(seatId), abilityId: 'raid' }, verb: 'use', shows: { kind: 'decline' } });
  const usedByA = [
    { kind: 'GeneralRevealedEvent', seatId: 'seat-a', slot: 'main', forAbilityId: 'raid' },
    { kind: 'AbilityUsedEvent', owner: ownerOf('seat-a'), abilityId: 'raid', outcome: 'used' },
    { kind: 'HpLostEvent', seatId: 'seat-a', amount: 1, abilityId: 'raid' },
    { kind: 'CardPlayedEvent', seatId: 'seat-a', card: { as: 'sha', colour: 'red', physical: [], via: { owner: ownerOf('seat-a'), abilityId: 'raid', conversionId: 'red-as-sha' } }, targets: [] },
    { kind: 'ResponsePassedEvent', seatId: 'seat-c', pendingResponseId: 'raid-seat-c-4' },
  ];
  const hiddenAsk = { ...asked('seat-b'), reason: { kind: 'ability', owner: ownerOf('seat-b', 'hidden'), abilityId: 'hidden' } };

  // seat-a's Main is face up, seat-b's is not, and both have Raid. seat-b has declined it.
  function tableOf(patch: object = {}, shown: { a?: boolean; b?: boolean } = {}): GameState {
    const state = makeState();
    const [a, b] = state.seats;
    a.generals!.main.revealed = shown.a ?? true;
    b.generals!.main.revealed = shown.b ?? false;
    return { ...state, seats: [a, b, createSeat('seat-c', 2, 'Wei', 'general-u', 'general-v', () => 4)], log: [asked('seat-b'), ...usedByA], ...patch } as unknown as GameState;
  }
  const askOf = (seatId: string) => ({
    id: `ask-raid-${seatId}-4`, seatId, reason: { kind: 'ability', owner: ownerOf(seatId), abilityId: 'raid' }, verb: 'use',
    options: [
      { id: 'use', shows: { kind: 'use' }, effects: [{ kind: 'IncrementEffect', scope: 'turn', key: `${seatId}/main/raid`, by: 1 }, { kind: 'SetTurnFlagEffect', flag: 'raid:card-1' }, { kind: 'LoseHpEffect', seatId, amount: 1, abilityId: 'raid' }] },
      { id: 'decline', shows: { kind: 'decline' }, effects: [{ kind: 'DyingEffect', seatId, order: [], acted: ['seat-b:main:raid', `${seatId}:main:raid`] }] },
    ],
  });

  it('is named in every past event of the face-up one, and not in the hidden one’s ask', () => {
    const state = tableOf();
    for (const viewer of ['seat-a', 'seat-c']) {
      expect(redactStateForSeat(state, viewer).log).toEqual([hiddenAsk, ...usedByA]);
      expect(redactEventsForSeat(state, state.log.slice(1), viewer)).toEqual(usedByA);
    }
    expect(redactStateForSeat(state, 'seat-b').log).toEqual(state.log);
  });

  it('is named in the open ask of the face-up one, ids inside its strings included, bar the hidden one’s own key', () => {
    const state = tableOf({ pendingChoice: askOf('seat-a') });
    const open = askOf('seat-a');
    open.options[1].effects = [{ kind: 'DyingEffect', seatId: 'seat-a', order: [], acted: ['seat-b:main:hidden', 'seat-a:main:raid'] }] as never;
    expect(redactStateForSeat(state, 'seat-c').pendingChoice).toEqual(open);
    expect(redactStateForSeat(state, 'seat-a').pendingChoice).toEqual(open);
  });

  it('is named in a pick, a conversion, a window and the queue of the face-up one', () => {
    const owner = ownerOf('seat-a');
    const reason = { kind: 'ability', owner, abilityId: 'raid' };
    const patch = {
      pendingSelection: {
        id: 'convert-raid-wine-seat-a-3', seatId: 'seat-a', reason, of: 'cards', eligibleIds: [], min: 1, max: 1, onCancel: [], onSelect: [],
        then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner, step: 'claim', data: { as: 'wine', conversionId: 'raid-wine' } } },
      },
      pendingResponse: { id: 'raid-seat-c-9', respondingSeatId: 'seat-c', allowedActionKinds: [], context: { effect: { kind: 'SkillStepEffect', owner, step: 'x' } }, sourceSkill: { owner, step: 'hit' } },
      judgmentView: { seatId: 'seat-a', reader: { kind: 'skill', owner }, card: { instanceId: 'j', definitionId: 'sha', suit: 'club', rank: 3 }, changes: [], settled: true, rounds: 0 },
      resolutionQueue: [
        { kind: 'LoseHpEffect', seatId: 'seat-c', amount: 1, abilityId: 'raid' },
        { kind: 'SkillStepEffect', owner, step: 'x', data: { conversionId: 'raid-wine' } },
        { kind: 'GainSkillEffect', seatId: 'seat-a', slot: 'main', skillId: 'raid' },
      ],
    };
    const view = redactStateForSeat(tableOf(patch), 'seat-c');
    expect(view).toMatchObject(patch);
  });

  it('stays hidden in the hidden one’s own ask and queued use, while the face-up one’s events name it', () => {
    const reveal = { kind: 'RevealGeneralEffect', seatId: 'seat-b', slot: 'main', forAbilityId: 'raid' };
    const state = tableOf({ pendingChoice: askOf('seat-b'), resolutionQueue: [reveal, { kind: 'LoseHpEffect', seatId: 'seat-b', amount: 1, abilityId: 'raid' }] });
    const view = redactStateForSeat(state, 'seat-c');
    expect(JSON.stringify([view.pendingChoice, view.resolutionQueue])).not.toContain('raid');
    expect(view.log.slice(1)).toEqual(usedByA);
  });

  it('leaves the skills beside each other apart when one use stands inside the other', () => {
    // seat-b's ask is about a card that seat-a made with the same skill.
    const via = { owner: ownerOf('seat-a'), abilityId: 'raid', conversionId: 'red-as-sha' };
    const effects = [{ kind: 'SkillStepEffect', owner: ownerOf('seat-b'), step: 'x', data: { card: { as: 'sha', colour: 'red', physical: [], via } } }];
    const state = tableOf({ pendingChoice: { ...askOf('seat-b'), options: [{ id: 'use', shows: { kind: 'use' }, effects }] } });
    expect(redactStateForSeat(state, 'seat-c').pendingChoice!.options[0].effects).toEqual([{ ...effects[0], owner: ownerOf('seat-b', 'hidden') }]);
  });

  it('follows a General that is turned face down again, whatever an earlier view remembered', () => {
    const shown = tableOf();
    expect(redactStateForSeat(shown, 'seat-c').log).toEqual([hiddenAsk, ...usedByA]);
    const turned = { ...tableOf({}, { a: false }), log: [...shown.log, { kind: 'GeneralHiddenEvent', seatId: 'seat-a', slot: 'main' }] } as GameState;
    expect(JSON.stringify(redactStateForSeat(turned, 'seat-c').log)).not.toContain('raid');
  });

  it('names no use that may be the one of a General now face down again', () => {
    // seat-b used Raid face up, then was turned face down; seat-a's use came after.
    const byB = [{ kind: 'AbilityUsedEvent', owner: ownerOf('seat-b'), abilityId: 'raid', outcome: 'used' }, { kind: 'HpLostEvent', seatId: 'seat-b', amount: 1, abilityId: 'raid' }];
    const log = [{ kind: 'GeneralRevealedEvent', seatId: 'seat-b', slot: 'main', forAbilityId: 'raid' }, ...byB, { kind: 'GeneralHiddenEvent', seatId: 'seat-b', slot: 'main' }, ...usedByA];
    const view = redactStateForSeat(tableOf({ log }), 'seat-c');
    expect(JSON.stringify(view.log.slice(0, 4))).not.toContain('raid');
    expect(view.log.slice(4)).toEqual(usedByA);
  });

  it('keeps the ask a hidden General declined hidden after its player gains the same skill', () => {
    const gained = { kind: 'SkillGainedEvent', seatId: 'seat-b', slot: 'main', skillId: 'raid' };
    const used = { kind: 'AbilityUsedEvent', owner: ownerOf('seat-b'), abilityId: 'raid', outcome: 'used' };
    const state = tableOf({ log: [asked('seat-b'), gained, used] });
    state.seats[1].gainedSkills = [{ slot: 'main', skillId: 'raid', ofPlayer: true }];
    expect(redactStateForSeat(state, 'seat-c').log).toEqual([hiddenAsk, gained, used]);
    expect(redactEventsForSeat(state, state.log.slice(0, 1), 'seat-c')).toEqual([hiddenAsk]);
  });
});
