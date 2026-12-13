import type { GameState } from 'engine';
import { card, harness, hp, handIds, ids, kwMode, seat, table, askedAbout, abilityLog } from './skills.testing';
import { cardStep } from '../shared/steps';
import { discardMoves } from '../shared/skills';
import { identityMode } from '../modes/identity';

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

describe('Yu Jin: Heavy Resolve', () => {
  const yj = { generals: { 'seat-b': ['yu-jin', 'filler-dong-zhuo'] as [string, string] } };
  const sha = (suit: 'spade' | 'heart', definitionId = 'sha') => card('s1', definitionId, suit);
  const play = (cards: Record<string, ReturnType<typeof card>[]>, o: Record<string, unknown> = {}) => h.play(table({ 'seat-a:hand': cards['hand'] ?? [sha('spade')], ...Object.fromEntries(Object.entries(cards).filter(([k]) => k !== 'hand')) }, { ...yj, ...o }), 's1', 'seat-b');
  const heavy = (s: GameState) => abilityLog(s).filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'heavy-resolve');

  it('a black Sha has no effect: no Shan is asked, no damage, and the log says so', () => {
    const s = play({});
    expect(s.pendingResponse).toBeNull();
    expect(hp(s, 'seat-b')).toBe(4);
    expect(heavy(s)).toEqual([{ kind: 'AbilityUsedEvent', owner: { kind: 'general', seatId: 'seat-b', slot: 'main', skillId: 'heavy-resolve' }, abilityId: 'heavy-resolve', outcome: 'no-effect', targetSeatId: 'seat-a' }]);
    expect(s.turn.cardPlays).toEqual({ sha: 1 });
  });

  it('stops a black fire Attack too', () => {
    const s = play({ hand: [card('s1', 'fire-attack', 'club')] });
    expect(s.pendingResponse).toBeNull();
    expect(heavy(s)).toHaveLength(1);
  });

  it('a red Sha still asks for a Shan and can hit', () => {
    let s = play({ hand: [sha('heart')] });
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    s = h.pass(s);
    expect(hp(s, 'seat-b')).toBe(3);
    expect(heavy(s)).toEqual([]);
  });

  it('a Sha with no colour still affects him', () => {
    const s = h.run(table({}, yj), [cardStep('sha-targeted', { as: 'sha', colour: 'none', physical: [] }, 'seat-a', seat('seat-b'))]);
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
  });

  it('is off while he wears armor, and on again when the armor is gone', () => {
    expect(play({ 'seat-b:equip': [card('sl', 'silver-lion', 'club', 1)] }).pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    expect(play({}).pendingResponse).toBeNull();
  });

  it('is not armor: the attacker\'s Black Pommel does not bypass it', () => {
    const s = play({ 'seat-a:equip': [card('bp', 'black-pommel')] });
    expect(s.pendingResponse).toBeNull();
    expect(heavy(s)).toHaveLength(1);
  });

  it('does not stop a Duel', () => {
    const s = h.play(table({ 'seat-a:hand': [card('d1', 'duel', 'spade')] }, yj), 'd1', 'seat-b');
    expect(heavy(s)).toEqual([]);
  });

  it('works while he is face down', () => {
    const base = turnedDown(table({ 'seat-a:hand': [sha('spade')] }, yj), 'seat-b');
    expect(h.play(base, 's1', 'seat-b').pendingResponse).toBeNull();
  });
});

describe('Zhang Chunhua: Unfeeling', () => {
  const zc = { generals: { 'seat-a': ['zhang-chunhua', 'filler-dong-zhuo'] as [string, string] } };
  const strike = (s: GameState, from: string, to: string, amount = 1, nature: 'normal' | 'fire' = 'normal') =>
    hk.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: from }, target: { kind: 'seat', seatId: to }, amount, nature } }]);
  const events = (s: GameState, kind: string) => s.log.filter((e) => e.kind === kind);

  it('turns her damage into HP loss: the target loses the HP, and nothing records damage', () => {
    const s = strike(table({}, zc), 'seat-a', 'seat-b', 2);
    expect(hp(s, 'seat-b')).toBe(2);
    expect(events(s, 'HpLostEvent')).toHaveLength(1);
    expect(events(s, 'DamageDealtEvent')).toEqual([]);
  });

  it('leaves damage dealt to her alone', () => {
    const s = strike(table({}, zc), 'seat-b', 'seat-a');
    expect(events(s, 'DamageDealtEvent')).toHaveLength(1);
    expect(hp(s, 'seat-a')).toBe(3);
  });

  it('is never elemental: no chain is started or passed along', () => {
    const base = table({}, zc);
    const chained: GameState = { ...base, seats: base.seats.map((x) => (x.id === 'seat-b' || x.id === 'seat-c' ? { ...x, chained: true } : x)) };
    const s = strike(chained, 'seat-a', 'seat-b', 1, 'fire');
    expect(hp(s, 'seat-b')).toBe(3);
    expect(hp(s, 'seat-c')).toBe(4);
    expect(s.seats.find((x) => x.id === 'seat-b')!.chained).toBe(true);
  });

  it('triggers no skill that reacts to damage (Cao Zhi, face down, is not asked to flip up)', () => {
    const base = turnedDown(table({}, { generals: { ...zc.generals, 'seat-b': ['cao-zhi', 'filler-dong-zhuo'] as [string, string] } }), 'seat-b');
    expect(askedAbout(strike(base, 'seat-a', 'seat-b'))).toBeNull();
    expect(askedAbout(strike(base, 'seat-c', 'seat-b'))).toBe('wine-poems');
  });

  it('gives the killer no credit: the dying round names no killer', () => {
    const killer = (from: string) => {
      const s = strike(table({}, { ...zc, hp: { 'seat-b': 1 } }), from, 'seat-b');
      return (s.pendingResponse?.context.effect as { killerSeatId?: string } | undefined)?.killerSeatId;
    };
    expect(killer('seat-c')).toBe('seat-c');
    expect(killer('seat-a')).toBeUndefined();
  });
});

