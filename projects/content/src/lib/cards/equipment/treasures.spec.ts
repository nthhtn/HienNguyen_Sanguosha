import { redactStateForSeat, usedCardOf } from 'engine';
import type { CardInstance, GameState } from 'engine';
import { abilityLog, askedAbout, card, harness, ids, kwMode, registry, table } from '../../generals/skills.testing';
import type { TableOptions } from '../../generals/skills.testing';
import { stepSelectionText } from '../../display';
import { bigKingdoms } from '../../shared/kingdom';
import { OX_CAPACITY } from './wooden-ox';

const h = harness();

const HIDDEN: [string, string, boolean] = ['filler-xu-huang', 'filler-dong-zhuo', false];
const outcomes = (s: GameState) => abilityLog(s).map((e) => [e.abilityId, e.outcome]);

describe('Jade Seal', () => {
  const seal = card('js', 'jade-seal', 'club', 1);

  it('is a Treasure', () => {
    expect(registry.cards.get('jade-seal')).toMatchObject({ name: 'Jade Seal', category: 'equipment', equipSlot: 'treasure' });
  });

  describe('in the Draw Phase', () => {
    const five = Array.from({ length: 5 }, (_, i) => card(`d${i}`, 'shan'));
    const drawing = (o: TableOptions, seatId = 'seat-a') => h.run(table({ 'seat-a:equip': [seal], drawPile: five }, o), [{ kind: 'DrawPhaseEffect', seatId, count: 2 }]);
    const drawn = (o: TableOptions) => ids(drawing(o), 'seat-a:hand').length;

    it('draws 1 more in the Draw Phase, only with a face-up General', () => {
      expect(drawn({})).toBe(3);
      expect(drawn({ generals: { 'seat-a': HIDDEN } })).toBe(2);
    });

    it('is reported once, and only when it applies', () => {
      expect(outcomes(drawing({}))).toEqual([['jade-seal', 'used']]);
      expect(outcomes(drawing({ generals: { 'seat-a': HIDDEN } }))).toEqual([]);
    });

    it('adds nothing to another seat’s draw', () => {
      expect(ids(drawing({}, 'seat-b'), 'seat-b:hand')).toHaveLength(2);
    });

    it('adds its card once when a skill asks about the same draw first', () => {
      const s = h.decline(drawing({ generals: { 'seat-a': ['xu-chu', 'filler-dong-zhuo'] } }));
      expect(ids(s, 'seat-a:hand')).toHaveLength(3);
      expect(outcomes(s)).toEqual([['jade-seal', 'used']]);
    });
  });

  describe('at the start of the Play Phase', () => {
    // seat-a wears the Seal and enters `owner`'s Play Phase.
    const entering = (cards: Record<string, CardInstance[]> = {}, o: TableOptions = {}) => h.settle(table({ 'seat-a:equip': [seal], ...cards }, { phase: 'Draw', ...o }));
    const plays = (s: GameState) => s.log.filter((e) => e.kind === 'CardPlayedEvent');
    const nothingOpens = (s: GameState) => {
      expect(s.phase).toBe('Play');
      expect([s.pendingSelection, s.pendingChoice, s.pendingResponse].some(Boolean)).toBe(false);
      expect(plays(s)).toEqual([]);
      expect(abilityLog(s)).toEqual([]);
    };
    // A card whose wearer Ascertain can't target.
    beforeAll(() => {
      registry.cards.set('test-veil', { ...registry.cards.get('jing-fan')!, id: 'test-veil', abilities: { modifiers: { untargetableBy: ['ascertain'] } } });
    });
    afterAll(() => {
      registry.cards.delete('test-veil');
    });
    const veils = (...seatIds: string[]) => Object.fromEntries(seatIds.map((id) => [`${id}:equip`, [card(`veil-${id}`, 'test-veil')]]));

    it('asks for one of the other living seats, with no Cancel', () => {
      const s = entering();
      expect(askedAbout(s)).toBe('jade-seal');
      expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'seats', eligibleIds: ['seat-b', 'seat-c', 'seat-d'], min: 1, max: 1 });
      expect(s.pendingSelection!.onCancel).toBeUndefined();
      expect(h.legal(s, 'seat-a').some((a) => a.kind === 'CancelSelectionAction')).toBe(false);
    });

    it('says what the pick is for', () => {
      expect(stepSelectionText('jade-seal-target')).toEqual({ prompt: 'Choose a seat to use Ascertain on', confirm: 'Choose' });
      expect(stepSelectionText('jade-seal-target', 'vi')).toEqual({ prompt: 'Chọn một người chơi để dùng Tri Kỷ Tri Bỉ', confirm: 'Chọn' });
    });

    it('uses an Ascertain with no card on the picked seat', () => {
      const s = h.select(entering(), 'seat-b');
      expect(plays(s)).toEqual([{ kind: 'CardPlayedEvent', seatId: 'seat-a', card: { as: 'ascertain', colour: 'none', physical: [] }, targets: [{ kind: 'seat', seatId: 'seat-b' }] }]);
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', secret: true, reason: { kind: 'choice', card: { as: 'ascertain' }, targetSeatId: 'seat-b' } });
      expect(s.turn.cardPlays?.['ascertain']).toBeUndefined();
      expect(outcomes(s)).toEqual([['jade-seal', 'used']]);
    });

    it('Wuxie is asked for, and cancels the look', () => {
      let s = h.select(entering({ 'seat-b:hand': [card('w', 'wuxie')] }), 'seat-b');
      expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', reason: { kind: 'wuxie' } });
      s = h.respond(s, 'w');
      expect(s.pendingResponse).toBeFalsy();
      expect(s.pendingChoice).toBeFalsy();
    });

    it('opens nothing when no other seat can be targeted', () => {
      nothingOpens(entering(veils('seat-b', 'seat-c', 'seat-d')));
    });

    it('is used at once on the only seat that can be targeted', () => {
      const s = entering(veils('seat-b', 'seat-d'));
      expect(s.pendingSelection).toBeFalsy();
      expect(plays(s)).toMatchObject([{ card: { as: 'ascertain' }, targets: [{ kind: 'seat', seatId: 'seat-c' }] }]);
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', secret: true });
    });

    it('opens nothing with both Generals hidden, nor when one is revealed later in the phase', () => {
      let s = entering({}, { generals: { 'seat-a': HIDDEN } });
      nothingOpens(s);
      s = h.run(s, [{ kind: 'RevealGeneralEffect', seatId: 'seat-a', slot: 'main' }]);
      nothingOpens(s);
      expect(bigKingdoms(s, registry)).toEqual(new Set(['Wei']));
    });

    it('opens nothing in another seat’s Play Phase', () => {
      nothingOpens(entering({}, { owner: 'seat-b' }));
    });
  });
});

