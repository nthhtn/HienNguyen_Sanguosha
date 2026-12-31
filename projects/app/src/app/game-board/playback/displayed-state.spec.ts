import { buildContentRegistry } from 'content';
import { redactStateForSeat, resolve } from 'engine';
import type { CardInstance, EngineEvent, GameModeDefinition, GameState, GeneralInstance } from 'engine';
import { foldEvent } from './displayed-state';

const card = (instanceId: string, definitionId = 'shan', rank = 1): CardInstance => ({ instanceId, definitionId, suit: 'heart', rank });
const hidden = (instanceId: string): CardInstance => ({ instanceId, definitionId: 'hidden', suit: 'spade', rank: 0 });

// Four seats in a row (a b c d), each at 3/4 HP, a holding a Slash.
function fourSeats(): GameState {
  const ids = ['a', 'b', 'c', 'd'];
  return {
    seats: ids.map((id, index) => ({
      id, index, kingdom: (['Wei', 'Shu', 'Wu', 'Qun'] as const)[index], combinedHp: 3, maxCombinedHp: 4, eliminated: false,
      generals: { main: { generalDefinitionId: `${id}1`, revealed: true }, deputy: { generalDefinitionId: `${id}2`, revealed: true } },
      hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
    })),
    players: [],
    turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] },
    phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [1, 2, 3, 4].map((n) => card(`d${n}`, 'shan', n)) },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      { id: 'processing', kind: 'processing', cards: [] },
      ...ids.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: id === 'a' ? [{ ...card('a-sha', 'sha', 7), suit: 'spade' as const }] : [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: [] },
      ]),
    ],
    pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  };
}

const zone = (state: GameState, id: string) => state.zones.find((z) => z.id === id)!;
const hp = (state: GameState, seatId: string) => state.seats.find((s) => s.id === seatId)!.combinedHp;

