import type { GameState } from 'engine';
import { abilityLog, askedAbout, card, harness, handIds, ids, table } from './skills.testing';

const h = harness();
const gy = { generals: { 'seat-a': ['gu-yong', 'filler-dong-zhuo'] as [string, string] } };
const pile = [card('t1', 'shan', 'club', 2), card('t2', 'shan', 'club', 3), card('t3', 'shan', 'club', 4), card('t4', 'shan', 'club', 5)];

describe('Gu Yong: Cautious Action', () => {
  const cards = { 'seat-a:hand': [card('a1', 'sha'), card('a2', 'shan')], 'seat-a:equip': [card('w1', 'crossbow')], drawPile: pile };

  it('discards 2 cards, equipment included, and draws 1', () => {
    let s = h.useSkill(table(cards, gy), 'seat-a', 'cautious-action');
    expect(s.pendingSelection!.eligibleIds).toEqual(['a1', 'a2', 'w1']);
    s = h.select(s, 'a1', 'w1');
    expect(handIds(s, 'seat-a')).toEqual(['a2', 't1']);
    expect(ids(s, 'discardPile').sort()).toEqual(['a1', 'w1']);
  });

  it('can be used again in the same Play Phase', () => {
    let s = h.select(h.useSkill(table(cards, gy), 'seat-a', 'cautious-action'), 'a1', 'a2');
    s = h.select(h.useSkill(s, 'seat-a', 'cautious-action'), 'w1', 't1');
    expect(handIds(s, 'seat-a')).toEqual(['t2']);
  });

  it('is not offered with fewer than 2 cards', () => {
    const s = table({ 'seat-a:hand': [card('a1', 'sha')] }, gy);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });
});

describe('Gu Yong: Uphold Unity', () => {
  const red = [card('r1', 'sha', 'heart'), card('r2', 'shan', 'diamond')];
  const ended = (hand: ReturnType<typeof card>[]) => h.act(table({ 'seat-a:hand': hand, drawPile: pile }, gy), { kind: 'EndPhaseAction', seatId: 'seat-a' });
  const shown = (s: GameState) => s.log.filter((e) => e.kind === 'CardShownEvent').length;

  it('is asked when his End Phase begins, and declining shows nothing', () => {
    const s = ended(red);
    expect(askedAbout(s)).toBe('uphold-unity');
    const declined = h.decline(s);
    expect(shown(declined)).toBe(0);
  });

  it('a hand of one colour: up to that many seats draw 1, himself included', () => {
    let s = h.use(ended(red));
    expect(s.pendingSelection!.max).toBe(2);
    s = h.select(s, 'seat-a', 'seat-c');
    expect(handIds(s, 'seat-a')).toEqual(['r1', 'r2', 't1']);
    expect(handIds(s, 'seat-c')).toEqual(['t2']);
    expect(shown(s)).toBe(2);
  });

  it('a mixed hand is shown and nobody draws', () => {
    const s = h.use(ended([card('r1', 'sha', 'heart'), card('b1', 'shan', 'spade')]));
    expect(s.pendingSelection).toBeFalsy();
    expect(shown(s)).toBe(2);
    expect(abilityLog(s).length).toBeGreaterThan(0);
  });

  it('is not asked with an empty hand', () => {
    expect(askedAbout(ended([]))).toBeNull();
  });
});
