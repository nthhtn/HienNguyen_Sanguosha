import type { CardInstance, GameState } from 'engine';
import { askedAbout, abilityLog, card, harness, hp, ids, registry, table } from '../../generals/skills.testing';
import type { TableOptions } from '../../generals/skills.testing';
import { seatDistance } from '../../shared/queries';
import { wouldStop } from '../../shared/stops';

const h = harness();
const { play, pass, use, decline, run } = h;

const jingFan = card('jf', 'jing-fan', 'heart', 5);
const iron = card('ia', 'iron-armor', 'spade', 9);
const plate = card('bp', 'breastplate', 'club', 2);
const chains = card('ch', 'chains', 'club', 12);
const blaze = card('bz', 'blaze', 'heart', 2);
const sha = card('s', 'sha', 'spade', 7);
const fireSha = card('f', 'fire-attack', 'heart', 4);
const pommel = card('pm', 'black-pommel', 'spade', 6);

const damages = (s: GameState) => s.log.flatMap((e) => (e.kind === 'DamageDealtEvent' ? [e.damage] : []));
const outcomes = (s: GameState) => abilityLog(s).map((e) => e.outcome);
const chained = (s: GameState, seatId: string) => !!s.seats.find((x) => x.id === seatId)!.chained;
const chain = (s: GameState, ...seatIds: string[]): GameState => ({ ...s, seats: s.seats.map((x) => (seatIds.includes(x.id) ? { ...x, chained: true as const } : x)) });
const hit = (s: GameState, targetSeatId: string, amount: number, sourceSeatId = 'seat-a') =>
  run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: sourceSeatId }, target: { kind: 'seat', seatId: targetSeatId }, amount, nature: 'normal' } }]);

describe('Jing Fan', () => {
  it('is an offensive Mount: distance to the seat opposite is 1 with it, 2 without', () => {
    expect(registry.cards.get('jing-fan')).toMatchObject({ name: 'Jing Fan', category: 'equipment', equipSlot: 'offensiveMount' });
    expect(seatDistance(table(), 'seat-a', 'seat-c', registry)).toBe(2);
    expect(seatDistance(table({ 'seat-a:equip': [jingFan] }), 'seat-a', 'seat-c', registry)).toBe(1);
  });

  it('replaces a worn Red Hare', () => {
    const s = play(table({ 'seat-a:hand': [jingFan], 'seat-a:equip': [card('rh', 'red-hare', 'heart', 5)] }), 'jf');
    expect(ids(s, 'seat-a:equip')).toEqual(['jf']);
    expect(ids(s, 'discardPile')).toEqual(['rh']);
  });
});

