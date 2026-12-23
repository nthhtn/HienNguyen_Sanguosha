import { advanceToDecision } from './resolve';
import { createRng } from '../rng/rng';
import { CardInstance, GameState, QueueItem, Seat } from '../domain/types';
import { ContentRegistry, GameModeDefinition, SkillTrigger } from '../registry/types';
import { Effect } from './effects';
import { EngineEvent } from './events';

// GameModeDefinition.onUnsavedDeath (Hulao Gate spec, "Retreat is a death"): a mode may replace the elimination of a
// seat that was not saved from dying, or whose max HP reached 0, with effects of its own. The death still happens:
// SeatDiedEvent is logged and the death-time triggers run, but the seat is not eliminated and no reveal follows.

const card = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'filler', suit: 'club', rank: 5 });
const registry: ContentRegistry = { cards: new Map(), generals: new Map() };
const SEATS = ['a', 'b', 'c', 'd'];

function stubMode(o: { onUnsavedDeath?: GameModeDefinition['onUnsavedDeath']; triggers?: SkillTrigger[] } = {}): GameModeDefinition {
  return {
    id: 'stub',
    setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'],
    checkWinCondition: () => null,
    triggers: o.triggers ?? [],
    ...(o.onUnsavedDeath ? { onUnsavedDeath: o.onUnsavedDeath } : {}),
  };
}

function table(o: { queue: QueueItem[]; seat?: Partial<Seat>; zones?: Record<string, CardInstance[]> }): GameState {
  const seat = (id: string, index: number): Seat => ({
    id, index, kingdom: 'Wei', combinedHp: 3, maxCombinedHp: 4, eliminated: false, generals: null, role: 'rebel',
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
    ...(id === 'c' ? o.seat : {}),
  });
  return {
    seats: SEATS.map(seat), players: [],
    turn: { turnNumber: 1, ownerSeatId: 'b', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [card('d1'), card('d2'), card('d3')] },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      ...SEATS.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: o.zones?.[`${id}:hand`] ?? [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: o.zones?.[`${id}:equip`] ?? [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: o.zones?.[`${id}:judgment`] ?? [] },
      ]),
    ],
    pendingResponse: null, resolutionQueue: o.queue,
    log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}

// Seat c at 0 HP, with no one left to ask: the dying round ends unsaved at once.
const unsaved: QueueItem = { kind: 'DyingEffect', seatId: 'c', order: [], rescueCardIds: { any: ['peach'], self: [] }, entering: true, killerSeatId: 'b' };
const dyingTable = () => table({ seat: { combinedHp: 0 }, zones: { 'c:hand': [card('h1')] }, queue: [unsaved] });
const retreatHook = (_state: GameState, seatId: string): Effect[] => [{ kind: 'RetreatSeatEffect', seatId, turns: 2 }];

const settle = (s: GameState, mode: GameModeDefinition) => advanceToDecision(s, { registry, mode }).state;
const seatC = (s: GameState) => s.seats.find((x) => x.id === 'c')!;
const kinds = (s: GameState) => (s.log as EngineEvent[]).map((e) => e.kind);

// A mode trigger that records every subject it sees at `point`.
function recorder(point: `after:${string}`, seen: unknown[], also?: (state: GameState) => void): SkillTrigger {
  return { point, condition: () => true, effect: (state, subject) => { seen.push(subject); also?.(state); return []; } };
}

describe('an unsaved death handled by the mode', () => {
  it('leaves the seat not eliminated and in Retreat, with no reveal', () => {
    const next = settle(dyingTable(), stubMode({ onUnsavedDeath: retreatHook }));
    const c = seatC(next);
    expect(c.eliminated).toBe(false);
    expect(c.retreat).toEqual({ turnsLeft: 2 });
    expect(c.roleRevealed).toBeUndefined();
    expect(kinds(next)).not.toContain('SeatEliminatedEvent');
    expect(kinds(next)).not.toContain('RoleRevealedEvent');
    expect(kinds(next)).toContain('SeatRetreatedEvent');
  });

  it('logs SeatDyingEvent, then SeatDiedEvent with the killer, then the effects', () => {
    const next = settle(dyingTable(), stubMode({ onUnsavedDeath: retreatHook }));
    const log = next.log as EngineEvent[];
    expect(log.find((e) => e.kind === 'SeatDiedEvent')).toEqual({ kind: 'SeatDiedEvent', seatId: 'c', killerSeatId: 'b' });
    const at = (kind: string) => log.findIndex((e) => e.kind === kind);
    expect(at('SeatDyingEvent')).toBeLessThan(at('SeatDiedEvent'));
    expect(at('SeatDiedEvent')).toBeLessThan(at('SeatRetreatedEvent'));
  });

  it('runs the after:SeatDyingEvent and after:SeatDiedEvent triggers, the death triggers before the effects', () => {
    const dying: unknown[] = [];
    const died: unknown[] = [];
    let inRetreatWhenDied: boolean | undefined;
    const mode = stubMode({
      onUnsavedDeath: retreatHook,
      triggers: [recorder('after:SeatDyingEvent', dying), recorder('after:SeatDiedEvent', died, (s) => (inRetreatWhenDied = !!seatC(s).retreat))],
    });
    settle(dyingTable(), mode);
    expect(dying).toEqual([{ kind: 'SeatDyingEvent', seatId: 'c', killerSeatId: 'b' }]);
    expect(died).toEqual([{ kind: 'SeatDiedEvent', seatId: 'c', killerSeatId: 'b' }]);
    expect(inRetreatWhenDied).toBe(false);
  });

  it('keeps HP at or below 0 while the seat is in Retreat, and asks for no second dying round', () => {
    const next = settle(dyingTable(), stubMode({ onUnsavedDeath: retreatHook }));
    expect(seatC(next).combinedHp).toBeLessThanOrEqual(0);
    expect(next.pendingResponse).toBeNull();
    expect(kinds(next).filter((k) => k === 'SeatDyingEvent')).toHaveLength(1);
  });

  it('eliminates the seat as before when the hook returns null, and still logs SeatDiedEvent', () => {
    const died: unknown[] = [];
    const next = settle(dyingTable(), stubMode({ onUnsavedDeath: () => null, triggers: [recorder('after:SeatDiedEvent', died)] }));
    expect(seatC(next).eliminated).toBe(true);
    expect(seatC(next).roleRevealed).toBe(true);
    const tail = kinds(next).slice(-3);
    expect(tail).toEqual(['RoleRevealedEvent', 'SeatDiedEvent', 'SeatEliminatedEvent']);
    expect(died).toEqual([{ kind: 'SeatDiedEvent', seatId: 'c', killerSeatId: 'b' }]);
  });

  it('eliminates the seat exactly as before, with no SeatDiedEvent, when the mode has no hook', () => {
    const next = settle(dyingTable(), stubMode());
    expect(seatC(next).eliminated).toBe(true);
    expect(next.log).toEqual([
      { kind: 'SeatDyingEvent', seatId: 'c', killerSeatId: 'b' },
      { kind: 'RoleRevealedEvent', seatId: 'c', onDeath: true },
      { kind: 'SeatEliminatedEvent', seatId: 'c', killerSeatId: 'b' },
    ]);
  });

  it('never calls the hook for a seat that is saved', () => {
    const hook = jest.fn(retreatHook);
    const saved = table({ seat: { combinedHp: 0 }, queue: [{ kind: 'HealEffect', target: { kind: 'seat', seatId: 'c' }, amount: 1 }, { ...unsaved, entering: false }] });
    const next = settle(saved, stubMode({ onUnsavedDeath: hook }));
    expect(hook).not.toHaveBeenCalled();
    expect(seatC(next).retreat).toBeUndefined();
    expect(kinds(next)).toContain('SeatSavedEvent');
    expect(kinds(next)).not.toContain('SeatDiedEvent');
  });
});

