import type { GameState } from 'engine';
import { card, harness, hp, handIds, ids, kwMode, table, askedAbout } from './skills.testing';
import { discardMoves } from '../shared/skills';

const h = harness();
// Dying rounds are the mode's: Guozhan's triggers, never ending the game, stand in for them.
const hk = harness(kwMode);
const cz = { 'seat-a': ['cao-zhi', 'filler-dong-zhuo'] as [string, string] };
const poolIds = (s: GameState) => ids(s, 'discardPile');
const faceDown = (s: GameState, seatId = 'seat-a') => !!s.seats.find((x) => x.id === seatId)!.faceDown;
const turnedDown = (s: GameState, seatId = 'seat-a'): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, faceDown: true as const } : x)) });
const eliminated = (s: GameState, seatId: string): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, eliminated: true } : x)) });
const club = (id: string, rank = 7) => card(id, 'sha', 'club', rank);
const heart = (id: string) => card(id, 'sha', 'heart');
// seat-b discards `cardIds` (a skill cost, say), through the shared discard step.
const discards = (s: GameState, ...cardIds: string[]) => h.run(s, discardMoves(s, cardIds));

describe('Cao Zhi: Fallen Bloom', () => {
  const start = (cards: Record<string, ReturnType<typeof club>[]>, o = {}) => table(cards, { generals: cz, ...o });

  it('asks when another seat discards a club card, and taking it puts it in his hand', () => {
    let s = discards(start({ 'seat-b:hand': [club('c1')] }), 'c1');
    expect(askedAbout(s)).toBe('fallen-bloom');
    s = h.use(s);
    expect(handIds(s, 'seat-a')).toEqual(['c1']);
    expect(poolIds(s)).toEqual([]);
  });

  it('declining leaves the card in the discard pile', () => {
    const s = h.decline(discards(start({ 'seat-b:hand': [club('c1')] }), 'c1'));
    expect(poolIds(s)).toEqual(['c1']);
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('does not ask for a card that is not a club', () => {
    const s = discards(start({ 'seat-b:hand': [heart('r1')] }), 'r1');
    expect(askedAbout(s)).toBeNull();
    expect(poolIds(s)).toEqual(['r1']);
  });

  it('does not ask for a card he discards himself', () => {
    const s = discards(start({ 'seat-a:hand': [club('c1')] }), 'c1');
    expect(askedAbout(s)).toBeNull();
  });

  it('asks once for a batch and takes every club card of it, not the others', () => {
    let s = discards(start({ 'seat-b:hand': [club('c1'), heart('r1'), club('c2', 9)] }), 'c1', 'r1', 'c2');
    expect(askedAbout(s)).toBe('fallen-bloom');
    s = h.use(s);
    expect(handIds(s, 'seat-a').sort()).toEqual(['c1', 'c2']);
    expect(poolIds(s)).toEqual(['r1']);
    expect(askedAbout(s)).toBeNull();
  });

  it('takes a club card from a dead seat\'s cards, once for the whole zone', () => {
    const base = eliminated(start({ 'seat-b:hand': [club('c1'), club('c2', 9)] }), 'seat-b');
    let s = h.run(base, [{ kind: 'DiscardZoneEffect', zoneId: 'seat-b:hand' }]);
    expect(askedAbout(s)).toBe('fallen-bloom');
    s = h.use(s);
    expect(handIds(s, 'seat-a').sort()).toEqual(['c1', 'c2']);
  });

  it('does not take a card another seat used, a converted one included', () => {
    const base = start({ 'seat-b:hand': [club('c1')] }, { owner: 'seat-b' });
    const s = h.play(base, 'c1', 'seat-c');
    expect(askedAbout(s)).toBeNull();
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('does not take cards used in a Compete (shown, then discarded)', () => {
    const base = start({ 'seat-b:hand': [club('c1')], 'seat-c:hand': [club('c2', 9)] });
    const s = h.run(base, [
      { kind: 'ShowCardEffect', seatId: 'seat-b', cardInstanceId: 'c1' },
      { kind: 'ShowCardEffect', seatId: 'seat-c', cardInstanceId: 'c2' },
      ...discardMoves(base, ['c1', 'c2']),
    ]);
    expect(askedAbout(s)).toBeNull();
  });

  it('takes a club judgment card of another seat, not of his own', () => {
    const judge = (s: GameState, seatId: string) =>
      h.run(s, [{ kind: 'JudgeEffect', seatId, reader: { kind: 'skill', owner: { kind: 'general', seatId, slot: 'main', skillId: 'none' } } }]);
    const base = start({ drawPile: [club('j1')] });
    expect(askedAbout(judge(base, 'seat-b'))).toBe('fallen-bloom');
    expect(askedAbout(judge(base, 'seat-a'))).toBeNull();
  });

  it('works while he is face down, and not once he is eliminated', () => {
    const base = start({ 'seat-b:hand': [club('c1')] });
    expect(askedAbout(discards(turnedDown(base), 'c1'))).toBe('fallen-bloom');
    expect(askedAbout(discards(eliminated(base, 'seat-a'), 'c1'))).toBeNull();
  });
});

describe('Cao Zhi: Wine Poems, flipping to use Wine', () => {
  const start = (o: Record<string, unknown> = {}) => table({ 'seat-a:hand': [card('h1', 'sha', 'heart')] }, { generals: cz, ...o });

  it('is offered in his Play Phase while face up, and uses a Wine with no card: face down, next Sha boosted, hand unchanged', () => {
    const s = h.convert(start(), 'seat-a', 'wine-poems');
    expect(faceDown(s)).toBe(true);
    expect(s.turn.flags?.['wine']).toBe(true);
    expect(s.turn.cardPlays).toEqual({ wine: 1 });
    expect(handIds(s, 'seat-a')).toEqual(['h1']);
  });

  it('is not offered while face down', () => {
    expect(() => h.convert(turnedDown(start()), 'seat-a', 'wine-poems')).toThrow('not offered');
  });

  it('counts toward the once-per-turn Wine limit, and a Wine already used this turn blocks it', () => {
    const s = h.convert(start(), 'seat-a', 'wine-poems');
    expect(() => h.convert({ ...s, seats: s.seats.map((x) => ({ ...x, faceDown: undefined })) } as GameState, 'seat-a', 'wine-poems')).toThrow('not offered');
    const used = start({ flags: { wine: true } });
    const spent: GameState = { ...used, turn: { ...used.turn, cardPlays: { wine: 1 } } };
    expect(() => h.convert(spent, 'seat-a', 'wine-poems')).toThrow('not offered');
  });

  it('saves him in his own dying round: he turns face down and recovers 1 HP, with no turn limit', () => {
    const dying = hk.run(start({ hp: { 'seat-a': 1 } }), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
    expect(dying.pendingResponse?.respondingSeatId).toBe('seat-a');
    const saved = hk.convert(dying, 'seat-a', 'wine-poems');
    expect(hp(saved, 'seat-a')).toBe(1);
    expect(faceDown(saved)).toBe(true);
    expect(saved.seats.find((x) => x.id === 'seat-a')!.eliminated).toBe(false);
  });
});

describe('Cao Zhi: Wine Poems, flipping face up', () => {
  const hit = (s: GameState, amount = 1) =>
    hk.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount, nature: 'normal' } }]);
  const start = (o: Record<string, unknown> = {}) => turnedDown(table({}, { generals: cz, ...o }));

  it('asks after damage taken while face down, and using it turns him face up', () => {
    let s = hit(start());
    expect(askedAbout(s)).toBe('wine-poems');
    s = h.use(s);
    expect(faceDown(s)).toBe(false);
  });

  it('declining leaves him face down', () => {
    expect(faceDown(h.decline(hit(start())))).toBe(true);
  });

  it('does not ask when he was face up, or when he only loses HP', () => {
    expect(askedAbout(hit(table({}, { generals: cz })))).toBeNull();
    const lost = h.run(start(), [{ kind: 'LoseHpEffect', seatId: 'seat-a', amount: 1 }]);
    expect(askedAbout(lost)).toBeNull();
  });

  it('settles a dying round first, asks after he is saved, and not at all if he dies', () => {
    const dying = hit(start({ hp: { 'seat-a': 1 } }));
    expect(dying.pendingResponse?.respondingSeatId).toBe('seat-a');
    expect(askedAbout(dying)).toBeNull();
    const base = start({ hp: { 'seat-a': 1 } });
    const withPeach: GameState = { ...base, zones: base.zones.map((z) => (z.id === 'seat-a:hand' ? { ...z, cards: [card('p1', 'peach', 'heart')] } : z)) };
    const saved = hk.respond(hit(withPeach), 'p1');
    expect(askedAbout(saved)).toBe('wine-poems');
    let dead = hit(start({ hp: { 'seat-a': 1 } }));
    while (dead.pendingResponse) dead = hk.pass(dead);
    expect(askedAbout(dead)).toBeNull();
  });
});
