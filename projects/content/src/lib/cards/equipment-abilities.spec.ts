import { advanceToDecision, getLegalActions, resolve, usedCardOf } from 'engine';
import type { CardDefinition, CardInstance, ContentRegistry, Damage, GameModeDefinition, GeneralDefinition, GameState, QueueItem } from 'engine';
import { blackPommelCard, crossbowCard, equipSlotOf, horseCards, silverLionCard } from './equipment';
import { greenDragonBladeCard } from './equipment/green-dragon-blade';
import { shaCard } from './sha';
import { BARE_THE_CHEST_FLAG, bareTheChest } from '../generals/wei';
import { attackRange, seatDistance, shaLimit } from '../shared/queries';

const plain = (id: string): CardDefinition => ({ id, name: id, category: 'basic', play: () => [] });
const cards: CardDefinition[] = [...horseCards, crossbowCard, blackPommelCard, silverLionCard, greenDragonBladeCard, shaCard, plain('shan')];
const registry: ContentRegistry = { cards: new Map(cards.map((c) => [c.id, c])), generals: new Map() };
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const ctx = { registry, mode };

const card = (instanceId: string, definitionId: string, suit: CardInstance['suit'] = 'spade', rank = 7): CardInstance => ({ instanceId, definitionId, suit, rank });

// Four seats round the table, all at 4/4 HP; seat-a's Play phase. Each seat has
// a hand, equipment and Judgment slot; `cards` fills zones by id.
function table(cards: Record<string, CardInstance[]> = {}, hp: Record<string, number> = {}): GameState {
  const ids = ['seat-a', 'seat-b', 'seat-c', 'seat-d'];
  return {
    seats: ids.map((id, index) => ({
      id, index, kingdom: (['Wei', 'Shu', 'Wu', 'Qun'] as const)[index], eliminated: false,
      generals: { main: { generalDefinitionId: `${id}-m`, revealed: true }, deputy: { generalDefinitionId: `${id}-d`, revealed: true } },
      combinedHp: hp[id] ?? 4, maxCombinedHp: 4,
      hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
    })),
    players: [], turn: { turnNumber: 1, ownerSeatId: 'seat-a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: cards['drawPile'] ?? [] },
      { id: 'discardPile', kind: 'discardPile', cards: cards['discardPile'] ?? [] },
      { id: 'processing', kind: 'processing', cards: [] },
      ...ids.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: cards[`${id}:hand`] ?? [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: cards[`${id}:equip`] ?? [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: [] },
      ]),
    ],
    pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  };
}

const playSha = (s: GameState, cardInstanceId: string, target: string) =>
  resolve(s, { kind: 'PlayCardAction', seatId: 'seat-a', cardInstanceId, targets: [{ kind: 'seat', seatId: target }] }, ctx).state;
const pass = (s: GameState) => resolve(s, { kind: 'PassAction', seatId: s.pendingResponse!.respondingSeatId, pendingResponseId: s.pendingResponse!.id }, ctx).state;
const equip = (s: GameState, cardInstanceId: string) => resolve(s, { kind: 'PlayCardAction', seatId: 'seat-a', cardInstanceId, targets: [] }, ctx).state;
const shaPlays = (s: GameState) => getLegalActions(s, 'seat-a', registry).filter((a) => a.kind === 'PlayCardAction' && s.zones.some((z) => z.cards.some((c) => c.instanceId === a.cardInstanceId && c.definitionId === 'sha')));

