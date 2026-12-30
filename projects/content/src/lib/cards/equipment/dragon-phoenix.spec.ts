import { redactEventsForSeat, redactStateForSeat } from 'engine';
import type { CardInstance, GameState, QueueItem } from 'engine';
import { cardStep } from '../../shared/steps';
import { abilityLog, askedAbout, card, handIds, harness, hp, ids, kwMode, registry, table, TableOptions } from '../../generals/skills.testing';

const h = harness(kwMode);
const { play, pass, respond, choose, select, use, decline, run } = h;

type Cards = Record<string, CardInstance[]>;
const ID = 'dragon-phoenix';
const weapon = card('dp', ID, 'spade', 2);
const pile = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'].map((id) => card(id, 'shan', 'diamond'));
const at = (cards: Cards = {}, o: TableOptions = {}) => table({ 'seat-a:hand': [card('s', 'sha')], 'seat-a:equip': [weapon], drawPile: pile, ...cards }, o);
const phoenixLog = (s: GameState) => abilityLog(s).flatMap((e) => (e.kind === 'AbilityUsedEvent' && e.abilityId === ID ? [[e.outcome, e.targetSeatId]] : []));
const askedOf = (s: GameState) => (askedAbout(s) === ID && s.pendingChoice?.reason.kind === 'ability' ? s.pendingChoice.reason.targetSeatId : null);
const shaAt = (seatId: string, ...others: string[]): QueueItem =>
  cardStep('sha-use', { as: 'sha', colour: 'black', physical: [card('s', 'sha')] }, 'seat-a', { kind: 'seat', seatId }, others.length > 0 ? { picked: others } : {});

