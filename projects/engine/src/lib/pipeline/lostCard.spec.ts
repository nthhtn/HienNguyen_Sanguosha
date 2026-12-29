import { advanceToDecision, resolve } from './resolve';
import { createRng } from '../rng/rng';
import { redactEventsForSeat, redactStateForSeat } from '../domain/redact';
import type { CardInstance, GameState, QueueItem, Seat } from '../domain/types';
import type { CardMovedEvent } from './events';
import type { CardDefinition, ContentRegistry, GameModeDefinition, SkillDefinition } from '../registry/types';

// Stand-ins: `keep` keeps the card `relic`, and its owner draws 2 when it goes; `pick-up` takes what enters the discard pile.
const keep: SkillDefinition = {
  id: 'keep', compulsory: true,
  onStep: (_s, { owner }) => [{ kind: 'DrawCardsEffect', seatId: owner.seatId, count: 1 }],
  lostCard: { definitionId: 'relic', to: 'drawPileBottom' },
  triggers: [{
    point: 'after:CardMovedEvent',
    condition: (_s, subject, owner) => !!(subject as CardMovedEvent).insteadOf && (subject as CardMovedEvent).fromZoneId.startsWith(owner!.seatId),
    effect: (_s, _e, owner) => [{ kind: 'DrawCardsEffect', seatId: owner!.seatId, count: 2 }],
  }],
};
const pickUp: SkillDefinition = {
  id: 'pick-up', compulsory: true,
  triggers: [{
    point: 'after:CardMovedEvent',
    condition: (_s, subject) => (subject as CardMovedEvent).toZoneId === 'discardPile',
    effect: (_s, subject, owner) => [{ kind: 'MoveCardEffect', cardInstanceId: (subject as CardMovedEvent).cardInstanceId, toZoneId: `${owner!.seatId}:hand` }],
  }],
};
// The judgment's card sets a mark by its suit.
const oracle: SkillDefinition = {
  id: 'oracle',
  onJudged: (_s, { judged, seatId }) => [{ kind: 'IncrementEffect', scope: 'seat', seatId, key: judged.suit, by: 1 }],
};
const bolt: CardDefinition = {
  id: 'relic', name: 'Relic', category: 'basic', legalPlayTargets: () => [[{ kind: 'seat', seatId: 'b' }]],
  play: (_s, ctx) => [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: ctx.seatId }, target: ctx.targets[0], amount: 1, nature: 'normal' } }],
};
const plain: CardDefinition = { ...bolt, id: 'plain', name: 'Plain' };
const general = (id: string, ...skills: SkillDefinition[]) => [id, { id, kingdom: 'Shu' as const, maxHp: 4, skills }] as const;
const registry: ContentRegistry = {
  cards: new Map([[bolt.id, bolt], [plain.id, plain]]),
  generals: new Map([general('keeper', keep), general('taker', pickUp), general('seer', oracle), general('none')]),
};
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const ctx = { registry, mode };

const card = (instanceId: string, definitionId = 'plain'): CardInstance => ({ instanceId, definitionId, suit: definitionId === 'relic' ? 'spade' : 'heart', rank: 2 });
const relic = card('r', 'relic');

function table(cards: Record<string, CardInstance[]>, a: Partial<Seat> = {}, main = 'keeper', b = 'none'): GameState {
  const ids = ['a', 'b', 'c'];
  const mainOf: Record<string, string> = { a: main, b, c: 'none' };
  return {
    seats: ids.map((id, index) => ({
      id, index, kingdom: 'Shu', eliminated: false, combinedHp: 4, maxCombinedHp: 4,
      generals: { main: { generalDefinitionId: mainOf[id], revealed: true }, deputy: { generalDefinitionId: 'none', revealed: true } },
      hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, pile: { zoneId: `${id}:pile` },
      ...(id === 'a' ? a : {}),
    })),
    players: [], turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: cards['drawPile'] ?? ['d1', 'd2', 'd3', 'd4'].map((id) => card(id)) },
      { id: 'discardPile', kind: 'discardPile', cards: cards['discardPile'] ?? [] },
      { id: 'processing', kind: 'processing', cards: cards['processing'] ?? [] },
      ...ids.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: cards[`${id}:hand`] ?? [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: cards[`${id}:equip`] ?? [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: cards[`${id}:judgment`] ?? [] },
        { id: `${id}:pile`, kind: 'pile' as const, ownerSeatId: id, secret: true as const, cards: cards[`${id}:pile`] ?? [] },
      ]),
    ],
    pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const run = (s: GameState, ...queue: QueueItem[]) => advanceToDecision({ ...s, resolutionQueue: queue }, ctx);