describe('foldEvent', () => {
  it('damage lowers HP on the target only', () => {
    const state = fourSeats();
    const next = foldEvent(state, { kind: 'DamageDealtEvent', damage: { source: { kind: 'seat', seatId: 'a' }, target: { kind: 'seat', seatId: 'b' }, amount: 2 } } as EngineEvent, state);
    expect(state.seats.map((s) => s.combinedHp)).toEqual([3, 3, 3, 3]);
    expect(next.seats.map((s) => s.combinedHp)).toEqual([3, 1, 3, 3]);
  });

  it('heal raises HP', () => {
    const state = fourSeats();
    const next = foldEvent(state, { kind: 'HealEvent', target: { kind: 'seat', seatId: 'c' }, amount: 1 }, state);
    expect(hp(next, 'c')).toBe(4);
  });

  describe('a Lord', () => {
    const seatOf = (state: GameState, id: string) => state.seats.find((s) => s.id === id)!;
    const change = (state: GameState, id: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...state, seats: state.seats.map((s) => (s.id === id ? { ...s, ...over } : s)) });
    const hiddenGenerals = { main: { generalDefinitionId: 'hidden', revealed: false }, deputy: { generalDefinitionId: 'hidden', revealed: false } };

    it('his reveal shows the Lord, his Kingdom and the HP it gave, over the damage already shown', () => {
      const lord = { main: { generalDefinitionId: 'lord', revealed: true, lord: true as const }, deputy: hiddenGenerals.deputy };
      const target = change(fourSeats(), 'b', { kingdom: 'Shu', allegiance: 'kingdom', generals: lord, maxCombinedHp: 5, combinedHp: 1 });
      const next = foldEvent(change(fourSeats(), 'b', { kingdom: 'hidden', generals: hiddenGenerals }), { kind: 'GeneralRevealedEvent', seatId: 'b', slot: 'main', lord: true, hpChange: 1 }, target);
      expect(seatOf(next, 'b')).toMatchObject({ kingdom: 'Shu', allegiance: 'kingdom', generals: lord, maxCombinedHp: 5, combinedHp: 4 });
    });

    it('an ordinary reveal changes no HP and settles no allegiance', () => {
      const target = change(fourSeats(), 'b', { maxCombinedHp: 6, combinedHp: 6 });
      const seat = seatOf(foldEvent(fourSeats(), { kind: 'GeneralRevealedEvent', seatId: 'b', slot: 'main' }, target), 'b');
      expect([seat.maxCombinedHp, seat.combinedHp, seat.allegiance]).toEqual([4, 3, undefined]);
    });

    it('an allegiance changes in its own event, and in no other seat', () => {
      const target = change(change(fourSeats(), 'b', { allegiance: 'ambitionist' }), 'c', { allegiance: 'ambitionist' });
      const next = foldEvent(change(fourSeats(), 'b', { kingdom: 'hidden' }), { kind: 'AllegianceChangedEvent', seatId: 'b', allegiance: 'ambitionist' }, target);
      expect(next.seats.map((s) => [s.kingdom, s.allegiance])).toEqual([['Wei', undefined], ['Shu', 'ambitionist'], ['Wu', undefined], ['Qun', undefined]]);
    });

    it('a lost skill is lost in its own event, and is no longer a gained one', () => {
      const gained = [{ slot: 'main' as const, skillId: 'x' }, { slot: 'deputy' as const, skillId: 'x' }];
      const lost = (skillId: string) => ({ kind: 'SkillLostEvent' as const, seatId: 'b', slot: 'main' as const, skillId });
      const once = foldEvent(change(fourSeats(), 'b', { gainedSkills: gained }), lost('x'), fourSeats());
      expect(seatOf(once, 'b')).toMatchObject({ gainedSkills: [gained[1]], lostSkills: [gained[0]] });
      const plain = seatOf(foldEvent(fourSeats(), lost('y'), fourSeats()), 'b');
      expect(plain).toMatchObject({ lostSkills: [{ slot: 'main', skillId: 'y' }] });
      expect(plain).not.toHaveProperty('gainedSkills');
    });
  });

  it('a move to the discard pile takes the face from the event', () => {
    const state = fourSeats();
    const face = { ...card('a-sha', 'sha', 7), suit: 'spade' as const };
    const next = foldEvent(state, { kind: 'CardMovedEvent', cardInstanceId: 'a-sha', fromZoneId: 'a:hand', toZoneId: 'discardPile', card: face }, state);
    expect(zone(next, 'a:hand').cards).toEqual([]);
    expect(zone(next, 'discardPile').cards).toEqual([face]);
    expect(zone(state, 'a:hand').cards).toHaveLength(1);
  });

  it("a draw into the viewer's hand takes faces from the target state", () => {
    const state = fourSeats();
    const target: GameState = { ...state, zones: state.zones.map((z) => (z.id === 'a:hand' ? { ...z, cards: [...z.cards, card('d1', 'shan', 1)] } : z.id === 'drawPile' ? { ...z, cards: z.cards.slice(1) } : z)) };
    const next = foldEvent(state, { kind: 'CardsDrawnEvent', seatId: 'a', cardInstanceIds: ['d1'] }, target);
    expect(zone(next, 'a:hand').cards.map((c) => c.definitionId)).toEqual(['sha', 'shan']);
    expect(zone(next, 'drawPile').cards.map((c) => c.instanceId)).toEqual(['d2', 'd3', 'd4']);
  });

  it("a draw into another seat's hand stays hidden", () => {
    const state = fourSeats();
    const target: GameState = { ...state, zones: state.zones.map((z) => (z.id === 'b:hand' ? { ...z, cards: [hidden('d1')] } : z.id === 'drawPile' ? { ...z, cards: z.cards.slice(1) } : z)) };
    const next = foldEvent(state, { kind: 'CardsDrawnEvent', seatId: 'b', cardInstanceIds: ['d1'] }, target);
    expect(zone(next, 'b:hand').cards).toEqual([hidden('d1')]);
  });

  it("never puts a card's face in another seat's hand, even when the card is public by the target state", () => {
    // Viewer c: a hands a card to b (hidden from c), then b discards it. The target shows it in the Discard Pile.
    const start = fourSeats();
    const x = card('x', 'peach', 9);
    const before: GameState = { ...start, zones: start.zones.map((z) => (z.id === 'a:hand' ? { ...z, cards: [hidden('x')] } : z)) };
    const target: GameState = { ...start, zones: start.zones.map((z) => (z.id === 'a:hand' ? { ...z, cards: [] } : z.id === 'discardPile' ? { ...z, cards: [x] } : z)) };
    const handed = foldEvent(before, { kind: 'CardMovedEvent', cardInstanceId: 'x', fromZoneId: 'a:hand', toZoneId: 'b:hand' }, target);
    expect(zone(handed, 'b:hand').cards).toEqual([hidden('x')]);
    const discarded = foldEvent(handed, { kind: 'CardMovedEvent', cardInstanceId: 'x', fromZoneId: 'b:hand', toZoneId: 'discardPile', card: x }, target);
    expect(zone(discarded, 'b:hand').cards).toEqual([]);
    expect(zone(discarded, 'discardPile').cards).toEqual([x]);
  });

  it("a card moving into the viewer's own hand keeps the face the target shows there", () => {
    // Viewer a: b gives a a card a can see in its own hand.
    const start = fourSeats();
    const y = card('y', 'peach', 9);
    const before: GameState = { ...start, zones: start.zones.map((z) => (z.id === 'b:hand' ? { ...z, cards: [hidden('y')] } : z)) };
    const target: GameState = { ...start, zones: start.zones.map((z) => (z.id === 'a:hand' ? { ...z, cards: [...z.cards, y] } : z)) };
    const next = foldEvent(before, { kind: 'CardMovedEvent', cardInstanceId: 'y', fromZoneId: 'b:hand', toZoneId: 'a:hand' }, target);
    expect(zone(next, 'a:hand').cards.map((c) => c.definitionId)).toEqual(['sha', 'peach']);
    expect(zone(next, 'b:hand').cards).toEqual([]);
  });

  it('a move whose card is not in its from-zone still lands the card, and leaves the from-zone as it was', () => {
    const state = fourSeats();
    const face = card('z', 'shan', 3);
    const next = foldEvent(state, { kind: 'CardMovedEvent', cardInstanceId: 'z', fromZoneId: 'c:hand', toZoneId: 'discardPile', card: face }, state);
    expect(zone(next, 'c:hand').cards).toEqual([]);
    expect(zone(next, 'discardPile').cards).toEqual([face]);
  });

  it('a player lured away is away from that beat until the next turn begins', () => {
    const start = fourSeats();
    const lured = foldEvent(start, { kind: 'SeatAwayEvent', seatId: 'b' }, start);
    expect(lured.turn.away).toEqual(['b']);
    expect(foldEvent(lured, { kind: 'SeatAwayEvent', seatId: 'c' }, start).turn.away).toEqual(['b', 'c']);
    const next = foldEvent(lured, { kind: 'TurnAdvancedEvent', seatId: 'b' } as EngineEvent, start);
    expect(next.turn.ownerSeatId).toBe('b');
    expect('away' in next.turn).toBe(false);
  });

  it('a Retreat copies the seat’s status from the target: out of play, its chain and HP reset silently', () => {
    const start = fourSeats();
    const before: GameState = { ...start, seats: start.seats.map((s) => (s.id === 'b' ? { ...s, chained: true as const, faceDown: true as const } : s)) };
    const target: GameState = { ...start, seats: start.seats.map((s) => (s.id === 'b' ? { ...s, combinedHp: 0, retreat: { turnsLeft: 2 } } : s)) };
    const next = foldEvent(before, { kind: 'SeatRetreatedEvent', seatId: 'b' }, target);
    const b = next.seats.find((s) => s.id === 'b')!;
    expect(b.retreat).toEqual({ turnsLeft: 2 });
    expect(b.chained).toBeUndefined();
    expect(b.faceDown).toBeUndefined();
    expect(next.seats.find((s) => s.id === 'a')).toEqual(before.seats.find((s) => s.id === 'a'));
  });

  it('a Regroup clears the Retreat and restores the HP the target shows', () => {
    const start = fourSeats();
    const before: GameState = { ...start, seats: start.seats.map((s) => (s.id === 'b' ? { ...s, combinedHp: 0, retreat: { turnsLeft: 0 } } : s)) };
    const target: GameState = { ...start, seats: start.seats.map((s) => (s.id === 'b' ? { ...s, combinedHp: 4 } : s)) };
    const b = foldEvent(before, { kind: 'SeatRegroupedEvent', seatId: 'b' }, target).seats.find((s) => s.id === 'b')!;
    expect(b.retreat).toBeUndefined();
    expect(b.combinedHp).toBe(4);
  });

  // Hulao Gate's flip: the board shows the new form at the transform's beat, right after the hit, not when playback settles.
  it('a transform shows its HP and max HP and the seat’s marks and gained skills, which the hit before it does not', () => {
    const start = fourSeats();
    const before: GameState = { ...start, seats: start.seats.map((s) => (s.id === 'b' ? { ...s, combinedHp: 5, maxCombinedHp: 8, chained: true as const, gainedSkills: [{ slot: 'main' as const, skillId: 'horsemanship' }] } : s)) };
    const gained = ['horsemanship', 'asura', 'divine-wrath', 'divine-halberd'].map((skillId) => ({ slot: 'main' as const, skillId }));
    // The latest state is later still: he has lost another HP in his extra turn.
    const target: GameState = { ...start, seats: start.seats.map((s) => (s.id === 'b' ? { ...s, combinedHp: 3, maxCombinedHp: 4, marks: { 'hulao-gate:enraged': 1 }, gainedSkills: gained } : s)) };
    const hit = { kind: 'DamageDealtEvent', damage: { source: { kind: 'seat', seatId: 'a' }, target: { kind: 'seat', seatId: 'b' }, amount: 1 } } as EngineEvent;
    const seatB = (state: GameState) => state.seats.find((s) => s.id === 'b')!;
    const hitShown = foldEvent(before, hit, target);
    expect([seatB(hitShown).combinedHp, seatB(hitShown).maxCombinedHp]).toEqual([4, 8]);
    expect(seatB(hitShown).marks).toBeUndefined();
    expect(seatB(hitShown).gainedSkills).toEqual([{ slot: 'main', skillId: 'horsemanship' }]);
    const transformed = foldEvent(hitShown, { kind: 'SeatTransformedEvent', seatId: 'b', maxHp: 4, hp: 4 }, target);
    expect([seatB(transformed).combinedHp, seatB(transformed).maxCombinedHp]).toEqual([4, 4]);
    expect(seatB(transformed).chained).toBeUndefined();
    expect(seatB(transformed).marks).toEqual({ 'hulao-gate:enraged': 1 });
    expect(seatB(transformed).gainedSkills).toEqual(gained);
    expect(transformed.seats.find((s) => s.id === 'a')).toBe(hitShown.seats.find((s) => s.id === 'a'));
  });

  it('HP loss lowers HP on its seat only', () => {
    const state = fourSeats();
    const next = foldEvent(state, { kind: 'HpLostEvent', seatId: 'd', amount: 2 } as EngineEvent, state);
    expect(next.seats.map((s) => s.combinedHp)).toEqual([3, 3, 3, 1]);
  });

  it("copies a seat's Generals from the target when one is hidden again", () => {
    const state = fourSeats();
    const hiddenMain = { generalDefinitionId: 'hidden', revealed: false };
    const target: GameState = { ...state, seats: state.seats.map((s) => (s.id === 'c' ? { ...s, generals: { main: hiddenMain, deputy: s.generals!.deputy } } : s)) };
    const next = foldEvent(state, { kind: 'GeneralHiddenEvent', seatId: 'c', slot: 'main' } as EngineEvent, target);
    expect(next.seats[2].generals!.main).toEqual(hiddenMain);
    expect(next.seats[1]).toBe(state.seats[1]);
  });

  it('a role turns public when its beat plays, and the Lord\'s HP bonus raises the maximum and HP', () => {
    const state = fourSeats();
    // The latest state shows seat b\'s role (it died); the displayed one does not yet.
    const target: GameState = { ...state, seats: state.seats.map((s) => (s.id === 'b' ? { ...s, role: 'rebel', roleRevealed: true as const } : s)) };
    const shown = foldEvent(state, { kind: 'RoleRevealedEvent', seatId: 'b', onDeath: true }, target);
    expect(shown.seats[1]).toMatchObject({ role: 'rebel', roleRevealed: true });
    expect(shown.seats[0].role).toBeUndefined();
    // No role in the latest state either (a viewer who is not shown it): nothing to show.
    expect(foldEvent(state, { kind: 'RoleRevealedEvent', seatId: 'c', onDeath: true }, target).seats[2].role).toBeUndefined();
    const granted = foldEvent(state, { kind: 'MaxHpGrantedEvent', seatId: 'a', amount: 1, maxHp: 5 }, state);
    expect(granted.seats[0]).toMatchObject({ maxCombinedHp: 5, combinedHp: 4 });
  });

  it('ignores unknown zones and seats', () => {
    const state = fourSeats();
    const move = foldEvent(state, { kind: 'CardMovedEvent', cardInstanceId: 'x', fromZoneId: 'nowhere', toZoneId: 'elsewhere' }, state);
    expect(move).toEqual(state);
    const heal = foldEvent(state, { kind: 'HealEvent', target: { kind: 'seat', seatId: 'zz' }, amount: 1 }, state);
    expect(heal).toEqual(state);
  });

  it('caps HP at the new maximum, and folds turn, phase and elimination', () => {
    let state = fourSeats();
    state = foldEvent(state, { kind: 'MaxHpReducedEvent', seatId: 'b', amount: 2, maxHp: 2 }, state);
    expect(state.seats[1]).toMatchObject({ combinedHp: 2, maxCombinedHp: 2 });
    state = foldEvent(state, { kind: 'SeatEliminatedEvent', seatId: 'c' } as EngineEvent, state);
    expect(state.seats[2].eliminated).toBe(true);
    state = foldEvent(state, { kind: 'TurnAdvancedEvent', seatId: 'd', turnNumber: 2 } as EngineEvent, state);
    expect(state.turn.ownerSeatId).toBe('d');
    state = foldEvent(state, { kind: 'PhaseChangedEvent', seatId: 'd', phase: 'Discard' } as EngineEvent, state);
    expect(state.phase).toBe('Discard');
  });

  it('copies a seat\'s Generals from the target on reveal', () => {
    const state = fourSeats();
    const target: GameState = { ...state, seats: state.seats.map((s) => (s.id === 'b' ? { ...s, generals: { main: { generalDefinitionId: 'zhangfei', revealed: true }, deputy: s.generals!.deputy } } : s)) };
    const next = foldEvent(state, { kind: 'GeneralRevealedEvent', seatId: 'b', slot: 'main' }, target);
    expect(next.seats[1].generals!.main.generalDefinitionId).toBe('zhangfei');
  });

  it('changes a seat\'s allegiance as the event says', () => {
    const next = foldEvent(fourSeats(), { kind: 'AllegianceChangedEvent', seatId: 'b', allegiance: 'ambitionist' }, fourSeats());
    expect(next.seats.map((s) => s.allegiance)).toEqual([undefined, 'ambitionist', undefined, undefined]);
  });

  it.each(['a', 'b'])('folding every event of a resolve call reaches the target for viewer %s', (viewer) => {
    const registry = buildContentRegistry();
    const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
    const ctx = { registry, mode };
    const start: GameState = { ...fourSeats(), rules: { logPasses: true } };
    const played = resolve(start, { kind: 'PlayCardAction', seatId: 'a', cardInstanceId: 'a-sha', targets: [{ kind: 'seat', seatId: 'b' }] }, ctx).state;
    expect(played.pendingResponse).toMatchObject({ respondingSeatId: 'b' });
    const hit = resolve(played, { kind: 'PassAction', seatId: 'b', pendingResponseId: played.pendingResponse!.id }, ctx).state;
    const after = resolve(hit, { kind: 'DrawCardsAction', seatId: 'c', count: 2 }, ctx).state;
    expect(hp(after, 'b')).toBe(2);
    expect(after.log.some((e) => e.kind === 'ResponsePassedEvent')).toBe(true);

    const before = redactStateForSeat(start, viewer);
    const target = redactStateForSeat(after, viewer);
    const folded = after.log.slice(start.log.length).reduce((s, e) => foldEvent(s, e, target), before);

    expect(folded.seats.map((s) => [s.combinedHp, s.maxCombinedHp, s.eliminated])).toEqual(target.seats.map((s) => [s.combinedHp, s.maxCombinedHp, s.eliminated]));
    const handCounts = (s: GameState) => s.zones.filter((z) => z.kind === 'hand').map((z) => [z.id, z.cards.length]);
    expect(handCounts(folded)).toEqual(handCounts(target));
    const ids = (s: GameState, id: string) => zone(s, id).cards.map((c) => c.instanceId);
    expect(ids(folded, 'discardPile')).toEqual(ids(target, 'discardPile'));
    expect(zone(folded, 'discardPile').cards).toEqual(zone(target, 'discardPile').cards);
    expect(ids(folded, 'drawPile')).toEqual(ids(target, 'drawPile'));
  });

  it.each([
    ['b', 'hidden'],
    ['a', 'peach'],
  ])('a card passing through a secret pile shows there to viewer %s as %s', (viewer, shownAs) => {
    const x = card('x', 'peach', 9);
    const plain = fourSeats();
    const start: GameState = {
      ...plain,
      zones: [...plain.zones.map((z) => (z.id === 'a:hand' ? { ...z, cards: [x] } : z)), { id: 'a:stars', kind: 'pile', ownerSeatId: 'a', secret: true, cards: [] }],
    };
    const log: EngineEvent[] = [
      { kind: 'CardMovedEvent', cardInstanceId: 'x', fromZoneId: 'a:hand', toZoneId: 'a:stars', card: x },
      { kind: 'CardMovedEvent', cardInstanceId: 'x', fromZoneId: 'a:stars', toZoneId: 'discardPile', card: x },
    ];
    const after: GameState = { ...start, log, zones: start.zones.map((z) => (z.id === 'a:hand' ? { ...z, cards: [] } : z.id === 'discardPile' ? { ...z, cards: [x] } : z)) };
    const target = redactStateForSeat(after, viewer);

    const filed = foldEvent(redactStateForSeat(start, viewer), target.log[0], target);
    expect(zone(filed, 'a:stars').cards.map((c) => c.definitionId)).toEqual([shownAs]);
    const discarded = foldEvent(filed, target.log[1], target);
    expect(zone(discarded, 'a:stars').cards).toEqual([]);
    expect(zone(discarded, 'discardPile').cards).toEqual([x]);
  });
});