describe('horses', () => {
  it('each equips into the mount slot its data names; Hua Liu is defensive', () => {
    const slots = Object.fromEntries(horseCards.map((h) => [h.id, h.equipSlot]));
    expect(slots).toEqual({
      'di-lu': 'defensiveMount', 'shadow-runner': 'defensiveMount', 'storm-runner': 'defensiveMount', 'hua-liu': 'defensiveMount',
      'red-hare': 'offensiveMount', 'da-yuan': 'offensiveMount', 'zi-xing': 'offensiveMount',
    });
    expect(equipSlotOf('hua-liu')).toBe('defensiveMount');
  });

  it('a defensive mount puts its wearer 1 further from everyone else', () => {
    const s = table({ 'seat-b:equip': [card('h', 'hua-liu')] });
    expect(seatDistance(s, 'seat-a', 'seat-b', registry)).toBe(2);
    expect(seatDistance(s, 'seat-b', 'seat-a', registry)).toBe(1);
  });

  it('an offensive mount brings everyone 1 closer to its wearer, never below 1', () => {
    const s = table({ 'seat-a:equip': [card('h', 'red-hare')] });
    expect(seatDistance(s, 'seat-a', 'seat-c', registry)).toBe(1);
    expect(seatDistance(s, 'seat-a', 'seat-b', registry)).toBe(1);
  });

  it('replaces the mount already in that slot', () => {
    const next = equip(table({ 'seat-a:hand': [card('h2', 'zi-xing')], 'seat-a:equip': [card('h1', 'red-hare')] }), 'h2');
    expect(next.zones.find((z) => z.id === 'seat-a:equip')!.cards.map((c) => c.instanceId)).toEqual(['h2']);
    expect(next.zones.find((z) => z.id === 'discardPile')!.cards.map((c) => c.instanceId)).toEqual(['h1']);
  });
});