describe('Iron Armor', () => {
  const worn = (cards: Record<string, CardInstance[]>, o: TableOptions = {}) => table({ 'seat-b:equip': [iron], ...cards }, o);

  it('is an Armor', () => {
    expect(registry.cards.get('iron-armor')?.equipSlot).toBe('armor');
  });

  it('a Fire Attack deals no damage, opens no Dodge window and still counts toward the Slash limit', () => {
    const s = play(worn({ 'seat-a:hand': [fireSha], 'seat-b:hand': [card('d', 'shan')] }), 'f', 'seat-b');
    expect(s.pendingResponse).toBeFalsy();
    expect(damages(s)).toEqual([]);
    expect(hp(s, 'seat-b')).toBe(4);
    expect(outcomes(s)).toEqual(['no-effect']);
    expect(s.turn.cardPlays).toEqual({ sha: 1 });
  });

  it('stops a Slash made fire by Fire Fan', () => {
    const s = use(play(worn({ 'seat-a:hand': [sha], 'seat-a:equip': [card('ff', 'fire-fan', 'diamond', 1)] }), 's', 'seat-b'));
    expect(s.pendingResponse).toBeFalsy();
    expect(damages(s)).toEqual([]);
    expect(s.turn.cardPlays).toEqual({ sha: 1 });
  });

  it.each(['sha', 'lightning-attack'])('lets a %s through as usual', (definitionId) => {
    let s = play(worn({ 'seat-a:hand': [card('x', definitionId)] }), 'x', 'seat-b');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    s = pass(s);
    expect(hp(s, 'seat-b')).toBe(3);
  });

  it('a Black Pommel Fire Attack deals its damage', () => {
    const s = pass(play(worn({ 'seat-a:hand': [fireSha], 'seat-a:equip': [pommel] }), 'f', 'seat-b'));
    expect(hp(s, 'seat-b')).toBe(3);
  });

  it('Blaze opens no Wuxie window and shows no card', () => {
    const s = play(worn({ 'seat-a:hand': [blaze], 'seat-b:hand': [card('d', 'shan')], 'seat-c:hand': [card('w', 'wuxie')] }), 'bz', 'seat-b');
    expect(s.pendingResponse).toBeFalsy();
    expect(s.pendingSelection).toBeFalsy();
    expect(s.log.some((e) => e.kind === 'CardShownEvent')).toBe(false);
    expect(abilityLog(s)).toMatchObject([{ abilityId: 'iron-armor', outcome: 'no-effect', targetSeatId: 'seat-a', cardId: 'blaze' }]);
  });

  it.each(['blaze', 'burning-camps'])('cancels %s used by its own wearer', (as) => {
    const s = run(worn({}), [{ kind: 'ToolOnTargetEffect', tool: { as, physical: [], colour: 'none' }, userSeatId: 'seat-b', target: { kind: 'seat', seatId: 'seat-b' }, counterCardIds: [] }]);
    expect(outcomes(s)).toEqual(['no-effect']);
    expect(s.pendingSelection).toBeFalsy();
  });

  it('declares what it stops, for bots', () => {
    const s = worn({});
    const stopped = (as: string, nature?: 'fire') =>
      wouldStop(s, { card: { as, physical: [], colour: 'none', ...(nature ? { nature } : {}) }, userSeatId: 'seat-a', targetSeatId: 'seat-b' }, registry);
    expect([stopped('sha', 'fire'), stopped('blaze'), stopped('burning-camps')]).toEqual([true, true, true]);
    expect([stopped('sha'), stopped('duel')]).toEqual([false, false]);
  });

  describe('against Chains', () => {
    // Wei Wei Shu and one hidden seat: Wei is the big Kingdom, Shu is small.
    const kingdoms = { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'hidden' } as const;
    const o: TableOptions = { kingdoms, generals: { 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo', false] } };
    const cast = (wearer: string, at: string, options: TableOptions = o, already: string[] = []) =>
      play(chain(table({ 'seat-a:hand': [chains], [`${wearer}:equip`]: [iron] }, options), ...already), 'ch', at);

    it('a wearer of a small Kingdom cannot be chained', () => {
      const s = cast('seat-c', 'seat-c');
      expect(chained(s, 'seat-c')).toBe(false);
      expect(abilityLog(s)).toMatchObject([{ abilityId: 'iron-armor', outcome: 'not-chained' }]);
    });

    it('a wearer of a big Kingdom is chained', () => {
      expect(chained(cast('seat-b', 'seat-b'), 'seat-b')).toBe(true);
    });

    it('with no big Kingdom the wearer is chained', () => {
      expect(chained(cast('seat-c', 'seat-c', {}), 'seat-c')).toBe(true);
    });

    it('a wearer already chained is unchained', () => {
      const s = cast('seat-c', 'seat-c', o, ['seat-c']);
      expect(chained(s, 'seat-c')).toBe(false);
      expect(abilityLog(s)).toEqual([]);
    });
  });
});

describe('Breastplate', () => {
  const worn = (cards: Record<string, CardInstance[]> = {}, o: TableOptions = {}) => table({ 'seat-b:equip': [plate], ...cards }, { hp: { 'seat-b': 1 }, ...o });

  it('is an Armor', () => {
    expect(registry.cards.get('breastplate')?.equipSlot).toBe('armor');
  });

  it('at 1 HP asks its wearer; Use discards it and prevents the damage', () => {
    let s = pass(play(worn({ 'seat-a:hand': [sha] }), 's', 'seat-b'));
    expect(askedAbout(s)).toBe('breastplate');
    expect(s.pendingChoice?.seatId).toBe('seat-b');
    s = use(s);
    expect(ids(s, 'discardPile')).toContain('bp');
    expect(ids(s, 'seat-b:equip')).toEqual([]);
    expect(hp(s, 'seat-b')).toBe(1);
    expect(damages(s)).toEqual([]);
    expect(outcomes(s)).toEqual(['prevented-damage']);
  });

  it('does not ask at 2 HP for damage 1', () => {
    const s = hit(worn({}, { hp: { 'seat-b': 2 } }), 'seat-b', 1);
    expect(s.pendingChoice).toBeFalsy();
    expect(hp(s, 'seat-b')).toBe(1);
  });

  it('asks at 2 HP for a Wine Slash of 2', () => {
    let s = play(worn({ 'seat-a:hand': [card('wn', 'wine'), sha] }, { hp: { 'seat-b': 2 } }), 'wn');
    s = pass(play(s, 's', 'seat-b'));
    expect(askedAbout(s)).toBe('breastplate');
  });

  it('asks on the amount after an increase (Bare the Chest)', () => {
    const s = pass(play(worn({ 'seat-a:hand': [sha] }, { hp: { 'seat-b': 2 }, generals: { 'seat-a': ['xu-chu', 'filler-dong-zhuo'] }, flags: { 'bare-the-chest': true } }), 's', 'seat-b'));
    expect(askedAbout(s)).toBe('breastplate');
  });

  it('Don’t lets the damage land once, without asking again', () => {
    const s = decline(hit(worn(), 'seat-b', 1));
    expect(s.pendingChoice).toBeFalsy();
    expect(damages(s)).toHaveLength(1);
    expect(hp(s, 'seat-b')).toBe(0);
    expect(ids(s, 'seat-b:equip')).toEqual(['bp']);
  });

  it('never asks for lost HP', () => {
    const s = run(worn(), [{ kind: 'LoseHpEffect', seatId: 'seat-b', amount: 1 }]);
    expect(s.pendingChoice).toBeFalsy();
    expect(hp(s, 'seat-b')).toBe(0);
  });

  it('never asks against a Black Pommel Slash', () => {
    const s = pass(play(worn({ 'seat-a:hand': [sha], 'seat-a:equip': [pommel] }), 's', 'seat-b'));
    expect(s.pendingChoice).toBeFalsy();
    expect(hp(s, 'seat-b')).toBe(0);
  });

  it('a chained wearer who prevents fire damage stays chained, and no one else is damaged', () => {
    let s = pass(play(chain(worn({ 'seat-a:hand': [fireSha] }), 'seat-b', 'seat-c'), 'f', 'seat-b'));
    s = use(s);
    expect(chained(s, 'seat-b')).toBe(true);
    expect(chained(s, 'seat-c')).toBe(true);
    expect(hp(s, 'seat-c')).toBe(4);
    expect(damages(s)).toEqual([]);
  });

  it('after Celebrity has reduced the damage, declining deals the reduced amount once', () => {
    let s = hit(
      worn({}, { hp: { 'seat-b': 2 }, generals: { 'seat-a': ['filler-xu-huang', 'filler-dong-zhuo', false], 'seat-b': ['kingdomWars:kong-rong', 'filler-dong-zhuo'] } }),
      'seat-b', 3
    );
    expect(askedAbout(s)).toBe('breastplate');
    s = decline(s);
    expect(damages(s)).toMatchObject([{ amount: 2 }]);
    expect(hp(s, 'seat-b')).toBe(0);
  });
});