describe('Dragon Phoenix, when the Sha targets a player', () => {
  const b1: Cards = { 'seat-b:hand': [card('b1', 'peach', 'heart'), card('b2', 'steal')] };

  it('is a weapon of range 2', () => {
    expect(registry.cards.get(ID)).toMatchObject({ name: 'Dragon Phoenix', equipSlot: 'weapon', weaponRange: 2 });
    expect([...registry.cards.keys()].at(-1)).toBe(ID);
  });

  it('asks its wearer; Use: the target discards a card of its choice, from hand or equipment, before the Shan', () => {
    const asked = play(at({ ...b1, 'seat-b:equip': [card('w', 'crossbow', 'diamond', 1)] }), 's', 'seat-b');
    expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use' });
    expect(askedOf(asked)).toBe('seat-b');
    const picking = use(asked);
    expect(picking.pendingSelection).toMatchObject({ seatId: 'seat-b', of: 'cards', eligibleIds: ['b1', 'b2', 'w'], min: 1, max: 1 });
    expect(picking.pendingSelection!.onCancel).toBeUndefined();
    for (const id of ['b2', 'w']) {
      const s = select(picking, id);
      expect(ids(s, 'discardPile')).toContain(id);
      expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', allowedCardIds: ['shan'] });
    }
  });

  it('Don’t: the Sha goes on, and it is not asked again', () => {
    const s = decline(play(at(b1), 's', 'seat-b'));
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    expect(handIds(s, 'seat-b')).toEqual(['b1', 'b2']);
    expect(askedAbout(pass(s))).toBeNull();
  });

  it('works on a target with only worn cards; its Armor gone, the Shan is asked for', () => {
    const asked = play(at({ 'seat-b:equip': [card('bs', 'black-shield', 'club', 2)] }), 's', 'seat-b');
    expect(askedOf(asked)).toBe('seat-b');
    expect(select(use(asked), 'bs').pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    expect(decline(asked).pendingResponse).toBeNull();
  });

  it('is not asked against a target with no card, nor for a Sha by anyone else or another card', () => {
    expect(play(at(), 's', 'seat-b').pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    const other = table({ 'seat-a:hand': [card('s', 'sha')], 'seat-c:equip': [weapon], ...b1 });
    expect(askedAbout(play(other, 's', 'seat-b'))).toBeNull();
    expect(askedAbout(play(at({ ...b1, 'seat-a:hand': [card('du', 'duel')] }), 'du', 'seat-b'))).toBeNull();
  });

  it('asks for each target of one Sha on its own', () => {
    let s = run(at({ ...b1, 'seat-c:hand': [card('c1', 'peach', 'heart')] }), [shaAt('seat-b', 'seat-c', 'seat-d')]);
    expect(askedOf(s)).toBe('seat-b');
    s = pass(select(use(s), 'b1'));
    expect(askedOf(s)).toBe('seat-c');
    s = pass(decline(s));
    // seat-d has no card: straight to the Shan.
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
    expect(['seat-b', 'seat-c', 'seat-d'].map((x) => hp(pass(s), x))).toEqual([3, 3, 3]);
  });

  it.each(['fire-attack', 'lightning-attack'])('works on a %s', (sha) => {
    expect(askedOf(play(at({ ...b1, 'seat-a:hand': [card('s', sha)] }), 's', 'seat-b'))).toBe('seat-b');
  });

  it('is not asked when the Sha is cancelled at its target (Thousand Illusions)', () => {
    const yuJi = at({ ...b1, 'seat-b:stash': [card('i1', 'shan', 'club', 9)] }, { generals: { 'seat-b': ['kingdomWars:yu-ji', 'filler-meng-huo'] }, kingdoms: { 'seat-b': 'Qun' } });
    const asked = play(yuJi, 's', 'seat-b');
    expect(askedAbout(asked)).toBe('kingdomWars:thousand-illusions');
    const cancelled = use(asked);
    expect(askedAbout(cancelled)).toBeNull();
    expect(cancelled.pendingResponse).toBeNull();
    expect(askedOf(decline(asked))).toBe('seat-b');
  });

  it('comes after Decoy Walls, so the card drawn may be the one discarded', () => {
    const o: TableOptions = { generals: { 'seat-b': ['kingdomWars:xu-sheng', 'filler-meng-huo'] }, kingdoms: { 'seat-b': 'Wu' } };
    let s = play(at({}, o), 's', 'seat-b');
    // With no card yet, he is asked first; he then draws 1 and discards 1.
    expect(askedAbout(s)).toBe('kingdomWars:decoy-walls');
    s = select(use(s), 'd1');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    s = select(use(play(at({ 'seat-b:hand': [card('b1', 'peach', 'heart')] }, o), 's', 'seat-b')), 'b1');
    expect(askedOf(s)).toBe('seat-b');
    expect(use(s).pendingSelection!.eligibleIds).toEqual(['d1']);
  });

  describe('a Sha moved by Da Qiao', () => {
    const qiao = (cards: Cards = {}, o: TableOptions = {}) =>
      at({ 'seat-b:hand': [card('b1', 'peach', 'heart')], 'seat-c:hand': [card('c1', 'peach', 'heart')], ...cards }, { ...o, generals: { 'seat-b': ['kingdomWars:da-qiao', 'filler-meng-huo'] } });
    const move = (s: GameState) => choose(select(use(s), 'b1'), 'seat-c');

    it('asks for the new target, once', () => {
      const s = move(play(qiao(), 's', 'seat-b'));
      expect(askedOf(s)).toBe('seat-c');
      expect(select(use(s), 'c1').pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
      const declined = decline(s);
      expect(declined.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
      expect(askedAbout(pass(declined))).toBeNull();
    });

    it('takes a hand card of the new target it brings to dying', () => {
      const s = pass(decline(move(play(qiao({}, { hp: { 'seat-c': 1 } }), 's', 'seat-b'))));
      expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-c' });
      expect(handIds(s, 'seat-a')).toEqual(['c1']);
      expect(phoenixLog(s)).toEqual([['took-hand-card', 'seat-c']]);
    });
  });

  it('a game paused at the ask or at the pick survives a JSON round trip', () => {
    const asked = play(at(b1), 's', 'seat-b');
    const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
    expect(use(copy(asked))).toEqual(use(asked));
    expect(select(copy(use(asked)), 'b1')).toEqual(select(use(asked), 'b1'));
  });
});

describe('Dragon Phoenix, when the Sha brings its target to dying', () => {
  const weak = (cards: Cards = {}, o: TableOptions = {}) => at({ 'seat-b:hand': [card('b1', 'peach', 'heart')], ...cards }, { ...o, hp: { 'seat-b': 1, ...o.hp } });
  const hit = (s: GameState) => pass(decline(play(s, 's', 'seat-b')));
  const damage = (over: object = {}, cause: object = {}): QueueItem => ({
    kind: 'DamageEffect',
    damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal', cause: { card: { as: 'sha', colour: 'black', physical: [] }, aimedAt: 'seat-b', ...cause }, ...over },
  });
  const takenAfter = (s: GameState, item: QueueItem) => phoenixLog(run(s, [item])).length;

  it('takes a hand card with no ask, before anyone is asked for a Peach', () => {
    const s = hit(weak());
    expect(handIds(s, 'seat-a')).toEqual(['b1']);
    expect(handIds(s, 'seat-b')).toEqual([]);
    // The Peach is his now, so he is the one who may use it.
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-a', reason: { kind: 'dying', seatId: 'seat-b' } });
    expect(phoenixLog(s)).toEqual([['took-hand-card', 'seat-b']]);
    const saved = respond(s, 'b1');
    expect(hp(saved, 'seat-b')).toBe(1);
  });

  it('takes one card only, at random by the game’s seed, never a worn one', () => {
    const cards = { 'seat-b:hand': ['b1', 'b2', 'b3', 'b4'].map((id) => card(id, 'steal')), 'seat-b:equip': [card('w', 'crossbow', 'diamond', 1)] };
    const seeds = Array.from({ length: 12 }, (_, seed) => {
      const s = hit({ ...weak(cards), rng: { seed, counter: 0 } });
      expect(handIds(s, 'seat-b')).toHaveLength(3);
      expect(ids(s, 'seat-b:equip')).toEqual(['w']);
      return handIds(s, 'seat-a')[0];
    });
    expect(new Set(seeds).size).toBeGreaterThan(1);
  });

  it('does nothing to an empty hand, and says nothing', () => {
    const s = hit(weak({ 'seat-b:hand': [], 'seat-b:equip': [card('w', 'crossbow', 'diamond', 1)] }));
    expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying' });
    expect(phoenixLog(s)).toEqual([]);
  });

  it('does nothing when the Sha is dodged, or leaves its target above 0 HP', () => {
    const dodged = respond(decline(play(weak({ 'seat-b:hand': [card('x', 'shan'), card('b1', 'peach')] }), 's', 'seat-b')), 'x');
    expect(handIds(dodged, 'seat-a')).toEqual([]);
    expect(phoenixLog(hit(weak({}, { hp: { 'seat-b': 2 } })))).toEqual([]);
  });

  it('counts only the damage of its wearer’s Sha to the player it was aimed at', () => {
    expect(takenAfter(weak(), damage())).toBe(1);
    expect(takenAfter(weak(), damage({}, { card: { as: 'duel', colour: 'black', physical: [] } }))).toBe(0);
    expect(takenAfter(weak(), damage({ source: { kind: 'seat', seatId: 'seat-c' } }))).toBe(0);
    // Passed on to another player (Fantasy).
    expect(takenAfter(weak(), damage({}, { aimedAt: 'seat-c' }))).toBe(0);
    expect(takenAfter(weak(), damage({ chained: true, nature: 'fire' }))).toBe(0);
  });

  it('does nothing when a later loss of HP, not the Sha, brings the target to dying', () => {
    const s = run(weak({}, { hp: { 'seat-b': 2 } }), [damage(), { kind: 'LoseHpEffect', seatId: 'seat-b', amount: 1 }]);
    expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-b' });
    expect(phoenixLog(s)).toEqual([]);
  });

  it('takes from the target of an elemental Sha, not from those its chain reaches', () => {
    const t = weak({ 'seat-a:hand': [card('s', 'fire-attack')], 'seat-c:hand': [card('c1', 'steal')] }, { hp: { 'seat-b': 1, 'seat-c': 1 } });
    let s = hit({ ...t, seats: t.seats.map((x) => (['seat-b', 'seat-c'].includes(x.id) ? { ...x, chained: true } : x)) });
    while (s.pendingResponse?.reason?.kind === 'dying' && s.pendingResponse.reason.seatId === 'seat-b') s = pass(s);
    expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-c' });
    expect(phoenixLog(s)).toEqual([['took-hand-card', 'seat-b']]);
    expect(handIds(s, 'seat-c')).toEqual(['c1']);
  });

  it('acts before the dying player’s own skill (Refusing Death)', () => {
    const s = hit(weak({}, { generals: { 'seat-b': ['kingdomWars:zhou-tai', 'filler-meng-huo'] } }));
    expect(askedAbout(s)).toBe('refusing-death');
    expect(handIds(s, 'seat-a')).toEqual(['b1']);
  });

  it('acts before With the Tide, once, shown or hidden', () => {
    const tianFeng = (revealed: boolean) =>
      hit(weak({}, { generals: { 'seat-a': ['filler-meng-huo', 'filler-dong-zhuo'], 'seat-c': ['kingdomWars:tian-feng', 'filler-jia-xu', revealed] }, kingdoms: { 'seat-a': 'Qun', 'seat-c': 'Qun' } }));
    const shown = tianFeng(true);
    expect(abilityLog(shown).map((e) => (e.kind === 'AbilityUsedEvent' ? e.abilityId : ''))).toEqual([ID, 'kingdomWars:with-the-tide']);
    expect(handIds(shown, 'seat-c')).toEqual(['d1']);
    const asked = tianFeng(false);
    expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-c' });
    expect(handIds(asked, 'seat-a')).toEqual(['b1']);
    for (const s of [use(asked), decline(asked)]) {
      expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-b' });
      expect(phoenixLog(s)).toHaveLength(1);
    }
  });

  it('nobody else learns which card was taken, nor what the target may discard', () => {
    // The same game with other faces under the same card ids.
    const steps = (other: boolean) => {
      const asked = play(weak({ 'seat-b:hand': [other ? card('b1', 'duel', 'spade', 1) : card('b1', 'steal', 'heart'), other ? card('b2', 'duel', 'club', 3) : card('b2', 'break')] }), 's', 'seat-b');
      return [asked, use(asked), pass(decline(asked))];
    };
    const sent = (s: GameState, viewer: string) => JSON.parse(JSON.stringify([redactStateForSeat(s, viewer), redactEventsForSeat(s, s.log, viewer)]));
    const two = steps(true);
    steps(false).forEach((s, i) => {
      for (const viewer of ['seat-c', 'seat-d']) expect(sent(s, viewer)).toEqual(sent(two[i], viewer));
      // Its wearer sees the face only once it holds the card.
      if (i < 2) expect(sent(s, 'seat-a')).toEqual(sent(two[i], 'seat-a'));
    });
    const [, , taken] = steps(false);
    const move = taken.log.find((e) => e.kind === 'CardMovedEvent' && e.toZoneId === 'seat-a:hand');
    expect(move).toBeDefined();
    expect(move).not.toHaveProperty('card');
  });
});
