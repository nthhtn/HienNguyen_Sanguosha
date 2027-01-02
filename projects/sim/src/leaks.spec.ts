import { createRng, redactEventsForSeat, redactStateForSeat } from 'engine';
import type { CardInstance, ContentRegistry, EngineEvent, GameState } from 'engine';
import { findEventLeaks, findOverMaskedSkills, findReshuffleLeaks, findRoleLeaks, findSkillLeaks, findSoldierLeaks, findStepLeaks, findViewLeaks } from './leaks';

const card = (instanceId: string, definitionId: string): CardInstance => ({ instanceId, definitionId, suit: 'spade', rank: 1 });

// Two seats. seat-0 shows its main General (g-a) and hides its deputy (g-b);
// seat-1 hides both (g-c, g-d). Opaque card ids, as the engine deals them.
function table(overrides: Partial<GameState> = {}): GameState {
  return {
    seats: [
      { id: 'seat-0', generals: { main: { generalDefinitionId: 'g-a', revealed: true }, deputy: { generalDefinitionId: 'g-b', revealed: false } } },
      { id: 'seat-1', generals: { main: { generalDefinitionId: 'g-c', revealed: false }, deputy: { generalDefinitionId: 'g-d', revealed: false } } },
    ],
    zones: [
      { id: 'draw', kind: 'drawPile', cards: [card('card-0', 'peach'), card('card-1', 'wine')] },
      { id: 'discard', kind: 'discardPile', cards: [card('card-2', 'sha')] },
      { id: 'seat-0:hand', kind: 'hand', ownerSeatId: 'seat-0', cards: [card('card-3', 'shan')] },
      { id: 'seat-1:hand', kind: 'hand', ownerSeatId: 'seat-1', cards: [card('card-4', 'duel')] },
    ],
    pendingResponse: null,
    generalSelection: null,
    log: [],
    rng: createRng(1),
    ...overrides,
  } as unknown as GameState;
}

// What the server will send: the redacted state without rng and log.
function sentView(state: GameState, seatId: string): object {
  const { rng, log, ...view } = redactStateForSeat(state, seatId);
  return view;
}

