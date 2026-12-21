import { advanceToDecision } from './resolve';
import { createRng } from '../rng/rng';
import { CardInstance, GameState, QueueItem, Seat } from '../domain/types';
import { ContentRegistry, GameModeDefinition } from '../registry/types';
import { isInPlay } from '../domain/inPlay';
import { getLegalTargets } from '../rules/legality';
import { livingSeatOrderFrom } from '../rules/seatOrder';
import { chainWaveOrder } from '../rules/chains';
import { isSeatDying } from '../rules/dying';

// The Retreat status (Hulao Gate spec, "Rule details"): a retreating seat is out of play, but not eliminated.

const card = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'filler', suit: 'club', rank: 5 });
const registry: ContentRegistry = { cards: new Map(), generals: new Map() };
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };

const SEATS = ['a', 'b', 'c', 'd'];

function table(o: { queue?: QueueItem[]; seat?: Partial<Seat>; zones?: Record<string, CardInstance[]>; drawPile?: CardInstance[]; discardPile?: CardInstance[] } = {}): GameState {
  const seat = (id: string, index: number): Seat => ({
    id, index, kingdom: 'Wei', combinedHp: 3, maxCombinedHp: 4, eliminated: false, generals: null,
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
    ...(id === 'c' ? o.seat : {}),
  });
  return {
    seats: SEATS.map(seat), players: [],
    // Seat b's Play Phase: c is the seat under test.
    turn: { turnNumber: 1, ownerSeatId: 'b', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: o.drawPile ?? [card('d1'), card('d2'), card('d3'), card('d4'), card('d5')] },
      { id: 'discardPile', kind: 'discardPile', cards: o.discardPile ?? [] },
      ...SEATS.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: o.zones?.[`${id}:hand`] ?? [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: o.zones?.[`${id}:equip`] ?? [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: o.zones?.[`${id}:judgment`] ?? [] },
      ]),
    ],
    pendingResponse: null, ...(o.queue ? { resolutionQueue: o.queue } : {}),
    log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const settle = (s: GameState) => advanceToDecision(s, { registry, mode }).state;
const seatC = (s: GameState) => s.seats.find((x) => x.id === 'c')!;
const zone = (s: GameState, id: string) => s.zones.find((z) => z.id === id)!.cards.map((c) => c.instanceId);
const retreating: Partial<Seat> = { combinedHp: 0, retreat: { turnsLeft: 2 } };

describe('isInPlay', () => {
  it('is false for an eliminated or a retreating seat, true otherwise', () => {
    const s = table();
    expect(isInPlay(seatC(s))).toBe(true);
    expect(isInPlay({ ...seatC(s), eliminated: true })).toBe(false);
    expect(isInPlay({ ...seatC(s), retreat: { turnsLeft: 0 } })).toBe(false);
  });
});

describe('RetreatSeatEffect', () => {
  const start = () =>
    table({
      seat: { combinedHp: 0, chained: true, faceDown: true },
      zones: { 'c:hand': [card('h1'), card('h2')], 'c:equip': [card('e1')], 'c:judgment': [card('j1')] },
      queue: [{ kind: 'RetreatSeatEffect', seatId: 'c', turns: 2 }],
    });

  it('discards the hand, equipment and judgment cards', () => {
    const next = settle(start());
    expect(zone(next, 'c:hand')).toEqual([]);
    expect(zone(next, 'c:equip')).toEqual([]);
    expect(zone(next, 'c:judgment')).toEqual([]);
    expect(zone(next, 'discardPile')).toEqual(['h1', 'h2', 'e1', 'j1']);
  });

  it('clears chain and face-down, sets the turns left, and leaves the seat not eliminated', () => {
    const next = settle(start());
    const c = seatC(next);
    expect(c.chained).toBeUndefined();
    expect(c.faceDown).toBeUndefined();
    expect(c.retreat).toEqual({ turnsLeft: 2 });
    expect(c.eliminated).toBe(false);
    expect(c.roleRevealed).toBeUndefined();
  });

  it('logs the Retreat, with no elimination', () => {
    const log = settle(start()).log;
    expect(log.filter((e) => e.kind === 'SeatRetreatedEvent')).toEqual([{ kind: 'SeatRetreatedEvent', seatId: 'c' }]);
    expect(log.some((e) => e.kind === 'SeatEliminatedEvent' || e.kind === 'ChainToggledEvent' || e.kind === 'SeatTurnedEvent')).toBe(false);
  });

  it('does nothing to a seat already out of play', () => {
    const next = settle(table({ seat: { eliminated: true }, zones: { 'c:hand': [card('h1')] }, queue: [{ kind: 'RetreatSeatEffect', seatId: 'c', turns: 2 }] }));
    expect(seatC(next).retreat).toBeUndefined();
    expect(next.log).toEqual([]);
  });
});

