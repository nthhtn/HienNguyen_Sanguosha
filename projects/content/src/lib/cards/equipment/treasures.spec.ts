import type { CardInstance, GameState } from 'engine';
import { abilityLog, askedAbout, card, harness, ids, registry, table } from '../../generals/skills.testing';
import type { TableOptions } from '../../generals/skills.testing';
import { bigKingdoms } from '../../shared/kingdom';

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