describe('findViewLeaks', () => {
  it('reports nothing for a properly redacted view, own face-down General included', () => {
    const state = table();
    expect(findViewLeaks(state, sentView(state, 'seat-0'), 'seat-0')).toEqual([]);
  });

  it('reports a view that still carries the RNG state or the log', () => {
    const state = table();
    const leaks = findViewLeaks(state, redactStateForSeat(state, 'seat-0'), 'seat-0');
    expect(leaks).toEqual(expect.arrayContaining([expect.stringContaining('RNG'), expect.stringContaining('log')]));
  });

  it("reports another seat's hidden card shown face up", () => {
    const state = table();
    const leaky = { ...sentView(state, 'seat-0'), zones: state.zones };
    expect(findViewLeaks(state, leaky, 'seat-0')).toEqual(
      expect.arrayContaining([expect.stringContaining('card-4 as duel'), expect.stringContaining('card-0 as peach')])
    );
  });

  it('reports a masked card whose id still names the card', () => {
    const state = table({
      zones: [{ id: 'seat-1:hand', kind: 'hand', ownerSeatId: 'seat-1', cards: [card('duel-spade-1-7', 'duel')] }],
    } as Partial<GameState>);
    expect(findViewLeaks(state, sentView(state, 'seat-0'), 'seat-0')).toEqual([expect.stringContaining('names its card duel')]);
  });

  it('reports a card masked by name only, whose rank is still shown', () => {
    const state = table();
    const view = JSON.parse(JSON.stringify(sentView(state, 'seat-0'))) as GameState;
    const hidden = view.zones.find((z) => z.id === 'seat-1:hand')!.cards[0];
    expect(hidden.definitionId).toBe('hidden');
    (hidden as { rank: number }).rank = 1;
    expect(findViewLeaks(state, view, 'seat-0')).toEqual([expect.stringContaining("shows hidden card card-4's rank 1")]);
  });

  it("reports another seat's face-down General named anywhere in the view", () => {
    const state = table();
    const leaky = { ...sentView(state, 'seat-0'), seats: state.seats };
    expect(findViewLeaks(state, leaky, 'seat-0')).toEqual(
      expect.arrayContaining([expect.stringContaining('g-c'), expect.stringContaining('g-d')])
    );
  });

  it("does not report another seat's hand card or hidden General in the viewer's own secret look, but does elsewhere", () => {
    const look = {
      id: 'look', seatId: 'seat-0', verb: 'pick', secret: true, reason: { kind: 'choice' },
      options: [{ id: 'card-4', shows: { kind: 'card', card: card('card-4', 'duel') }, effects: [] }, { id: 'general', shows: { kind: 'general', generalId: 'g-c' }, effects: [] }],
    };
    const state = table({ pendingChoice: look } as unknown as Partial<GameState>);
    expect(findViewLeaks(state, sentView(state, 'seat-0'), 'seat-0')).toEqual([]);
    // The same card shown face up in its hand is still a leak.
    expect(findViewLeaks(state, { ...sentView(state, 'seat-0'), zones: state.zones }, 'seat-0')).toEqual(expect.arrayContaining([expect.stringContaining('card-4 as duel')]));
    // Another seat sees none of it.
    expect(findViewLeaks(state, sentView(state, 'seat-1'), 'seat-1')).toEqual([]);
    expect((sentView(state, 'seat-1') as GameState).pendingChoice!.options).toEqual([]);
  });

  it("reports a hidden card's bare id in another seat's selection or choice and in the queue, not in the viewer's own", () => {
    const step = { kind: 'SkillStepEffect', step: 'place', data: { card: 'card-4' } };
    const selection = { id: 'sel', seatId: 'seat-1', of: 'seats', eligibleIds: ['seat-0'], min: 1, max: 1, then: { kind: 'skill-step', step } };
    const choice = { id: 'c', seatId: 'seat-1', verb: 'pick', options: [{ id: 'use', shows: { kind: 'use' }, effects: [step] }] };
    for (const [key, value] of [['pendingSelection', selection], ['pendingChoice', choice], ['resolutionQueue', [step]]] as const) {
      const state = table({ [key]: value } as unknown as Partial<GameState>);
      const leaky = { ...sentView(state, 'seat-0'), [key]: value };
      expect(findViewLeaks(state, leaky, 'seat-0')).toEqual([expect.stringContaining('names hidden card card-4')]);
      for (const seatId of ['seat-0', 'seat-1']) expect(findViewLeaks(state, sentView(state, seatId), seatId)).toEqual([]);
    }
  });

  it('does not report draw-pile cards the viewer is arranging', () => {
    const state = table({
      pendingArrangement: { id: 'arr', seatId: 'seat-0', cardInstanceIds: ['card-0'], reason: { kind: 'decline' } },
    } as unknown as Partial<GameState>);
    const view = sentView(state, 'seat-0') as GameState;
    expect(view.zones[0].cards[0].definitionId).toBe('peach');
    expect(findViewLeaks(state, view, 'seat-0')).toEqual([]);
  });
});

describe('findEventLeaks', () => {
  it("reports a card face carried into a hand, not into the discard pile", () => {
    const state = table();
    const events: EngineEvent[] = [
      { kind: 'CardMovedEvent', cardInstanceId: 'card-4', fromZoneId: 'draw', toZoneId: 'seat-1:hand', card: card('card-4', 'duel') },
      { kind: 'CardMovedEvent', cardInstanceId: 'card-2', fromZoneId: 'seat-0:hand', toZoneId: 'discard', card: card('card-2', 'sha') },
    ];
    expect(findEventLeaks(state, events, 'seat-0')).toEqual([expect.stringContaining('seat-1:hand')]);
  });

  it("reports a face-down General named in the log, any seat's", () => {
    const state = table();
    const events: EngineEvent[] = [
      { kind: 'FormChosenEvent', seatId: 'seat-0', generalId: 'g-b', skillId: 'x' },
      { kind: 'FormChosenEvent', seatId: 'seat-0', generalId: 'g-a', skillId: 'x' },
    ];
    expect(findEventLeaks(state, events, 'seat-0')).toEqual([expect.stringContaining('g-b')]);
  });
});