describe('RegroupSeatEffect', () => {
  it('restores HP to max HP, clears the Retreat, draws the given count and logs it', () => {
    const next = settle(table({ seat: { ...retreating, combinedHp: -1 }, queue: [{ kind: 'RegroupSeatEffect', seatId: 'c', draw: 4 }] }));
    const c = seatC(next);
    expect(c.combinedHp).toBe(4);
    expect(c.retreat).toBeUndefined();
    expect(isInPlay(c)).toBe(true);
    expect(zone(next, 'c:hand')).toEqual(['d1', 'd2', 'd3', 'd4']);
    expect(next.log.map((e) => e.kind)).toEqual(['SeatRegroupedEvent', 'CardsDrawnEvent']);
  });

  it('reshuffles the discard pile when the draw pile is short, as any draw', () => {
    const next = settle(table({ seat: retreating, drawPile: [card('d1')], discardPile: [card('x1'), card('x2'), card('x3')], queue: [{ kind: 'RegroupSeatEffect', seatId: 'c', draw: 4 }] }));
    expect(zone(next, 'c:hand')).toHaveLength(4);
    expect(next.log.some((e) => e.kind === 'DiscardPileReshuffledEvent')).toBe(true);
  });

  it('does nothing to a seat that is not retreating', () => {
    const next = settle(table({ queue: [{ kind: 'RegroupSeatEffect', seatId: 'c', draw: 4 }] }));
    expect(seatC(next).combinedHp).toBe(3);
    expect(next.log).toEqual([]);
  });
});

describe('What Retreat and Regroup keep (Hulao Gate spec, "Regroup details")', () => {
  it('clears only chain and face-down: gained skills and marks survive Retreat and Regroup', () => {
    const gainedSkills = [{ slot: 'main' as const, skillId: 'ally-reforge' }];
    const marks = { 'some-mark': 2 };
    const s = table({ seat: { combinedHp: 0, chained: true, faceDown: true, gainedSkills, marks }, queue: [{ kind: 'RetreatSeatEffect', seatId: 'c', turns: 2 }] });
    const retreated = seatC(settle(s));
    expect(retreated.chained).toBeUndefined();
    expect(retreated.faceDown).toBeUndefined();
    expect(retreated.gainedSkills).toEqual(gainedSkills);
    expect(retreated.marks).toEqual(marks);
    const regrouped = seatC(settle({ ...settle(s), resolutionQueue: [{ kind: 'RegroupSeatEffect', seatId: 'c', draw: 4 }] }));
    expect(regrouped.retreat).toBeUndefined();
    expect(regrouped.gainedSkills).toEqual(gainedSkills);
    expect(regrouped.marks).toEqual(marks);
  });
});

describe('A retreating seat is out of play', () => {
  it('is not a legal target', () => {
    expect(getLegalTargets(table({ seat: retreating }), 'a').map((t) => t.seatId)).toEqual(['b', 'd']);
  });

  it('is skipped in the living-seat order, so in "all other players" and the seat count', () => {
    const s = table({ seat: retreating });
    expect(livingSeatOrderFrom(s, 'b')).toEqual(['b', 'd', 'a']);
    expect(livingSeatOrderFrom(s, 'c')).toEqual(['d', 'a', 'b']);
  });

  it('is not chained into a wave, nor dying', () => {
    const s = table({ seat: { ...retreating, chained: true } });
    expect(chainWaveOrder({ ...s, seats: s.seats.map((x) => ({ ...x, chained: true as const })) }, 'a')).toEqual(['b', 'd']);
    expect(isSeatDying(s, 'c')).toBe(false);
  });

  it('takes no damage, and logs none', () => {
    const next = settle(table({ seat: retreating, queue: [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'b' }, target: { kind: 'seat', seatId: 'c' }, amount: 1, nature: 'normal' } }] }));
    expect(seatC(next).combinedHp).toBe(0);
    expect(next.log).toEqual([]);
  });

  it('recovers no HP, loses none, and draws nothing', () => {
    const next = settle(
      table({
        seat: retreating,
        queue: [
          { kind: 'HealEffect', target: { kind: 'seat', seatId: 'c' }, amount: 1 },
          { kind: 'LoseHpEffect', seatId: 'c', amount: 1 },
          { kind: 'DrawCardsEffect', seatId: 'c', count: 2 },
        ],
      })
    );
    expect(seatC(next).combinedHp).toBe(0);
    expect(zone(next, 'c:hand')).toEqual([]);
    expect(next.log).toEqual([]);
  });
});

describe('A turn owner going into Retreat', () => {
  it('forfeits the rest of the turn, as an eliminated owner does', () => {
    const s = table({ queue: [{ kind: 'RetreatSeatEffect', seatId: 'b', turns: 2 }] });
    const next = settle(s);
    expect(next.turn.ownerSeatId).toBe('c');
    expect(next.phase).toBe('Play');
  });
});