describe('max HP reaching 0 handled by the mode', () => {
  const lowered = () => table({ seat: { combinedHp: 1, maxCombinedHp: 1 }, queue: [{ kind: 'ReduceMaxHpEffect', seatId: 'c', amount: 1 }] });

  it('replaces the immediate elimination with the mode’s effects', () => {
    const hook = jest.fn(retreatHook);
    const next = settle(lowered(), stubMode({ onUnsavedDeath: hook }));
    expect(hook).toHaveBeenCalledWith(expect.anything(), 'c');
    const c = seatC(next);
    expect(c.eliminated).toBe(false);
    expect(c.retreat).toEqual({ turnsLeft: 2 });
    expect(c.maxCombinedHp).toBe(0);
    expect(kinds(next)).toEqual(['MaxHpReducedEvent', 'SeatDiedEvent', 'SeatRetreatedEvent']);
  });

  it('eliminates as before with a null result, logging SeatDiedEvent before SeatEliminatedEvent', () => {
    const next = settle(lowered(), stubMode({ onUnsavedDeath: () => null }));
    expect(seatC(next).eliminated).toBe(true);
    expect(kinds(next)).toEqual(['MaxHpReducedEvent', 'RoleRevealedEvent', 'SeatDiedEvent', 'SeatEliminatedEvent']);
  });

  it('eliminates exactly as before with no hook', () => {
    const next = settle(lowered(), stubMode());
    expect(seatC(next).eliminated).toBe(true);
    expect(kinds(next)).toEqual(['MaxHpReducedEvent', 'RoleRevealedEvent', 'SeatEliminatedEvent']);
  });
});

// A dead seat's afterDeath skills run once, whether the mode keeps it in the game (at its SeatDiedEvent, while it is
// still in play) or eliminates it (at its SeatEliminatedEvent, as before), never twice.
describe('afterDeath skills of a seat that died', () => {
  const fired: string[] = [];
  const lament: SkillTrigger = {
    point: 'after:SeatEliminatedEvent',
    condition: (_state, subject, owner) => (subject as { seatId: string }).seatId === owner?.seatId,
    effect: (_state, subject) => { fired.push((subject as { kind: string }).kind); return []; },
  };
  const withSkill: ContentRegistry = { cards: new Map(), generals: new Map([['mourner', { id: 'mourner', kingdom: 'Wei', maxHp: 4, skills: [{ id: 'lament', afterDeath: true, triggers: [lament] }] }]]) };
  const mourner = () => table({ seat: { combinedHp: 0, generals: { main: { generalDefinitionId: 'mourner', revealed: true } } }, queue: [unsaved] });
  const run = (mode: GameModeDefinition) => advanceToDecision(mourner(), { registry: withSkill, mode }).state;
  beforeEach(() => (fired.length = 0));

  it('fire once at SeatDiedEvent when the mode keeps the seat in the game', () => {
    const next = run(stubMode({ onUnsavedDeath: retreatHook }));
    expect(seatC(next).retreat).toBeDefined();
    expect(fired).toEqual(['SeatDiedEvent']);
  });

  it('fire once at SeatEliminatedEvent when the mode eliminates the seat', () => {
    run(stubMode({ onUnsavedDeath: () => null }));
    expect(fired).toEqual(['SeatEliminatedEvent']);
  });

  it('fire once at SeatEliminatedEvent in a mode with no hook', () => {
    run(stubMode());
    expect(fired).toEqual(['SeatEliminatedEvent']);
  });
});