describe('findEventLeaks and logged picks', () => {
  const picked: EngineEvent = { kind: 'SelectionMadeEvent', seatId: 'seat-1', reason: { kind: 'game-rule' }, of: 'cards', ids: ['card-4', 'card-2'] } as unknown as EngineEvent;

  it("reports the id of a hidden card another seat picked, not a face-up card's, and nothing in redacted events", () => {
    const state = table();
    expect(findEventLeaks(state, [picked], 'seat-0')).toEqual([expect.stringContaining('names hidden card card-4')]);
    expect(findEventLeaks(state, [picked], 'seat-1')).toEqual([]);
    expect(findEventLeaks(state, redactEventsForSeat(state, [picked], 'seat-0'), 'seat-0')).toEqual([]);
  });
});

describe('a secret pile', () => {
  const base = table();
  const state = table({ zones: [...base.zones, { id: 'seat-0:stars', kind: 'pile', ownerSeatId: 'seat-0', secret: true, cards: [card('card-5', 'peach')] }] });
  const moved: EngineEvent = { kind: 'CardMovedEvent', cardInstanceId: 'card-5', fromZoneId: 'seat-0:hand', toZoneId: 'seat-0:stars', card: card('card-5', 'peach') };

  it("reports another seat's secret pile shown face up, not the viewer's own", () => {
    const leaky = (seatId: string) => ({ ...sentView(state, seatId), zones: redactStateForSeat(state, 'seat-0').zones });
    expect(findViewLeaks(state, leaky('seat-1'), 'seat-1')).toEqual(expect.arrayContaining([expect.stringContaining('card-5 as peach')]));
    expect(findViewLeaks(state, sentView(state, 'seat-0'), 'seat-0')).toEqual([]);
    expect(findViewLeaks(state, sentView(state, 'seat-1'), 'seat-1')).toEqual([]);
  });

  it('reports a card named on its way into the pile to anyone but the owner', () => {
    expect(findEventLeaks(state, [moved], 'seat-1')).toEqual([expect.stringContaining('seat-0:stars')]);
    expect(findEventLeaks(state, [moved], 'seat-0')).toEqual([]);
    expect(findEventLeaks(state, redactEventsForSeat(state, [moved], 'seat-1'), 'seat-1')).toEqual([]);
  });
});

describe('findReshuffleLeaks', () => {
  const prev = table();
  const reshuffledLog: EngineEvent[] = [{ kind: 'DiscardPileReshuffledEvent', cardCount: 1 }];

  it('reports a reshuffled card that kept its id', () => {
    const next = table({
      zones: [{ id: 'draw', kind: 'drawPile', cards: [card('card-2', 'sha')] }, { id: 'discard', kind: 'discardPile', cards: [] }],
      log: reshuffledLog,
    } as Partial<GameState>);
    expect(findReshuffleLeaks(prev, next)).toEqual([expect.stringContaining('card-2')]);
  });

  it('reports a reshuffled card drawn under its old id', () => {
    const next = table({
      zones: [{ id: 'draw', kind: 'drawPile', cards: [] }, { id: 'discard', kind: 'discardPile', cards: [] }],
      log: [...reshuffledLog, { kind: 'CardsDrawnEvent', seatId: 'seat-0', cardInstanceIds: ['card-2'] }],
    } as Partial<GameState>);
    expect(findReshuffleLeaks(prev, next)).toEqual([expect.stringContaining('card-2')]);
  });

  it('reports nothing when reshuffled cards were renamed', () => {
    const next = table({
      zones: [{ id: 'draw', kind: 'drawPile', cards: [card('r9-0', 'sha')] }, { id: 'discard', kind: 'discardPile', cards: [] }],
      log: reshuffledLog,
    } as Partial<GameState>);
    expect(findReshuffleLeaks(prev, next)).toEqual([]);
  });
});

