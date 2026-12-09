import { advanceToDecision, resolve } from './resolve';
import { Effect, applyEffect } from './effects';
import { createRng } from '../rng/rng';
import { CardInstance, GameState, GeneralOwner, Judgment, Phase, QueueItem } from '../domain/types';
import { CardDefinition, ContentRegistry, GameModeDefinition, SkillDefinition } from '../registry/types';
import { skipFlagOf } from '../rules/phaseSequence';
import { decisionPending, getActiveSeatId } from '../rules/activeSeat';
import { getLegalActions } from '../rules/legality';
import { defaultActionsFor } from '../rules/defaultActions';
import { usedCardOf } from '../domain/usedCard';
import { EngineEvent } from './events';
import { awaitsAcknowledgement } from '../rules/judgmentWait';

const mode: GameModeDefinition = {
  id: 'stub',
  setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'],
  checkWinCondition: () => null,
  triggers: [],
};

// A fixture delayed Tool: goes on another seat; anything but a heart skips that seat's Play phase.
const omen: CardDefinition = {
  id: 'omen', name: 'Omen', category: 'tool', delayed: true,
  legalPlayTargets: (state, ctx) => state.seats.filter((s) => s.id !== ctx.seatId).map((s) => [{ kind: 'seat', seatId: s.id }]),
  play: (_state, ctx) => [{ kind: 'MoveCardEffect', cardInstanceId: ctx.cardInstanceId, toZoneId: `${ctx.targets[0].seatId}:judgment` }],
  onJudged: (_state, ctx) => (ctx.judged.suit === 'heart' ? [] : [{ kind: 'SetTurnFlagEffect', flag: skipFlagOf('Play') }]),
};
// A fixture delayed Tool with its own cleanup: it goes back to its owner's hand.
const beacon: CardDefinition = {
  id: 'beacon', name: 'Beacon', category: 'tool', delayed: true,
  play: () => [],
  onCleanup: (_state, ctx) => [{ kind: 'MoveCardEffect', cardInstanceId: ctx.tool.physical[0].instanceId, toZoneId: `${ctx.ownerSeatId}:hand` }],
};
const registry: ContentRegistry = { cards: new Map([[omen.id, omen], [beacon.id, beacon]]), generals: new Map() };
const ctx = { registry, mode };

const card = (instanceId: string, definitionId = 'x', suit: CardInstance['suit'] = 'spade', rank = 5): CardInstance => ({ instanceId, definitionId, suit, rank });

interface TableOptions {
  phase?: Phase;
  flags?: Record<string, boolean>;
  queue?: QueueItem[];
  // Cards by zone id, e.g. { drawPile: [...], 'seat-a:judgment': [...] }.
  cards?: Record<string, CardInstance[]>;
  // Generals face up: a hidden General's optional before-trigger must ask.
  revealed?: boolean;
}

// Seats a (turn owner) and b at 4 HP, each with a hand, equipment and judgment zone.
function table(o: TableOptions = {}): GameState {
  const seat = (id: string, index: number) => ({
    id, index, kingdom: 'Wei' as const,
    generals: { main: { generalDefinitionId: 'g1', revealed: !!o.revealed }, deputy: { generalDefinitionId: 'g2', revealed: !!o.revealed } },
    combinedHp: 4, maxCombinedHp: 4,
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, eliminated: false,
  });
  const cardsOf = (id: string) => o.cards?.[id] ?? [];
  return {
    seats: [seat('seat-a', 0), seat('seat-b', 1)],
    players: [],
    turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [], ...(o.flags ? { flags: o.flags } : {}) },
    phase: o.phase ?? 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: cardsOf('drawPile') },
      { id: 'discardPile', kind: 'discardPile', cards: cardsOf('discardPile') },
      { id: 'processing', kind: 'processing', cards: cardsOf('processing') },
      ...['seat-a', 'seat-b'].flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: cardsOf(`${id}:hand`) },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: cardsOf(`${id}:judgment`) },
      ]),
    ],
    pendingResponse: null,
    ...(o.queue ? { resolutionQueue: o.queue } : {}),
    log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}

