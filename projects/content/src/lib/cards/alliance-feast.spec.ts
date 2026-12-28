import type { GameState } from 'engine';
import { isChained } from 'engine';
import { card, handIds, harness, hp, ids, registry, seat, table, TableOptions } from '../generals/skills.testing';
import { guozhanMode } from '../modes/guozhan';
import { packCardData } from '../packs';

// Alliance Feast (spec "Alliance Feast"): the user and all players of one other shown Kingdom. The user draws
// as many cards as that Kingdom has living players; then each of them recovers 1 HP, or draws 1 and is unchained.
const { legal, play, pass, respond, choose } = harness();
// The mode that decides a reveal's allegiance.
const kw = harness(guozhanMode);

// Seat a Wei (the user), b and c Shu, d Qun.
const feast = (o: TableOptions = {}, more: Record<string, ReturnType<typeof card>[]> = {}) =>
  table(
    { 'seat-a:hand': [card('af', 'alliance-feast', 'spade', 12)], drawPile: [1, 2, 3, 4, 5, 6].map((n) => card(`d${n}`, 'shan', 'heart', n)), ...more },
    { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Shu', 'seat-d': 'Qun' }, hp: { 'seat-b': 3, 'seat-c': 3 }, ...o }
  );
const offers = (s: GameState) => legal(s, 'seat-a').flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === 'af' ? [a.targets] : []));
const atShu = (s: GameState) => play(s, 'af', 'seat-a', 'seat-b', 'seat-c');
const chain = (s: GameState, ...seatIds: string[]): GameState => ({ ...s, seats: s.seats.map((x) => (seatIds.includes(x.id) ? { ...x, chained: true as const } : x)) });
const patch = (s: GameState, seatId: string, change: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...change } : x)) });
const wuxie = { 'seat-d:hand': [card('w', 'wuxie', 'spade', 13)] };