describe('Crossbow', () => {
  it('is a range 1 weapon that lifts the Slash limit while worn', () => {
    expect(crossbowCard.equipSlot).toBe('weapon');
    expect(attackRange(table({ 'seat-a:equip': [card('x', 'crossbow')] }), 'seat-a', registry)).toBe(1);
    expect(shaLimit(table({ 'seat-a:equip': [card('x', 'crossbow')] }), 'seat-a', registry)).toBe(Number.POSITIVE_INFINITY);
    expect(shaLimit(table(), 'seat-a', registry)).toBe(1);
  });

  it('lets you keep playing Slash', () => {
    const s = table({ 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha')], 'seat-a:equip': [card('x', 'crossbow')] });
    const after = pass(playSha(s, 's1', 'seat-b'));
    expect(shaPlays(after).length).toBeGreaterThan(0);
  });

  it('equipped after your first Slash, allows more; lost after it, the one-per-turn limit is back (Review Focus 2)', () => {
    const s = table({ 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha'), card('x', 'crossbow')] });
    const once = pass(playSha(s, 's1', 'seat-b'));
    expect(shaPlays(once)).toEqual([]);
    const armed = equip(once, 'x');
    expect(shaPlays(armed).length).toBeGreaterThan(0);
    const disarmed: GameState = {
      ...armed,
      zones: armed.zones.map((z) => (z.id === 'seat-a:equip' ? { ...z, cards: [] } : z.id === 'discardPile' ? { ...z, cards: [...z.cards, card('x', 'crossbow')] } : z)),
    };
    expect(shaPlays(disarmed)).toEqual([]);
  });
});

describe('Black Pommel', () => {
  it('is a range 2 weapon whose wearer ignores armour', () => {
    expect(blackPommelCard.equipSlot).toBe('weapon');
    expect(attackRange(table({ 'seat-a:equip': [card('bp', 'black-pommel')] }), 'seat-a', registry)).toBe(2);
    expect(blackPommelCard.abilities?.modifiers?.ignoresArmor).toBe(true);
  });
});

describe('Silver Lion', () => {
  const lion = (n = 1) => card(`lion-${n}`, 'silver-lion', 'club', 1);
  const run = (s: GameState, queue: QueueItem[]) => advanceToDecision({ ...s, resolutionQueue: queue }, ctx).state;
  const hp = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!.combinedHp;
  const hit = (amount: number, cause?: CardInstance, from: string | null = 'seat-a'): QueueItem => ({
    kind: 'DamageEffect',
    damage: {
      source: from ? { kind: 'seat', seatId: from } : null, target: { kind: 'seat', seatId: 'seat-b' }, amount, nature: 'normal',
      ...(cause ? { cause: { cardInstanceId: cause.instanceId, card: usedCardOf(cause) } } : {}),
    } as Damage,
  });

  it('caps damage over 1 to 1 for its wearer', () => {
    const next = run(table({ 'seat-b:equip': [lion()] }), [hit(3, undefined, null)]);
    expect(hp(next, 'seat-b')).toBe(3);
  });

  it('leaves 1 damage, and other seats’ damage, alone', () => {
    expect(hp(run(table({ 'seat-b:equip': [lion()] }), [hit(1)]), 'seat-b')).toBe(3);
    expect(hp(run(table({ 'seat-c:equip': [lion()] }), [hit(2)]), 'seat-b')).toBe(2);
  });

  // Bare the Chest raises seat-a's Sha damage from 1 to 2 as it lands.
  describe('damage raised as it lands', () => {
    const xuChu: GeneralDefinition = { id: 'seat-a-m', kingdom: 'Wei', maxHp: 4, gender: 'male', skills: [bareTheChest] };
    const raisedCtx = { registry: { ...registry, generals: new Map([[xuChu.id, xuChu]]) }, mode };
    const raisedHit = (zones: Record<string, CardInstance[]>) => {
      const s = table({ discardPile: [card('s1', 'sha')], ...zones });
      const flagged: GameState = { ...s, turn: { ...s.turn, flags: { [BARE_THE_CHEST_FLAG]: true } }, resolutionQueue: [hit(1, card('s1', 'sha'))] };
      return advanceToDecision(flagged, raisedCtx).state;
    };

    it('takes the raised 2 without Silver Lion', () => {
      expect(hp(raisedHit({}), 'seat-b')).toBe(2);
    });

    it('caps damage that starts at 1 and is raised to 2', () => {
      expect(hp(raisedHit({ 'seat-b:equip': [lion()] }), 'seat-b')).toBe(3);
    });

    it('doesn’t cap it when the Slash’s user wears Black Pommel', () => {
      expect(hp(raisedHit({ 'seat-b:equip': [lion()], 'seat-a:equip': [card('bp', 'black-pommel')] }), 'seat-b')).toBe(2);
    });
  });

  it('changes and logs nothing when the damage stays at 1', () => {
    expect(run(table({ 'seat-b:equip': [lion()] }), [hit(1)]).log).toEqual(run(table(), [hit(1)]).log);
  });

  it('doesn’t cap damage from a Slash whose user wears Black Pommel', () => {
    const s = table({ 'seat-b:equip': [lion()], 'seat-a:equip': [card('bp', 'black-pommel')], discardPile: [card('s1', 'sha')] });
    expect(hp(run(s, [hit(2, card('s1', 'sha'))]), 'seat-b')).toBe(2);
  });

  it('still caps a Black Pommel wearer’s damage that isn’t from a Slash', () => {
    const s = table({ 'seat-b:equip': [lion()], 'seat-a:equip': [card('bp', 'black-pommel')], discardPile: [card('d1', 'shan')] });
    expect(hp(run(s, [hit(2, card('d1', 'shan'))]), 'seat-b')).toBe(3);
  });

  it('heals its wearer by 1 when it is replaced, up to max', () => {
    const hurt = table({ 'seat-a:hand': [lion(2)], 'seat-a:equip': [lion(1)] }, { 'seat-a': 2 });
    const next = equip(hurt, 'lion-2');
    expect(hp(next, 'seat-a')).toBe(3);
    expect(next.log.map((e) => e.kind)).toEqual(['CardPlayedEvent', 'CardMovedEvent', 'HealEvent', 'CardMovedEvent']);
    const full = equip(table({ 'seat-a:hand': [lion(2)], 'seat-a:equip': [lion(1)] }), 'lion-2');
    expect(hp(full, 'seat-a')).toBe(4);
    // At full HP nothing is healed, so no heal is logged.
    expect(full.log.some((e) => e.kind === 'HealEvent')).toBe(false);
  });

  it('heals its wearer when taken into another hand, where the move shows no face (Review Focus 5)', () => {
    const s = table({ 'seat-b:equip': [lion()] }, { 'seat-b': 2 });
    const next = run(s, [{ kind: 'MoveCardEffect', cardInstanceId: 'lion-1', toZoneId: 'seat-a:hand' }]);
    expect(hp(next, 'seat-b')).toBe(3);
  });

  it('doesn’t heal a seat that is out (Review Focus 1)', () => {
    const s = table({ 'seat-b:equip': [lion()] }, { 'seat-b': 0 });
    const out: GameState = { ...s, seats: s.seats.map((x) => (x.id === 'seat-b' ? { ...x, eliminated: true } : x)) };
    const next = run(out, [{ kind: 'DiscardZoneEffect', zoneId: 'seat-b:equip' }]);
    expect(hp(next, 'seat-b')).toBe(0);
    expect(next.log.some((e) => e.kind === 'HealEvent')).toBe(false);
  });
});