// Drains the queue and moves on to the next decision.
const settle = (s: GameState) => advanceToDecision(s, ctx).state;
const idsIn = (s: GameState, zoneId: string) => s.zones.find((z) => z.id === zoneId)!.cards.map((c) => c.instanceId);
const phasesOf = (log: EngineEvent[]) =>
  log.flatMap((e) => (e.kind === 'PhaseChangedEvent' ? [`${e.seatId}:${e.phase}`] : e.kind === 'TurnAdvancedEvent' ? [`turn ${e.turnNumber}`] : []));

describe('turn flags', () => {
  it('SetTurnFlagEffect with value false clears a flag, and leaves no empty flags behind', () => {
    const set = applyEffect(table({ flags: { wine: true, skipPlay: true } }), { kind: 'SetTurnFlagEffect', flag: 'wine', value: false }).state;
    expect(set.turn.flags).toEqual({ skipPlay: true });
    const cleared = applyEffect(table({ flags: { wine: true } }), { kind: 'SetTurnFlagEffect', flag: 'wine', value: false }).state;
    expect(cleared.turn).not.toHaveProperty('flags');
    expect(applyEffect(table(), { kind: 'SetTurnFlagEffect', flag: 'wine', value: false }).state.turn).not.toHaveProperty('flags');
  });

  it('SetTurnFlagEffect sets a flag for the rest of the turn', () => {
    expect(applyEffect(table(), { kind: 'SetTurnFlagEffect', flag: 'skipPlay' }).state.turn.flags).toEqual({ skipPlay: true });
  });

  it('a phase flagged to skip is logged as skipped and never entered', () => {
    const next = settle(table({ phase: 'Judgment', flags: { skipDraw: true, skipPlay: true } }));
    expect(next.log.filter((e) => e.kind === 'PhaseSkippedEvent')).toEqual([
      { kind: 'PhaseSkippedEvent', seatId: 'seat-a', phase: 'Draw' },
      { kind: 'PhaseSkippedEvent', seatId: 'seat-a', phase: 'Play' },
    ]);
    expect(phasesOf(next.log)).toEqual(['seat-a:Discard', 'seat-a:End', 'turn 2', 'seat-b:Start', 'seat-b:Judgment', 'seat-b:Draw', 'seat-b:Play']);
    expect(next.turn.flags).toBeUndefined();
  });
});

describe('delayed cards', () => {
  it('a delayed card leaves the hand for where play() puts it, not the discard pile', () => {
    const next = resolve(
      table({ cards: { 'seat-a:hand': [card('o1', 'omen')] } }),
      { kind: 'PlayCardAction', seatId: 'seat-a', cardInstanceId: 'o1', targets: [{ kind: 'seat', seatId: 'seat-b' }] },
      ctx
    ).state;
    expect(idsIn(next, 'seat-b:judgment')).toEqual(['o1']);
    expect(idsIn(next, 'discardPile')).toEqual([]);
    expect(next.log.map((e) => e.kind)).toEqual(['CardPlayedEvent', 'CardMovedEvent']);
  });
});

type Shown = Extract<Effect, { kind: 'JudgmentShownEffect' }>;
type Done = Extract<Effect, { kind: 'JudgmentDoneEffect' }>;

// A registry whose seat-a Main General ('g1') has the given skills.
function ctxWith(skills: SkillDefinition[], cards: CardDefinition[] = []) {
  return {
    registry: { cards: new Map([...registry.cards, ...cards.map((c): [string, CardDefinition] => [c.id, c])]), generals: new Map([['g1', { id: 'g1', kingdom: 'Wei' as const, maxHp: 4, skills }]]) },
    mode,
  };
}
const settleWith = (s: GameState, c: ReturnType<typeof ctxWith>) => advanceToDecision(s, c).state;
const owner = (skillId: string): GeneralOwner => ({ kind: 'general', seatId: 'seat-a', slot: 'main', skillId });