describe('findSkillLeaks', () => {
  // g-c (seat-1's hidden main) has the skill 'wine', which is also a card id; g-a (seat-0's shown main) has 'shown-skill'.
  const registry = {
    cards: new Map([['wine', { id: 'wine' }]]),
    generals: new Map([
      ['g-a', { id: 'g-a', skills: [{ id: 'shown-skill' }] }],
      ['g-b', { id: 'g-b', skills: [] }],
      ['g-c', { id: 'g-c', skills: [{ id: 'wine' }] }],
      ['g-d', { id: 'g-d', skills: [] }],
    ]),
  } as unknown as ContentRegistry;
  const owner = { kind: 'general', seatId: 'seat-1', slot: 'main', skillId: 'wine' };

  it('flags a hidden General’s skill id as a whole token anywhere in the view or the events', () => {
    const state = table({ resolutionQueue: [{ kind: 'DyingEffect', seatId: 'seat-1', acted: ['seat-1:main:wine'] }] } as unknown as Partial<GameState>);
    const events = [{ kind: 'ChoiceMadeEvent', seatId: 'seat-1', reason: { kind: 'ability', owner, abilityId: 'wine' } }] as unknown as EngineEvent[];
    const leaks = findSkillLeaks(state, state, events, 'seat-0', registry);
    expect(leaks).toEqual(expect.arrayContaining([expect.stringContaining('acted[0]'), expect.stringContaining('reason.abilityId')]));
  });

  it('flags a skill that a hidden General has lost, unless it is masked', () => {
    const base = table();
    const state = { ...base, seats: base.seats.map((s) => (s.id === 'seat-1' ? { ...s, lostSkills: [{ slot: 'main' as const, skillId: 'edict' }] } : s)) };
    const events: EngineEvent[] = [{ kind: 'SkillLostEvent', seatId: 'seat-1', slot: 'main', skillId: 'edict' }];
    expect(findSkillLeaks(state, state, events, 'seat-0', registry)).toEqual([expect.stringContaining('lostSkills[0].skillId'), expect.stringContaining('log SkillLostEvent')]);
    const logged = { ...state, log: events };
    expect(findSkillLeaks(logged, sentView(logged, 'seat-0'), redactEventsForSeat(logged, events, 'seat-0'), 'seat-0', registry)).toEqual([]);
  });

  it('does not flag a skill of a removed General, whom everyone saw, though a hidden General has it too', () => {
    const shared = { cards: registry.cards, generals: new Map(registry.generals) } as ContentRegistry;
    shared.generals.set('g-d', { ...registry.generals.get('g-d')!, skills: [{ id: 'edict' }] });
    shared.generals.set('g-e', { ...registry.generals.get('g-d')!, id: 'g-e', skills: [{ id: 'edict' }] });
    shared.generals.set('soldier', { ...registry.generals.get('g-d')!, id: 'soldier', skills: [] });
    const events: EngineEvent[] = [{ kind: 'GeneralRemovedEvent', seatId: 'seat-1', slot: 'main', generalId: 'g-e', abilityId: 'edict' }];
    const withMain = (main: object) => {
      const base = table();
      return { ...base, seats: base.seats.map((s) => (s.id === 'seat-1' ? { ...s, generals: { ...s.generals!, main } } : s)) } as GameState;
    };
    // The Deputy is face down and has the skill as well.
    expect(findSkillLeaks(withMain({ generalDefinitionId: 'g-a', revealed: true }), {}, events, 'seat-0', shared)).toHaveLength(1);
    expect(findSkillLeaks(withMain({ generalDefinitionId: 'soldier', revealed: true, removed: 'g-e' }), {}, events, 'seat-0', shared)).toEqual([]);
  });

  it('does not flag a skill granted for the turn to a face-up General, though a hidden General has it too; flags it otherwise', () => {
    // seat-1's face-down Main has 'wine'.
    const withDeputy = (revealed: boolean) => {
      const base = table({ turn: { turnNumber: 1, ownerSeatId: 'seat-1', extraTurnStack: [], grantedSkills: [{ seatId: 'seat-1', slot: 'deputy', skillId: 'wine' }] } });
      return { ...base, seats: base.seats.map((s) => (s.id === 'seat-1' ? { ...s, generals: { ...s.generals!, deputy: { generalDefinitionId: 'g-d', revealed } } } : s)) } as GameState;
    };
    const events: EngineEvent[] = [{ kind: 'SkillGainedEvent', seatId: 'seat-1', slot: 'deputy', skillId: 'wine' }];
    expect(findSkillLeaks(withDeputy(true), {}, events, 'seat-0', registry)).toEqual([]);
    expect(findSkillLeaks(withDeputy(false), {}, events, 'seat-0', registry)).toHaveLength(1);
  });

  it('does not flag a skill a player holds, with the General in its slot face down', () => {
    const holding = (ofPlayer: boolean) => {
      const base = table();
      return { ...base, seats: base.seats.map((s) => (s.id === 'seat-1' ? { ...s, gainedSkills: [{ slot: 'main' as const, skillId: 'lore', ...(ofPlayer ? { ofPlayer: true as const } : {}) }] } : s)) } as GameState;
    };
    const events: EngineEvent[] = [{ kind: 'SkillGainedEvent', seatId: 'seat-1', slot: 'main', skillId: 'lore' }];
    expect(findSkillLeaks(holding(true), {}, events, 'seat-0', registry)).toEqual([]);
    expect(findSkillLeaks(holding(false), {}, events, 'seat-0', registry)).toHaveLength(1);
  });

  it('passes the redacted view and events, a card named like the skill, and seats’ own or shown skills', () => {
    const state = table({
      resolutionQueue: [{ kind: 'DyingEffect', seatId: 'seat-1', acted: ['seat-1:main:wine', 'seat-0:main:shown-skill'], rescueCardIds: { any: ['peach'], self: ['wine'] } }],
    } as unknown as Partial<GameState>);
    const events = [
      { kind: 'ChoiceMadeEvent', seatId: 'seat-1', reason: { kind: 'ability', owner, abilityId: 'wine' } },
      { kind: 'CardPlayedEvent', seatId: 'seat-0', cardInstanceId: 'card-2', definitionId: 'wine', targets: [] },
    ] as unknown as EngineEvent[];
    expect(findSkillLeaks(state, sentView(state, 'seat-0'), redactEventsForSeat(state, events, 'seat-0'), 'seat-0', registry)).toEqual([]);
    expect(findSkillLeaks(state, state, events, 'seat-1', registry)).toEqual([]);
  });

  it('reads a longer card id that holds the skill’s id as the card, but still flags the skill beside it', () => {
    const cards = new Map(['wine', 'wine-feast'].map((id) => [id, { id }]));
    const withFeast = { ...registry, cards } as unknown as ContentRegistry;
    const leaksIn = (id: string) => findSkillLeaks(table(), { pendingChoice: { id } }, [], 'seat-0', withFeast);
    expect(leaksIn('wine-feast-card-3-seat-1-20')).toEqual([]);
    expect(leaksIn('wine-feast-wine-20')).toHaveLength(1);
    expect(leaksIn('wine-card-3')).toHaveLength(1);
  });

  it('reads a longer skill or conversion id that holds the hidden one as itself, unless it is hidden too', () => {
    const generals = new Map([
      ['g-a', { id: 'g-a', skills: [{ id: 'strong-wine' }, { id: 'no-drink', conversions: [{ id: 'wine-as-sha' }] }] }],
      ['g-c', { id: 'g-c', skills: [{ id: 'wine', conversions: [{ id: 'wine-as-shan' }] }] }],
      ['g-d', { id: 'g-d', skills: [{ id: 'wine-poems' }] }],
    ]);
    const withLonger = { ...registry, generals } as unknown as ContentRegistry;
    const leaksIn = (view: object) => findSkillLeaks(table(), view, [], 'seat-0', withLonger);
    expect(leaksIn({ abilityId: 'strong-wine', conversionId: 'wine-as-sha', id: 'ask-strong-wine-seat-0-3' })).toEqual([]);
    expect(leaksIn({ id: 'ask-strong-wine/wine-3' })).toHaveLength(1);
    expect(leaksIn({ abilityId: 'wine-poems' })).toHaveLength(1);
    expect(leaksIn({ conversionId: 'wine-as-shan' })).toHaveLength(1);
  });

  it('reads the `alliance` field of a card as its mark, not as the skill Alliance, which it still flags elsewhere', () => {
    const generals = new Map([['g-c', { id: 'g-c', skills: [{ id: 'alliance' }] }]]);
    const withAlliance = { ...registry, generals } as unknown as ContentRegistry;
    const leaksIn = (view: object) => findSkillLeaks(table(), view, [], 'seat-0', withAlliance);
    expect(leaksIn({ zones: [{ cards: [{ ...card('card-3', 'shan'), alliance: true }] }] })).toEqual([]);
    expect(leaksIn({ uses: { alliance: 1 } })).toHaveLength(1);
    expect(leaksIn({ choice: { id: 'ask-alliance-1' } })).toHaveLength(1);
  });
});