describe('Zhang Chunhua: Mourning', () => {
  const zc = { generals: { 'seat-a': ['zhang-chunhua', 'filler-dong-zhuo'] as [string, string] } };
  // Max HP 3, 1 HP (2 lost) unless told otherwise, with the draw pile stocked.
  const start = (hand: ReturnType<typeof card>[], o: Record<string, unknown> = {}) =>
    table({ 'seat-a:hand': hand, drawPile: [card('d1', 'shan'), card('d2', 'shan'), card('d3', 'shan')] }, { ...zc, hp: { 'seat-a': 1 }, maxHp: { 'seat-a': 3 }, ...o });
  const three = () => [card('c1', 'shan'), card('c2', 'shan'), card('c3', 'shan')];
  const discardsOf = (s: GameState, ...cardIds: string[]) => h.run(s, discardMoves(s, cardIds));

  it('asks when cards leaving her hand leave it below her lost HP, and draws up to her lost HP', () => {
    let s = discardsOf(start(three()), 'c1', 'c2');
    expect(askedAbout(s)).toBe('mourning');
    s = h.use(s);
    expect(handIds(s, 'seat-a')).toEqual(['c3', 'd1']);
  });

  it('asks once for cards leaving in one effect, and not when the hand still holds enough', () => {
    expect(askedAbout(discardsOf(start(three()), 'c1'))).toBeNull();
    const s = h.use(discardsOf(start(three()), 'c1', 'c2', 'c3'));
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2']);
  });

  it('declining leaves her hand as it is', () => {
    expect(handIds(h.decline(discardsOf(start(three()), 'c1', 'c2')), 'seat-a')).toEqual(['c3']);
  });

  it('asks when damage grows her lost HP past her hand, and when plain HP loss does', () => {
    const base = start([card('c1', 'shan')], { hp: { 'seat-a': 2 } });
    const damaged = h.run(base, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
    expect(askedAbout(damaged)).toBe('mourning');
    expect(handIds(h.use(damaged), 'seat-a')).toEqual(['c1', 'd1']);
    expect(askedAbout(h.run(base, [{ kind: 'LoseHpEffect', seatId: 'seat-a', amount: 1 }]))).toBe('mourning');
  });

  it('does not ask at full HP, where nothing is lost', () => {
    const full = table({ 'seat-a:hand': [card('c1', 'shan')] }, { ...zc, hp: { 'seat-a': 3 }, maxHp: { 'seat-a': 3 } });
    expect(askedAbout(discardsOf(full, 'c1'))).toBeNull();
  });

  it('does not trigger in her own Discard Phase, and does elsewhere', () => {
    const mine = start(three(), { phase: 'Discard' });
    expect(askedAbout(discardsOf(mine, 'c1', 'c2'))).toBeNull();
    const theirs = start(three(), { phase: 'Discard', owner: 'seat-b' });
    expect(askedAbout(discardsOf(theirs, 'c1', 'c2'))).toBe('mourning');
  });

  it('draws before a Peach she plays on herself heals her (the card leaves her hand first)', () => {
    const base = start([card('p1', 'peach', 'heart'), card('c1', 'shan')]);
    let s = h.play(base, 'p1');
    expect(askedAbout(s)).toBe('mourning');
    s = h.use(s);
    expect(handIds(s, 'seat-a')).toEqual(['c1', 'd1']);
    expect(hp(s, 'seat-a')).toBe(2);
  });

  it('is not asked once she is eliminated', () => {
    expect(askedAbout(discardsOf(eliminated(start(three()), 'seat-a'), 'c1', 'c2'))).toBeNull();
  });
});

describe('Fa Zheng: Grudge', () => {
  const fz = { generals: { 'seat-a': ['fa-zheng', 'filler-dong-zhuo'] as [string, string] } };
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) =>
    table({ drawPile: [card('d1', 'shan'), card('d2', 'shan'), card('d3', 'shan')], ...cards }, { ...fz, ...o });
  const dmg = (s: GameState, source: string | null, amount = 1, target = 'seat-a') =>
    h.run(s, [{ kind: 'DamageEffect', damage: { source: source ? { kind: 'seat' as const, seatId: source } : null, target: { kind: 'seat' as const, seatId: target }, amount, nature: 'normal' as const } }]);
  const healBy = (s: GameState, source: string | undefined, amount = 1, target = 'seat-a') =>
    h.run(s, [{ kind: 'HealEffect', target: { kind: 'seat', seatId: target }, amount, ...(source ? { source } : {}) }]);

  describe('damage', () => {
    it('asks the damager, who gives him a heart card from hand', () => {
      let s = dmg(start({ 'seat-b:hand': [heart('r1'), club('c1')] }), 'seat-b');
      expect(askedAbout(s)).toBe('grudge');
      expect(s.pendingChoice?.seatId).toBe('seat-b');
      expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['r1', 'lose-hp']);
      s = h.choose(s, 'r1');
      expect(handIds(s, 'seat-a')).toEqual(['r1']);
      expect(handIds(s, 'seat-b')).toEqual(['c1']);
      expect(hp(s, 'seat-b')).toBe(4);
    });

    it('or the damager loses 1 HP', () => {
      const s = h.choose(dmg(start({ 'seat-b:hand': [heart('r1')] }), 'seat-b'), 'lose-hp');
      expect(hp(s, 'seat-b')).toBe(3);
      expect(handIds(s, 'seat-a')).toEqual([]);
    });

    it('with no heart card in hand the damager loses 1 HP without being asked', () => {
      const s = dmg(start({ 'seat-b:hand': [club('c1')] }), 'seat-b');
      expect(askedAbout(s)).toBeNull();
      expect(hp(s, 'seat-b')).toBe(3);
    });

    it('does nothing for damage without a source, damage he deals to himself, or damage to another seat', () => {
      expect(askedAbout(dmg(start({ 'seat-b:hand': [heart('r1')] }), null))).toBeNull();
      const self = dmg(start({ 'seat-a:hand': [heart('r1')] }), 'seat-a');
      expect(askedAbout(self)).toBeNull();
      expect(hp(self, 'seat-a')).toBe(3);
      expect(askedAbout(dmg(start({ 'seat-b:hand': [heart('r1')] }), 'seat-b', 1, 'seat-c'))).toBeNull();
    });

    it('asks once for one damage instance of 2 points, and once more for a second instance', () => {
      let s = dmg(start({ 'seat-b:hand': [heart('r1'), heart('r2')] }), 'seat-b', 2);
      s = h.choose(s, 'r1');
      expect(askedAbout(s)).toBeNull();
      s = dmg(s, 'seat-b');
      expect(askedAbout(s)).toBe('grudge');
    });

    it('settles a dying round first, asks after he is saved, and not at all if he dies', () => {
      const cards = { 'seat-b:hand': [heart('r1')] };
      const dying = dmg2(start(cards, { hp: { 'seat-a': 1 } }));
      expect(dying.pendingResponse?.respondingSeatId).toBe('seat-a');
      expect(askedAbout(dying)).toBeNull();
      const base = start({ ...cards, 'seat-a:hand': [card('p1', 'peach', 'heart')] }, { hp: { 'seat-a': 1 } });
      const saved = hk.respond(dmg2(base), 'p1');
      expect(askedAbout(saved)).toBe('grudge');
      let dead = dmg2(start(cards, { hp: { 'seat-a': 1 } }));
      while (dead.pendingResponse) dead = hk.pass(dead);
      expect(askedAbout(dead)).toBeNull();
    });
    // The same damage under the Guozhan mode, whose dying round opens.
    const dmg2 = (s: GameState) => hk.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);

    it('the damager\'s lost HP is not damage: no Grudge from it, and no other damage trigger', () => {
      const s = h.choose(dmg(start({ 'seat-b:hand': [heart('r1')] }, { generals: { 'seat-a': ['fa-zheng', 'filler-dong-zhuo'], 'seat-b': ['fa-zheng', 'filler-dong-zhuo'] } }), 'seat-b'), 'lose-hp');
      expect(hp(s, 'seat-b')).toBe(3);
      expect(askedAbout(s)).toBeNull();
    });
  });

  describe('healing', () => {
    it('the healer draws 1 card per HP he recovers', () => {
      const s = healBy(start({}, { hp: { 'seat-a': 1 } }), 'seat-b', 2);
      expect(hp(s, 'seat-a')).toBe(3);
      expect(handIds(s, 'seat-b')).toEqual(['d1', 'd2']);
    });

    it('draws only for what is actually recovered', () => {
      const s = healBy(start({}, { hp: { 'seat-a': 3 } }), 'seat-b', 3);
      expect(handIds(s, 'seat-b')).toEqual(['d1']);
      expect(handIds(healBy(start(), 'seat-b', 2), 'seat-b')).toEqual([]);
    });

    it('does nothing for a heal with no source, or his own', () => {
      expect(handIds(healBy(start({}, { hp: { 'seat-a': 1 } }), undefined), 'seat-b')).toEqual([]);
      expect(handIds(healBy(start({}, { hp: { 'seat-a': 1 } }), 'seat-a'), 'seat-a')).toEqual([]);
    });

    it('does nothing when someone else is healed', () => {
      expect(handIds(healBy(start({}, { hp: { 'seat-c': 1 } }), 'seat-b', 1, 'seat-c'), 'seat-b')).toEqual([]);
    });

    it('a Peach another seat plays in his dying round draws that seat a card', () => {
      const base = start({ 'seat-b:hand': [card('p1', 'peach', 'heart')] }, { hp: { 'seat-a': 1 } });
      let s = hk.run(base, [{ kind: 'LoseHpEffect', seatId: 'seat-a', amount: 1 }]);
      s = hk.pass(s);
      expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
      s = hk.respond(s, 'p1');
      expect(hp(s, 'seat-a')).toBe(1);
      expect(handIds(s, 'seat-b')).toEqual(['d1']);
    });

    it('Peach Garden he is healed by draws its user a card', () => {
      const base = start({ 'seat-b:hand': [card('pg', 'peach-garden', 'heart')] }, { hp: { 'seat-a': 2 }, owner: 'seat-b' });
      const s = h.play(base, 'pg');
      expect(hp(s, 'seat-a')).toBe(3);
      expect(handIds(s, 'seat-b')).toEqual(['d1']);
    });
  });
});

