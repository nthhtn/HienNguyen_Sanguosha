import { advanceToDecision, createGame, defaultActionsFor, getActingSeatIds, getLegalActions, resolve, skillsInPlay } from 'engine';
import type { CardInstance, Effect, EngineEvent, GameState, QueueItem, Seat } from 'engine';
import { buildContentRegistry } from '../registry';
import { hulaoGateMode, hulaoGatePool, LUBU_FLIPPED_MARK } from './hulaoGate';
import { BANNED_GENERAL_IDS } from './hulaoGateRules';
import { modeIdOfState } from './index';

const registry = buildContentRegistry();
const ctx = { registry, mode: hulaoGateMode };
const SEATS = ['seat-0', 'seat-1', 'seat-2', 'seat-3'];
const seatOf = (state: GameState, seatId: string): Seat => state.seats.find((s) => s.id === seatId)!;
const zoneCards = (state: GameState, zoneId: string): CardInstance[] => state.zones.find((z) => z.id === zoneId)!.cards;
const handOf = (state: GameState, seatId: string) => zoneCards(state, `${seatId}:hand`);
const kinds = (state: GameState) => (state.log as EngineEvent[]).map((e) => e.kind);
const card = (instanceId: string, definitionId = 'filler', suit: CardInstance['suit'] = 'club', rank = 5): CardInstance => ({ instanceId, definitionId, suit, rank });
const allCards = (state: GameState) => state.zones.flatMap((z) => z.cards);

const pick = (state: GameState, seatId: string) => {
  const action = getLegalActions(state, seatId, registry).find((a) => a.kind === 'ChooseGeneralsAction')!;
  return resolve(state, action, ctx).state;
};
function chooseAll(state: GameState): GameState {
  while (state.phase === 'GeneralSelection') state = pick(state, getActingSeatIds(state)[0]);
  return state;
}