describe('Alliance Feast', () => {
  it('is a registered Tool under the pack’s name', () => {
    expect(registry.cards.get('alliance-feast')).toMatchObject({ id: 'alliance-feast', category: 'tool', name: packCardData('alliance-feast')!.name });
  });

  it('offers each other shown Kingdom, the user first', () => {
    expect(offers(feast())).toEqual([
      [seat('seat-a'), seat('seat-b'), seat('seat-c')],
      [seat('seat-a'), seat('seat-d')],
    ]);
  });

  it('a user with no Kingdom shown is offered none', () => {
    expect(offers(feast({ generals: { 'seat-a': ['filler-xu-huang', 'filler-dong-zhuo', false] } }))).toEqual([]);
  });

  it('a Kingdom nobody shows is not offered', () => {
    expect(offers(feast({ generals: { 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo', false] } }))).toEqual([[seat('seat-a'), seat('seat-b'), seat('seat-c')]]);
  });

  it('the user draws X first, then each player of the Kingdom chooses in turn', () => {
    let s = atShu(feast());
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2']);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', verb: 'pick' });
    expect(s.pendingChoice!.options.map((o) => [o.id, o.shows, !!o.disabled])).toEqual([
      ['feast-recover', { kind: 'label', text: 'Recover 1 HP' }, false],
      ['feast-draw', { kind: 'label', text: 'Draw 1 Card and Unchain' }, false],
    ]);
    s = choose(s, 'feast-recover');
    expect(hp(s, 'seat-b')).toBe(4);
    expect(handIds(s, 'seat-b')).toEqual([]);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-c' });
    s = choose(s, 'feast-recover');
    expect(s.pendingChoice).toBeFalsy();
    expect(hp(s, 'seat-c')).toBe(4);
    expect(ids(s, 'discardPile')).toEqual(['af']);
  });

  it('at full HP only the draw can be chosen', () => {
    const s = atShu(feast({ hp: {} }));
    expect(s.pendingChoice!.options.map((o) => !!o.disabled)).toEqual([true, false]);
    expect(() => choose(s, 'feast-recover')).toThrow();
  });

  it('the draw option draws 1 and unchains, and draws for an unchained player too', () => {
    let s = atShu(chain(feast(), 'seat-b'));
    s = choose(s, 'feast-draw');
    expect(handIds(s, 'seat-b')).toEqual(['d3']);
    expect(isChained(s, 'seat-b')).toBe(false);
    expect(hp(s, 'seat-b')).toBe(3);
    s = choose(s, 'feast-draw');
    expect(handIds(s, 'seat-c')).toEqual(['d4']);
    expect(isChained(s, 'seat-c')).toBe(false);
  });

  it('a Wuxie on the user stops only the user’s draw', () => {
    let s = atShu(feast({}, wuxie));
    expect(s.pendingResponse).toMatchObject({ reason: { kind: 'wuxie', target: { seatId: 'seat-a' } } });
    s = respond(s, 'w');
    while (s.pendingResponse) s = pass(s);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b' });
    expect(choose(s, 'feast-recover').pendingChoice).toMatchObject({ seatId: 'seat-c' });
  });

  it('a Wuxie on another target stops only that player’s choice', () => {
    let s = atShu(feast({}, wuxie));
    s = pass(s);
    expect(s.pendingResponse).toMatchObject({ reason: { kind: 'wuxie', target: { seatId: 'seat-b' } } });
    s = respond(s, 'w');
    while (s.pendingResponse) s = pass(s);
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2']);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-c' });
  });

  it('X is counted when the user’s draw takes effect', () => {
    let s = atShu(feast({}, wuxie));
    s = patch(s, 'seat-b', { eliminated: true });
    while (s.pendingResponse) s = pass(s);
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-c' });
  });

  // d is a face-down Shu player who shows themself by a Wuxie on a's draw (See Through, a black card); a's own
  // Wuxie then cancels theirs, so the draw goes on. (A hidden player is only asked while holding a real Wuxie.)
  const shownDuringTheWindow = (o: TableOptions, decided: (s: GameState) => GameState = (s) => s) => {
    let s = kw.play(
      decided(feast(
        { ...o, generals: { 'seat-d': ['fire-zhuge-liang', 'filler-dong-zhuo', false] } },
        { 'seat-a:hand': [card('af', 'alliance-feast', 'spade', 12), card('w', 'wuxie', 'spade', 13)], 'seat-d:hand': [card('real', 'wuxie', 'spade', 11), card('bk', 'shan', 'club', 9)] }
      )),
      'af', 'seat-a', 'seat-b', 'seat-c'
    );
    while (s.pendingResponse!.respondingSeatId !== 'seat-d') s = kw.pass(s);
    s = kw.select(kw.convert(s, 'seat-d', 'see-through'), 'bk');
    while (s.pendingResponse?.respondingSeatId !== 'seat-a') s = kw.pass(s);
    s = kw.respond(s, 'w');
    while (s.pendingResponse) s = kw.pass(s);
    return s;
  };

  it('counts a player who starts showing the Kingdom before the draw, without making them a target', () => {
    // Six seats: a Kingdom holds up to three.
    let s = shownDuringTheWindow({ seats: 6, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Shu', 'seat-d': 'Shu', 'seat-e': 'Qun', 'seat-f': 'Wu' } });
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2', 'd3']);
    // Only b and c choose: d is counted, not targeted.
    s = choose(s, 'feast-recover');
    while (s.pendingResponse) s = kw.pass(s);
    s = choose(s, 'feast-recover');
    expect(s.pendingResponse).toBeNull();
    expect(s.pendingChoice).toBeFalsy();
  });

  it('does not count a player who shows as an Ambitionist before the draw', () => {
    // Four seats: Shu is full, so d shows as an Ambitionist.
    const s = shownDuringTheWindow({ kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Shu', 'seat-d': 'Shu' } }, (t) =>
      patch(patch(t, 'seat-b', { allegiance: 'kingdom' }), 'seat-c', { allegiance: 'kingdom' })
    );
    expect(s.seats.find((x) => x.id === 'seat-d')!.allegiance).toBe('ambitionist');
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2']);
  });

  it('two shown Ambitionists are two Kingdoms of one', () => {
    let s = patch(patch(feast(), 'seat-b', { allegiance: 'ambitionist' }), 'seat-c', { allegiance: 'ambitionist' });
    expect(offers(s)).toEqual([
      [seat('seat-a'), seat('seat-b')],
      [seat('seat-a'), seat('seat-c')],
      [seat('seat-a'), seat('seat-d')],
    ]);
    s = play(s, 'af', 'seat-a', 'seat-c');
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-c' });
  });

  it('an Ambitionist user may choose their printed Kingdom', () => {
    let s = feast({ kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Qun' } });
    s = patch(s, 'seat-a', { allegiance: 'ambitionist' });
    expect(offers(s)).toEqual([
      [seat('seat-a'), seat('seat-b'), seat('seat-c')],
      [seat('seat-a'), seat('seat-d')],
    ]);
    expect(handIds(play(s, 'af', 'seat-a', 'seat-b', 'seat-c'), 'seat-a')).toEqual(['d1', 'd2']);
  });

  it('leaves out a player it cannot target, still counting them in X (Curtain: a black Tool)', () => {
    const s = feast({ generals: { 'seat-b': ['jia-xu', 'filler-dong-zhuo'] } });
    expect(offers(s)).toEqual([
      [seat('seat-a'), seat('seat-c')],
      [seat('seat-a'), seat('seat-d')],
    ]);
    const after = play(s, 'af', 'seat-a', 'seat-c');
    expect(handIds(after, 'seat-a')).toEqual(['d1', 'd2']);
    expect(after.pendingChoice).toMatchObject({ seatId: 'seat-c' });
  });

  it('leaves out a user it cannot target, who then draws nothing', () => {
    const s = feast({ generals: { 'seat-a': ['jia-xu', 'filler-dong-zhuo'] } });
    expect(offers(s)).toEqual([[seat('seat-b'), seat('seat-c')], [seat('seat-d')]]);
    const after = play(s, 'af', 'seat-b', 'seat-c');
    expect(handIds(after, 'seat-a')).toEqual([]);
    expect(after.pendingChoice).toMatchObject({ seatId: 'seat-b' });
  });

  it('does not offer a Kingdom none of whose players can be targeted', () => {
    const s = feast({ generals: { 'seat-d': ['jia-xu', 'filler-dong-zhuo'] } });
    expect(offers(s)).toEqual([[seat('seat-a'), seat('seat-b'), seat('seat-c')]]);
  });
});
