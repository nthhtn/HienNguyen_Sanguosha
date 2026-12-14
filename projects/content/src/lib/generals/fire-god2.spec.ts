import type { GameState } from 'engine';
import { card, handIds, harness, hp, ids, table, TableOptions } from './skills.testing';

const h = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const zhuge = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) => table(cards, { generals: at('seat-a', 'god-zhuge-liang'), ...o });
const stars = (n: number) => Array.from({ length: n }, (_, i) => card(`s${i + 1}`, 'shan', 'spade', i + 1));
const hit = (s: GameState, nature: 'fire' | 'thunder' | 'normal', target = 'seat-b') =>
  h.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-c' }, target: { kind: 'seat', seatId: target }, amount: 1, nature, cause: { skillId: 'test' } } } as never]);
// seat-a's End Phase begins.
const ending = (cards: Record<string, ReturnType<typeof card>[]>) => h.settle(zhuge(cards, { phase: 'Discard' }));
void ending; void handIds; void ids;

describe('God Zhuge Liang — Seven Stars', () => {
  it('Stars stay out of the hand and are masked for other seats', () => {
    const s = zhuge({ 'seat-a:stars': stars(3) });
    const zone = s.zones.find((z) => z.id === 'seat-a:stars')!;
    expect(zone.secret).toBe(true);
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('exchanges chosen hand cards for as many Stars after the Draw Phase', () => {
    let s = h.settle(zhuge({ 'seat-a:hand': [card('h1', 'sha', 'club', 3), card('h2', 'sha', 'club', 4)], 'seat-a:stars': stars(3) }, { phase: 'Draw' }));
    expect(s.pendingChoice).toBeTruthy();
    s = h.use(s);
    s = h.select(s, 'h1');
    s = h.select(s, 's2');
    expect(handIds(s, 'seat-a').sort()).toEqual(['h2', 's2']);
    expect(ids(s, 'seat-a:stars').sort()).toEqual(['h1', 's1', 's3']);
  });
});

describe('God Zhuge Liang — the End Phase', () => {
  const ended = () => h.act(zhuge({ 'seat-a:stars': stars(3) }, { phase: 'Play' }), { kind: 'EndPhaseAction', seatId: 'seat-a' });

  it('Fierce Wind: asks, costs a chosen Star, marks the chosen seat', () => {
    let s = ended();
    expect(s.pendingChoice).toBeTruthy();
    s = h.use(s);
    s = h.select(s, 's1');
    s = h.choose(s, 'seat-b');
    expect(ids(s, 'discardPile')).toContain('s1');
    expect(s.seats.find((x) => x.id === 'seat-b')!.marks?.['fierce-wind:seat-a']).toBe(1);
  });

  it('Heavy Fog: a Star for each chosen seat, then they are marked; declining Wind still offers Fog', () => {
    let s = h.decline(ended());
    expect(s.pendingChoice).toBeTruthy();
    s = h.use(s);
    s = h.select(s, 'seat-b', 'seat-c');
    s = h.select(s, 's1', 's2');
    expect(ids(s, 'discardPile').sort()).toEqual(['s1', 's2']);
    expect(s.seats.find((x) => x.id === 'seat-c')!.marks?.['heavy-fog:seat-a']).toBe(1);
  });
});

describe('God Zhuge Liang — Fierce Wind and Heavy Fog', () => {
  it('Fierce Wind: fire damage to the marked seat is 1 more, other damage is not', () => {
    const base = zhuge({ 'seat-a:stars': stars(2) }, { hp: { 'seat-b': 4 } });
    const marked = { ...base, seats: base.seats.map((x) => (x.id === 'seat-b' ? { ...x, marks: { 'fierce-wind:seat-a': 1 } } : x)) };
    expect(hp(hit(marked, 'fire'), 'seat-b')).toBe(2);
    expect(hp(hit(marked, 'normal'), 'seat-b')).toBe(3);
  });

  it('Heavy Fog: every damage but thunder is prevented for a marked seat', () => {
    const base = zhuge({ 'seat-a:stars': stars(2) }, { hp: { 'seat-b': 4 } });
    const marked = { ...base, seats: base.seats.map((x) => (x.id === 'seat-b' ? { ...x, marks: { 'heavy-fog:seat-a': 1 } } : x)) };
    expect(hp(hit(marked, 'fire'), 'seat-b')).toBe(4);
    expect(hp(hit(marked, 'normal'), 'seat-b')).toBe(4);
    expect(hp(hit(marked, 'thunder'), 'seat-b')).toBe(3);
  });
});