describe('Hulao Gate setup', () => {
  it('has the id hulao-gate and 4 seats', () => {
    expect(hulaoGateMode.id).toBe('hulao-gate');
    expect(hulaoGateMode.maxSeats!(registry)).toBe(4);
  });

  it('refuses any seat count but 4, and any deck but identity', () => {
    expect(() => createGame(hulaoGateMode, registry, SEATS.slice(0, 3), 1)).toThrow();
    expect(() => createGame(hulaoGateMode, registry, [...SEATS, 'seat-4'], 1)).toThrow();
    expect(() => createGame(hulaoGateMode, registry, SEATS, 1, { deck: 'kingdomWars' })).toThrow();
    expect(() => createGame(hulaoGateMode, registry, SEATS, 1, { lubuSeatId: 'seat-9' })).toThrow();
  });

  it('seats Lü Bu as the rules name him, the Allies in turn order after him, every role public', () => {
    const state = createGame(hulaoGateMode, registry, SEATS, 1, { lubuSeatId: 'seat-2' });
    expect(state.seats.map((s) => s.role)).toEqual(['center', 'marshal', 'lubu', 'vanguard']);
    expect(state.seats.every((s) => s.roleRevealed === true)).toBe(true);
    expect(state.turn.ownerSeatId).toBe('seat-2');
  });

  it('draws Lü Bu with the seeded RNG when the rules name none', () => {
    const lubuOf = (seed: number) => createGame(hulaoGateMode, registry, SEATS, seed).seats.find((s) => s.role === 'lubu')!.id;
    const drawn = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) drawn.add(lubuOf(seed));
    expect(drawn.size).toBe(4);
    expect(lubuOf(7)).toBe(lubuOf(7));
  });

  it('deals 8, 4, 3 and 5 cards, from a deck with no Lightning and no Indulgence', () => {
    const state = createGame(hulaoGateMode, registry, SEATS, 2, { lubuSeatId: 'seat-1' });
    // seat-1 Lü Bu, seat-2 Vanguard, seat-3 Center, seat-0 Marshal.
    expect(SEATS.map((id) => handOf(state, id).length)).toEqual([5, 8, 4, 3]);
    const ids = new Set(allCards(state).map((c) => c.definitionId));
    expect(ids.has('lightning')).toBe(false);
    expect(ids.has('capture')).toBe(false);
    expect(ids.has('sha')).toBe(true);
  });

  it('seats Lü Bu at once with his fixed General, 8 HP, Matchless and Horsemanship', () => {
    const state = createGame(hulaoGateMode, registry, SEATS, 3, { lubuSeatId: 'seat-0' });
    const lubu = seatOf(state, 'seat-0');
    expect(lubu.generals).toEqual({ main: { generalDefinitionId: 'lu-bu', revealed: true } });
    expect(lubu.combinedHp).toBe(8);
    expect(lubu.maxCombinedHp).toBe(8);
    const skills = skillsInPlay(state, 'seat-0', registry).map((s) => s.skill.id);
    expect(skills).toEqual(expect.arrayContaining(['matchless', 'horsemanship']));
    expect(state.generalSelection!.candidates['seat-0']).toBeUndefined();
    // His General is public while the Allies choose.
    expect(state.generalSelection!.publicSeatIds).toEqual(['seat-0']);
  });

  it('deals each Ally 4 disjoint candidates, none banned and no God General; the Allies choose at once', () => {
    const state = createGame(hulaoGateMode, registry, SEATS, 4, { lubuSeatId: 'seat-0', addOnPackIds: ['okf', 'god'] });
    const c = state.generalSelection!.candidates;
    const dealt = ['seat-1', 'seat-2', 'seat-3'].flatMap((id) => {
      expect(c[id]).toHaveLength(4);
      return c[id];
    });
    expect(new Set(dealt).size).toBe(12);
    expect(dealt.some((id) => BANNED_GENERAL_IDS.includes(id))).toBe(false);
    expect(dealt.every((id) => registry.generals.get(id)!.pack !== 'god')).toBe(true);
    expect(getActingSeatIds(state)).toEqual(['seat-1', 'seat-2', 'seat-3']);
    expect(hulaoGatePool(registry, ['okf']).length).toBeGreaterThan(hulaoGatePool(registry).length);
    expect(hulaoGatePool(registry, ['okf']).some((id) => BANNED_GENERAL_IDS.includes(id))).toBe(false);
  });

  it('gives each Ally Reforge as it chooses its General, and Lü Bu the first turn', () => {
    const done = chooseAll(createGame(hulaoGateMode, registry, SEATS, 5, { lubuSeatId: 'seat-3' }));
    for (const id of ['seat-0', 'seat-1', 'seat-2']) {
      const seat = seatOf(done, id);
      expect(seat.gainedSkills).toEqual([{ slot: 'main', skillId: 'ally-reforge' }]);
      expect(seat.combinedHp).toBe(registry.generals.get(seat.generals!.main.generalDefinitionId)!.maxHp);
    }
    expect(seatOf(done, 'seat-3').gainedSkills).toEqual([{ slot: 'main', skillId: 'horsemanship' }]);
    expect(done.turn.ownerSeatId).toBe('seat-3');
    expect(done.phase).not.toBe('GeneralSelection');
  });

  it('is named hulao-gate by modeIdOfState', () => {
    expect(modeIdOfState(createGame(hulaoGateMode, registry, SEATS, 1))).toBe('hulao-gate');
  });
});

// A table after the Allies chose: seat-0 Lü Bu, seat-1 Vanguard, seat-2 Center, seat-3 Marshal, in seat-1's Play
// Phase. Every hand is set (no rescue card unless given); `seats` overrides seat fields, `zones` sets zone cards.
function table(o: { seats?: Record<string, Partial<Seat>>; zones?: Record<string, CardInstance[]>; owner?: string; queue?: QueueItem[] } = {}): GameState {
  const chosen = chooseAll(createGame(hulaoGateMode, registry, SEATS, 11, { lubuSeatId: 'seat-0' }));
  const zones = chosen.zones.map((z) => {
    if (o.zones && z.id in o.zones) return { ...z, cards: o.zones[z.id] };
    // Hands, equipment and judgment start empty unless given; the draw pile has plenty of plain cards.
    if (z.ownerSeatId) return { ...z, cards: [] };
    if (z.id === 'drawPile') return { ...z, cards: Array.from({ length: 40 }, (_, i) => card(`d${i}`)) };
    return z.kind === 'discardPile' ? { ...z, cards: [] } : z;
  });
  return {
    ...chosen,
    phase: 'Play',
    turn: { turnNumber: 2, ownerSeatId: o.owner ?? 'seat-1', extraTurnStack: [] },
    zones,
    log: [],
    seats: chosen.seats.map((s) => ({ ...s, ...(s.role !== 'lubu' ? { maxCombinedHp: 3, combinedHp: 3 } : {}), ...o.seats?.[s.id] })),
    resolutionQueue: o.queue ?? [],
  };
}