describe('judgment steps', () => {
  const tool = usedCardOf(card('o1', 'omen'));
  const reader = { kind: 'card' as const, card: tool };
  const judge: Effect = { kind: 'JudgeEffect', seatId: 'seat-a', reader };

  it('turns up the top card, logs it, lets the reader read it, then discards it', () => {
    const judged = card('j1', 'x', 'club', 3);
    const next = settle(table({ queue: [judge], cards: { drawPile: [judged, card('j2')] } }));
    expect(next.log).toEqual([
      { kind: 'JudgmentEvent', seatId: 'seat-a', reader, card: judged },
      { kind: 'CardMovedEvent', cardInstanceId: 'j1', fromZoneId: 'processing', toZoneId: 'discardPile', card: judged },
    ]);
    expect(next.turn.flags).toEqual({ skipPlay: true });
    expect(idsIn(next, 'processing')).toEqual([]);
    expect(idsIn(next, 'drawPile')).toEqual(['j2']);
  });

  it('a card the reader reads as harmless does nothing', () => {
    const next = settle(table({ queue: [judge], cards: { drawPile: [card('j1', 'x', 'heart', 3)] } }));
    expect(next.turn.flags).toBeUndefined();
    expect(idsIn(next, 'discardPile')).toEqual(['j1']);
  });

  it('shuffles the discard pile in when the draw pile is empty', () => {
    const next = settle(table({ queue: [judge], cards: { discardPile: [card('j1')] } }));
    expect(next.log.map((e) => e.kind)).toEqual(['DiscardPileReshuffledEvent', 'JudgmentEvent', 'CardMovedEvent']);
  });

  it('with no card left anywhere, judges nothing and goes on with `otherwise` (stage 5 follow-up)', () => {
    const next = settle(table({ queue: [{ ...judge, otherwise: [{ kind: 'SetTurnFlagEffect', flag: 'nothingJudged' }] }] }));
    expect(next.log).toEqual([]);
    expect(next.turn.flags).toEqual({ nothingJudged: true });
  });

  it('a skill can read a judgment: its onJudged gets its owner, the card and the data', () => {
    const seen: unknown[] = [];
    const seer: SkillDefinition = { id: 'seer', onJudged: (_s, ctx) => { seen.push([ctx.owner, ctx.seatId, ctx.judged.instanceId, ctx.data]); return [{ kind: 'SetTurnFlagEffect', flag: 'read' }]; } };
    const skillReader = { kind: 'skill' as const, owner: owner('seer') };
    const next = settleWith(table({ queue: [{ kind: 'JudgeEffect', seatId: 'seat-a', reader: skillReader, data: { x: 1 } }], cards: { drawPile: [card('j1')] } }), ctxWith([seer]));
    expect(seen).toEqual([[owner('seer'), 'seat-a', 'j1', { x: 1 }]]);
    expect(next.turn.flags).toEqual({ read: true });
    expect(next.log[0]).toMatchObject({ kind: 'JudgmentEvent', reader: skillReader });
    expect(idsIn(next, 'discardPile')).toEqual(['j1']);
  });

  it('a reader may place the Done step itself, ahead of what it does', () => {
    const early: CardDefinition = { id: 'early', name: 'Early', category: 'basic', play: () => [], onJudged: (_s, { done }) => [done, { kind: 'DrawCardsEffect', seatId: 'seat-a', count: 1 }] };
    const next = settleWith(
      table({ queue: [{ kind: 'JudgeEffect', seatId: 'seat-a', reader: { kind: 'card', card: usedCardOf(card('e1', 'early')) } }], cards: { drawPile: [card('j1'), card('j2')] } }),
      ctxWith([], [early])
    );
    expect(next.log.map((e) => e.kind)).toEqual(['JudgmentEvent', 'CardMovedEvent', 'CardsDrawnEvent']);
  });

  it('a changer at the Shown step replaces the card and is asked again; replaced twice (Review Focus 3)', () => {
    // While seat-a holds a card, it swaps the first one in.
    const changer: SkillDefinition = {
      id: 'changer',
      triggers: [{
        point: 'before:JudgmentShownEffect',
        condition: (state) => idsIn(state, 'seat-a:hand').length > 0,
        effect: (state, subject, o) => [{ kind: 'ReplaceJudgmentEffect', judgment: (subject as Shown).judgment, withCardInstanceId: idsIn(state, 'seat-a:hand')[0], owner: o!, abilityId: 'changer' }],
      }],
    };
    const next = settleWith(
      table({ queue: [judge], revealed: true, cards: { drawPile: [card('j1', 'x', 'club', 3)], 'seat-a:hand': [card('r1', 'x', 'spade', 4), card('r2', 'x', 'heart', 5)] } }),
      ctxWith([changer])
    );
    expect(next.log.filter((e) => e.kind === 'JudgmentChangedEvent')).toEqual([
      { kind: 'JudgmentChangedEvent', owner: owner('changer'), abilityId: 'changer', judgedSeatId: 'seat-a', card: card('r1', 'x', 'spade', 4), replaced: card('j1', 'x', 'club', 3) },
      { kind: 'JudgmentChangedEvent', owner: owner('changer'), abilityId: 'changer', judgedSeatId: 'seat-a', card: card('r2', 'x', 'heart', 5), replaced: card('r1', 'x', 'spade', 4) },
    ]);
    // Omen reads the last card, a heart: harmless.
    expect(next.turn.flags).toBeUndefined();
    expect(idsIn(next, 'discardPile')).toEqual(['j1', 'r1', 'r2']);
    expect(idsIn(next, 'processing')).toEqual([]);
  });

  it('a replace-judgment selection swaps in the picked card, and the Shown step says who changed it', () => {
    const picker: SkillDefinition = {
      id: 'picker',
      triggers: [{
        point: 'before:JudgmentShownEffect',
        condition: (_s, subject) => !(subject as Shown).changedBy,
        effect: (state, subject, o) => [{
          kind: 'OpenSelectionEffect',
          selection: {
            id: 'pick-1', seatId: 'seat-a', reason: { kind: 'ability', owner: o!, abilityId: 'picker' }, of: 'cards', eligibleIds: idsIn(state, 'seat-a:hand'), min: 1, max: 1,
            then: { kind: 'replace-judgment', judgment: (subject as Shown).judgment, owner: o!, abilityId: 'picker' },
          },
        }],
      }],
    };
    const c = ctxWith([picker]);
    const opened = settleWith(table({ queue: [judge], revealed: true, cards: { drawPile: [card('j1', 'x', 'club', 3)], 'seat-a:hand': [card('r1', 'x', 'heart', 4)] } }), c);
    expect(opened.pendingSelection).toMatchObject({ id: 'pick-1' });
    const next = resolve(opened, { kind: 'SelectAction', seatId: 'seat-a', selectionId: 'pick-1', ids: ['r1'] }, c).state;
    expect(next.turn.flags).toBeUndefined(); // a heart now
    expect(idsIn(next, 'discardPile')).toEqual(['j1', 'r1']);
  });

  it('a taker at the Done step takes the card instead of the discard pile', () => {
    const taker: SkillDefinition = {
      id: 'taker',
      triggers: [{
        point: 'before:JudgmentDoneEffect',
        condition: (_s, subject) => !(subject as Done).acted?.includes('taker'),
        effect: (_s, subject) => {
          const done = subject as Done;
          return [{ kind: 'MoveCardEffect', cardInstanceId: done.judgment.card.instanceId, toZoneId: 'seat-a:hand' }, { ...done, acted: ['taker'] }];
        },
      }],
    };
    const next = settleWith(table({ queue: [judge], revealed: true, cards: { drawPile: [card('j1', 'x', 'club', 3)] } }), ctxWith([taker]));
    expect(next.turn.flags).toEqual({ skipPlay: true }); // read first, then taken
    expect(idsIn(next, 'seat-a:hand')).toEqual(['j1']);
    expect(idsIn(next, 'discardPile')).toEqual([]);
  });

  it('survives a JSON round trip while queued, and mid-way', () => {
    const queued = table({ queue: [judge], cards: { drawPile: [card('j1')] } });
    expect(settle(JSON.parse(JSON.stringify(queued)))).toEqual(settle(queued));
    const judgment: Judgment = { seatId: 'seat-a', reader, card: card('j1') };
    const midway = table({ queue: [{ kind: 'JudgmentResolveEffect', judgment }], cards: { processing: [card('j1')] } });
    expect(settle(JSON.parse(JSON.stringify(midway)))).toEqual(settle(midway));
  });
});

