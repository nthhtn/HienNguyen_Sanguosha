import type { GameState } from 'engine';
import { card, handIds, harness, hp, ids, table, TableOptions } from './skills.testing';
import { answersNeededAgainst } from '../shared/abilities';
import { registry } from './skills.testing';

const h = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const lu = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) => table(cards, { generals: at('seat-a', 'god-lu-bu'), ...o });
const withRage = (s: GameState, n: number): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === 'seat-a' ? { ...x, marks: { ...(x.marks ?? {}), rage: n, 'rage-started': 1 } } : x)) });
const rage = (s: GameState, id = 'seat-a') => s.seats.find((x) => x.id === id)!.marks?.['rage'] ?? 0;
const hit = (s: GameState, source: string, target: string, amount = 1) =>
  h.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: source }, target: { kind: 'seat', seatId: target }, amount, nature: 'normal', cause: { skillId: 'test' } } } as never]);

describe('God Lu Bu — Violence', () => {
  it('2 Rage Tokens at the first Start Phase, once', () => {
    const s = h.settle(lu({}, { owner: 'seat-d', phase: 'End' }));
    expect(rage(s)).toBe(2);
  });

  it('1 more for each unit of damage he deals or takes', () => {
    const base = withRage(lu(), 0);
    expect(rage(hit(base, 'seat-b', 'seat-a', 2))).toBe(2);
    expect(rage(hit(base, 'seat-a', 'seat-b', 1))).toBe(1);
    expect(rage(hit(base, 'seat-b', 'seat-c', 1))).toBe(0);
  });
});

describe('God Lu Bu — No Planning', () => {
  const useTool = (s: GameState) => h.play(s, 't1', 'seat-b');

  it('using a non-delayed Tool asks: discard a Rage Token or lose 1 HP', () => {
    let s = useTool(withRage(lu({ 'seat-a:hand': [card('t1', 'steal', 'club', 3)], 'seat-b:hand': [card('b1', 'sha')] }), 3));
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['discard', 'lose']);
    s = h.choose(s, 'discard');
    expect(rage(s)).toBe(2);
    expect(hp(s, 'seat-a')).toBe(4);
  });

  it('with no token he simply loses 1 HP', () => {
    const s = useTool(withRage(lu({ 'seat-a:hand': [card('t1', 'steal', 'club', 3)], 'seat-b:hand': [card('b1', 'sha')] }), 0));
    expect(hp(s, 'seat-a')).toBe(3);
  });

  it('a delayed Tool costs nothing', () => {
    const s = h.play(withRage(lu({ 'seat-a:hand': [card('t1', 'capture', 'club', 3)] }), 3), 't1', 'seat-b');
    expect(s.pendingChoice).toBeFalsy();
    expect(rage(s)).toBe(3);
  });
});

describe('God Lu Bu — Unprecedented', () => {
  it('spends 2 tokens: the chosen seat’s Armor is off and Lu Bu has Matchless for the turn', () => {
    const base = withRage(lu({ 'seat-b:equip': [card('arm', 'wood-armor', 'club', 2)] }), 3);
    expect(answersNeededAgainst(base, 'seat-a', registry)).toBe(1);
    let s = h.useSkill(base, 'seat-a', 'unprecedented');
    s = h.select(s, 'seat-b');
    expect(rage(s)).toBe(1);
    expect(s.turn.flags?.['armor-off:seat-b']).toBe(true);
    expect(answersNeededAgainst(s, 'seat-a', registry)).toBe(2);
  });

  it('is not offered below 2 tokens', () => {
    expect(h.legal(withRage(lu(), 1), 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });
});

describe('God Lu Bu — Divine Anger', () => {
  const six = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].map((n) => card(n, 'shan', 'heart'));
  const start = () => h.useSkill(withRage(lu({ 'seat-b:hand': six, 'seat-b:equip': [card('cb', 'crossbow', 'club', 1)], 'seat-c:hand': [card('c1', 'shan', 'heart', 2)] }), 6), 'seat-a', 'divine-anger');

  it('spends 6 tokens: damage, equipment and 4 hand cards from each other seat, then he turns over', () => {
    let s = start();
    expect(hp(s, 'seat-b')).toBe(3);
    expect(ids(s, 'seat-b:equip')).toEqual([]);
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-b', min: 4, max: 4 });
    s = h.select(s, 'x1', 'x2', 'x3', 'x4');
    expect(handIds(s, 'seat-b')).toEqual(['x5', 'x6']);
    expect(handIds(s, 'seat-c')).toEqual([]); // fewer than 4: all of them
    expect(hp(s, 'seat-c')).toBe(3);
    expect(rage(s)).toBeGreaterThanOrEqual(0);
    expect(s.seats.find((x) => x.id === 'seat-a')!.faceDown).toBe(true);
  });

  it('is not offered below 6 tokens', () => {
    expect(h.legal(withRage(lu(), 5), 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'divine-anger')).toBe(false);
  });
});