describe('findOverMaskedSkills', () => {
  // seat-0's Main (g-a) is face up, its Deputy and seat-1's Generals are not.
  const ownerOf = (seatId: string, slot: 'main' | 'deputy', skillId: string) => ({ kind: 'general' as const, seatId, slot, skillId });
  const ask = (owner: ReturnType<typeof ownerOf>) => ({ id: `ask-${owner.skillId}-${owner.seatId}-3`, seatId: owner.seatId, reason: { kind: 'ability', owner, abilityId: owner.skillId }, options: [] });
  const used = (owner: ReturnType<typeof ownerOf>) => ({ kind: 'AbilityUsedEvent', owner, abilityId: owner.skillId, outcome: 'used' });

  it('reports a face-up General’s skill that reads hidden: in an ask, its id, an event, an `acted` key and a gained skill', () => {
    const shown = ownerOf('seat-0', 'main', 'hidden');
    const view = { pendingChoice: ask(shown), resolutionQueue: [{ kind: 'DyingEffect', acted: ['seat-0:main:hidden', 'seat-1:main:hidden'] }] };
    const events = [used(shown), { kind: 'SkillGainedEvent', seatId: 'seat-0', slot: 'main', skillId: 'hidden' }] as unknown as EngineEvent[];
    const found = findOverMaskedSkills(table(), view, events, 'seat-1').map((l) => l.split(' hides')[0].replace('seat-1: ', ''));
    expect(found.sort()).toEqual([
      'log AbilityUsedEvent events[0].abilityId', 'log AbilityUsedEvent events[0].owner.skillId', 'log SkillGainedEvent events[1].skillId',
      'view.pendingChoice.id', 'view.pendingChoice.reason.abilityId', 'view.pendingChoice.reason.owner.skillId', 'view.resolutionQueue[0].acted[0]',
    ]);
  });

  it('reports nothing for a face-down General, nor while seats pick one General each', () => {
    const down = ownerOf('seat-0', 'deputy', 'hidden');
    expect(findOverMaskedSkills(table(), { pendingChoice: ask(down) }, [used(down)] as unknown as EngineEvent[], 'seat-1')).toEqual([]);
    const picking = table({ generalSelection: { candidates: {}, generalsPerSeat: 1 } });
    expect(findOverMaskedSkills(picking, { pendingChoice: ask(ownerOf('seat-0', 'main', 'hidden')) }, [], 'seat-1')).toEqual([]);
  });

  it('finds nothing in a redacted view where a face-down General has the same skill', () => {
    const state = table({ pendingChoice: ask(ownerOf('seat-0', 'main', 'raid')), log: [used(ownerOf('seat-0', 'main', 'raid')), { ...ask(ownerOf('seat-1', 'main', 'raid')), kind: 'ChoiceMadeEvent' }] } as unknown as Partial<GameState>);
    const sent = redactEventsForSeat(state, state.log, 'seat-0');
    expect(JSON.stringify(sent[1])).not.toContain('raid');
    expect(findOverMaskedSkills(state, sentView(state, 'seat-0'), sent, 'seat-0')).toEqual([]);
  });
});