describe('DelayedCleanupEffect', () => {
  it('discards a delayed Tool still in its owner’s judgment area', () => {
    const o1 = card('o1', 'omen');
    const next = settle(table({ queue: [{ kind: 'DelayedCleanupEffect', tool: usedCardOf(o1), ownerSeatId: 'seat-a' }], cards: { 'seat-a:judgment': [o1] } }));
    expect(idsIn(next, 'seat-a:judgment')).toEqual([]);
    expect(idsIn(next, 'discardPile')).toEqual(['o1']);
  });

  it('leaves alone a delayed Tool that has already left the judgment area', () => {
    const o1 = card('o1', 'omen');
    const next = settle(table({ queue: [{ kind: 'DelayedCleanupEffect', tool: usedCardOf(o1), ownerSeatId: 'seat-a' }], cards: { 'seat-b:hand': [o1] } }));
    expect(idsIn(next, 'seat-b:hand')).toEqual(['o1']);
    expect(next.log).toEqual([]);
  });

  it('runs the card’s own onCleanup instead when it has one', () => {
    const b1 = card('b1', 'beacon');
    const next = settle(table({ queue: [{ kind: 'DelayedCleanupEffect', tool: usedCardOf(b1), ownerSeatId: 'seat-a' }], cards: { 'seat-a:judgment': [b1] } }));
    expect(idsIn(next, 'seat-a:hand')).toEqual(['b1']);
  });
});

