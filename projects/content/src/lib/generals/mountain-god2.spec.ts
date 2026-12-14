import type { GameState } from 'engine';
import { card, harness, table, TableOptions } from './skills.testing';
import { peachLockedTo } from '../shared/abilities';
import { registry } from './skills.testing';

const h = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const sima = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) => table(cards, { generals: at('seat-a', 'god-sima-yi'), ...o });
const marks = (s: GameState, id = 'seat-a') => s.seats.find((x) => x.id === id)!.marks ?? {};
const withEndure = (s: GameState, n: number, extra: Record<string, number> = {}): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === 'seat-a' ? { ...x, marks: { ...(x.marks ?? {}), endurance: n, ...extra } } : x)) });
const hit = (s: GameState, amount: number) =>
  h.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount, nature: 'normal', cause: { skillId: 'test' } } } as never]);

describe('God Sima Yi — Command to Endure', () => {
  it('a token for each unit of damage he takes', () => {
    expect(marks(hit(sima(), 2))['endurance']).toBe(2);
  });

  it('a token for each card he discards in his Discard Phase', () => {
    const six = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].map((n) => card(n, 'shan', 'heart'));
    let s = sima({ 'seat-a:hand': six }, { phase: 'Discard', hp: { 'seat-a': 4 } });
    s = h.act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: 'x1' });
    s = h.act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: 'x2' });
    expect(marks(s)['endurance']).toBe(2);
  });
});

describe('God Sima Yi — Promotion', () => {
  const starting = (n: number) => h.settle(withEndure(sima({}, { owner: 'seat-d', phase: 'End', maxHp: { 'seat-a': 4 } }), n));

  it('awakens at the start of his turn with more than 3 tokens: Max HP down 1, the four skills gained with a cost', () => {
    const s = starting(4);
    expect(s.seats.find((x) => x.id === 'seat-a')!.maxCombinedHp).toBe(3);
    expect(marks(s)['awakened:promotion']).toBe(1);
    expect(s.seats.find((x) => x.id === 'seat-a')!.gainedSkills?.map((g) => g.skillId).sort()).toEqual(['devil', 'exile', 'gathering-wisdom', 'reconsider']);
    expect(s.seats.find((x) => x.id === 'seat-a')!.gainedSkills!.every((g) => g.payToken === 'endurance')).toBe(true);
  });

  it('does not awaken with 3 tokens', () => {
    expect(marks(starting(3))['awakened:promotion']).toBeUndefined();
  });

  it('a gained skill costs a token per use: Reconsider is offered with a token and spends it, and is not offered without', () => {
    const base = withEndure(sima({ 'seat-a:hand': [card('h1', 'sha', 'club', 3)], drawPile: [card('d1', 'shan', 'heart', 2), card('d2', 'shan', 'heart', 3)] }), 1);
    const gained = { ...base, seats: base.seats.map((x) => (x.id === 'seat-a' ? { ...x, gainedSkills: [{ slot: 'main' as const, skillId: 'reconsider', payToken: 'endurance' }] } : x)) };
    const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'reconsider');
    expect(offered(gained)).toBe(true);
    const used = h.select(h.useSkill(gained, 'seat-a', 'reconsider'), 'h1');
    expect(marks(used)['endurance']).toBe(0);
    expect(offered(withEndure(gained, 0))).toBe(false);
  });
});

describe('God Sima Yi — Complete Kill by the turn', () => {
  it('pays a token at the start of his turn: only he and the dying seat can use Peach that turn', () => {
    const awake = withEndure(sima({}, { owner: 'seat-d', phase: 'End' }), 2, { 'awakened:promotion': 1 });
    let s = h.settle(awake);
    expect(s.pendingChoice).toBeTruthy();
    s = h.use(s);
    expect(marks(s)['endurance']).toBe(1);
    expect(peachLockedTo(s, registry)).toBe('seat-a');
  });
});

describe('God Sima Yi — Breaking Links', () => {
  const kill = (killer: string) => {
    const base = sima();
    const zeroed = { ...base, seats: base.seats.map((x) => (x.id === 'seat-b' ? { ...x, combinedHp: 0 } : x)) };
    const asked = h.run(zeroed, [{ kind: 'DyingEffect', seatId: 'seat-b', order: ['seat-b'], rescueCardIds: { any: [], self: [] }, entering: true, killerSeatId: killer } as never]);
    return h.pass(asked);
  };

  it('after he kills another seat he may take an extra turn', () => {
    const s = kill('seat-a');
    expect(s.seats.find((x) => x.id === 'seat-b')!.eliminated).toBe(true);
    expect(s.pendingChoice).toBeTruthy();
    expect(h.use(s).log.some((e) => e.kind === 'ExtraTurnGrantedEvent')).toBe(true);
  });

  it('is not offered when another seat made the kill', () => {
    expect(kill('seat-c').pendingChoice).toBeFalsy();
  });
});