const hit = (target: string, amount: number, source = 'seat-1', nature: 'normal' | 'fire' = 'normal'): Effect => ({
  kind: 'DamageEffect',
  damage: { source: { kind: 'seat', seatId: source }, target: { kind: 'seat', seatId: target }, amount, nature },
});
const settle = (state: GameState) => advanceToDecision(state, ctx).state;
// Pass every dying window and decline every other decision until the queue settles in a Play Phase or the game ends.
function passAll(state: GameState, stopAt?: (s: GameState) => boolean): GameState {
  for (let i = 0; i < 40 && !state.result && !stopAt?.(state); i++) {
    const seatId = getActingSeatIds(state)[0];
    if (!seatId) break;
    if (state.phase === 'Play' && !state.pendingResponse && !state.pendingChoice && !state.pendingSelection) break;
    const legal = getLegalActions(state, seatId, registry);
    for (const action of defaultActionsFor(state, legal, registry)) state = resolve(state, action, ctx).state;
  }
  return state;
}
const extraTurns = (state: GameState) => kinds(state).filter((k) => k === 'ExtraTurnGrantedEvent').length;
const SECOND_FORM = ['asura', 'divine-wrath', 'divine-halberd'];

describe('Lü Bu’s flip', () => {
  it('turns him into the Enraged God of War when damage leaves him at 4 HP or less', () => {
    const start = table({
      seats: { 'seat-0': { combinedHp: 5, chained: true, faceDown: true } },
      zones: { 'seat-0:hand': [card('h1'), card('h2')], 'seat-0:equip': [card('w1', 'qinggang-sword', 'spade', 6)] },
      queue: [hit('seat-0', 2)],
    });
    const after = settle(start);
    const lubu = seatOf(after, 'seat-0');
    expect(lubu.maxCombinedHp).toBe(4);
    expect(lubu.combinedHp).toBe(4);
    expect(lubu.chained).toBeUndefined();
    expect(lubu.faceDown).toBeUndefined();
    expect(lubu.marks?.[LUBU_FLIPPED_MARK]).toBe(1);
    expect(lubu.gainedSkills!.map((g) => g.skillId)).toEqual(['horsemanship', ...SECOND_FORM]);
    expect(skillsInPlay(after, 'seat-0', registry).map((s) => s.skill.id)).toEqual(expect.arrayContaining(['matchless', 'horsemanship', ...SECOND_FORM]));
    // The flip raises no HP events, and cuts the Vanguard's turn short for Lü Bu's extra turn.
    expect(kinds(after).filter((k) => k === 'HealEvent' || k === 'MaxHpReducedEvent')).toEqual([]);
    expect(extraTurns(after)).toBe(1);
    expect(after.turn.ownerSeatId).toBe('seat-0');
    expect(after.turn.resumeAfterSeatId).toBe('seat-1');
    // His hand and equipment stay; his extra turn's Draw Phase drew 4 (Divine Wrath).
    expect(zoneCards(after, 'seat-0:equip').map((c) => c.instanceId)).toEqual(['w1']);
    expect(handOf(after, 'seat-0').map((c) => c.instanceId)).toEqual(expect.arrayContaining(['h1', 'h2']));
    expect(handOf(after, 'seat-0')).toHaveLength(6);
  });

  // The board shows the flip at its own beat: one public SeatTransformedEvent right after the hit, before the extra turn.
  it('logs the flip as one SeatTransformedEvent after the damage and before the extra turn', () => {
    const after = settle(table({ seats: { 'seat-0': { combinedHp: 5 } }, queue: [hit('seat-0', 2)] }));
    const log = kinds(after);
    expect(after.log.filter((e) => e.kind === 'SeatTransformedEvent')).toEqual([{ kind: 'SeatTransformedEvent', seatId: 'seat-0', maxHp: 4, hp: 4 }]);
    const at = log.indexOf('SeatTransformedEvent');
    expect(log.indexOf('DamageDealtEvent')).toBeLessThan(at);
    expect(at).toBeLessThan(log.indexOf('ExtraTurnGrantedEvent'));
    expect(at).toBeLessThan(log.indexOf('TurnAdvancedEvent'));
  });

  it('flips on HP loss too, and only once', () => {
    const once = settle(table({ seats: { 'seat-0': { combinedHp: 5 } }, queue: [{ kind: 'LoseHpEffect', seatId: 'seat-0', amount: 1 }] }));
    expect(seatOf(once, 'seat-0').maxCombinedHp).toBe(4);
    expect(extraTurns(once)).toBe(1);
    const again = settle({ ...once, log: [], resolutionQueue: [hit('seat-0', 2)] });
    expect(seatOf(again, 'seat-0').combinedHp).toBe(2);
    expect(seatOf(again, 'seat-0').maxCombinedHp).toBe(4);
    expect(seatOf(again, 'seat-0').marks?.[LUBU_FLIPPED_MARK]).toBe(1);
    expect(extraTurns(again)).toBe(0);
  });

  it('does not flip above 4 HP', () => {
    const after = settle(table({ seats: { 'seat-0': { combinedHp: 8 } }, queue: [hit('seat-0', 3)] }));
    expect(seatOf(after, 'seat-0').combinedHp).toBe(5);
    expect(seatOf(after, 'seat-0').maxCombinedHp).toBe(8);
    expect(extraTurns(after)).toBe(0);
  });

  it('never flips when a hit from 8 to 0 is not saved: Lü Bu is eliminated and the Allies win', () => {
    const after = passAll(settle(table({ seats: { 'seat-0': { combinedHp: 8 } }, queue: [hit('seat-0', 8)] })));
    expect(seatOf(after, 'seat-0').eliminated).toBe(true);
    expect(seatOf(after, 'seat-0').marks?.[LUBU_FLIPPED_MARK]).toBeUndefined();
    expect(after.result?.winningSide).toBe('ally');
    expect(after.result?.winningSeatIds.sort()).toEqual(['seat-1', 'seat-2', 'seat-3']);
    expect(kinds(after)).not.toContain('SeatRetreatedEvent');
  });

  it('flips once a Peach saves him from dying', () => {
    const dying = settle(table({ seats: { 'seat-0': { combinedHp: 1 } }, zones: { 'seat-0:hand': [card('p1', 'peach', 'heart', 3)] }, queue: [hit('seat-0', 1)] }));
    expect(dying.pendingResponse?.reason).toEqual({ kind: 'dying', seatId: 'seat-0' });
    expect(seatOf(dying, 'seat-0').maxCombinedHp).toBe(8);
    const saved = resolve(dying, { kind: 'RespondAction', seatId: 'seat-0', pendingResponseId: dying.pendingResponse!.id, cardInstanceId: 'p1' }, ctx).state;
    const lubu = seatOf(saved, 'seat-0');
    expect(lubu.maxCombinedHp).toBe(4);
    expect(lubu.marks?.[LUBU_FLIPPED_MARK]).toBe(1);
    expect(kinds(saved).indexOf('SeatSavedEvent')).toBeLessThan(kinds(saved).indexOf('ExtraTurnGrantedEvent'));
    expect(extraTurns(saved)).toBe(1);
    expect(saved.turn.ownerSeatId).toBe('seat-0');
  });

  // The flip checks where the dying check does: after each hit, a chain link included. The cut-short turn waits for
  // the queue, so the wave still passes on before Lü Bu's extra turn.
  it('flips once when fire damage to him starts an iron chain wave, and the wave still passes on', () => {
    const start = table({ seats: { 'seat-0': { combinedHp: 6, chained: true }, 'seat-2': { chained: true } }, queue: [hit('seat-0', 2, 'seat-1', 'fire')] });
    const after = settle(start);
    expect(extraTurns(after)).toBe(1);
    expect(seatOf(after, 'seat-0').maxCombinedHp).toBe(4);
    expect(seatOf(after, 'seat-2').combinedHp).toBe(1);
    expect(seatOf(after, 'seat-2').chained).toBeUndefined();
    expect(after.turn.ownerSeatId).toBe('seat-0');
  });

  it('flips once when an iron chain link reaches him', () => {
    const start = table({ seats: { 'seat-0': { combinedHp: 6, chained: true }, 'seat-3': { chained: true } }, queue: [hit('seat-3', 2, 'seat-1', 'fire')] });
    const after = settle(start);
    const log = kinds(after);
    expect(extraTurns(after)).toBe(1);
    expect(seatOf(after, 'seat-0').maxCombinedHp).toBe(4);
    expect(seatOf(after, 'seat-0').chained).toBeUndefined();
    expect(log.filter((k) => k === 'DamageDealtEvent')).toHaveLength(2);
    expect(log.lastIndexOf('DamageDealtEvent')).toBeLessThan(log.indexOf('ExtraTurnGrantedEvent'));
  });

  it('flips once when two hits in a row take him to 4 and then 2', () => {
    const after = settle(table({ seats: { 'seat-0': { combinedHp: 6 } }, queue: [hit('seat-0', 2), hit('seat-0', 2)] }));
    expect(extraTurns(after)).toBe(1);
    expect(seatOf(after, 'seat-0').combinedHp).toBe(2);
    expect(seatOf(after, 'seat-0').maxCombinedHp).toBe(4);
  });

  it('in his own turn, the extra turn replaces the current one', () => {
    const after = settle(table({ owner: 'seat-0', seats: { 'seat-0': { combinedHp: 5 } }, queue: [hit('seat-0', 1, 'seat-2')] }));
    expect(extraTurns(after)).toBe(1);
    expect(after.turn.ownerSeatId).toBe('seat-0');
    expect(after.turn.resumeAfterSeatId).toBe('seat-0');
  });
});