describe('foldEvent with a removed General', () => {
  const faceDown = { generalDefinitionId: 'd', revealed: false };
  const soldier = { generalDefinitionId: 's', revealed: true, removed: 'd' };
  const main = { generalDefinitionId: 'm', revealed: false };
  const withGenerals = (deputy: GeneralInstance, mainGeneral: GeneralInstance = main): GameState => {
    const state = fourSeats();
    return { ...state, seats: state.seats.map((s) => (s.id === 'b' ? { ...s, generals: { main: mainGeneral, deputy } } : s)) };
  };
  const reveal = (slot: 'main' | 'deputy'): EngineEvent => ({ kind: 'GeneralRevealedEvent', seatId: 'b', slot });
  const removal: EngineEvent = { kind: 'GeneralRemovedEvent', seatId: 'b', slot: 'deputy', generalId: 'd' };
  const generalsOf = (state: GameState) => state.seats[1].generals!;

  it('shows the General face up on his reveal, then the Soldier on his removal', () => {
    const target = withGenerals(soldier);
    const afterReveal = foldEvent(withGenerals(faceDown), reveal('deputy'), target);
    expect(generalsOf(afterReveal).deputy).toEqual({ generalDefinitionId: 'd', revealed: true });
    expect(generalsOf(foldEvent(afterReveal, removal, target)).deputy).toEqual(soldier);
  });

  it('plays Brutality beat by beat: the Deputy face up, the Soldier, then the 3 HP', () => {
    const start = withGenerals(faceDown, { ...main, revealed: true });
    const target: GameState = { ...withGenerals(soldier, { ...main, revealed: true }), seats: withGenerals(soldier, { ...main, revealed: true }).seats.map((s) => (s.id === 'b' ? { ...s, combinedHp: 7, maxCombinedHp: 7 } : s)) };
    const beats = [reveal('deputy'), removal, { kind: 'MaxHpGrantedEvent', seatId: 'b', amount: 3, maxHp: 7 } as EngineEvent];
    let shown = { ...start, seats: start.seats.map((s) => (s.id === 'b' ? { ...s, combinedHp: 4, maxCombinedHp: 4 } : s)) };
    const seen = beats.map((beat) => {
      shown = foldEvent(shown, beat, target);
      const { generals, combinedHp, maxCombinedHp } = shown.seats[1];
      return [generals!.deputy, combinedHp, maxCombinedHp];
    });
    expect(seen).toEqual([[{ generalDefinitionId: 'd', revealed: true }, 4, 4], [soldier, 4, 4], [soldier, 7, 7]]);
  });

  it('names the removed General when the board had only his card back', () => {
    const target = withGenerals(soldier);
    const shown = foldEvent(withGenerals({ generalDefinitionId: 'hidden', revealed: false }), reveal('deputy'), target);
    expect(generalsOf(shown).deputy).toEqual({ generalDefinitionId: 'd', revealed: true });
  });

  it('leaves the other slot as it was when the Main is revealed', () => {
    const target = withGenerals(soldier, { ...main, revealed: true });
    for (const deputy of [faceDown, { generalDefinitionId: 'hidden', revealed: false }]) {
      const next = foldEvent(withGenerals(deputy), reveal('main'), target);
      expect(generalsOf(next)).toEqual({ main: { ...main, revealed: true }, deputy });
    }
  });

  it('keeps a Soldier already shown when the Main is revealed later', () => {
    const target = withGenerals(soldier, { ...main, revealed: true });
    expect(generalsOf(foldEvent(withGenerals(soldier), reveal('main'), target)).deputy).toEqual(soldier);
  });

  it('copies only its own slot on a removal', () => {
    const target = withGenerals(soldier, { ...main, revealed: true });
    const next = foldEvent(withGenerals({ ...faceDown, revealed: true }), removal, target);
    expect(generalsOf(next)).toEqual({ main, deputy: soldier });
  });
});