const idsIn = (s: GameState, zoneId: string) => s.zones.find((z) => z.id === zoneId)!.cards.map((c) => c.instanceId);
const moves = (s: GameState) => s.log.filter((e): e is CardMovedEvent => e.kind === 'CardMovedEvent');
const draws = (s: GameState) => s.log.filter((e) => e.kind === 'CardsDrawnEvent').length;
const move = (cardInstanceId: string, toZoneId: string, more: object = {}): QueueItem => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId, ...more });

describe('a card its keeper loses (SkillDefinition.lostCard)', () => {
  for (const from of ['a:hand', 'a:equip']) {
    it.each(['discardPile', 'b:hand', 'b:equip', 'b:judgment', 'processing', 'a:pile', 'drawPile'])(`goes from ${from} to the bottom of the draw pile instead of %s`, (to) => {
      const { state, events } = run(table({ [from]: [relic] }), move('r', to, to === 'drawPile' ? { toTop: true } : {}));
      expect(idsIn(state, 'drawPile')).toEqual(['d3', 'd4', 'r']);
      expect(moves(state)).toEqual([{ kind: 'CardMovedEvent', cardInstanceId: 'r', fromZoneId: from, toZoneId: 'drawPile', card: relic, insteadOf: to }]);
      expect(events).toEqual(state.log);
      expect(idsIn(state, 'a:hand')).toEqual(['d1', 'd2']);
    });
  }

  it('is not lost between hand and equipment', () => {
    const worn = run(table({ 'a:hand': [relic] }), move('r', 'a:equip')).state;
    expect(idsIn(worn, 'a:equip')).toEqual(['r']);
    const back = run(worn, move('r', 'a:hand')).state;
    expect(idsIn(back, 'a:hand')).toEqual(['r']);
    expect(moves(back).some((e) => 'insteadOf' in e)).toBe(false);
  });

  it.each<[string, Partial<Seat>]>([
    ['is dead', { eliminated: true }],
    ['is silenced', { silenced: true }],
    ['has lost the skills of that General', { silencedSlots: ['main'] }],
    ['has that General face down', { generals: { main: { generalDefinitionId: 'keeper', revealed: false } } }],
    ['has gone into Retreat', { retreat: { turnsLeft: 1 } }],
  ])('goes where it was heading when its keeper %s', (_why, seat) => {
    // Seat b's turn: a turn owner out of the game would pass it on.
    const base = table({ 'a:hand': [relic] }, seat);
    const { state } = run({ ...base, turn: { ...base.turn, ownerSeatId: 'b' } }, move('r', 'discardPile'));
    expect(idsIn(state, 'discardPile')).toEqual(['r']);
    expect(moves(state)[0]).not.toHaveProperty('insteadOf');
  });

  it('is lost like any other once the General has lost that skill, and what the skill had queued does nothing', () => {
    const lose: QueueItem = { kind: 'LoseSkillEffect', seatId: 'a', slot: 'main', skillId: 'keep' };
    const { state } = run(table({ 'a:hand': [relic] }), lose, { kind: 'MoveCardEffect', cardInstanceId: 'r', toZoneId: 'discardPile' });
    expect(idsIn(state, 'discardPile')).toEqual(['r']);
    expect(moves(state)[0]).not.toHaveProperty('insteadOf');
    expect(draws(state)).toBe(0);
    // A step the lost skill had queued does nothing.
    const step: QueueItem = { kind: 'SkillStepEffect', owner: { kind: 'general', seatId: 'a', slot: 'main', skillId: 'keep' }, step: 'more', data: {} };
    expect(draws(run(table({}), step).state)).toBe(1);
    const after = run(table({}), lose, step).state;
    expect(after.log.map((e) => e.kind)).toEqual(['SkillLostEvent']);
    expect(after.resolutionQueue ?? []).toEqual([]);
  });

  it('leaves every other card, and the same card of any other seat, alone', () => {
    const { state } = run(table({ 'a:hand': [card('x')], 'b:hand': [relic] }), move('x', 'discardPile'), move('r', 'discardPile'));
    expect(idsIn(state, 'discardPile')).toEqual(['x', 'r']);
    // From another zone of the keeper's it was lost already.
    expect(idsIn(run(table({ 'a:judgment': [relic] }), move('r', 'discardPile')).state, 'discardPile')).toEqual(['r']);
  });

  it('goes alone when a whole zone is discarded, and is lost once', () => {
    const { state } = run(table({ 'a:hand': [card('x'), relic, card('y')] }), { kind: 'DiscardZoneEffect', zoneId: 'a:hand' });
    expect(idsIn(state, 'discardPile')).toEqual(['x', 'y']);
    expect(moves(state).map((e) => [e.cardInstanceId, e.toZoneId, e.insteadOf])).toEqual([['x', 'discardPile', undefined], ['r', 'drawPile', 'discardPile'], ['y', 'discardPile', undefined]]);
    expect(draws(state)).toBe(1);
  });

  it('goes when it is taken at random', () => {
    const { state } = run(table({ 'a:hand': [relic] }), { kind: 'MoveRandomCardEffect', fromZoneId: 'a:hand', toZoneId: 'b:hand' });
    expect(idsIn(state, 'b:hand')).toEqual([]);
    expect(idsIn(state, 'drawPile').at(-1)).toBe('r');
  });

  it('still does what it was used for', () => {
    const { state } = resolve(table({ 'a:hand': [relic] }), { kind: 'PlayCardAction', seatId: 'a', cardInstanceId: 'r', targets: [{ kind: 'seat', seatId: 'b' }] }, ctx);
    expect(state.seats[1].combinedHp).toBe(3);
    expect(idsIn(state, 'drawPile').at(-1)).toBe('r');
    expect(idsIn(state, 'discardPile')).toEqual([]);
  });

  it('still replaces a judgment, which is read as this card', () => {
    const judged = card('j');
    const owner = { kind: 'general' as const, seatId: 'c', slot: 'main' as const, skillId: 'oracle' };
    const s = table({ 'a:hand': [relic], processing: [judged] });
    const seer: GameState = { ...s, seats: s.seats.map((x) => (x.id === 'c' ? { ...x, generals: { main: { generalDefinitionId: 'seer', revealed: true } } } : x)) };
    const { state } = run(seer, {
      kind: 'ReplaceJudgmentEffect', judgment: { seatId: 'b', reader: { kind: 'skill', owner }, card: judged }, withCardInstanceId: 'r',
      owner: { kind: 'general', seatId: 'a', slot: 'main', skillId: 'keep' }, abilityId: 'keep',
    });
    expect(state.log).toContainEqual(expect.objectContaining({ kind: 'JudgmentChangedEvent', card: relic, replaced: judged }));
    expect(state.seats[1].marks).toEqual({ spade: 1 });
    expect(idsIn(state, 'discardPile')).toEqual(['j']);
    expect(idsIn(state, 'processing')).toEqual([]);
    expect(idsIn(state, 'drawPile').at(-1)).toBe('r');
  });

  it('forgets what it was placed as', () => {
    const { state } = run(table({ 'a:hand': [relic] }), move('r', 'b:judgment', { countsAs: 'plain' }));
    expect(state.zones.some((z) => z.countsAs)).toBe(false);
  });

  it('has never entered the discard pile, so nothing takes it from there', () => {
    const { state } = run(table({ 'a:hand': [relic, card('x')] }, {}, 'keeper', 'taker'), { kind: 'DiscardZoneEffect', zoneId: 'a:hand' });
    expect(idsIn(state, 'b:hand')).toEqual(['x']);
  });

  it('is left at the bottom by a later move that expected it elsewhere, but can be taken from there on purpose', () => {
    const late = run(table({ 'a:hand': [relic] }), move('r', 'discardPile'), move('r', 'b:hand'), move('x', 'discardPile', { onlyFrom: 'processing' })).state;
    expect(idsIn(late, 'drawPile').at(-1)).toBe('r');
    expect(moves(late)).toHaveLength(1);
    const fetched = run(late, move('r', 'b:hand', { onlyFrom: 'drawPile' })).state;
    expect(idsIn(fetched, 'b:hand')).toEqual(['r']);
    // Lost again by a seat that keeps nothing, it moves like any card, even back onto the draw pile and off it.
    const moved = run(fetched, move('r', 'drawPile', { toTop: true }), move('r', 'discardPile')).state;
    expect(idsIn(moved, 'discardPile')).toEqual(['r']);
  });

  it('may be drawn back at once from an empty draw pile, and then stays', () => {
    const { state } = run(table({ 'a:hand': [relic], drawPile: [], discardPile: [] }), move('r', 'discardPile'));
    expect(idsIn(state, 'a:hand')).toEqual(['r']);
    expect(draws(state)).toBe(1);
  });

  it('shows its face to every seat as it goes, and lies masked in the draw pile', () => {
    const { state, events } = run(table({ 'a:hand': [relic] }), move('r', 'b:hand'));
    for (const viewer of ['a', 'b', 'c']) {
      expect(redactEventsForSeat(state, events as never, viewer)[0]).toMatchObject({ card: relic, insteadOf: 'b:hand' });
      expect(redactStateForSeat(state, viewer).zones[0].cards.map((c) => c.definitionId)).toEqual(['hidden', 'hidden', 'hidden']);
    }
  });
});