describe('Wooden Ox', () => {
  const ox = card('ox', 'wooden-ox', 'diamond', 5);
  const seal = card('js', 'jade-seal', 'club', 1);
  const under = card('u', 'wuxie');
  const start = (more: Record<string, CardInstance[]> = {}, o: TableOptions = {}) =>
    table({ 'seat-a:equip': [ox], 'seat-a:hand': [card('p', 'peach'), card('q', 'shan')], ...more }, { treasures: true, ...o });
  const offered = (s: GameState, seatId = 'seat-a') => h.legal(s, seatId).find((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'equipment');
  const useOx = (s: GameState) => h.act(s, offered(s)!);
  const movesOf = (s: GameState, cardId: string) => s.log.flatMap((e) => (e.kind === 'CardMovedEvent' && e.cardInstanceId === cardId ? [[e.fromZoneId, e.toZoneId]] : []));

  // The Ox is gone from seat-a, and each card under it went to the discard pile once.
  const discardedOnce = (s: GameState, cards = ['u']) => {
    expect(ids(s, 'seat-a:treasure')).toEqual([]);
    for (const id of cards) {
      expect(ids(s, 'discardPile')).toContain(id);
      expect(movesOf(s, id)).toEqual([['seat-a:treasure', 'discardPile']]);
    }
  };

  it('is a Treasure', () => {
    expect(registry.cards.get('wooden-ox')).toMatchObject({ name: 'Wooden Ox', category: 'equipment', equipSlot: 'treasure' });
    expect(OX_CAPACITY).toBe(5);
  });

  describe('putting a card under it', () => {
    it('asks for one hand card, and can be cancelled without spending the use', () => {
      const asked = useOx(start({ 'seat-a:treasure': [under] }));
      expect(askedAbout(asked)).toBe('wooden-ox');
      expect(asked.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'cards', eligibleIds: ['p', 'q'], min: 1, max: 1 });
      const s = h.cancel(asked);
      expect(ids(s, 'seat-a:hand')).toEqual(['p', 'q']);
      expect(abilityLog(s)).toEqual([]);
      expect(offered(s)).toBeDefined();
    });

    it('puts a card under it, then moves with its cards', () => {
      const asked = h.select(useOx(start({ 'seat-a:treasure': [under] })), 'p');
      expect(ids(asked, 'seat-a:treasure')).toEqual(['u', 'p']);
      expect(asked.pendingSelection).toMatchObject({ of: 'seats', eligibleIds: ['seat-b', 'seat-c', 'seat-d'], max: 1 });
      const s = h.select(asked, 'seat-b');
      expect(ids(s, 'seat-b:equip')).toEqual(['ox']);
      expect(ids(s, 'seat-b:treasure')).toEqual(['u', 'p']);
      expect(ids(s, 'discardPile')).toEqual([]);
      expect(ids(s, 'seat-a:treasure')).toEqual([]);
      expect(abilityLog(s)).toMatchObject([
        { abilityId: 'wooden-ox', outcome: 'used' },
        { abilityId: 'wooden-ox', outcome: 'passed', targetSeatId: 'seat-b' },
      ]);
    });

    it('moves the cards first, then reports the pass, then moves the Ox', () => {
      const asked = h.select(useOx(start({ 'seat-a:treasure': [under] })), 'p');
      const s = h.select(asked, 'seat-b');
      const after = s.log.slice(asked.log.length).flatMap((e) => (e.kind === 'CardMovedEvent' ? [e.cardInstanceId] : e.kind === 'AbilityUsedEvent' ? [e.outcome] : []));
      expect(after).toEqual(['u', 'p', 'passed', 'ox']);
    });

    it('keeping it leaves the Ox and its cards, and spends the use', () => {
      const s = h.cancel(h.select(useOx(start({ 'seat-a:treasure': [under] })), 'p'));
      expect(ids(s, 'seat-a:equip')).toEqual(['ox']);
      expect(ids(s, 'seat-a:treasure')).toEqual(['u', 'p']);
      expect(outcomes(s)).toEqual([['wooden-ox', 'used']]);
      expect(offered(s)).toBeUndefined();
    });

    it('is not offered with five cards under it, with an empty hand, or to another seat', () => {
      const five = Array.from({ length: 5 }, (_, i) => card(`u${i}`, 'shan'));
      expect(offered(start({ 'seat-a:treasure': five }))).toBeUndefined();
      expect(offered(start({ 'seat-a:treasure': five.slice(1) }))).toBeDefined();
      expect(offered(start({ 'seat-a:hand': [], 'seat-a:treasure': [under] }))).toBeUndefined();
      expect(offered(start({}, { owner: 'seat-b' }))).toBeUndefined();
    });

    it('is counted by player and card: another Wooden Ox in the same Play Phase is not offered either', () => {
      const used = h.cancel(h.select(useOx(start()), 'p'));
      const worn = (s: GameState, cards: CardInstance[]): GameState => ({ ...s, zones: s.zones.map((z) => (z.id === 'seat-a:equip' ? { ...z, cards } : z)) });
      const other = card('ox2', 'wooden-ox', 'diamond', 5);
      expect(offered(worn(used, [other]))).toBeUndefined();
      expect(offered(worn(start(), [other]))).toBeDefined();
    });

    it('a player who gets it back in the same Play Phase cannot use it again', () => {
      const passed = h.select(h.select(useOx(start()), 'p'), 'seat-b');
      const back = h.run(passed, [{ kind: 'MoveCardEffect', cardInstanceId: 'ox', toZoneId: 'seat-a:equip' }]);
      expect(ids(back, 'seat-a:equip')).toEqual(['ox']);
      expect(ids(back, 'seat-a:hand')).toEqual(['q']);
      expect(offered(back)).toBeUndefined();
    });

    it('a seat that wears a Treasure or is out is no receiver', () => {
      const s = start({ 'seat-b:equip': [seal], 'seat-c:equip': [card('cb', 'crossbow')] });
      const out = { ...s, seats: s.seats.map((x) => (x.id === 'seat-d' ? { ...x, eliminated: true } : x)) };
      expect(h.select(useOx(out), 'p').pendingSelection).toMatchObject({ eligibleIds: ['seat-c'] });
    });

    it('asks nothing more when no seat can receive it', () => {
      const s = h.select(useOx(start({ 'seat-b:equip': [seal] }, { seats: 2 })), 'p');
      expect(s.pendingSelection).toBeFalsy();
      expect(ids(s, 'seat-a:treasure')).toEqual(['p']);
      expect(ids(s, 'seat-a:equip')).toEqual(['ox']);
    });

    // A card leaving the hand can set off a skill, and a skill can take the Ox: the steps look again.
    const lose = (s: GameState): GameState => ({
      ...s,
      zones: s.zones.map((z) => (z.id === 'seat-a:equip' ? { ...z, cards: [] } : z.id === 'discardPile' ? { ...z, cards: [ox] } : z)),
    });

    it('does nothing when the Ox is gone before the card is put under it', () => {
      const s = h.select(lose(useOx(start())), 'p');
      expect(ids(s, 'seat-a:hand')).toEqual(['p', 'q']);
      expect(ids(s, 'seat-a:treasure')).toEqual([]);
      expect(s.pendingSelection).toBeFalsy();
    });

    it('does not move when the Ox is gone, or the receiver has a Treasure, before the pass', () => {
      const asked = h.select(useOx(start()), 'p');
      expect(ids(h.select(lose(asked), 'seat-b'), 'seat-b:equip')).toEqual([]);
      const taken = { ...asked, zones: asked.zones.map((z) => (z.id === 'seat-b:equip' ? { ...z, cards: [seal] } : z)) };
      const s = h.select(taken, 'seat-b');
      expect(ids(s, 'seat-b:equip')).toEqual(['js']);
      expect(ids(s, 'seat-a:equip')).toEqual(['ox']);
      expect(ids(s, 'seat-a:treasure')).toEqual(['p']);
    });

    it('says what each pick is for', () => {
      expect(stepSelectionText('wooden-ox-store')).toEqual({ prompt: 'Choose a hand card to put under Wooden Ox', confirm: 'Put Under' });
      expect(stepSelectionText('wooden-ox-pass')).toEqual({ prompt: 'You may move Wooden Ox to another seat', confirm: 'Move', cancel: 'Keep It' });
      expect(stepSelectionText('wooden-ox-store', 'vi')?.prompt).toBe('Chọn một lá trên tay để úp dưới Mộc Ngưu Lưu Mã');
      expect(stepSelectionText('wooden-ox-pass', 'vi')).toMatchObject({ prompt: 'Bạn có thể chuyển Mộc Ngưu Lưu Mã cho người chơi khác', cancel: 'Giữ lại' });
    });
  });

  describe('losing it', () => {
    it('discards the cards under it when it is lost', () => {
      const s = h.run(start({ 'seat-a:treasure': [under] }), [{ kind: 'MoveCardEffect', cardInstanceId: 'ox', toZoneId: 'seat-b:hand' }]);
      expect(ids(s, 'discardPile')).toEqual(['u']);
    });

    it('used itself as another card (Country Scene: a diamond as Capture)', () => {
      const s = start({ 'seat-a:treasure': [under] }, { generals: { 'seat-a': ['da-qiao', 'filler-dong-zhuo'] } });
      const asked = h.convert(s, 'seat-a', 'country-scene', 'seat-b');
      expect(asked.pendingSelection?.eligibleIds).toEqual(['ox']);
      const done = h.select(asked, 'ox');
      expect(ids(done, 'seat-b:judgment')).toEqual(['ox']);
      discardedOnce(done);
    });

    it('a card under it used as another card by a skill leaves the Ox and the rest', () => {
      const red = card('r', 'peach', 'heart');
      const s = start({ 'seat-a:hand': [], 'seat-a:treasure': [under, red] }, { generals: { 'seat-a': ['guan-yu', 'filler-dong-zhuo'] } });
      const done = h.select(h.convert(s, 'seat-a', 'fighting-saint', 'seat-b'), 'r');
      expect(ids(done, 'seat-a:equip')).toEqual(['ox']);
      expect(ids(done, 'seat-a:treasure')).toEqual(['u']);
      expect(movesOf(done, 'r')).toEqual([['seat-a:treasure', 'discardPile']]);
    });

    it('Break', () => {
      const s = start({ 'seat-a:treasure': [under], 'seat-b:hand': [card('b', 'break')] }, { owner: 'seat-b' });
      // seat-a holds a Wuxie under the Ox: it is asked, and passes.
      const asked = h.pass(h.play(s, 'b', 'seat-a'));
      const done = h.choose(asked, 'ox');
      expect(ids(done, 'discardPile').sort()).toEqual(['b', 'ox', 'u']);
      discardedOnce(done);
    });

    it('Clever Change moving it to another seat', () => {
      const s = table(
        { 'seat-a:equip': [ox], 'seat-a:treasure': [under], 'seat-b:hand': [card('c', 'sha')] },
        { treasures: true, owner: 'seat-b', phase: 'Draw', generals: { 'seat-b': ['zhang-he', 'filler-dong-zhuo'] } }
      );
      const paid = h.select(h.use(h.settle(s)), 'c');
      const done = h.choose(h.choose(h.select(paid, 'seat-a'), 'ox'), 'seat-c');
      expect(ids(done, 'seat-c:equip')).toEqual(['ox']);
      expect(ids(done, 'seat-c:treasure')).toEqual([]);
      discardedOnce(done);
    });

    it('the wearer’s death', () => {
      const kw = harness(kwMode);
      const dying = kw.run(start({ 'seat-a:hand': [card('x', 'sha')], 'seat-a:treasure': [under, card('v', 'shan')] }, { hp: { 'seat-a': 1 }, owner: 'seat-b' }), [
        { kind: 'LoseHpEffect', seatId: 'seat-a', amount: 1 },
      ]);
      // The dying seat is asked for a Peach or Wine of its own, and has none.
      const s = kw.pass(dying);
      expect(s.seats[0].eliminated).toBe(true);
      expect(ids(s, 'seat-a:equip')).toEqual([]);
      expect(movesOf(s, 'ox')).toEqual([['seat-a:equip', 'discardPile']]);
      discardedOnce(s, ['u', 'v']);
    });

    it('lets Jade Seal be played from under it', () => {
      const s = h.play(start({ 'seat-a:treasure': [seal, under] }), 'js');
      expect(ids(s, 'seat-a:equip')).toEqual(['js']);
      expect(ids(s, 'discardPile').sort()).toEqual(['ox', 'u']);
      expect(s.log.some((e) => e.kind === 'CardMovedEvent' && e.cardInstanceId === 'js' && e.toZoneId === 'discardPile')).toBe(false);
      discardedOnce(s);
    });

    it('a Treasure from the hand replaces it with the usual events', () => {
      const s = h.play(start({ 'seat-a:hand': [seal], 'seat-a:treasure': [under] }), 'js');
      expect(movesOf(s, 'js')).toEqual([['seat-a:hand', 'seat-a:equip']]);
      discardedOnce(s);
    });

    it('another piece of Equipment played from under it does not disturb it', () => {
      const s = h.play(start({ 'seat-a:treasure': [card('cb', 'crossbow'), under] }), 'cb');
      expect(ids(s, 'seat-a:equip')).toEqual(['ox', 'cb']);
      expect(ids(s, 'seat-a:treasure')).toEqual(['u']);
      expect(movesOf(s, 'cb')).toEqual([['seat-a:treasure', 'seat-a:equip']]);
    });
  });

  describe('with Warrior Lady, who may draw when a card leaves her equipment', () => {
    const lady: TableOptions = { generals: { 'seat-a': ['kingdomWars:sun-shangxiang', 'filler-dong-zhuo'] } };
    const drawPile = [card('d1', 'shan'), card('d2', 'shan')];
    const answers: [string, (s: GameState) => GameState, string[]][] = [
      ['used', h.use, ['d1', 'd2']],
      ['declined', h.decline, []],
    ];

    it.each(answers)('a pass of the Ox takes its cards along once (%s)', (_, answer, drawn) => {
      const asked = h.select(h.select(useOx(start({ 'seat-a:treasure': [under], drawPile }, lady)), 'p'), 'seat-b');
      expect(askedAbout(asked)).toBe('kingdomWars:warrior-lady');
      const s = answer(asked);
      expect(s.pendingChoice).toBeUndefined();
      expect(ids(s, 'seat-b:equip')).toEqual(['ox']);
      expect(ids(s, 'seat-b:treasure')).toEqual(['u', 'p']);
      expect(ids(s, 'seat-a:treasure')).toEqual([]);
      expect(ids(s, 'discardPile')).toEqual([]);
      expect(movesOf(s, 'u')).toEqual([['seat-a:treasure', 'seat-b:treasure']]);
      expect(movesOf(s, 'p')).toEqual([['seat-a:hand', 'seat-a:treasure'], ['seat-a:treasure', 'seat-b:treasure']]);
      expect(ids(s, 'seat-a:hand')).toEqual(['q', ...drawn]);
    });

    it.each(answers)('a loss of the Ox discards its cards once (%s)', (_, answer, drawn) => {
      const asked = h.run(start({ 'seat-a:treasure': [under, card('v', 'shan')], drawPile }, lady), [{ kind: 'MoveCardEffect', cardInstanceId: 'ox', toZoneId: 'discardPile' }]);
      expect(askedAbout(asked)).toBe('kingdomWars:warrior-lady');
      const s = answer(asked);
      expect(s.pendingChoice).toBeUndefined();
      expect(ids(s, 'discardPile').sort()).toEqual(['ox', 'u', 'v']);
      discardedOnce(s, ['u', 'v']);
      expect(ids(s, 'seat-a:hand')).toEqual(['p', 'q', ...drawn]);
    });
  });

  describe('with Sima Yi, who may play a hand card to replace a judgment', () => {
    const simaYi: TableOptions = { treasures: true, generals: { 'seat-a': ['kingdomWars:sima-yi', 'filler-dong-zhuo'] } };
    const peach = card('r', 'peach', 'heart');
    const capture = usedCardOf(card('cp', 'capture', 'spade', 6));
    // Capture's judgment on seat-c turns up a club, so it lands unless the card is replaced.
    const judged = (cards: Record<string, CardInstance[]>) =>
      h.run(table({ drawPile: [card('j', 'sha', 'club', 9)], ...cards }, simaYi), [{ kind: 'JudgeEffect', seatId: 'seat-c', reader: { kind: 'card', card: capture } }]);

    it('is asked with an empty hand, and the card under the Ox becomes the judgment card', () => {
      const asked = judged({ 'seat-a:equip': [ox], 'seat-a:treasure': [peach] });
      expect(asked.pendingChoice?.seatId).toBe('seat-a');
      expect(askedAbout(asked)).toBe('devil');
      const picking = h.use(asked);
      expect(picking.pendingSelection?.eligibleIds).toEqual(['r']);
      const s = h.select(picking, 'r');
      expect(s.log.find((e) => e.kind === 'JudgmentChangedEvent')).toMatchObject({ judgedSeatId: 'seat-c', card: { instanceId: 'r' }, replaced: { instanceId: 'j' } });
      expect(s.turn.flags?.['skipPlay']).toBeUndefined(); // a heart: the Capture misses
      expect(ids(s, 'seat-a:treasure')).toEqual([]);
      expect(ids(s, 'seat-a:equip')).toEqual(['ox']);
      expect(ids(s, 'discardPile').sort()).toEqual(['j', 'r']);
    });

    it('is offered a hand card and a stored card together', () => {
      const asked = judged({ 'seat-a:equip': [ox], 'seat-a:hand': [card('q', 'shan')], 'seat-a:treasure': [peach] });
      expect(h.use(asked).pendingSelection?.eligibleIds).toEqual(['q', 'r']);
    });

    it('is never offered a card under another seat’s Ox, with a Jade Seal of his own', () => {
      const cards = { 'seat-a:equip': [seal], 'seat-b:equip': [ox], 'seat-b:treasure': [peach] };
      const s = judged(cards);
      expect(s.pendingChoice).toBeUndefined();
      expect(s.turn.flags).toEqual({ skipPlay: true });
      expect(h.use(judged({ ...cards, 'seat-a:hand': [card('q', 'shan')] })).pendingSelection?.eligibleIds).toEqual(['q']);
    });
  });

  describe('who may use and see the cards', () => {
    const passedTo = (seatId: string) => h.select(h.select(useOx(start({ 'seat-a:hand': [card('p', 'draw-two')], 'seat-a:treasure': [card('u', 'amass')] })), 'p'), seatId);

    it('the new wearer can play the cards, the former one cannot', () => {
      const s = passedTo('seat-b');
      const plays = (x: GameState, seatId: string) => h.legal(x, seatId).flatMap((a) => (a.kind === 'PlayCardAction' ? [a.cardInstanceId] : []));
      expect(plays(s, 'seat-a')).toEqual([]);
      const theirs = { ...s, turn: { ...s.turn, ownerSeatId: 'seat-b' } };
      expect(new Set(plays(theirs, 'seat-b'))).toEqual(new Set(['u', 'p']));
      expect(() => h.play(s, 'p')).toThrow('does not hold');
    });

    it('only the wearer sees the cards; everyone sees how many', () => {
      const secret = (s: GameState, seatId: string) => JSON.stringify(redactStateForSeat(s, seatId));
      const stored = h.select(useOx(start({ 'seat-a:treasure': [under] })), 'p');
      const seen = secret(stored, 'seat-b');
      expect(seen).not.toContain('peach');
      expect(seen).not.toContain('wuxie');
      expect(redactStateForSeat(stored, 'seat-b').zones.find((z) => z.id === 'seat-a:treasure')!.cards).toHaveLength(2);
      expect(secret(stored, 'seat-a')).toContain('peach');

      const moved = h.select(stored, 'seat-b');
      expect(secret(moved, 'seat-b')).toContain('peach');
      expect(secret(moved, 'seat-b')).toContain('wuxie');
      // The former wearer's own log still names the card it put there itself.
      const zones = JSON.stringify(redactStateForSeat(moved, 'seat-a').zones);
      expect(zones).not.toContain('peach');
      expect(zones).not.toContain('wuxie');
    });
  });
});