describe('Fa Zheng: Dazzle', () => {
  const fz = { generals: { 'seat-a': ['fa-zheng', 'filler-dong-zhuo'] as [string, string] } };
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'dazzle');
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) => table({ 'seat-a:hand': [heart('r1'), club('c1')], ...cards }, { ...fz, ...o });
  // Uses Dazzle, gives r1 to seat-b.
  const gives = (s: GameState) => h.choose(h.select(h.useSkill(s, 'seat-a', 'dazzle'), 'r1'), 'seat-b');

  it('is offered in his Play Phase with a heart card in hand, and not without one', () => {
    expect(offered(start())).toBe(true);
    expect(offered(start({ 'seat-a:hand': [club('c1')] }))).toBe(false);
    expect(offered(start({}, { phase: 'Draw' }))).toBe(false);
  });

  it('only heart cards can be given', () => {
    const s = h.useSkill(start(), 'seat-a', 'dazzle');
    expect(s.pendingSelection?.eligibleIds).toEqual(['r1']);
  });

  it('gives the heart, takes a hand card at random, and gives it to another seat', () => {
    let s = gives(start());
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['hand']);
    s = h.choose(s, 'hand');
    expect(handIds(s, 'seat-a')).toEqual(['c1', 'r1']);
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-a', 'seat-c', 'seat-d']);
    s = h.choose(s, 'seat-c');
    expect(handIds(s, 'seat-c')).toEqual(['r1']);
    expect(handIds(s, 'seat-b')).toEqual([]);
  });

  it('may take a worn card instead, and keep it', () => {
    let s = gives(start({ 'seat-b:equip': [card('w1', 'silver-lion', 'club', 1)] }));
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['hand', 'w1']);
    s = h.choose(h.choose(s, 'w1'), 'seat-a');
    expect(ids(s, 'seat-a:hand').sort()).toEqual(['c1', 'w1']);
    expect(ids(s, 'seat-b:equip')).toEqual([]);
  });

  it('the taken card cannot go back to the seat it came from', () => {
    const s = h.choose(gives(start()), 'hand');
    expect(s.pendingChoice?.options.map((o) => o.id)).not.toContain('seat-b');
  });

  it('the take is required: the choice cannot be declined, and the gift is already in that hand', () => {
    const s = gives(start());
    expect(s.pendingChoice?.options.some((o) => o.id === 'decline')).toBe(false);
  });

  it('is once per turn', () => {
    const s = h.choose(h.choose(gives(start()), 'hand'), 'seat-a');
    expect(offered(s)).toBe(false);
  });

  it('is not offered when no other seat lives', () => {
    const only = { ...start(), seats: start().seats.map((x) => (x.id === 'seat-a' ? x : { ...x, eliminated: true })) };
    expect(offered(only)).toBe(false);
  });
});

describe('Ma Su: Winning Hearts', () => {
  const ms = { generals: { 'seat-a': ['ma-su', 'filler-dong-zhuo'] as [string, string] }, maxHp: { 'seat-a': 3 }, hp: { 'seat-a': 3 } };
  const fiveCards = [club('h1'), club('h2'), club('h3'), club('h4'), club('h5')];
  const pile = (...cards: ReturnType<typeof card>[]) => ({ drawPile: [...cards, card('z1', 'shan', 'spade'), card('z2', 'shan', 'spade')] });
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) =>
    table({ 'seat-a:hand': fiveCards, ...pile(heart('r1'), club('k1'), heart('r2')), ...cards }, { ...ms, ...o });
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'winning-hearts');
  const pileIds = (s: GameState) => ids(s, 'drawPile');

  it('is offered in his Play Phase with more hand cards than his maximum HP, and not otherwise', () => {
    expect(offered(start())).toBe(true);
    expect(offered(start({ 'seat-a:hand': fiveCards.slice(0, 3) }))).toBe(false);
    expect(offered(start({}, { phase: 'Draw' }))).toBe(false);
    expect(offered(start({ drawPile: [] }))).toBe(false);
  });

  it('uses his maximum HP, not his current HP', () => {
    expect(offered(start({ 'seat-a:hand': fiveCards.slice(0, 4) }, { hp: { 'seat-a': 1 } }))).toBe(true);
    expect(offered(start({ 'seat-a:hand': fiveCards.slice(0, 3) }, { hp: { 'seat-a': 1 } }))).toBe(false);
  });

  it('asks for each heart among the top 3 in turn, shown as the card, and takes the ones he accepts', () => {
    let s = h.useSkill(start(), 'seat-a', 'winning-hearts');
    expect(askedAbout(s)).toBe('winning-hearts');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['take', 'leave']);
    expect(s.pendingChoice?.options[0]?.shows).toMatchObject({ kind: 'card', card: { instanceId: 'r1' } });
    s = h.choose(s, 'take');
    expect(handIds(s, 'seat-a')).toContain('r1');
    expect(s.pendingChoice?.options[0]?.shows).toMatchObject({ kind: 'card', card: { instanceId: 'r2' } });
    s = h.choose(s, 'take');
    expect(handIds(s, 'seat-a').slice(-2)).toEqual(['r1', 'r2']);
  });

  it('what is left goes back on top, in the order he picks, and only on top', () => {
    let s = h.choose(h.choose(h.useSkill(start(), 'seat-a', 'winning-hearts'), 'leave'), 'take');
    expect(s.pendingArrangement?.topOnly).toBe(true);
    expect(s.pendingArrangement?.cardInstanceIds).toEqual(['r1', 'k1']);
    expect(() => h.arrange(s, ['k1'], ['r1'])).toThrow();
    s = h.arrange(s, ['k1', 'r1'], []);
    expect(pileIds(s)).toEqual(['k1', 'r1', 'z1', 'z2']);
    expect(handIds(s, 'seat-a')).toContain('r2');
  });

  it('with no heart among the 3 the use is spent and he only arranges', () => {
    let s = h.useSkill(start(pile(club('k1'), club('k2'), club('k3'))), 'seat-a', 'winning-hearts');
    expect(s.pendingChoice).toBeUndefined();
    expect(s.pendingArrangement?.cardInstanceIds).toEqual(['k1', 'k2', 'k3']);
    s = h.arrange(s, ['k3', 'k1', 'k2'], []);
    expect(pileIds(s).slice(0, 3)).toEqual(['k3', 'k1', 'k2']);
    expect(offered(s)).toBe(false);
  });

  it('with one card left there is nothing to arrange', () => {
    const s = h.choose(h.choose(h.useSkill(start(pile(heart('r1'), heart('r2'), club('k1'))), 'seat-a', 'winning-hearts'), 'take'), 'take');
    expect(s.pendingArrangement).toBeUndefined();
    expect(pileIds(s)[0]).toBe('k1');
  });

  it('declining every heart takes nothing', () => {
    const s = h.arrange(h.choose(h.choose(h.useSkill(start(), 'seat-a', 'winning-hearts'), 'leave'), 'leave'), ['r1', 'k1', 'r2'], []);
    expect(handIds(s, 'seat-a')).toEqual(['h1', 'h2', 'h3', 'h4', 'h5']);
    expect(pileIds(s).slice(0, 3)).toEqual(['r1', 'k1', 'r2']);
  });

  it('a short pile shows what it holds, and the skill is once per turn', () => {
    let s = h.useSkill(start({ drawPile: [heart('r1')] }), 'seat-a', 'winning-hearts');
    s = h.choose(s, 'take');
    expect(handIds(s, 'seat-a')).toContain('r1');
    expect(offered(s)).toBe(false);
  });

  it('names each taken heart in the log, so everyone sees it', () => {
    const s = h.choose(h.useSkill(start(), 'seat-a', 'winning-hearts'), 'take');
    expect(s.log.some((e) => e.kind === 'CardShownEvent' && e.card.instanceId === 'r1' && e.seatId === 'seat-a')).toBe(true);
  });
});