describe('findViewLeaks and alliance marks', () => {
  it('finds a mark left on a hidden card, and none in a redacted view', () => {
    const base = table();
    const state: GameState = { ...base, zones: base.zones.map((z) => ({ ...z, cards: z.cards.map((c) => ({ ...c, alliance: true as const })) })) };
    const view = sentView(state, 'seat-0');
    expect(findViewLeaks(state, view, 'seat-0')).toEqual([]);
    const hidden = state.zones.find((z) => z.kind === 'hand' && z.ownerSeatId === 'seat-1')!.cards[0];
    const leaky = { ...view, extra: { instanceId: hidden.instanceId, definitionId: 'hidden', suit: 'spade', rank: 0, alliance: true } };
    expect(findViewLeaks(state, leaky, 'seat-0')).toEqual([`seat-0: view.extra tells that hidden card ${hidden.instanceId} has an alliance mark`]);
  });
});

describe('findRoleLeaks', () => {
  // Three seats: seat-0 the Lord (public), seat-1 a Rebel, seat-2 a dead Loyalist (revealed).
  const withRoles = (): GameState => {
    const base = table();
    const third = { id: 'seat-2', role: 'loyalist', roleRevealed: true, eliminated: true, generals: { main: { generalDefinitionId: 'g-e', revealed: true } } };
    return {
      ...base,
      seats: [
        { ...base.seats[0], role: 'lord', roleRevealed: true },
        { ...base.seats[1], role: 'rebel' },
        third,
      ],
    } as unknown as GameState;
  };

  it('findRoleLeaks finds a role left in a view and finds none in a redacted one', () => {
    const state = withRoles();
    expect(findRoleLeaks(state, sentView(state, 'seat-0'), 'seat-0')).toEqual([]);
    expect(findRoleLeaks(state, sentView(state, 'seat-1'), 'seat-1')).toEqual([]);
    const leaky = { ...sentView(state, 'seat-0'), seats: state.seats };
    expect(findRoleLeaks(state, leaky, 'seat-0')).toEqual(['seat-0: view.seats[1].role shows seat-1 as rebel']);
    const tucked = { ...sentView(state, 'seat-0'), extra: { roles: { 'seat-1': 'rebel' } } };
    expect(findRoleLeaks(state, tucked, 'seat-0')).toEqual(['seat-0: view.extra.roles.seat-1 shows seat-1 as rebel']);
  });

  it('finds a role in a record that names the seat in a field other than id, and in a seat-and-role pair', () => {
    const state = withRoles();
    const base = sentView(state, 'seat-0');
    expect(findRoleLeaks(state, { ...base, extra: { entries: [{ seatId: 'seat-1', role: 'rebel' }] } }, 'seat-0')).toEqual([
      'seat-0: view.extra.entries[0].seatId shows seat-1 as rebel',
    ]);
    expect(findRoleLeaks(state, { ...base, extra: { owner: { ownerSeatId: 'seat-1', role: 'rebel' } } }, 'seat-0')).toEqual([
      'seat-0: view.extra.owner.ownerSeatId shows seat-1 as rebel',
    ]);
    expect(findRoleLeaks(state, { ...base, extra: { pairs: [['seat-1', 'rebel']] } }, 'seat-0')).toEqual(['seat-0: view.extra.pairs[0] shows seat-1 as rebel']);
  });

  it('does not flag those shapes for public roles, the viewer\'s own, or a role that is not the seat\'s', () => {
    const state = withRoles();
    const base = sentView(state, 'seat-1');
    const shapes = {
      extra: {
        lord: { seatId: 'seat-0', role: 'lord' },
        dead: { seatId: 'seat-2', role: 'loyalist' },
        own: { seatId: 'seat-1', role: 'rebel' },
        pairs: [['seat-0', 'lord'], ['seat-2', 'loyalist']],
      },
    };
    expect(findRoleLeaks(state, { ...base, ...shapes }, 'seat-1')).toEqual([]);
    // A record about a hidden seat whose role field is not that seat's role tells nothing.
    const other = withRoles();
    expect(findRoleLeaks(other, { ...sentView(other, 'seat-0'), extra: { x: { seatId: 'seat-1', role: 'traitor' } } }, 'seat-0')).toEqual([]);
  });
});

