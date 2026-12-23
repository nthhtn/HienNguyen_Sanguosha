import { advanceToDecision } from '../pipeline/resolve';
import { createRng } from '../rng/rng';
import { EngineEvent } from '../pipeline/events';
import { CardInstance, GameEvent, GameState, QueueItem, Seat, Turn } from '../domain/types';
import { ContentRegistry, GameModeDefinition, SkillTrigger } from '../registry/types';

// Turn order with retreating seats, and the cut-short turn (Hulao Gate spec, rules 10, 12, 13 and "Rule details").

const card = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'filler', suit: 'club', rank: 5 });
const registry: ContentRegistry = { cards: new Map(), generals: new Map() };

// A stub of the mode's Regroup trigger: the seat whose regroup is due regroups and draws 4.
const regroupTrigger: SkillTrigger = {
  point: 'after:SeatRegroupDueEvent',
  condition: () => true,
  effect: (_s, subject) => [{ kind: 'RegroupSeatEffect', seatId: (subject as { seatId: string }).seatId, draw: 4 }],
};
const modeWith = (triggers: SkillTrigger[]): GameModeDefinition => ({
  id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers,
});
const mode = modeWith([regroupTrigger]);

const SEATS = ['a', 'b', 'c', 'd'];

function table(o: { turn?: Partial<Turn>; phase?: GameState['phase']; c?: Partial<Seat>; queue?: QueueItem[]; drawPile?: CardInstance[]; discardPile?: CardInstance[] } = {}): GameState {
  const seat = (id: string, index: number): Seat => ({
    id, index, kingdom: 'Wei', combinedHp: 3, maxCombinedHp: 4, eliminated: false, generals: null,
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
    ...(id === 'c' ? o.c : {}),
  });
  return {
    seats: SEATS.map(seat), players: [],
    turn: { turnNumber: 1, ownerSeatId: 'b', extraTurnStack: [], ...o.turn }, phase: o.phase ?? 'End',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: o.drawPile ?? Array.from({ length: 8 }, (_, i) => card(`d${i + 1}`)) },
      { id: 'discardPile', kind: 'discardPile', cards: o.discardPile ?? [] },
      ...SEATS.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: [] },
      ]),
    ],
    pendingResponse: null, ...(o.queue ? { resolutionQueue: o.queue } : {}),
    log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const settle = (s: GameState, m: GameModeDefinition = mode) => advanceToDecision(s, { registry, mode: m }).state;
// Ends the turn in progress (no player owes anything: the stub mode draws nothing), and settles in the next Play Phase.
const nextTurn = (s: GameState, m: GameModeDefinition = mode) => settle({ ...s, phase: 'End', log: [] }, m);
const seatC = (s: GameState) => s.seats.find((x) => x.id === 'c')!;
const engineLog = (log: GameEvent[]) => log as EngineEvent[];
const phasesOf = (log: GameEvent[], seatId: string) =>
  engineLog(log).flatMap((e) => (e.kind === 'PhaseChangedEvent' && e.seatId === seatId ? [e.phase] : []));
const turnsOf = (log: GameEvent[], seatId: string) => engineLog(log).filter((e) => e.kind === 'TurnAdvancedEvent' && e.seatId === seatId);