describe('Hulao Gate Retreat', () => {
  // Kill seat-1 (Vanguard) from 1 HP: the dying round asks only the Vanguard (no one holds a Peach), who passes.
  const killVanguard = (o: Parameters<typeof table>[0] = {}) =>
    settle(table({ ...o, seats: { 'seat-1': { combinedHp: 1 }, ...o.seats }, queue: [hit('seat-1', 1, 'seat-0')], owner: 'seat-0' }));
  const passDying = (state: GameState) => resolve(state, { kind: 'PassAction', seatId: 'seat-1', pendingResponseId: state.pendingResponse!.id }, ctx).state;

  it('retreats a dead Ally, discards all it holds, and asks a hurt Ally to draw 1 or recover 1', () => {
    const dying = killVanguard({
      seats: { 'seat-2': { combinedHp: 2 } },
      zones: { 'seat-1:hand': [card('h1')], 'seat-1:equip': [card('e1', 'qinggang-sword', 'spade', 6)], 'seat-1:judgment': [card('j1', 'starvation', 'club', 4)] },
    });
    expect(dying.pendingResponse?.reason).toEqual({ kind: 'dying', seatId: 'seat-1' });
    const asked = passDying(dying);
    // The penalty comes while the dead Ally is still in play; the Marshal at full HP drew at once.
    const choice = asked.pendingChoice!;
    expect(choice.reason).toEqual({ kind: 'death-penalty' });
    expect(choice.seatId).toBe('seat-2');
    expect(choice.options.map((o) => o.id)).toEqual(['recover', 'draw']);
    expect(asked.result).toBeNull();

    const healed = resolve(asked, { kind: 'ChooseOptionAction', seatId: 'seat-2', choiceId: choice.id, optionId: 'recover' }, ctx).state;
    expect(seatOf(healed, 'seat-2').combinedHp).toBe(3);
    expect(handOf(healed, 'seat-3')).toHaveLength(1);
    const vanguard = seatOf(healed, 'seat-1');
    expect(vanguard.eliminated).toBe(false);
    expect(vanguard.retreat).toEqual({ turnsLeft: 2 });
    for (const zone of ['hand', 'equip', 'judgment']) expect(zoneCards(healed, `seat-1:${zone}`)).toEqual([]);
    const log = kinds(healed);
    expect(log.indexOf('SeatDyingEvent')).toBeLessThan(log.indexOf('SeatDiedEvent'));
    expect(log.indexOf('ChoiceMadeEvent')).toBeLessThan(log.indexOf('SeatRetreatedEvent'));
    expect(log).not.toContain('SeatEliminatedEvent');
    expect(healed.result).toBeNull();

    const drew = resolve(asked, { kind: 'ChooseOptionAction', seatId: 'seat-2', choiceId: choice.id, optionId: 'draw' }, ctx).state;
    expect(handOf(drew, 'seat-2')).toHaveLength(1);
    expect(seatOf(drew, 'seat-2').combinedHp).toBe(2);
  });

  it('asks no retreating Ally, and draws for an Ally at full HP', () => {
    const after = passDying(killVanguard({ seats: { 'seat-3': { retreat: { turnsLeft: 1 }, combinedHp: 0 } } }));
    expect(after.pendingChoice).toBeFalsy();
    expect(handOf(after, 'seat-2')).toHaveLength(1);
    expect(handOf(after, 'seat-3')).toHaveLength(0);
    expect(seatOf(after, 'seat-1').retreat).toEqual({ turnsLeft: 2 });
  });

  it('runs the dead Ally’s own death skills (Heartbroken silences Lü Bu)', () => {
    const after = passDying(killVanguard({ seats: { 'seat-1': { combinedHp: 1, generals: { main: { generalDefinitionId: 'cai-wenji', revealed: true } } } } }));
    expect(seatOf(after, 'seat-0').silenced).toBe(true);
    expect(seatOf(after, 'seat-1').retreat).toBeDefined();
    expect(kinds(after).filter((k) => k === 'SeatSilencedEvent')).toHaveLength(1);
  });

  it('lets the dead Ally answer its own death skill’s choice while still in play (Memory), never offering itself', () => {
    const asked = passDying(killVanguard({ seats: { 'seat-1': { combinedHp: 1, generals: { main: { generalDefinitionId: 'bu-lianshi', revealed: true } } }, 'seat-2': { combinedHp: 2 } } }));
    const choice = asked.pendingChoice!;
    expect(choice.seatId).toBe('seat-1');
    expect(choice.reason.kind).toBe('ability');
    expect(getActingSeatIds(asked)).toEqual(['seat-1']);
    expect(choice.options.map((o) => o.id)).toEqual(['seat-2', 'seat-3', 'decline']);
    const given = resolve(asked, { kind: 'ChooseOptionAction', seatId: 'seat-1', choiceId: choice.id, optionId: 'seat-2' }, ctx).state;
    expect(seatOf(given, 'seat-2').combinedHp).toBe(3);
    expect(handOf(given, 'seat-2')).toHaveLength(3);
    // The death penalty follows the dead Ally's own skill, then the Retreat.
    expect(given.pendingChoice?.reason).toEqual({ kind: 'death-penalty' });
    expect(seatOf(given, 'seat-1').retreat).toBeUndefined();
  });

  it('lets Lü Bu win once the third Ally retreats', () => {
    const after = passDying(killVanguard({ seats: { 'seat-2': { retreat: { turnsLeft: 2 }, combinedHp: 0 }, 'seat-3': { retreat: { turnsLeft: 1 }, combinedHp: 0 } } }));
    expect(after.pendingChoice).toBeFalsy();
    expect(seatOf(after, 'seat-1').retreat).toBeDefined();
    expect(after.result?.winningSide).toBe('lubu');
    expect(after.result?.winningSeatIds).toEqual(['seat-0']);
  });

  // Plan Review Focus: The third Retreat lands while a chain wave is still resolving.
  it('lets Lü Bu win at once when his chained fire damage retreats the last Ally, dropping the rest of the wave', () => {
    const start = table({
      owner: 'seat-0',
      seats: {
        'seat-0': { chained: true },
        'seat-1': { combinedHp: 1, chained: true },
        'seat-2': { retreat: { turnsLeft: 2 }, combinedHp: 0 },
        'seat-3': { retreat: { turnsLeft: 1 }, combinedHp: 0 },
      },
      queue: [hit('seat-1', 1, 'seat-0', 'fire')],
    });
    const dying = settle(start);
    expect(dying.pendingResponse?.reason).toEqual({ kind: 'dying', seatId: 'seat-1' });
    const after = passDying(dying);
    expect(after.result?.winningSide).toBe('lubu');
    expect(after.result?.winningSeatIds).toEqual(['seat-0']);
    expect(seatOf(after, 'seat-1').retreat).toEqual({ turnsLeft: 2 });
    // The wave stops with the game: Lü Bu, next in it, takes no damage and stays chained.
    expect(kinds(after).filter((k) => k === 'DamageDealtEvent')).toHaveLength(1);
    expect(seatOf(after, 'seat-0').combinedHp).toBe(8);
    expect(seatOf(after, 'seat-0').chained).toBe(true);
    expect(after.pendingResponse).toBeNull();
    expect(after.pendingChoice).toBeFalsy();
  });

  // The cut-short turn waits for a response window that opens after the flip (Task 3, "Cut-short turn").
  it('cuts the turn short only after a response window opened after the flip has closed', () => {
    const start = table({
      seats: { 'seat-0': { combinedHp: 5 }, 'seat-2': { combinedHp: 1 } },
      zones: { 'seat-2:hand': [card('p1', 'peach', 'heart', 3)] },
      queue: [hit('seat-0', 1, 'seat-1'), hit('seat-2', 1, 'seat-1')],
    });
    const dying = settle(start);
    expect(seatOf(dying, 'seat-0').maxCombinedHp).toBe(4);
    expect(dying.pendingResponse?.reason).toEqual({ kind: 'dying', seatId: 'seat-2' });
    expect(dying.turn.ownerSeatId).toBe('seat-1');
    const saved = resolve(dying, { kind: 'RespondAction', seatId: 'seat-2', pendingResponseId: dying.pendingResponse!.id, cardInstanceId: 'p1' }, ctx).state;
    const log = kinds(saved);
    expect(log.indexOf('SeatSavedEvent')).toBeLessThan(log.indexOf('TurnAdvancedEvent'));
    expect(saved.turn.ownerSeatId).toBe('seat-0');
    expect(saved.turn.resumeAfterSeatId).toBe('seat-1');
    expect(extraTurns(saved)).toBe(1);
  });

  it('regroups the Ally on its third turn at full HP with 4 cards, then a normal Draw Phase', () => {
    // seat-1 retreated in Lü Bu's turn with 2 turns left; play runs on until its third turn comes up.
    let state = passDying(killVanguard());
    expect(seatOf(state, 'seat-1').retreat).toEqual({ turnsLeft: 2 });
    const turnOf = (s: GameState) => s.turn.ownerSeatId;
    const owners: string[] = [];
    for (let i = 0; i < 400 && !(turnOf(state) === 'seat-1' && state.phase === 'Play') && !state.result; i++) {
      if (owners[owners.length - 1] !== turnOf(state)) owners.push(turnOf(state));
      const seatId = getActingSeatIds(state)[0];
      const legal = getLegalActions(state, seatId, registry);
      for (const action of defaultActionsFor(state, legal, registry)) state = resolve(state, action, ctx).state;
    }
    // The Vanguard's turn is skipped twice (after Lü Bu's turns), and its third turn regroups it.
    expect(owners).toEqual(['seat-0', 'seat-2', 'seat-3', 'seat-0', 'seat-2', 'seat-3', 'seat-0']);
    expect(state.turn.ownerSeatId).toBe('seat-1');
    const vanguard = seatOf(state, 'seat-1');
    const printed = registry.generals.get(vanguard.generals!.main.generalDefinitionId)!.maxHp;
    expect(vanguard.retreat).toBeUndefined();
    expect(vanguard.maxCombinedHp).toBe(printed);
    expect(vanguard.combinedHp).toBe(printed);
    expect(handOf(state, 'seat-1')).toHaveLength(6);
    expect(kinds(state)).toContain('SeatRegroupedEvent');
  });

  it('restores max HP on Regroup after a death by max HP reaching 0', () => {
    const dead = settle(table({ owner: 'seat-0', queue: [{ kind: 'ReduceMaxHpEffect', seatId: 'seat-1', amount: 3 }] }));
    expect(seatOf(dead, 'seat-1').retreat).toEqual({ turnsLeft: 2 });
    expect(seatOf(dead, 'seat-1').maxCombinedHp).toBe(0);
    // Its third turn comes up next.
    const due = settle({ ...dead, phase: 'End', seats: dead.seats.map((s) => (s.id === 'seat-1' ? { ...s, retreat: { turnsLeft: 0 } } : s)) });
    const vanguard = seatOf(due, 'seat-1');
    const printed = registry.generals.get(vanguard.generals!.main.generalDefinitionId)!.maxHp;
    expect(due.turn.ownerSeatId).toBe('seat-1');
    expect(vanguard.retreat).toBeUndefined();
    expect(vanguard.maxCombinedHp).toBe(printed);
    expect(vanguard.combinedHp).toBe(printed);
  });
});