describe('findSoldierLeaks', () => {
  const registry = {
    cards: new Map(),
    generals: new Map([
      ...['g-a', 'g-b', 'g-c', 'g-d'].map((id) => [id, { id, skills: [] }] as const),
      ...['x:soldier-wei-male', 'x:soldier-wei-female'].map((id) => [id, { id, soldier: true, skills: [] }] as const),
    ]),
  } as unknown as ContentRegistry;
  const removal = (soldierId: string) => ({ kind: 'RemoveGeneralEffect', seatId: 'seat-1', slot: 'deputy', soldierId });
  const waiting = (soldierId: string, removed?: string) => {
    const base = table({ resolutionQueue: [removal(soldierId)] } as unknown as Partial<GameState>);
    const main = { generalDefinitionId: removed, revealed: true, removed: 'g-c' };
    return { ...base, seats: base.seats.map((s) => (removed && s.id === 'seat-1' ? { ...s, generals: { ...s.generals!, main } } : s)) } as GameState;
  };

  it('reports the Soldier of a General who is still face down, anywhere in the view', () => {
    const state = waiting('x:soldier-wei-female');
    const expected = [expect.stringContaining('view.resolutionQueue[0].soldierId names Soldier x:soldier-wei-female')];
    expect(findSoldierLeaks(state, sentView(state, 'seat-0'), 'seat-0', registry)).toEqual(expected);
    expect(findStepLeaks(state, state, registry)).toEqual(expect.arrayContaining(expected));
    // Inside a longer string, and as a key.
    expect(findSoldierLeaks(state, { id: 'pick-x:soldier-wei-male-1', data: { 'x:soldier-wei-male': 1 } }, 'seat-0', registry)).toHaveLength(2);
  });

  it('does not report the id of a Soldier the viewer sees, but does another one', () => {
    const seen = waiting('x:soldier-wei-female', 'x:soldier-wei-female');
    expect(findSoldierLeaks(seen, sentView(seen, 'seat-0'), 'seat-0', registry)).toEqual([]);
    const other = waiting('x:soldier-wei-female', 'x:soldier-wei-male');
    expect(findSoldierLeaks(other, sentView(other, 'seat-0'), 'seat-0', registry)).toEqual([expect.stringContaining('soldier-wei-female')]);
  });
});