describe('A retreating seat’s turn', () => {
  it('is skipped while turns are left, the counter dropping each time, and its third turn runs its phases', () => {
    let s = nextTurn(table({ c: { combinedHp: 0, retreat: { turnsLeft: 2 } } }));
    expect(s.turn.ownerSeatId).toBe('d');
    expect(seatC(s).retreat).toEqual({ turnsLeft: 1 });
    s = nextTurn(nextTurn(nextTurn(s)));
    expect(s.turn.ownerSeatId).toBe('d');
    expect(seatC(s).retreat).toEqual({ turnsLeft: 0 });
    s = nextTurn(nextTurn(s));
    expect(s.turn.ownerSeatId).toBe('b');
    s = nextTurn(s);
    expect(s.turn.ownerSeatId).toBe('c');
    expect(s.phase).toBe('Play');
    expect(seatC(s).retreat).toBeUndefined();
    expect(seatC(s).combinedHp).toBe(4);
    expect(phasesOf(s.log, 'c')).toEqual(['Start', 'Judgment', 'Draw', 'Play']);
  });

  it('a skipped turn raises no event: no turn, no PhaseChangedEvent, no turn-start or turn-end triggers', () => {
    const fired: string[] = [];
    const spy: SkillTrigger = { point: 'after:PhaseChangedEvent', condition: () => true, effect: (_s, e) => { fired.push((e as { seatId: string }).seatId); return []; } };
    const s = nextTurn(table({ c: { combinedHp: 0, retreat: { turnsLeft: 2 } } }), modeWith([regroupTrigger, spy]));
    expect(s.turn.ownerSeatId).toBe('d');
    expect(phasesOf(s.log, 'c')).toEqual([]);
    expect(turnsOf(s.log, 'c')).toEqual([]);
    expect(fired).not.toContain('c');
    expect(s.log.filter((e) => e.kind === 'TurnAdvancedEvent')).toEqual([{ kind: 'TurnAdvancedEvent', seatId: 'd', turnNumber: 2 }]);
  });

  it('at 0 turns left, regroups before the turn plays, so the turn is not forfeited', () => {
    const s = nextTurn(table({ c: { combinedHp: 0, retreat: { turnsLeft: 0 } } }));
    expect(s.turn.ownerSeatId).toBe('c');
    expect(s.phase).toBe('Play');
    expect(s.log.map((e) => e.kind).slice(0, 5)).toEqual(['TurnAdvancedEvent', 'SeatRegroupDueEvent', 'SeatRegroupedEvent', 'CardsDrawnEvent', 'PhaseChangedEvent']);
    expect(s.log).toContainEqual({ kind: 'SeatRegroupDueEvent', seatId: 'c' });
    expect(s.zones.find((z) => z.id === 'c:hand')!.cards).toHaveLength(4);
  });

  it('at 0 turns left with nothing to regroup it, the turn is forfeited and the seat stays in Retreat', () => {
    const s = nextTurn(table({ c: { combinedHp: 0, retreat: { turnsLeft: 0 } } }), modeWith([]));
    expect(s.turn.ownerSeatId).toBe('d');
    expect(seatC(s).retreat).toEqual({ turnsLeft: 0 });
    expect(phasesOf(s.log, 'c')).toEqual([]);
  });

  it('the Regroup draw reshuffles the discard pile when the draw pile holds fewer than 4 cards', () => {
    const s = nextTurn(table({ c: { combinedHp: 0, retreat: { turnsLeft: 0 } }, drawPile: [card('d1')], discardPile: [card('x1'), card('x2'), card('x3')] }));
    expect(s.turn.ownerSeatId).toBe('c');
    expect(s.zones.find((z) => z.id === 'c:hand')!.cards).toHaveLength(4);
    expect(s.log.some((e) => e.kind === 'DiscardPileReshuffledEvent')).toBe(true);
  });

  it('an extra turn granted to a retreating seat is skipped without changing the counter', () => {
    const s = nextTurn(table({ turn: { ownerSeatId: 'a', extraTurnStack: ['c'], resumeAfterSeatId: 'a' }, c: { combinedHp: 0, retreat: { turnsLeft: 2 } } }));
    expect(s.turn.ownerSeatId).toBe('b');
    expect(s.turn.resumeAfterSeatId).toBeUndefined();
    expect(seatC(s).retreat).toEqual({ turnsLeft: 2 });
    expect(phasesOf(s.log, 'c')).toEqual([]);
  });
});

describe('CutShortTurnEffect', () => {
  it('during a Play Phase: the resolution finishes, the rest of the turn is skipped, the extra seat plays, then order resumes after the cut-short seat', () => {
    const s = settle(table({ phase: 'Play', queue: [{ kind: 'CutShortTurnEffect', extraSeatId: 'd' }, { kind: 'DrawCardsEffect', seatId: 'b', count: 1 }] }));
    expect(s.zones.find((z) => z.id === 'b:hand')!.cards).toHaveLength(1);
    expect(phasesOf(s.log, 'b')).toEqual([]);
    expect(s.turn).toMatchObject({ ownerSeatId: 'd', resumeAfterSeatId: 'b', extraTurnStack: [] });
    expect(s.turn.cutShort).toBeUndefined();
    expect(s.phase).toBe('Play');
    expect(phasesOf(s.log, 'd')).toEqual(['Start', 'Judgment', 'Draw', 'Play']);
    expect(nextTurn(s).turn.ownerSeatId).toBe('c');
  });

  it('during the extra seat’s own turn: the turn ends and a fresh extra turn replaces it', () => {
    const s = settle(table({ turn: { ownerSeatId: 'd' }, phase: 'Play', queue: [{ kind: 'CutShortTurnEffect', extraSeatId: 'd' }] }));
    expect(s.turn).toMatchObject({ turnNumber: 2, ownerSeatId: 'd', resumeAfterSeatId: 'd' });
    expect(s.phase).toBe('Play');
    expect(nextTurn(s).turn.ownerSeatId).toBe('a');
  });

  it('cutting short an extra turn keeps the resume mark of the normal turn it came from', () => {
    const s = settle(table({ turn: { ownerSeatId: 'c', resumeAfterSeatId: 'a' }, phase: 'Play', queue: [{ kind: 'CutShortTurnEffect', extraSeatId: 'd' }] }));
    expect(s.turn).toMatchObject({ ownerSeatId: 'd', resumeAfterSeatId: 'a' });
    expect(nextTurn(s).turn.ownerSeatId).toBe('b');
  });

  it('logs the extra turn it grants', () => {
    const s = settle(table({ phase: 'Play', queue: [{ kind: 'CutShortTurnEffect', extraSeatId: 'd' }] }));
    expect(s.log[0]).toEqual({ kind: 'ExtraTurnGrantedEvent', seatId: 'd' });
  });
});