describe('Ma Su: Bottomless Tears', () => {
  const ms = { generals: { 'seat-b': ['ma-su', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-b': 1 } };
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) =>
    table({ 'seat-a:hand': [club('a1'), club('a2')], 'seat-a:equip': [card('w1', 'silver-lion', 'club', 1)], 'seat-b:hand': [club('b1')], ...cards }, { ...ms, ...o });
  const hit = (s: GameState, source: string | null, amount = 1) =>
    hk.run(s, [{ kind: 'DamageEffect', damage: { source: source ? { kind: 'seat' as const, seatId: source } : null, target: { kind: 'seat' as const, seatId: 'seat-b' }, amount, nature: 'normal' as const } }]);
  const finish = (s: GameState) => { let r = s; while (r.pendingResponse) r = hk.pass(r); return r; };

  it('the killer discards its whole hand and all its equipment', () => {
    const s = finish(hit(start(), 'seat-a'));
    expect(s.seats.find((x) => x.id === 'seat-b')!.eliminated).toBe(true);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(ids(s, 'seat-a:equip')).toEqual([]);
    expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['a1', 'a2', 'w1']));
  });

  it('leaves the killer\'s Judgment slot alone', () => {
    const s = finish(hit(start({ 'seat-a:judgment': [card('j1', 'lightning', 'spade', 1)] }), 'seat-a'));
    expect(ids(s, 'seat-a:judgment')).toEqual(['j1']);
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('does nothing for a killer with no cards', () => {
    const s = finish(hit(start({ 'seat-a:hand': [], 'seat-a:equip': [] }), 'seat-a'));
    expect(abilityLog(s).some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'bottomless-tears')).toBe(false);
  });

  it('does nothing when there is no killer: damage with no source, HP loss, or his own damage', () => {
    const lost = finish(hk.run(start(), [{ kind: 'LoseHpEffect', seatId: 'seat-b', amount: 1 }]));
    expect(handIds(lost, 'seat-a')).toEqual(['a1', 'a2']);
    const none = finish(hit(start(), null));
    expect(handIds(none, 'seat-a')).toEqual(['a1', 'a2']);
    const self = finish(hit(start(), 'seat-b'));
    expect(handIds(self, 'seat-a')).toEqual(['a1', 'a2']);
  });

  it('is not asked and cannot be refused: the killer makes no choice', () => {
    const s = finish(hit(start(), 'seat-a'));
    expect(s.pendingChoice).toBeUndefined();
    expect(s.pendingSelection).toBeUndefined();
  });

  it('does nothing when he is saved and survives', () => {
    const base = start({ 'seat-b:hand': [card('p1', 'peach', 'heart')] });
    const s = hk.respond(hit(base, 'seat-a'), 'p1');
    expect(handIds(s, 'seat-a')).toEqual(['a1', 'a2']);
  });

  describe('against the Identity kill reward', () => {
    const hi = harness(identityMode);
    const roles = { 'seat-a': 'lord', 'seat-b': 'rebel', 'seat-c': 'loyalist', 'seat-d': 'rebel' } as const;
    const ident = (s: GameState): GameState => ({ ...s, seats: s.seats.map((x) => ({ ...x, role: roles[x.id as keyof typeof roles] })) });
    const kill = (cards: Record<string, ReturnType<typeof card>[]> = {}) =>
      ident(start({ drawPile: [card('d1', 'shan'), card('d2', 'shan'), card('d3', 'shan'), card('d4', 'shan')], ...cards }));
    const run = (s: GameState) => {
      let r = hi.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal' } }]);
      while (r.pendingResponse) r = hi.pass(r);
      return r;
    };

    it('a Rebel\'s killer discards everything and then draws the 3 reward cards', () => {
      const s = run(kill());
      expect(s.seats.find((x) => x.id === 'seat-b')!.eliminated).toBe(true);
      expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2', 'd3']);
      expect(ids(s, 'seat-a:equip')).toEqual([]);
    });

    it('Cao Pi takes Ma Su\'s cards first (Unnatural Death), then discards all of his own, those included', () => {
      const base = kill({ 'seat-a:hand': [club('a1')] });
      const withCaoPi = { ...base, seats: base.seats.map((x) => (x.id === 'seat-a' ? { ...x, generals: { main: { generalDefinitionId: 'cao-pi', revealed: true }, deputy: { generalDefinitionId: 'filler-dong-zhuo', revealed: true } } } : x)) };
      let r = hi.run(withCaoPi, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal' } }]);
      while (r.pendingResponse) r = hi.pass(r);
      expect(askedAbout(r)).toBe('unnatural-death');
      r = hi.use(r);
      expect(handIds(r, 'seat-a')).toEqual(['d1', 'd2', 'd3']);
      expect(ids(r, 'discardPile')).toEqual(expect.arrayContaining(['a1', 'b1']));
    });

    it('without him, the reward draws 3 as before', () => {
      const s = run(ident(table({ 'seat-a:hand': [club('a1')], drawPile: [card('d1', 'shan'), card('d2', 'shan'), card('d3', 'shan')] }, { hp: { 'seat-b': 1 } })));
      expect(handIds(s, 'seat-a')).toEqual(['a1', 'd1', 'd2', 'd3']);
    });
  });
});

describe('Xu Shu: Speechless', () => {
  const xs = { generals: { 'seat-a': ['xu-shu', 'filler-dong-zhuo'] as [string, string] } };
  const tool = (id: string, def: string) => card(id, def, 'spade', 5);
  const nobody = (s: GameState) => { let r = s; while (r.pendingResponse) r = h.pass(r); return r; };
  const own = (cards: Record<string, ReturnType<typeof card>[]>, o: Record<string, unknown> = {}) => table(cards, { ...xs, ...o });
  const byOther = (cards: Record<string, ReturnType<typeof card>[]>) => table(cards, { ...xs, owner: 'seat-b' });

  it('a Duel another seat plays on him has no effect, and the card is wasted', () => {
    const s = nobody(h.play(byOther({ 'seat-b:hand': [tool('d', 'duel')] }), 'd', 'seat-a'));
    expect(s.pendingResponse).toBeNull();
    expect(hp(s, 'seat-a')).toBe(4);
    expect(ids(s, 'discardPile')).toContain('d');
    expect(abilityLog(s).some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'speechless' && e.outcome === 'no-effect')).toBe(true);
  });

  it('Steal and Break at him have no effect: nothing is taken or discarded', () => {
    for (const def of ['steal', 'break']) {
      const s = nobody(h.play(byOther({ 'seat-b:hand': [tool('t', def)], 'seat-a:hand': [card('x', 'shan')] }), 't', 'seat-a'));
      expect(s.pendingChoice).toBeUndefined();
      expect(handIds(s, 'seat-a')).toEqual(['x']);
    }
  });

  it('a Duel he plays on another seat has no effect either', () => {
    const s = nobody(h.play(own({ 'seat-a:hand': [tool('d', 'duel')] }), 'd', 'seat-b'));
    expect(s.pendingResponse).toBeNull();
    expect(hp(s, 'seat-b')).toBe(4);
    expect(hp(s, 'seat-a')).toBe(4);
  });

  it('a group Tool by another seat skips him only: Barbarians damage the others', () => {
    const s = nobody(h.play(byOther({ 'seat-b:hand': [tool('b', 'barbarians')] }), 'b'));
    let r = s;
    while (r.pendingResponse) r = h.pass(r);
    expect(hp(r, 'seat-a')).toBe(4);
    expect(hp(r, 'seat-c')).toBe(3);
    expect(hp(r, 'seat-d')).toBe(3);
  });

  it('Peach Garden he plays heals only him', () => {
    const base = own({ 'seat-a:hand': [tool('p', 'peach-garden')] }, { hp: { 'seat-a': 2, 'seat-b': 2, 'seat-c': 2, 'seat-d': 2 } });
    const s = nobody(h.play(base, 'p'));
    expect(hp(s, 'seat-a')).toBe(3);
    expect(hp(s, 'seat-b')).toBe(2);
    expect(hp(s, 'seat-c')).toBe(2);
  });

  it('Peach Garden another seat plays skips him', () => {
    const base = table({ 'seat-b:hand': [tool('p', 'peach-garden')] }, { ...xs, owner: 'seat-b', hp: { 'seat-a': 2, 'seat-b': 2, 'seat-c': 2, 'seat-d': 2 } });
    const s = nobody(h.play(base, 'p'));
    expect(hp(s, 'seat-a')).toBe(2);
    expect(hp(s, 'seat-b')).toBe(3);
    expect(hp(s, 'seat-c')).toBe(3);
  });

  it('Harvest he plays gives picks to him only', () => {
    const base = own({ 'seat-a:hand': [tool('h', 'harvest')], drawPile: [card('d1', 'shan'), card('d2', 'shan'), card('d3', 'shan'), card('d4', 'shan')] });
    let s = h.play(base, 'h');
    s = nobody(s);
    expect(s.pendingChoice?.seatId).toBe('seat-a');
    s = h.choose(s, 'd1');
    s = nobody(s);
    expect(s.pendingChoice).toBeUndefined();
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
    expect(handIds(s, 'seat-b')).toEqual([]);
  });

  it('a Tool aimed at himself alone still works: Draw Two', () => {
    const s = nobody(h.play(own({ 'seat-a:hand': [tool('t', 'draw-two')], drawPile: [card('d1', 'shan'), card('d2', 'shan')] }), 't'));
    expect(handIds(s, 'seat-a')).toEqual(['d1', 'd2']);
  });

  it('delayed Tools still work on him, and he can still place them', () => {
    const on = h.play(byOther({ 'seat-b:hand': [card('c', 'capture', 'spade', 6)] }), 'c', 'seat-a');
    expect(ids(on, 'seat-a:judgment')).toEqual(['c']);
    const from = h.play(own({ 'seat-a:hand': [card('c', 'capture', 'spade', 6)] }), 'c', 'seat-b');
    expect(ids(from, 'seat-b:judgment')).toEqual(['c']);
  });

  it('Sha is untouched', () => {
    const s = h.play(own({ 'seat-a:hand': [card('s', 'sha')] }), 's', 'seat-b');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
  });
});

describe('Xu Shu: Recommendation', () => {
  const xs = { generals: { 'seat-a': ['xu-shu', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-a': 2 }, maxHp: { 'seat-a': 3 } };
  const basics = [card('b1', 'sha'), card('b2', 'shan'), card('b3', 'peach', 'heart'), card('b4', 'sha', 'club')];
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) =>
    table({ 'seat-a:hand': basics, drawPile: [card('d1', 'shan'), card('d2', 'shan'), card('d3', 'shan'), card('d4', 'shan')], ...cards }, { ...xs, ...o });
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'recommendation');
  const recommend = (s: GameState, picks: string[], target = 'seat-b') => h.choose(h.select(h.useSkill(s, 'seat-a', 'recommendation'), ...picks), target);

  it('is offered in his Play Phase with a card and another seat, once per turn', () => {
    expect(offered(start())).toBe(true);
    expect(offered(start({ 'seat-a:hand': [] }))).toBe(false);
    expect(offered(start({}, { phase: 'Draw' }))).toBe(false);
    expect(offered(recommend(start(), ['b1']))).toBe(false);
  });

  it('discards 1 to 3 cards and the chosen seat draws as many', () => {
    for (const picks of [['b1'], ['b1', 'b2'], ['b1', 'b2', 'b3']]) {
      const s = recommend(start(), picks);
      expect(handIds(s, 'seat-b')).toEqual(['d1', 'd2', 'd3'].slice(0, picks.length));
      expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(picks));
    }
  });

  it('needs at least 1 card and allows at most 3', () => {
    const s = h.useSkill(start(), 'seat-a', 'recommendation');
    expect(s.pendingSelection).toMatchObject({ min: 1, max: 3 });
  });

  it('may discard worn cards, which are discarded from play', () => {
    const s = recommend(start({ 'seat-a:equip': [card('w1', 'silver-lion', 'club', 1)] }), ['w1', 'b1']);
    expect(ids(s, 'seat-a:equip')).toEqual([]);
    expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['w1', 'b1']));
    expect(handIds(s, 'seat-b')).toEqual(['d1', 'd2']);
  });

  it('cannot choose himself', () => {
    const s = h.select(h.useSkill(start(), 'seat-a', 'recommendation'), 'b1');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-b', 'seat-c', 'seat-d']);
  });

  it('3 cards of one type recover 1 HP', () => {
    expect(hp(recommend(start(), ['b1', 'b2', 'b3']), 'seat-a')).toBe(3);
  });

  it('3 cards of different types, or fewer than 3, do not', () => {
    const mixed = start({ 'seat-a:hand': [card('b1', 'sha'), card('b2', 'shan'), card('t1', 'duel')] });
    expect(hp(recommend(mixed, ['b1', 'b2', 't1']), 'seat-a')).toBe(2);
    expect(hp(recommend(start(), ['b1', 'b2']), 'seat-a')).toBe(2);
  });

  it('3 Tools count as one type, delayed or not, and so do 3 Equipment cards of different slots', () => {
    const tools = start({ 'seat-a:hand': [card('t1', 'duel'), card('t2', 'steal'), card('t3', 'capture', 'spade', 6)] });
    expect(hp(recommend(tools, ['t1', 't2', 't3']), 'seat-a')).toBe(3);
    const gear = start({ 'seat-a:hand': [card('g1', 'silver-lion', 'club', 1), card('g2', 'serpent-spear', 'spade', 5)], 'seat-a:equip': [card('g3', 'green-dragon-blade', 'spade', 5)] });
    expect(hp(recommend(gear, ['g1', 'g2', 'g3']), 'seat-a')).toBe(3);
  });

  it('at full HP nothing is healed, and the discard and draw still happen', () => {
    const s = recommend(start({}, { hp: { 'seat-a': 3 } }), ['b1', 'b2', 'b3']);
    expect(hp(s, 'seat-a')).toBe(3);
    expect(handIds(s, 'seat-b')).toEqual(['d1', 'd2', 'd3']);
  });

  it('cancelling the pick spends nothing', () => {
    const s = h.cancel(h.useSkill(start(), 'seat-a', 'recommendation'));
    expect(offered(s)).toBe(true);
  });
});

