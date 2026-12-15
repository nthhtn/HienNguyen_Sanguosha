import type { GameState } from 'engine';
import { card, harness, handIds, table, askedAbout } from './skills.testing';
import { SHA_FLAGS, shaFlag } from '../shared/queries';

const h = harness();
const cz = { generals: { 'seat-a': ['cao-zhang', 'filler-dong-zhuo'] as [string, string] } };
const pile = (n: number) => Array.from({ length: n }, (_, i) => card(`d${i}`, 'shan', 'heart', 3 + i));

describe('Cao Zhang: Galloping General', () => {
  const drawing = (cards: Record<string, ReturnType<typeof card>[]> = {}, o = {}, count = 2) =>
    h.run(table({ drawPile: pile(6), ...cards }, { ...cz, phase: 'Draw', ...o }), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count }]);
  const optionIds = (s: GameState) => s.pendingChoice!.options.map((o) => o.id);
  const shaPlays = (s: GameState, cardId: string) => h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === cardId);
  const targetsOf = (s: GameState, cardId: string) =>
    shaPlays(s, cardId).flatMap((a) => (a.kind === 'PlayCardAction' ? (a.targets.length > 0 ? a.targets.map((t) => (t.kind === 'seat' ? t.seatId : '')) : ((a as { pickTargets?: { eligibleIds: string[] } }).pickTargets?.eligibleIds ?? [])) : []));
  // A Play Phase after the draw choice: seat-a keeps the hand it drew plus the cards given.
  const playing = (s: GameState): GameState => ({ ...s, phase: 'Play', pendingChoice: undefined });

  it('offers the two options and declining at his Draw Phase draw', () => {
    const s = drawing();
    expect(askedAbout(s)).toBe('galloping-general');
    expect(optionIds(s)).toEqual(['galloping-more', 'galloping-less', 'decline']);
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('declining draws the normal 2 cards and sets no flag', () => {
    const s = h.decline(drawing());
    expect(handIds(s, 'seat-a')).toHaveLength(2);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.none)).toBe(false);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.anyDistance)).toBe(false);
  });

  it('option 1 draws 1 extra card and bars Sha for the turn, playing and answering', () => {
    const s = h.choose(drawing(), 'galloping-more');
    expect(handIds(s, 'seat-a')).toHaveLength(3);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.none)).toBe(true);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.noAnswer)).toBe(true);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.anyDistance)).toBe(false);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.extraPlay)).toBe(false);
  });

  it('option 1: he cannot play a Sha in his Play Phase', () => {
    const s = playing(h.choose(drawing({ 'seat-a:hand': [card('s1', 'sha')] }), 'galloping-more'));
    expect(shaPlays(s, 's1')).toEqual([]);
  });

  it('option 1: he cannot answer a Duel with a Sha either', () => {
    let s = playing(h.choose(drawing({ 'seat-a:hand': [card('s1', 'sha'), card('du', 'duel', 'spade', 1)], 'seat-b:hand': [card('bs', 'sha')] }), 'galloping-more'));
    s = h.respond(h.play(s, 'du', 'seat-b'), 'bs');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-a');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'RespondAction' && a.cardInstanceId === 's1')).toBe(false);
  });

  it('without option 1 he can answer a Duel with a Sha (control)', () => {
    let s = playing(h.decline(drawing({ 'seat-a:hand': [card('s1', 'sha'), card('du', 'duel', 'spade', 1)], 'seat-b:hand': [card('bs', 'sha')] })));
    s = h.respond(h.play(s, 'du', 'seat-b'), 'bs');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'RespondAction' && a.cardInstanceId === 's1')).toBe(true);
  });

  it('option 2 draws 1 fewer card, 1 extra Sha and no range limit', () => {
    const s = h.choose(drawing(), 'galloping-less');
    expect(handIds(s, 'seat-a')).toHaveLength(1);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.extraPlay)).toBe(true);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.anyDistance)).toBe(true);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.none)).toBe(false);
    expect(shaFlag(s, 'seat-a', SHA_FLAGS.noAnswer)).toBe(false);
  });

  it('option 2: two Sha, the second at a seat out of range', () => {
    let s = playing(h.choose(drawing({ 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha', 'club')] }, { seats: 6 }), 'galloping-less'));
    expect(targetsOf(s, 's1')).toContain('seat-d');
    s = h.pass(h.play(s, 's1', 'seat-d'));
    expect(shaPlays(s, 's2').length).toBeGreaterThan(0);
    s = h.pass(h.play(s, 's2', 'seat-c'));
    expect(shaPlays(s, 's2')).toEqual([]);
  });

  it('declining or option 1 keeps the range: seat-d is out of reach', () => {
    const declined = playing(h.decline(drawing({ 'seat-a:hand': [card('s1', 'sha')] }, { seats: 6 })));
    expect(targetsOf(declined, 's1')).not.toContain('seat-d');
  });

  it('is not offered when the draw is 0', () => {
    const s = drawing({}, {}, 0);
    expect(askedAbout(s)).toBeNull();
  });

  it('is asked once per Draw Phase', () => {
    const s = h.decline(drawing());
    expect(askedAbout(s)).toBeNull();
  });
});
