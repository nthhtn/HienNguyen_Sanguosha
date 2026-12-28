import { cardsOverHandLimit } from 'engine';
import type { Action, GameState } from 'engine';
import { card, handIds, harness, hp, ids, kwMode, registry, table, TableOptions } from '../generals/skills.testing';

// Cards under a Treasure are used as if in hand, and are never hand cards otherwise.
const h = harness();
const kw = harness(kwMode);

const at = (cards: Parameters<typeof table>[0], o: TableOptions = {}) => table(cards, { ...o, treasures: true });
const under = { 'seat-a:treasure': [card('s', 'sha')] };
const scorcher = card('sk', 'sky-scorcher', 'diamond', 12);
const guanYu: TableOptions = { generals: { 'seat-a': ['guan-yu', 'filler-dong-zhuo'] } };

const offeredPlays = (s: GameState, cardInstanceId: string) =>
  h.legal(s, 'seat-a').filter((a): a is Extract<Action, { kind: 'PlayCardAction' }> => a.kind === 'PlayCardAction' && a.cardInstanceId === cardInstanceId);
const offeredConversions = (s: GameState) =>
  h.legal(s, 'seat-a').filter((a): a is Extract<Action, { kind: 'UseConversionAction' }> => a.kind === 'UseConversionAction');

describe('cards under a Treasure', () => {
  it('plays a card from under a Treasure', () => {
    const start = at(under);
    expect(offeredPlays(start, 's').length).toBeGreaterThan(0);
    const s = h.play(start, 's', 'seat-b');
    expect(ids(s, 'seat-a:treasure')).toEqual([]);
    expect(s.turn.cardPlays).toEqual({ sha: 1 });
  });

  it('never offers it for discard, nor counts it toward the limit', () => {
    const s = at({ ...under, 'seat-a:hand': [card('h', 'peach')] }, { phase: 'Discard', hp: { 'seat-a': 0 } });
    expect(cardsOverHandLimit(s, 'seat-a', registry)).toBe(1);
    expect(h.legal(s, 'seat-a')).toEqual([{ kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: 'h' }]);
    expect(() => h.act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: 's' })).toThrow();
  });

  it('refuses another seat’s card', () => {
    expect(() => h.play(at({ 'seat-b:treasure': [card('s', 'sha')] }), 's', 'seat-b')).toThrow('does not hold card');
  });

  it('answers a Slash with a Dodge', () => {
    let s = h.play(at({ 'seat-a:hand': [card('a', 'sha')], 'seat-b:treasure': [card('d', 'shan')] }), 'a', 'seat-b');
    expect(h.legal(s, 'seat-b')).toContainEqual(expect.objectContaining({ kind: 'RespondAction', cardInstanceId: 'd' }));
    s = h.respond(s, 'd');
    expect(ids(s, 'seat-b:treasure')).toEqual([]);
    expect(hp(s, 'seat-b')).toBe(4);
  });

  it('saves its dying holder with a Peach', () => {
    let s = kw.play(at({ 'seat-a:hand': [card('a', 'sha')], 'seat-b:treasure': [card('p', 'peach')] }, { hp: { 'seat-b': 1 } }), 'a', 'seat-b');
    s = kw.pass(s);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    s = kw.respond(s, 'p');
    expect(hp(s, 'seat-b')).toBe(1);
    expect(ids(s, 'seat-b:treasure')).toEqual([]);
  });

  it('asks another seat holding a Peach to save the dying one', () => {
    let s = kw.play(at({ 'seat-a:hand': [card('a', 'sha')], 'seat-c:treasure': [card('p', 'peach')] }, { hp: { 'seat-b': 1 } }), 'a', 'seat-b');
    s = kw.pass(s);
    // The dying seat is asked whatever it holds; pass until the holder's turn.
    while (s.pendingResponse && s.pendingResponse.respondingSeatId !== 'seat-c') s = kw.pass(s);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-c');
    s = kw.respond(s, 'p');
    expect(hp(s, 'seat-b')).toBe(1);
  });

  it('opens the Wuxie window for its holder', () => {
    let s = h.play(at({ 'seat-a:hand': [card('t', 'draw-two')], 'seat-b:treasure': [card('w', 'wuxie')] }), 't');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    s = h.respond(s, 'w');
    expect(ids(s, 'seat-b:treasure')).toEqual([]);
  });

  it('converts a red card into a Slash with Fighting Saint', () => {
    const start = at({ 'seat-a:treasure': [card('r', 'peach', 'heart')] }, guanYu);
    const selecting = h.convert(start, 'seat-a', 'fighting-saint', 'seat-b');
    expect(selecting.pendingSelection?.eligibleIds).toEqual(['r']);
    const s = h.select(selecting, 'r');
    expect(ids(s, 'seat-a:treasure')).toEqual([]);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    expect(hp(h.pass(s), 'seat-b')).toBe(3);
  });

  it('never steals from under a Treasure', () => {
    const s = at({ 'seat-a:hand': [card('st', 'steal')], 'seat-b:treasure': [card('s', 'sha')], 'seat-c:hand': [card('c', 'shan')] }, { generals: { 'seat-a': ['huang-yueying', 'filler-dong-zhuo'] } });
    expect(offeredPlays(s, 'st').flatMap((a) => a.targets)).toEqual([{ kind: 'seat', seatId: 'seat-c' }]);
  });

  describe('with Sky Scorcher', () => {
    const worn = { 'seat-a:equip': [scorcher] };

    it('gives no extra targets to a Slash from under a Treasure', () => {
      const s = at({ ...under, ...worn, 'seat-a:hand': [card('h', 'peach')] });
      expect(offeredPlays(s, 's').length).toBeGreaterThan(0);
      expect(offeredPlays(s, 's').filter((a) => a.pickTargets)).toEqual([]);
      expect(() => h.play(s, 's', 'seat-b', 'seat-c')).toThrow();
    });

    it('gives no extra targets to a card converted from under a Treasure', () => {
      const s = at({ ...worn, 'seat-a:hand': [card('h', 'shan')], 'seat-a:treasure': [card('r', 'peach', 'heart')] }, guanYu);
      expect(offeredConversions(s).length).toBeGreaterThan(0);
      expect(offeredConversions(s).filter((a) => a.pickTargets)).toEqual([]);
    });

    it('keeps the extra targets for the only real hand card', () => {
      const s = at({ ...worn, 'seat-a:hand': [card('a', 'sha')], 'seat-a:treasure': [card('s', 'sha')] });
      expect(offeredPlays(s, 'a').some((a) => a.pickTargets)).toBe(true);
      expect(offeredPlays(s, 's').some((a) => a.pickTargets)).toBe(false);
      expect(handIds(h.play(s, 'a', 'seat-b', 'seat-c'), 'seat-a')).toEqual([]);
    });

    it('allows several targets only with the real last card of a conversion', () => {
      const s = at({ ...worn, 'seat-a:hand': [card('a', 'peach', 'heart')], 'seat-a:treasure': [card('r', 'peach', 'heart')] }, guanYu);
      const template = offeredConversions(s).find((a) => a.pickTargets)!;
      const selecting = h.act(s, { ...template, targets: [{ kind: 'seat', seatId: 'seat-b' }, { kind: 'seat', seatId: 'seat-c' }] });
      expect(selecting.pendingSelection?.eligibleIds).toEqual(['a']);
      expect(() => h.select(selecting, 'r')).toThrow();
    });
  });
});