describe('Ling Tong: Whirlwind', () => {
  const lt = { generals: { 'seat-a': ['ling-tong', 'filler-dong-zhuo'] as [string, string] } };
  const gear = (id: string) => card(id, 'silver-lion', 'club', 1);
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) =>
    table({ 'seat-a:equip': [gear('w1')], ...cards }, { ...lt, ...o });
  const lose = (s: GameState, cardId = 'w1', toZoneId = 'discardPile') => h.run(s, [{ kind: 'MoveCardEffect', cardInstanceId: cardId, toZoneId }]);

  it('asks when a card leaves his equipment, offering Attack, Damage or Don\'t', () => {
    const s = lose(start());
    expect(askedAbout(s)).toBe('whirlwind');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['whirlwind-attack', 'whirlwind-damage', 'decline']);
  });

  it('Attack: a Sha at any other seat, at any distance, answered like a Sha, and not counted toward his one Sha', () => {
    let s = h.choose(lose(start()), 'whirlwind-attack');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-b', 'seat-c', 'seat-d']);
    s = h.choose(s, 'seat-c');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-c');
    expect(s.turn.ownerUses?.['sha']).toBeUndefined();
    s = h.pass(s);
    expect(hp(s, 'seat-c')).toBe(3);
  });

  it('Attack can be answered with a Shan', () => {
    let s = h.choose(h.choose(lose(start({ 'seat-c:hand': [card('x', 'shan')] })), 'whirlwind-attack'), 'seat-c');
    s = h.respond(s, 'x');
    expect(hp(s, 'seat-c')).toBe(4);
  });

  it('Damage: 1 damage to a seat at distance 1 or less, which cannot be answered', () => {
    let s = h.choose(lose(start({ 'seat-c:hand': [card('x', 'shan')] })), 'whirlwind-damage');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-b', 'seat-d']);
    s = h.choose(s, 'seat-b');
    expect(hp(s, 'seat-b')).toBe(3);
    expect(s.pendingResponse).toBeNull();
  });

  it('Don\'t does nothing', () => {
    const s = h.decline(lose(start()));
    expect(s.pendingChoice).toBeUndefined();
    expect(s.pendingResponse).toBeNull();
    expect(hp(s, 'seat-b')).toBe(4);
  });

  it('asks once for a whole equipment area leaving together', () => {
    const s = h.run(start({ 'seat-a:equip': [gear('w1'), card('w2', 'green-dragon-blade', 'spade', 5)] }), [{ kind: 'DiscardZoneEffect', zoneId: 'seat-a:equip' }]);
    expect(askedAbout(s)).toBe('whirlwind');
    const after = h.decline(s);
    expect(askedAbout(after)).toBeNull();
  });

  it('asks again for a separate loss', () => {
    let s = h.decline(lose(start({ 'seat-a:equip': [gear('w1'), card('w2', 'green-dragon-blade', 'spade', 5)] })));
    s = lose(s, 'w2');
    expect(askedAbout(s)).toBe('whirlwind');
  });

  it('counts a card taken or moved to another seat\'s equipment too, and not a card that stays in his equipment', () => {
    expect(askedAbout(lose(start(), 'w1', 'seat-b:equip'))).toBe('whirlwind');
    expect(askedAbout(lose(start(), 'w1', 'seat-a:equip'))).toBeNull();
  });

  it('is not asked when another seat loses equipment, or when he is out of the game', () => {
    expect(askedAbout(lose(start({ 'seat-b:equip': [gear('w2')] }), 'w2'))).toBeNull();
    const gone = { ...start(), seats: start().seats.map((x) => (x.id === 'seat-a' ? { ...x, eliminated: true } : x)) };
    expect(askedAbout(lose(gone))).toBeNull();
  });

  it('a replaced weapon asks before the new one is equipped', () => {
    const base = start({ 'seat-a:equip': [card('old', 'green-dragon-blade', 'spade', 5)], 'seat-a:hand': [card('new', 'serpent-spear', 'spade', 12)] });
    const s = h.play(base, 'new');
    expect(askedAbout(s)).toBe('whirlwind');
    expect(ids(s, 'seat-a:equip')).toEqual([]);
    expect(handIds(s, 'seat-a').concat(ids(s, 'processing'))).toContain('new');
    const done = h.decline(s);
    expect(ids(done, 'seat-a:equip')).toEqual(['new']);
  });

  it('Wine in his own turn boosts the Attack', () => {
    const s = h.pass(h.choose(h.choose(lose(start({}, { flags: { wine: true } })), 'whirlwind-attack'), 'seat-b'));
    expect(hp(s, 'seat-b')).toBe(2);
    expect(s.turn.flags?.['wine']).toBeFalsy();
  });

  it('Attack skips seats that cannot be targeted by a Sha', () => {
    const s = h.choose(lose(start({}, { generals: { 'seat-a': ['ling-tong', 'filler-dong-zhuo'], 'seat-c': ['zhuge-liang', 'filler-dong-zhuo'] } })), 'whirlwind-attack');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-b', 'seat-d']);
  });
});