describe('judgment notice', () => {
  const reader = { kind: 'card' as const, card: usedCardOf(card('o1', 'omen')) };
  const judge: Effect = { kind: 'JudgeEffect', seatId: 'seat-a', reader };
  const withRule = (s: GameState): GameState => ({ ...s, rules: { judgmentNotice: true } });
  // A seat-a skill that swaps in the first card of its hand, each time it is asked.
  const changer: SkillDefinition = {
    id: 'changer',
    triggers: [{
      point: 'before:JudgmentShownEffect',
      condition: (state) => idsIn(state, 'seat-a:hand').length > 0,
      effect: (state, subject, o) => [{ kind: 'ReplaceJudgmentEffect', judgment: (subject as Shown).judgment, withCardInstanceId: idsIn(state, 'seat-a:hand')[0], owner: o!, abilityId: 'changer' }],
    }],
  };

  it('rule on: the card turned up is a settled view and nothing is resolved', () => {
    const heart = card('j1', 'x', 'heart', 3);
    const next = settle(withRule(table({ queue: [judge], cards: { drawPile: [heart] } })));
    expect(next.judgmentView).toEqual({ seatId: 'seat-a', reader, card: heart, changes: [], settled: true, rounds: 0 });
    expect(decisionPending(next)).toBe(true);
    expect(next.turn.flags).toBeUndefined();
    expect(idsIn(next, 'processing')).toEqual(['j1']);
  });

  it('rule on: a club that would skip Play is not resolved until acknowledged', () => {
    const next = settle(withRule(table({ queue: [judge], cards: { drawPile: [card('j1', 'x', 'club', 3)] } })));
    expect(next.turn.flags).toBeUndefined();
    expect(next.judgmentView?.settled).toBe(true);
  });

  it('rule on: two replacements are listed in order and the card is the latest', () => {
    const c = ctxWith([changer]);
    const next = settleWith(
      withRule(table({ queue: [judge], revealed: true, cards: { drawPile: [card('j1', 'x', 'club', 3)], 'seat-a:hand': [card('r1', 'x', 'spade', 4), card('r2', 'x', 'heart', 5)] } })),
      c
    );
    const view = next.judgmentView!;
    expect(view.settled).toBe(true);
    expect(view.changes.map((ch) => ch.abilityId)).toEqual(['changer', 'changer']);
    expect(view.changes.map((ch) => [ch.card.instanceId, ch.replaced.instanceId])).toEqual([['r1', 'j1'], ['r2', 'r1']]);
    expect(view.card.instanceId).toBe('r2');
  });

  describe('rounds of changer asks', () => {
    // A seat-a skill that asks once whether to change the judgment; `flag` marks it as a changer's ask.
    const asker = (flag: boolean): SkillDefinition => ({
      id: 'asker',
      triggers: [{
        point: 'before:JudgmentShownEffect',
        condition: (_state, subject) => !((subject as Shown).acted ?? []).includes('seat-a'),
        effect: (_state, subject, o) => {
          const passed = { ...(subject as Shown), acted: ['seat-a'] };
          return [{ kind: 'AskUseEffect', owner: o!, abilityId: 'asker', effects: [], otherwise: [passed], ...(flag ? { judgmentChange: true as const } : {}) }];
        },
      }],
    });
    const asked = (flag: boolean) =>
      settleWith(withRule(table({ queue: [judge], revealed: true, cards: { drawPile: [card('j1', 'x', 'club', 3)] } })), ctxWith([asker(flag)]));

    it('counts a round and flags the choice when a changer is asked', () => {
      const next = asked(true);
      expect(next.judgmentView).toMatchObject({ settled: false, rounds: 1 });
      expect(next.pendingChoice).toMatchObject({ seatId: 'seat-a', judgmentChange: true });
    });

    it('does not count an ask that is not a changer’s, and does not flag it', () => {
      const next = asked(false);
      expect(next.judgmentView).toMatchObject({ settled: false, rounds: 0 });
      expect(next.pendingChoice).not.toHaveProperty('judgmentChange');
    });

    it('keeps the count once the ask is declined and the judgment settles', () => {
      const pending = asked(true);
      const declined = resolve(pending, { kind: 'ChooseOptionAction', seatId: 'seat-a', choiceId: pending.pendingChoice!.id, optionId: 'decline' }, ctxWith([asker(true)])).state;
      expect(declined.judgmentView).toMatchObject({ settled: true, rounds: 1 });
    });

    it('declines a flagged ask by default when the clock runs out', () => {
      const pending = asked(true);
      const legal = getLegalActions(pending, 'seat-a');
      expect(defaultActionsFor(pending, legal, registry)).toEqual([expect.objectContaining({ kind: 'ChooseOptionAction', optionId: 'decline' })]);
    });
  });

  it('rule off: no view is ever created and the judgment resolves as before', () => {
    const next = settle(table({ queue: [judge], cards: { drawPile: [card('j1', 'x', 'club', 3)] } }));
    expect(next).not.toHaveProperty('judgmentView');
    expect(next.turn.flags).toEqual({ skipPlay: true });
  });

  it('rule on: with no card left to judge there is no view', () => {
    const next = settle(withRule(table({ queue: [{ ...judge, otherwise: [{ kind: 'SetTurnFlagEffect', flag: 'nothingJudged' }] } as Effect] })));
    expect(next).not.toHaveProperty('judgmentView');
    expect(next.turn.flags).toEqual({ nothingJudged: true });
  });

  describe('acknowledging', () => {
    const settledClub = () => settle(withRule(table({ queue: [judge], cards: { drawPile: [card('j1', 'x', 'club', 3), card('j2', 'x', 'spade', 9)] } })));

    it('resolves the judgment: the reader acts, the view is cleared, the event is logged', () => {
      const next = resolve(settledClub(), { kind: 'AcknowledgeJudgmentAction', seatId: 'seat-a', by: 'seat-b' }, ctx).state;
      expect(next.turn.flags).toEqual({ skipPlay: true });
      expect(next).not.toHaveProperty('judgmentView');
      expect(idsIn(next, 'discardPile')).toEqual(['j1']);
      expect(next.log.find((e) => e.kind === 'JudgmentAcknowledgedEvent')).toEqual({ kind: 'JudgmentAcknowledgedEvent', seatId: 'seat-a', by: 'seat-b', source: 'close' });
      // The acknowledgement comes before what the reader does.
      expect(next.log.map((e) => e.kind)).toEqual(['JudgmentEvent', 'JudgmentAcknowledgedEvent', 'CardMovedEvent']);
    });

    it('a timeout acknowledgement is logged as a timeout without by', () => {
      const next = resolve(settledClub(), { kind: 'AcknowledgeJudgmentAction', seatId: 'seat-a', timeout: true }, ctx).state;
      const event = next.log.find((e) => e.kind === 'JudgmentAcknowledgedEvent');
      expect(event).toEqual({ kind: 'JudgmentAcknowledgedEvent', seatId: 'seat-a', source: 'timeout' });
      expect(event).not.toHaveProperty('by');
    });

    it('throws when nothing is settled, when the view is unsettled, and on a second acknowledgement', () => {
      const ack = { kind: 'AcknowledgeJudgmentAction' as const, seatId: 'seat-a' };
      expect(() => resolve(table(), ack, ctx)).toThrow('No settled judgment to acknowledge');
      const unsettled: GameState = { ...table(), judgmentView: { seatId: 'seat-a', reader, card: card('j1'), changes: [], settled: false, rounds: 0 } };
      expect(() => resolve(unsettled, ack, ctx)).toThrow('No settled judgment to acknowledge');
      const once = resolve(settledClub(), ack, ctx).state;
      expect(() => resolve(once, ack, ctx)).toThrow('No settled judgment to acknowledge');
    });

    it('a second judgment after the first is closed gets a fresh view', () => {
      const closed = resolve(withRule(settledClub()), { kind: 'AcknowledgeJudgmentAction', seatId: 'seat-a' }, ctx).state;
      const second = settle({ ...closed, resolutionQueue: [judge] });
      expect(second.judgmentView).toEqual({ seatId: 'seat-a', reader, card: card('j2', 'x', 'spade', 9), changes: [], settled: true, rounds: 0 });
    });
  });

  it('a settled judgment survives a JSON round trip and still resolves', () => {
    const settled = settle(withRule(table({ queue: [judge], cards: { drawPile: [card('j1', 'x', 'club', 3)] } })));
    const revived = JSON.parse(JSON.stringify(settled)) as GameState;
    const ack = { kind: 'AcknowledgeJudgmentAction' as const, seatId: 'seat-a' };
    expect(resolve(revived, ack, ctx).state).toEqual(resolve(settled, ack, ctx).state);
  });

  it('a whole turn runs through the legal action and the clock default, and never stalls', () => {
    const filler = Array.from({ length: 6 }, (_, k) => card(`f${k}`, 'x', 'heart', 2));
    let state = settle(withRule(table({ phase: 'Judgment', queue: [judge], cards: { drawPile: [card('j1', 'x', 'club', 3), ...filler] } })));
    let acknowledged = 0;
    for (let step = 0; step < 20 && !(state.turn.ownerSeatId === 'seat-b' && state.phase === 'Play'); step++) {
      const seatId = getActiveSeatId(state)!;
      const legal = getLegalActions(state, seatId);
      expect(legal.length).toBeGreaterThan(0);
      for (const action of defaultActionsFor(state, legal, registry)) {
        if (action.kind === 'AcknowledgeJudgmentAction') acknowledged++;
        state = resolve(state, action, ctx).state;
      }
    }
    expect(acknowledged).toBe(1);
    expect(state.turn.ownerSeatId).toBe('seat-b');
    expect(state.log.filter((e) => e.kind === 'PhaseSkippedEvent')).toEqual([{ kind: 'PhaseSkippedEvent', seatId: 'seat-a', phase: 'Play' }]);
    expect(state.log.find((e) => e.kind === 'JudgmentAcknowledgedEvent')).toMatchObject({ source: 'timeout' });
  });

  it('a game that ends mid-judgment leaves no view behind', () => {
    const endsOnJudgment = { ...ctx, mode: { ...mode, checkWinCondition: (state: GameState) => (state.judgmentView ? { winners: [] } : null) } as GameModeDefinition };
    const ended = advanceToDecision(withRule(table({ queue: [judge], cards: { drawPile: [card('j1', 'x', 'club', 3)] } })), endsOnJudgment).state;
    expect(ended.result).not.toBeNull();
    expect(ended).not.toHaveProperty('judgmentView');
    expect(idsIn(ended, 'processing')).toEqual([]);
  });
});

