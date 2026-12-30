import { resolve } from './resolve';
import { getActiveSeatId } from '../rules/activeSeat';
import { describeDecision } from '../rules/decisionClock';
import { getLegalActions } from '../rules/legality';
import { endFlagOf, phaseWaitsForPlayer } from '../rules/phaseSequence';
import { redactStateForSeat } from '../domain/redact';
import { createRng } from '../rng/rng';
import { CardInstance, GameState, GeneralOwner, Seat } from '../domain/types';
import { ContentRegistry, GameModeDefinition, SkillDefinition } from '../registry/types';
import { Effect } from './effects';
import { PhaseEndingEvent } from './events';

// Rule: as a Play Phase ends, skills act (PhaseEndingEvent) while it is still the Play Phase, so cards drawn then count
// toward the hand limit. The event is not logged, and with nothing listening the phase ends as if there were no such moment.

// `harvest`: as its seat's Play Phase ends, `effects` run if its owner agrees.
const harvest = (effects: (seatId: string) => Effect[]): SkillDefinition => ({
  id: 'harvest',
  triggers: [{
    point: 'after:PhaseEndingEvent',
    condition: (_s, subject, owner) => {
      const e = subject as PhaseEndingEvent;
      return e.phase === 'Play' && e.seatId === (owner as GeneralOwner).seatId;
    },
    effect: (_s, _e, owner) => [{ kind: 'AskUseEffect', owner: owner as GeneralOwner, abilityId: 'harvest', effects: effects((owner as GeneralOwner).seatId) }],
  }],
});
const drawTwo = (seatId: string): Effect[] => [{ kind: 'DrawCardsEffect', seatId, count: 2 }];
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const contextWith = (skills: SkillDefinition[]): { registry: ContentRegistry; mode: GameModeDefinition } => ({
  registry: { cards: new Map(), generals: new Map([['plain', { id: 'plain', kingdom: 'Wei', maxHp: 4, skills: [] }], ['farmer', { id: 'farmer', kingdom: 'Wei', maxHp: 4, skills }]]) },
  mode,
});
const listening = contextWith([harvest(drawTwo)]);
const card = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'filler', suit: 'spade', rank: 1 });

// Seat a in its Play Phase with `hand` cards and 3 HP; seats b and c follow.
function table(hand: number, turn: Partial<GameState['turn']> = {}): GameState {
  const seat = (id: string, index: number): Seat => ({
    id, index, kingdom: 'Wei', combinedHp: 3, maxCombinedHp: 3, eliminated: false,
    generals: { main: { generalDefinitionId: id === 'a' ? 'farmer' : 'plain', revealed: true }, deputy: { generalDefinitionId: 'plain', revealed: true } },
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
  });
  return {
    seats: ['a', 'b', 'c'].map(seat),
    players: ['a', 'b', 'c'].map((id) => ({ id: `p-${id}`, seatId: id, kind: 'human', name: `Seat ${id}` })),
    turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [], ...turn },
    phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: Array.from({ length: 20 }, (_, i) => card(`d${i}`)) },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      ...['a', 'b', 'c'].flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: id === 'a' ? Array.from({ length: hand }, (_, i) => card(`h${i}`)) : [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: [] },
      ]),
    ],
    pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const end = { kind: 'EndPhaseAction', seatId: 'a' } as const;
const answer = (s: GameState, optionId: string, ctx = listening) => resolve(s, { kind: 'ChooseOptionAction', seatId: 'a', choiceId: s.pendingChoice!.id, optionId }, ctx).state;