describe('Xu Sheng: Broken Arms', () => {
  const xsh = { generals: { 'seat-a': ['xu-sheng', 'filler-dong-zhuo'] as [string, string] } };
  const shaCard = { as: 'sha', colour: 'none' as const, physical: [] };
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) =>
    table({ drawPile: Array.from({ length: 8 }, (_, i) => card(`d${i + 1}`, 'shan')), ...cards }, { ...xsh, ...o });
  const dmg = (m: typeof h, s: GameState, source: string | null, target = 'seat-b', o: { card?: typeof shaCard | null; chained?: boolean } = {}) =>
    m.run(s, [{ kind: 'DamageEffect', damage: { source: source ? { kind: 'seat' as const, seatId: source } : null, target: { kind: 'seat' as const, seatId: target }, amount: 1, nature: 'normal' as const, ...(o.card === null ? {} : { cause: { card: o.card ?? shaCard } }), ...(o.chained ? { chained: true } : {}) } }]);
  const faceDownOf = (s: GameState, id: string) => !!s.seats.find((x) => x.id === id)!.faceDown;

  it('asks after his Sha damages a seat; Use turns it over and it draws as many cards as its HP', () => {
    let s = dmg(h, start(), 'seat-a');
    expect(askedAbout(s)).toBe('broken-arms');
    s = h.use(s);
    expect(faceDownOf(s, 'seat-b')).toBe(true);
    expect(handIds(s, 'seat-b')).toEqual(['d1', 'd2', 'd3']);
  });

  it('Don\'t does nothing', () => {
    const s = h.decline(dmg(h, start(), 'seat-a'));
    expect(faceDownOf(s, 'seat-b')).toBe(false);
    expect(handIds(s, 'seat-b')).toEqual([]);
  });

  it('a face-down target turns face up', () => {
    const base = start();
    const down = { ...base, seats: base.seats.map((x) => (x.id === 'seat-b' ? { ...x, faceDown: true as const } : x)) };
    const s = h.use(dmg(h, down, 'seat-a'));
    expect(faceDownOf(s, 'seat-b')).toBe(false);
    expect(handIds(s, 'seat-b')).toHaveLength(3);
  });

  it('draws at most 5', () => {
    const s = h.use(dmg(h, start({}, { hp: { 'seat-b': 8 }, maxHp: { 'seat-b': 8 } }), 'seat-a'));
    expect(handIds(s, 'seat-b')).toHaveLength(5);
  });

  it('counts a Sha made by a skill, and each seat damaged along a chain', () => {
    let s = dmg(h, start(), 'seat-a', 'seat-b', { chained: true });
    expect(askedAbout(s)).toBe('broken-arms');
    s = h.use(s);
    s = dmg(h, s, 'seat-a', 'seat-c', { chained: true });
    expect(askedAbout(s)).toBe('broken-arms');
  });

  it('does not count a Tool\'s damage, damage with no card, another seat\'s Sha, or damage to himself', () => {
    expect(askedAbout(dmg(h, start(), 'seat-a', 'seat-b', { card: { as: 'duel', colour: 'none', physical: [] } as unknown as typeof shaCard }))).toBeNull();
    expect(askedAbout(dmg(h, start(), 'seat-a', 'seat-b', { card: null }))).toBeNull();
    expect(askedAbout(dmg(h, start(), 'seat-c'))).toBeNull();
    expect(askedAbout(dmg(h, start(), 'seat-a', 'seat-a'))).toBeNull();
  });

  it('waits for a dying round, asks if the target is saved, and not at all if it dies', () => {
    const hurt = (cards: Record<string, ReturnType<typeof card>[]> = {}) => start(cards, { hp: { 'seat-b': 1 } });
    const dying = dmg(hk, hurt(), 'seat-a');
    expect(dying.pendingResponse?.respondingSeatId).toBe('seat-b');
    expect(askedAbout(dying)).toBeNull();
    const saved = hk.respond(dmg(hk, hurt({ 'seat-b:hand': [card('p1', 'peach', 'heart')] }), 'seat-a'), 'p1');
    expect(askedAbout(saved)).toBe('broken-arms');
    let dead = dmg(hk, hurt(), 'seat-a');
    while (dead.pendingResponse) dead = hk.pass(dead);
    expect(askedAbout(dead)).toBeNull();
  });

  it('is not asked once he is out of the game', () => {
    const base = start();
    const gone = { ...base, seats: base.seats.map((x) => (x.id === 'seat-a' ? { ...x, eliminated: true } : x)) };
    expect(askedAbout(dmg(h, gone, 'seat-a'))).toBeNull();
  });
});

describe('Wu Guotai: Exposure', () => {
  const wg = { generals: { 'seat-a': ['wu-guotai', 'filler-dong-zhuo'] as [string, string] }, maxHp: { 'seat-a': 3 }, hp: { 'seat-a': 1 } };
  const gear = (id: string, def = 'silver-lion') => card(id, def, 'club', 1);
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) => table(cards, { ...wg, ...o });
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'exposure');

  it('is offered in her Play Phase while hurt, and not at full HP', () => {
    expect(offered(start())).toBe(true);
    expect(offered(start({}, { hp: { 'seat-a': 3 } }))).toBe(false);
    expect(offered(start({}, { phase: 'Draw' }))).toBe(false);
  });

  it('swaps all the equipment of two seats', () => {
    const base = start({ 'seat-b:equip': [gear('b1'), gear('b2', 'green-dragon-blade')], 'seat-c:equip': [gear('c1', 'serpent-spear')] });
    let s = h.select(h.useSkill(base, 'seat-a', 'exposure'), 'seat-b');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(expect.arrayContaining(['seat-c']));
    s = h.choose(s, 'seat-c');
    expect(ids(s, 'seat-b:equip')).toEqual(['c1']);
    expect(ids(s, 'seat-c:equip').sort()).toEqual(['b1', 'b2']);
  });

  it('may give everything to a seat with no equipment, herself included', () => {
    const base = start({ 'seat-a:equip': [gear('a1')] });
    const s = h.choose(h.select(h.useSkill(base, 'seat-a', 'exposure'), 'seat-a'), 'seat-b');
    expect(ids(s, 'seat-a:equip')).toEqual([]);
    expect(ids(s, 'seat-b:equip')).toEqual(['a1']);
  });

  it('the difference must be strictly below her missing HP', () => {
    const two = start({ 'seat-b:equip': [gear('b1'), gear('b2', 'green-dragon-blade')] }, { hp: { 'seat-a': 1 } });
    const first = h.useSkill(two, 'seat-a', 'exposure');
    expect(first.pendingSelection?.eligibleIds).not.toContain('seat-b');
    const wider = start({ 'seat-b:equip': [gear('b1'), gear('b2', 'green-dragon-blade')] }, { hp: { 'seat-a': 0 } });
    expect(h.useSkill(wider, 'seat-a', 'exposure').pendingSelection?.eligibleIds).toContain('seat-b');
  });

  it('is once per turn', () => {
    const base = start({ 'seat-b:equip': [gear('b1')] });
    const s = h.choose(h.select(h.useSkill(base, 'seat-a', 'exposure'), 'seat-b'), 'seat-c');
    expect(offered(s)).toBe(false);
  });

  it('is one instance per seat: Ling Tong, losing two cards in the swap, is asked once', () => {
    const base = start({ 'seat-b:equip': [gear('b1'), gear('b2', 'green-dragon-blade')] }, { hp: { 'seat-a': 0 }, generals: { 'seat-a': ['wu-guotai', 'filler-dong-zhuo'], 'seat-b': ['ling-tong', 'filler-dong-zhuo'] } });
    let s = h.choose(h.select(h.useSkill(base, 'seat-a', 'exposure'), 'seat-b'), 'seat-c');
    expect(askedAbout(s)).toBe('whirlwind');
    s = h.decline(s);
    expect(askedAbout(s)).toBeNull();
  });

  it('cancelling the pick spends nothing', () => {
    expect(offered(h.cancel(h.useSkill(start(), 'seat-a', 'exposure')))).toBe(true);
  });
});