describe('a judgment chain', () => {
  const s1 = card('s1', 'x', 'spade', 3);
  const s2 = card('s2', 'x', 'spade', 4);
  const r1 = card('r1', 'x', 'heart', 5);
  let reads = 0;
  const chainAsk = (o: GeneralOwner): Effect => ({
    kind: 'AskUseEffect', owner: o, abilityId: 'chain',
    effects: [{ kind: 'JudgeEffect', seatId: 'seat-a', reader: { kind: 'skill', owner: o } }],
    otherwise: [{ kind: 'JudgmentChainEndedEffect' }],
  });
  // A seat-a skill that judges again after a spade: the spade is set aside in its hand, and it may judge once more.
  const chainer: SkillDefinition = {
    id: 'chain',
    chainsJudgment: (_state, { judged }) => judged.suit === 'spade',
    onJudged: (_state, { owner, judged, done }) => {
      reads += 1;
      return judged.suit === 'spade' ? [{ kind: 'MoveCardEffect', cardInstanceId: judged.instanceId, toZoneId: 'seat-a:hand', onlyFrom: 'processing' }, done, chainAsk(owner)] : [done];
    },
  };
  const c = ctxWith([chainer]);
  const first: Effect = { kind: 'JudgeEffect', seatId: 'seat-a', reader: { kind: 'skill', owner: owner('chain') } };
  const start = (pile: CardInstance[]) =>
    settleWith({ ...table({ queue: [first], revealed: true, cards: { drawPile: pile } }), rules: { judgmentNotice: true } }, c);
  const answer = (s: GameState, optionId: string) => resolve(s, { kind: 'ChooseOptionAction', seatId: 'seat-a', choiceId: s.pendingChoice!.id, optionId }, c).state;
  beforeEach(() => { reads = 0; });

  it('a chaining final card does not wait for an acknowledgement: the ask follows', () => {
    const next = start([s1, r1]);
    expect(next.judgmentView).toMatchObject({ settled: true, continuing: true, aside: [s1] });
    expect(awaitsAcknowledgement(next.judgmentView)).toBe(false);
    expect(next.pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { abilityId: 'chain' } });
    expect(idsIn(next, 'seat-a:hand')).toEqual(['s1']);
  });

  it('the view survives into the next judgment and keeps the cards set aside', () => {
    const next = answer(start([s1, s2, r1]), 'use');
    expect(next.judgmentView).toMatchObject({ settled: true, continuing: true, card: s2, aside: [s1, s2] });
  });

  it('a final card that does not continue awaits an acknowledgement, with the set-aside cards kept', () => {
    const next = answer(start([s1, r1]), 'use');
    expect(next.judgmentView).toMatchObject({ settled: true, card: r1, aside: [s1] });
    expect(next.judgmentView).not.toHaveProperty('continuing');
    expect(awaitsAcknowledgement(next.judgmentView)).toBe(true);
    expect(getLegalActions(next, 'seat-a', c.registry)).toEqual([{ kind: 'AcknowledgeJudgmentAction', seatId: 'seat-a' }]);
    const closed = resolve(next, { kind: 'AcknowledgeJudgmentAction', seatId: 'seat-a' }, c).state;
    expect(closed).not.toHaveProperty('judgmentView');
    expect(idsIn(closed, 'discardPile')).toEqual(['r1']);
  });

  it('JudgmentChainEndedEffect makes the view await an acknowledgement, and closing it does not read the judgment again', () => {
    const next = answer(start([s1, r1]), 'decline');
    expect(next.judgmentView).toMatchObject({ settled: true, ended: true });
    expect(next.judgmentView).not.toHaveProperty('continuing');
    expect(awaitsAcknowledgement(next.judgmentView)).toBe(true);
    const closed = resolve(next, { kind: 'AcknowledgeJudgmentAction', seatId: 'seat-a', timeout: true }, c).state;
    expect(closed).not.toHaveProperty('judgmentView');
    expect(reads).toBe(1);
    expect(idsIn(closed, 'seat-a:hand')).toEqual(['s1']);
  });

  it('a reader without chainsJudgment has no aside', () => {
    const plain = settle({ ...table({ queue: [{ kind: 'JudgeEffect', seatId: 'seat-a', reader: { kind: 'card', card: usedCardOf(card('o1', 'omen')) } }], cards: { drawPile: [s1] } }), rules: { judgmentNotice: true } });
    expect(plain.judgmentView).not.toHaveProperty('aside');
  });

  it('JudgmentChainEndedEffect with no view changes nothing', () => {
    const next = settleWith(table({ queue: [{ kind: 'JudgmentChainEndedEffect' }] }), c);
    expect(next).not.toHaveProperty('judgmentView');
    expect(next.resolutionQueue ?? []).toEqual([]);
  });
});