describe('the moment a Play Phase ends', () => {
  it('asks while it is still the Play Phase, before anything of the next phase is logged', () => {
    const { state, events } = resolve(table(3), end, listening);
    expect(state.phase).toBe('Play');
    expect(state.pendingChoice).toMatchObject({ seatId: 'a', reason: { abilityId: 'harvest' } });
    expect(events).toEqual([]);
    expect(state.log).toEqual([]);
  });

  it('cards drawn then count toward the hand limit, and nobody is asked twice', () => {
    const s = answer(resolve(table(3), end, listening).state, 'use');
    expect(s.pendingChoice ?? null).toBeNull();
    expect(s.phase).toBe('Discard');
    expect(s.turn.discardsLeft).toBe(2);
    expect(s.log.map((e) => e.kind)).toEqual(['ChoiceMadeEvent', 'CardsDrawnEvent', 'PhaseChangedEvent']);
  });

  it('declined, the phase ends as usual and leaves no marker behind', () => {
    const s = answer(resolve(table(4), end, listening).state, 'decline');
    expect(s).toMatchObject({ phase: 'Discard', turn: { discardsLeft: 1 } });
    expect(s.turn).not.toHaveProperty('playPhaseOver');
  });

  it('while it waits, the phase is over: nobody may play, end it again or run its clock', () => {
    const { state } = resolve(table(3), end, listening);
    expect(phaseWaitsForPlayer(state, listening.registry)).toBe(false);
    const legal = getLegalActions(state, 'a', listening.registry);
    expect(legal.map((a) => a.kind)).toEqual(['ChooseOptionAction', 'ChooseOptionAction']);
    expect(getActiveSeatId(state)).toBe('a');
    expect(describeDecision(state, 'a', legal, 'k')).toMatchObject({ kind: 'ask' });
    expect(() => resolve(state, end, listening)).toThrow(/while a choice is pending/);
    // Even with the question gone, the seat has no move of its own.
    expect(getLegalActions({ ...state, pendingChoice: undefined }, 'a', listening.registry)).toEqual([]);
  });

  it('only the turn owner is told the phase is over; to the others it is a Play Phase with a question open', () => {
    const { state } = resolve(table(3), end, listening);
    expect(redactStateForSeat(state, 'a').turn).toEqual(state.turn);
    expect(getLegalActions(redactStateForSeat(state, 'a'), 'a', listening.registry)).toHaveLength(2);
    for (const other of ['b', 'c']) {
      const view = redactStateForSeat(state, other);
      expect(view.turn).toEqual(table(3).turn);
      expect(view.phase).toBe('Play');
      // Nothing turns on the missing marker: the seat asked is the one to act, and the viewer has no move and no clock.
      expect(getActiveSeatId(view)).toBe('a');
      const legal = getLegalActions(view, other, listening.registry);
      expect(legal).toEqual([]);
      expect(describeDecision(view, other, legal, 'k')).toBeNull();
    }
  });

  it('goes on after a save and a reload in the middle', () => {
    const { state } = resolve(table(3), end, listening);
    const reloaded = JSON.parse(JSON.stringify(state)) as GameState;
    expect(answer(reloaded, 'use')).toEqual(answer(state, 'use'));
  });

  it('comes too when the phase is flagged to end, and as an extra Play Phase or a turn of a Play Phase alone ends', () => {
    const flagged = table(0, { flags: { [endFlagOf('Play')]: true } });
    const asked = resolve({ ...flagged, resolutionQueue: undefined }, { kind: 'DrawCardsAction', seatId: 'a', count: 1 }, listening).state;
    expect(asked).toMatchObject({ phase: 'Play', pendingChoice: { reason: { abilityId: 'harvest' } } });
    expect(answer(asked, 'use').turn.ownerSeatId).toBe('b');

    const extra = answer(resolve(table(0, { flags: { inExtraPlay: true } }), end, listening).state, 'use');
    // Judgment and Draw pass, and the turn's own Play Phase waits, with its own end still to come.
    expect(extra).toMatchObject({ phase: 'Play', turn: { ownerSeatId: 'a' } });
    expect(extra.turn).not.toHaveProperty('playPhaseOver');
    expect(resolve(extra, end, listening).state.pendingChoice).toMatchObject({ reason: { abilityId: 'harvest' } });

    const alone = answer(resolve(table(5, { playOnly: true }), end, listening).state, 'use');
    expect(alone.turn).toMatchObject({ turnNumber: 2, ownerSeatId: 'b' });
  });

  it('does not come when the turn owner dies or the turn is cut short', () => {
    const cut = resolve(table(0, { cutShort: true }), { kind: 'DrawCardsAction', seatId: 'a', count: 1 }, listening).state;
    expect(cut.pendingChoice ?? null).toBeNull();
    expect(cut.turn.ownerSeatId).toBe('b');
    const dead = table(0);
    const s = resolve({ ...dead, seats: dead.seats.map((x) => (x.id === 'a' ? { ...x, eliminated: true } : x)) }, { kind: 'DrawCardsAction', seatId: 'b', count: 1 }, listening).state;
    expect(s.pendingChoice ?? null).toBeNull();
    expect(s.turn.ownerSeatId).toBe('b');
  });

  it('the turn owner dying of it ends the turn, with no marker on the next one', () => {
    const fatal = contextWith([harvest((seatId) => [{ kind: 'EliminateSeatEffect', seatId }])]);
    const s = answer(resolve(table(5), end, fatal).state, 'use', fatal);
    expect(s.turn).toEqual({ turnNumber: 2, ownerSeatId: 'b', extraTurnStack: [] });
    expect(s.phase).toBe('Play');
  });

  it('with nothing listening, ends at once: no marker, no event, no step more', () => {
    const { state, events } = resolve(table(4), end, contextWith([]));
    expect(events).toEqual([{ kind: 'PhaseChangedEvent', seatId: 'a', phase: 'Discard' }]);
    expect(state).toEqual({ ...table(4), phase: 'Discard', turn: { ...table(4).turn, discardsLeft: 1 }, log: events });
  });
});