describe('Wu Guotai: Amend', () => {
  const wg = { generals: { 'seat-a': ['wu-guotai', 'filler-dong-zhuo'] as [string, string] } };
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) => table(cards, { ...wg, hp: { 'seat-b': 1 }, ...o });
  const hit = (s: GameState, target = 'seat-b') =>
    hk.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-c' }, target: { kind: 'seat', seatId: target }, amount: 1, nature: 'normal' } }]);

  it('asks when a seat with a hand enters the Brink of Death', () => {
    const s = hit(start({ 'seat-b:hand': [card('t', 'duel')] }));
    expect(askedAbout(s)).toBe('amend');
    expect(s.pendingChoice?.seatId).toBe('seat-a');
  });

  it('not for a seat with no hand cards, or when she is out', () => {
    expect(askedAbout(hit(start()))).toBeNull();
    const base = start({ 'seat-b:hand': [card('t', 'duel')] });
    expect(askedAbout(hit({ ...base, seats: base.seats.map((x) => (x.id === 'seat-a' ? { ...x, eliminated: true } : x)) }))).toBeNull();
  });

  it('a non-Basic card is shown and discarded, and the seat recovers 1 HP and is saved', () => {
    const s = hk.use(hit(start({ 'seat-b:hand': [card('t', 'duel')] })));
    expect(s.log.some((e) => e.kind === 'CardShownEvent' && e.card.instanceId === 't')).toBe(true);
    expect(ids(s, 'discardPile')).toEqual(['t']);
    expect(hp(s, 'seat-b')).toBe(1);
    expect(s.pendingResponse).toBeNull();
  });

  it('a Basic card stays in the hand and the Peach round goes on', () => {
    const s = hk.use(hit(start({ 'seat-b:hand': [card('x', 'shan')] })));
    expect(handIds(s, 'seat-b')).toEqual(['x']);
    expect(hp(s, 'seat-b')).toBe(0);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
  });

  it('the card is random among the hand for another seat', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const base = start({ 'seat-b:hand': [card('t', 'duel'), card('u', 'steal'), card('v', 'break')] });
      const s = hk.use(hit({ ...base, rng: { seed, counter: 0 } }));
      ids(s, 'discardPile').forEach((id) => seen.add(id));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('for herself she chooses the card', () => {
    const base = start({ 'seat-a:hand': [card('x', 'shan'), card('t', 'duel')] }, { hp: { 'seat-a': 1, 'seat-b': 4 } });
    let s = hk.use(hit(base, 'seat-a'));
    expect(s.pendingSelection?.eligibleIds.sort()).toEqual(['t', 'x']);
    s = hk.select(s, 't');
    expect(ids(s, 'discardPile')).toEqual(['t']);
    expect(hp(s, 'seat-a')).toBe(1);
  });

  it('declining leaves the dying round as it is, and she is not asked twice for it', () => {
    let s = hk.decline(hit(start({ 'seat-b:hand': [card('t', 'duel')] })));
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    expect(askedAbout(s)).toBeNull();
    while (s.pendingResponse) s = hk.pass(s);
    expect(s.seats.find((x) => x.id === 'seat-b')!.eliminated).toBe(true);
  });

  it('works in any turn, and heals 1 only (not a Peach)', () => {
    const s = hk.use(hit(start({ 'seat-b:hand': [card('t', 'duel')] }, { owner: 'seat-c', hp: { 'seat-b': 1 } })));
    expect(hp(s, 'seat-b')).toBe(1);
  });
});

describe('Chen Gong: Brilliant Scheme', () => {
  const cgo = { generals: { 'seat-a': ['chen-gong', 'filler-dong-zhuo'] as [string, string] } };
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) =>
    table({ 'seat-a:hand': [card('s1', 'sha'), card('x1', 'shan')], drawPile: [card('d1', 'shan'), card('d2', 'shan')], ...cards }, { ...cgo, ...o });
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'brilliant-scheme');
  // Gives `cardId` to seat-b, then names `target`.
  const scheme = (s: GameState, cardId = 's1', target = 'seat-c') => h.choose(h.select(h.select(h.useSkill(s, 'seat-a', 'brilliant-scheme'), cardId), 'seat-b'), target);

  it('is offered in his Play Phase with a Sha or equipment card, and not otherwise', () => {
    expect(offered(start())).toBe(true);
    expect(offered(start({ 'seat-a:hand': [card('x1', 'shan')] }))).toBe(false);
    expect(offered(start({ 'seat-a:hand': [card('x1', 'shan')], 'seat-a:equip': [card('w1', 'silver-lion', 'club', 1)] }))).toBe(true);
    expect(offered(start({}, { phase: 'Draw' }))).toBe(false);
  });

  it('only a Sha or an equipment card can be given', () => {
    expect(h.useSkill(start({ 'seat-a:equip': [card('w1', 'silver-lion', 'club', 1)] }), 'seat-a', 'brilliant-scheme').pendingSelection?.eligibleIds.sort()).toEqual(['s1', 'w1']);
  });

  it('gives the card, then names a seat in the receiver\'s attack range', () => {
    const s = h.select(h.select(h.useSkill(start(), 'seat-a', 'brilliant-scheme'), 's1'), 'seat-b');
    expect(handIds(s, 'seat-b')).toEqual(['s1']);
    expect(s.pendingChoice?.seatId).toBe('seat-a');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-a', 'seat-c']);
    expect(s.pendingChoice?.options.map((o) => o.id)).not.toContain('seat-d');
  });

  it('the receiver then picks the named seat to attack, or to draw 1 card', () => {
    const s = scheme(start());
    expect(s.pendingChoice?.seatId).toBe('seat-b');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-c', 'scheme-draw']);
  });

  it('attack: a Sha with no card, which the receiver keeps and which does not count as played', () => {
    let s = h.choose(scheme(start()), 'seat-c');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-c');
    s = h.pass(s);
    expect(hp(s, 'seat-c')).toBe(3);
    expect(handIds(s, 'seat-b')).toEqual(['s1']);
    expect(s.turn.ownerUses?.['sha']).toBeUndefined();
  });

  it('draw: the receiver draws 1 card and keeps the given one', () => {
    const s = h.choose(scheme(start()), 'scheme-draw');
    expect(handIds(s, 'seat-b')).toEqual(['s1', 'd1']);
    expect(s.pendingResponse).toBeNull();
  });

  it('an equipped card may be given, leaving his equipment', () => {
    const s = h.select(h.select(h.useSkill(start({ 'seat-a:equip': [card('w1', 'silver-lion', 'club', 1)] }), 'seat-a', 'brilliant-scheme'), 'w1'), 'seat-b');
    expect(ids(s, 'seat-a:equip')).toEqual([]);
    expect(handIds(s, 'seat-b')).toEqual(['w1']);
  });

  it('is once per turn', () => {
    expect(offered(h.choose(scheme(start()), 'scheme-draw'))).toBe(false);
  });
});

describe('Chen Gong: Delayed Wisdom', () => {
  const cgo = { generals: { 'seat-a': ['chen-gong', 'filler-dong-zhuo'] as [string, string] }, owner: 'seat-b' };
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) => table(cards, { ...cgo, ...o });
  const hurtBy = (s: GameState) =>
    h.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
  const nobody = (s: GameState) => { let r = s; while (r.pendingResponse) r = h.pass(r); return r; };

  it('after damage outside his turn, a Sha has no effect on him for the rest of the turn', () => {
    const s0 = hurtBy(start({ 'seat-b:hand': [card('s1', 'sha'), card('s2', 'sha', 'club')] }));
    expect(s0.turn.flags?.['delayed-wisdom:seat-a']).toBe(true);
    const s = nobody(h.play(s0, 's1', 'seat-a'));
    expect(hp(s, 'seat-a')).toBe(3);
    expect(ids(s, 'discardPile')).toContain('s1');
  });

  it('a non-delay Tool has no effect either, and a group Tool skips him', () => {
    const s0 = hurtBy(start({ 'seat-b:hand': [card('d', 'duel'), card('b', 'barbarians')] }));
    const duel = nobody(h.play(s0, 'd', 'seat-a'));
    expect(hp(duel, 'seat-a')).toBe(3);
    const mass = nobody(h.play(s0, 'b'));
    expect(hp(mass, 'seat-a')).toBe(3);
    expect(hp(mass, 'seat-c')).toBe(3);
  });

  it('delayed Tools still work on him', () => {
    const s = h.play(hurtBy(start({ 'seat-b:hand': [card('c', 'capture', 'spade', 6)] })), 'c', 'seat-a');
    expect(ids(s, 'seat-a:judgment')).toEqual(['c']);
  });

  it('before any damage, and in his own turn, there is no immunity', () => {
    const plain = nobody(h.play(start({ 'seat-b:hand': [card('s1', 'sha')] }), 's1', 'seat-a'));
    expect(hp(plain, 'seat-a')).toBe(3);
    const own = table({ 'seat-b:hand': [card('s1', 'sha')] }, { generals: cgo.generals, owner: 'seat-a' });
    const hit = h.run(own, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
    expect(hit.turn.flags?.['delayed-wisdom:seat-a']).toBeFalsy();
  });
});

describe('Gao Shun: Ambush', () => {
  const gs = { generals: { 'seat-a': ['gao-shun', 'filler-dong-zhuo'] as [string, string] } };
  const shaPlaysOf = (s: GameState, cardId: string) => h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === cardId);
  const targetsOf = (s: GameState, cardId: string) => shaPlaysOf(s, cardId).flatMap((a) => (a.kind === 'PlayCardAction' ? (a.targets.length > 0 ? a.targets.map((t) => (t.kind === 'seat' ? t.seatId : '')) : ((a as { pickTargets?: { eligibleIds: string[] } }).pickTargets?.eligibleIds ?? [])) : []));
  const start = (mine: number, theirs: number, cards: Record<string, ReturnType<typeof card>[]> = {}) =>
    table({ 'seat-a:hand': [card('k', 'shan', 'spade', mine), card('s1', 'sha'), card('s2', 'sha', 'club'), card('s3', 'sha', 'heart')], 'seat-c:hand': [card('c', 'shan', 'heart', theirs)], ...cards }, gs);
  // Competes with seat-c (2 away; his range is 1).
  const compete = (s: GameState) => h.select(h.select(h.select(h.useSkill(s, 'seat-a', 'ambush'), 'seat-c'), 'k'), 'c');
  const offered = (s: GameState) => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'ambush');

  it('is offered in his Play Phase with a hand card and another seat holding one, once per turn', () => {
    expect(offered(start(13, 2))).toBe(true);
    expect(offered(start(13, 2, { 'seat-c:hand': [] }))).toBe(false);
    expect(offered(compete(start(13, 2)))).toBe(false);
  });

  it('a win: his Sha may target that opponent at any distance, and others as before', () => {
    expect(targetsOf(start(13, 2), 's1')).not.toContain('seat-c');
    const s = compete(start(13, 2));
    expect(targetsOf(s, 's1')).toEqual(expect.arrayContaining(['seat-b', 'seat-c', 'seat-d']));
  });

  it('a win: Sha at the opponent are not counted toward his one Sha, those at others are', () => {
    let s = compete(start(13, 2));
    s = h.pass(h.play(s, 's1', 'seat-c'));
    expect(hp(s, 'seat-c')).toBe(3);
    s = h.pass(h.play(s, 's2', 'seat-c'));
    expect(hp(s, 'seat-c')).toBe(2);
    s = h.pass(h.play(s, 's3', 'seat-b'));
    expect(targetsOf(s, 's1').length).toBe(0);
  });

  it('after a Sha at another seat reaches the limit, Sha at the opponent are still allowed', () => {
    let s = compete(start(13, 2));
    s = h.pass(h.play(s, 's1', 'seat-b'));
    expect(shaPlaysOf(s, 's2').length).toBeGreaterThan(0);
    expect(targetsOf(s, 's2')).toEqual(['seat-c']);
  });

  it('a win: the opponent\'s armor is ignored (Black Shield would stop a black Sha)', () => {
    const armed = { 'seat-c:equip': [card('bs', 'black-shield', 'club', 2)] };
    const ignored = h.run(compete(start(13, 2, armed)), []);
    const played = ((): GameState => { const r = h.play(ignored, 's1', 'seat-c'); return r.pendingResponse ? h.pass(r) : r; })();
    expect(hp(played, 'seat-c')).toBe(3);
  });

  it('armor of other seats still works for him', () => {
    const s = compete(start(13, 2, { 'seat-b:equip': [card('bs', 'black-shield', 'club', 2)] }));
    const r = h.play(s, 's1', 'seat-b');
    expect(hp(r, 'seat-b')).toBe(4);
    expect(r.pendingResponse).toBeNull();
  });

  it('a loss, or a tie: no Sha this turn', () => {
    expect(shaPlaysOf(compete(start(2, 13)), 's1')).toEqual([]);
    expect(shaPlaysOf(compete(start(7, 7)), 's1')).toEqual([]);
  });

  it('a Sha played before the compete kept counting as before', () => {
    let s = h.pass(h.play(start(13, 2), 's1', 'seat-b'));
    s = compete(s);
    expect(targetsOf(s, 's2')).toEqual(['seat-c']);
  });
});

describe('Gao Shun: Forbid Drink', () => {
  const gs = { generals: { 'seat-a': ['gao-shun', 'filler-dong-zhuo'] as [string, string] } };
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: Record<string, unknown> = {}) => table({ 'seat-a:hand': [card('w', 'wine', 'spade', 9)], ...cards }, { ...gs, ...o });

  it('a Wine card can be played as a Sha, and counts toward his one Sha', () => {
    const base = start({ 'seat-a:hand': [card('w', 'wine', 'spade', 9), card('s1', 'sha')] });
    const s = h.pass(h.select(h.convert(base, 'seat-a', 'wine-as-sha', 'seat-b'), 'w'));
    expect(hp(s, 'seat-b')).toBe(3);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's1')).toBe(false);
  });

  it('he cannot play Wine as Wine: no boost', () => {
    expect(h.legal(start(), 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 'w')).toBe(false);
  });

  it('another seat can still play Wine', () => {
    const s = table({ 'seat-b:hand': [card('w', 'wine', 'spade', 9)] }, { ...gs, owner: 'seat-b' });
    expect(h.legal(s, 'seat-b').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 'w')).toBe(true);
  });

  it('it answers as a Sha too: a Duel is answered with Wine', () => {
    const s = h.play(table({ 'seat-b:hand': [card('d', 'duel')], 'seat-a:hand': [card('w', 'wine', 'spade', 9)] }, { ...gs, owner: 'seat-b' }), 'd', 'seat-a');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction' && a.via.conversionId === 'wine-as-sha')).toBe(true);
  });

  it('it cannot save him in his own dying round', () => {
    const s = hk.run(table({ 'seat-a:hand': [card('w', 'wine', 'spade', 9)], 'seat-b:hand': [] }, { ...gs, hp: { 'seat-a': 1 } }), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount: 1, nature: 'normal' } }]);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-a');
    expect(hk.legal(s, 'seat-a').some((a) => a.kind === 'RespondAction' && a.cardInstanceId === 'w')).toBe(false);
  });
});
