import type { CardInstance, CardsDrawnEvent, GameState, GeneralRevealedEvent, SkillDefinition } from 'engine';
import { redactStateForSeat, skillsInPlay } from 'engine';
import { card, harness, hp, ids, registry, table } from '../generals/skills.testing';
import { guozhanMode } from '../modes/guozhan';
import { ask, on } from './skills';
import { removeGeneral } from './removal';

const kw = (id: string) => `kingdomWars:${id}`;
type Slot = 'main' | 'deputy';

// Stand-ins. The remover's skills take away seat-b's Deputy or Main General, from seat-a's Play Phase.
const remover = (id: string, slot: Slot): SkillDefinition => ({ id, active: { canUse: () => true, start: (state) => removeGeneral(state, 'seat-b', slot, 't-remove') } });
// A pair of skills that both ask as seat-c is revealed: the Main's takes the Deputy away.
const atReveal = (id: string, effects: (state: GameState) => ReturnType<typeof removeGeneral>): SkillDefinition => ({
  id,
  triggers: [on<GeneralRevealedEvent>('after:GeneralRevealedEvent', { condition: (_s, event) => event.seatId === 'seat-c', effect: (state, _event, owner) => [ask(owner, effects(state))] })],
});
const standIn = (id: string, ...skills: SkillDefinition[]) => registry.generals.set(id, { id, kingdom: 'Wei', gender: 'male', maxHp: 4, skills });
standIn('t-remover', remover('t-remove-deputy', 'deputy'), remover('t-remove-main', 'main'));
standIn('t-sender', atReveal('t-sends', (state) => removeGeneral(state, 'seat-b', 'deputy', 't-sends')));
standIn('t-waiter', atReveal('t-waits', () => [{ kind: 'DrawCardsEffect', seatId: 'seat-b', count: 1 }]));
// Asks with a choice of whose Deputy goes: the removals wait in its options.
const offer: SkillDefinition = {
  id: 't-offer',
  active: {
    canUse: () => true,
    start: (state, { owner }) => [{
      kind: 'OpenChoiceEffect',
      choice: {
        id: 't-offer', seatId: owner.seatId, reason: { kind: 'ability', owner, abilityId: 't-offer' }, verb: 'pick',
        options: ['seat-b', 'seat-d'].map((id) => ({ id, shows: { kind: 'label' as const, text: id }, effects: removeGeneral(state, id, 'deputy', 't-offer') })),
      },
    }],
  },
};
standIn('t-offerer', offer);
// Compulsory: as its seat draws, its Deputy is removed.
const purge: SkillDefinition = {
  id: 't-purge',
  compulsory: true,
  triggers: [on<CardsDrawnEvent>('after:CardsDrawnEvent', { condition: (_s, event, owner) => event.seatId === owner.seatId, effect: (state, _event, owner) => removeGeneral(state, owner.seatId, 'deputy', 't-purge') })],
};
standIn('t-purger', purge);
// Printed HP 3 and 4, no skills.
registry.generals.set('t-odd', { id: 't-odd', kingdom: 'Wei', maxHp: 3, skills: [] });
registry.generals.set('t-four', { id: 't-four', kingdom: 'Wei', maxHp: 4, skills: [] });

const h = harness(guozhanMode);
const deck = Array.from({ length: 8 }, (_, i) => card(`d${i}`, 'sha'));
interface Options { revealed?: boolean; hp?: number; cards?: Record<string, CardInstance[]> }
// Seat-a's remover, and seat-b's `main` and `deputy`.
const make = (main: string, deputy: string, { revealed = true, hp: hpB = 4, cards = {} }: Options = {}): GameState =>
  table({ drawPile: deck, ...cards }, { generals: { 'seat-a': ['t-remover', 'filler-dong-zhuo'], 'seat-b': [main, deputy, revealed] }, hp: { 'seat-b': hpB } });
const seatB = (s: GameState) => s.seats.find((x) => x.id === 'seat-b')!;
const removeFrom = (s: GameState, slot: Slot = 'deputy') => h.useSkill(s, 'seat-a', `t-remove-${slot}`);
const kindsAbout = (s: GameState) => s.log.filter((e) => 'seatId' in e && e.seatId === 'seat-b').map((e) => e.kind);
const pile = [card('p1', 'sha', 'spade', 2), card('p2', 'sha', 'club', 5), card('p3', 'shan', 'heart', 9)];
const stash = [card('f1', 'sha', 'spade', 3), card('f2', 'sha', 'club', 4)];
const FILLER = 'filler-xu-huang';

describe('removeGeneral', () => {
  it('puts a Soldier of the same Kingdom and gender in the place', () => {
    const s = removeFrom(make(FILLER, kw('zhen-ji')));
    expect(seatB(s).generals!.deputy).toEqual({ generalDefinitionId: kw('soldier-wei-female'), revealed: true, removed: kw('zhen-ji') });
    expect(seatB(s)).toMatchObject({ combinedHp: 4, maxCombinedHp: 4 });
    expect(s.log.at(-1)).toEqual({ kind: 'GeneralRemovedEvent', seatId: 'seat-b', slot: 'deputy', generalId: kw('zhen-ji'), abilityId: 't-remove' });
  });

  it('reveals a face-down Deputy first, with its bonuses', () => {
    // 4 and 3 HP: an odd printed sum, so the second reveal draws a card.
    const start = make(FILLER, 't-odd', { revealed: false });
    const halfShown = h.run(start, [{ kind: 'RevealGeneralEffect', seatId: 'seat-b', slot: 'main' }]);
    const s = removeFrom(halfShown);
    expect(kindsAbout({ ...s, log: s.log.slice(halfShown.log.length) })).toEqual(['GeneralRevealedEvent', 'CardsDrawnEvent', 'GeneralRemovedEvent']);
    expect(ids(s, 'seat-b:hand')).toHaveLength(1);
  });

  it('only removes a General who is face up', () => {
    const start = make(FILLER, kw('zhen-ji'));
    const s = h.run(start, removeGeneral(start, 'seat-b', 'deputy'));
    expect(s.log.map((e) => e.kind)).toEqual(['GeneralRemovedEvent']);
    // The reveal ahead of it changes nothing.
    const shown = h.run(start, [removeGeneral(start, 'seat-b', 'deputy')[0]]);
    expect(shown).toEqual({ ...start, resolutionQueue: shown.resolutionQueue });
    expect(shown.resolutionQueue ?? []).toEqual([]);
  });

  it('reveals a General turned face down between the call and the removal', () => {
    const start = make(FILLER, kw('zhen-ji'));
    const s = h.run(start, [{ kind: 'HideGeneralEffect', seatId: 'seat-b', slot: 'deputy' }, ...removeGeneral(start, 'seat-b', 'deputy')]);
    expect(kindsAbout(s)).toEqual(['GeneralHiddenEvent', 'GeneralRevealedEvent', 'GeneralRemovedEvent']);
    expect(seatB(s).generals!.deputy).toEqual({ generalDefinitionId: kw('soldier-wei-female'), revealed: true, removed: kw('zhen-ji') });
  });

  it.each([
    ['the face-down Main', ['t-purger', FILLER], 'main'],
    ['the face-down Deputy, himself', [FILLER, 't-purger'], 'deputy'],
  ] as const)('asks to reveal the General whose skill removes the Deputy: %s', (_name, [main, deputy], slot) => {
    const start = make(main, deputy);
    const generals = { ...seatB(start).generals!, [slot]: { generalDefinitionId: 't-purger', revealed: false } };
    const hidden = { ...start, seats: start.seats.map((x) => (x.id === 'seat-b' ? { ...x, generals } : x)) };
    const asked = h.run(hidden, [{ kind: 'DrawCardsEffect', seatId: 'seat-b', count: 1 }]);
    expect(asked.pendingChoice!.options[0].shows).toEqual({ kind: 'use', reveals: slot });
    expect(seatB(h.decline(asked)).generals).toEqual(generals);
    const s = h.use(asked);
    expect(s.log.filter((e) => e.kind === 'GeneralRevealedEvent')).toEqual([{ kind: 'GeneralRevealedEvent', seatId: 'seat-b', slot, forAbilityId: 't-purge' }]);
    expect(seatB(s).generals!.deputy!.removed).toBe(deputy);
  });

  it('waits for the reveal’s own questions', () => {
    const start = { ...make(kw('liu-bei'), kw('zhang-fei'), { revealed: false }), rules: { partnerReward: true } };
    const asked = removeFrom(h.run(start, [{ kind: 'RevealGeneralEffect', seatId: 'seat-b', slot: 'main' }]));
    expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-b', reason: { kind: 'partner-reward' } });
    expect(seatB(asked).generals!.deputy).toEqual({ generalDefinitionId: kw('zhang-fei'), revealed: true });
    const done = h.choose(asked, 'draw');
    expect(ids(done, 'seat-b:hand')).toHaveLength(2);
    expect(seatB(done).generals!.deputy).toMatchObject({ generalDefinitionId: kw('soldier-shu-male'), removed: kw('zhang-fei') });
  });

  it('ends the removed General’s skills and keeps gained ones', () => {
    const start = h.run(make(FILLER, 'deng-ai'), [{ kind: 'GainSkillEffect', seatId: 'seat-b', slot: 'deputy', skillId: 'matchless' }]);
    const skills = (s: GameState) => skillsInPlay(s, 'seat-b', registry).map((x) => x.skill.id);
    expect(skills(start)).toEqual(['military-farm', 'strategic-pass', 'matchless']);
    expect(skills(removeFrom(start))).toEqual(['matchless']);
  });

  it('discards the Farms of a removed Deng Ai', () => {
    const s = removeFrom(make(FILLER, kw('deng-ai'), { cards: { 'seat-b:stash': stash } }));
    expect(ids(s, 'seat-b:stash')).toEqual([]);
    expect(ids(s, 'discardPile')).toEqual(['f1', 'f2']);
  });

  it('discards the Illusions of a removed Yu Ji', () => {
    const s = removeFrom(make(FILLER, kw('yu-ji'), { cards: { 'seat-b:stash': stash } }));
    expect(ids(s, 'seat-b:stash')).toEqual([]);
    expect(ids(s, 'discardPile')).toEqual(['f1', 'f2']);
  });

  it('leaves stored cards alone when the other General is removed', () => {
    const s = removeFrom(make(kw('deng-ai'), FILLER, { cards: { 'seat-b:stash': stash } }));
    expect(seatB(s).generals!.deputy!.removed).toBe(FILLER);
    expect(ids(s, 'seat-b:stash')).toEqual(['f1', 'f2']);
  });

  it('asks for a rescue when Zhou Tai is removed at 0 HP', () => {
    const start = make(kw('zhou-tai'), FILLER, { hp: 0, cards: { 'seat-b:pile': pile, 'seat-b:hand': [card('pe', 'peach', 'heart')] } });
    const s = removeFrom(start, 'main');
    expect(ids(s, 'seat-b:pile')).toEqual([]);
    expect(ids(s, 'discardPile')).toEqual(['p1', 'p2', 'p3']);
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', reason: { kind: 'dying', seatId: 'seat-b' } });
    const saved = h.respond(s, 'pe');
    expect(hp(saved, 'seat-b')).toBe(1);
    expect(seatB(saved).eliminated).toBe(false);
    expect(saved.pendingResponse).toBeNull();
    expect(seatB(h.pass(s)).eliminated).toBe(true);
  });

  it('does not ask when Zhou Tai is removed above 0 HP', () => {
    const s = removeFrom(make(kw('zhou-tai'), FILLER, { hp: 1, cards: { 'seat-b:pile': pile } }), 'main');
    expect(ids(s, 'seat-b:pile')).toEqual([]);
    expect(ids(s, 'discardPile')).toEqual(['p1', 'p2', 'p3']);
    expect(s.pendingResponse).toBeNull();
    expect(s.log.some((e) => e.kind === 'SeatDyingEvent' || e.kind === 'SeatSavedEvent')).toBe(false);
  });

  // Zou Shi turned Zhou Tai face down with his cards still on him, at 0 HP. His reveal completes a pair, and its reward
  // is taken before he leaves: what counts is his HP then, not when the removal was decided.
  const hiddenZhouTai = (): GameState => {
    const start = { ...make(kw('zhou-tai'), kw('jiang-qin'), { revealed: false, hp: 0, cards: { 'seat-b:pile': pile } }), rules: { partnerReward: true } };
    const asked = removeFrom(h.run(start, [{ kind: 'RevealGeneralEffect', seatId: 'seat-b', slot: 'deputy' }]), 'main');
    expect(asked.pendingChoice!.reason).toEqual({ kind: 'partner-reward' });
    expect(ids(asked, 'seat-b:pile')).toEqual(['p1', 'p2', 'p3']);
    return asked;
  };

  it('does not ask for a rescue when the reveal healed a face-down Zhou Tai above 0 HP', () => {
    // Refusing Death may discard one of its cards as he recovers: not this time.
    const s = h.decline(h.choose(hiddenZhouTai(), 'recover'));
    expect(seatB(s).generals!.main.removed).toBe(kw('zhou-tai'));
    expect(hp(s, 'seat-b')).toBe(1);
    expect(ids(s, 'seat-b:pile')).toEqual([]);
    expect(ids(s, 'discardPile')).toEqual(['p1', 'p2', 'p3']);
    expect(s.pendingResponse).toBeNull();
    expect(s.log.some((e) => e.kind === 'SeatDyingEvent' || e.kind === 'SeatSavedEvent')).toBe(false);
  });

  it('asks for a rescue when the reveal of a face-down Zhou Tai gave no heal', () => {
    const s = h.choose(hiddenZhouTai(), 'draw');
    expect(ids(s, 'seat-b:pile')).toEqual([]);
    expect(s.pendingResponse).toMatchObject({ reason: { kind: 'dying', seatId: 'seat-b' } });
  });

  it('discards, then asks for the rescue, before anything queued behind the removal', () => {
    const start = make(kw('zhou-tai'), FILLER, { hp: 0, cards: { 'seat-b:pile': pile } });
    const s = h.run(start, [...removeGeneral(start, 'seat-b', 'main'), { kind: 'DrawCardsEffect', seatId: 'seat-a', count: 1 }]);
    expect(s.log.map((e) => e.kind)).toEqual(['GeneralRemovedEvent', 'CardMovedEvent', 'CardMovedEvent', 'CardMovedEvent', 'SeatDyingEvent']);
    expect(ids(h.pass(s), 'seat-a:hand')).toHaveLength(1);
  });

  it('only reveals and removes: the mode settles the rest as the General leaves', () => {
    const start = make(kw('zhou-tai'), FILLER, { revealed: false, hp: 0, cards: { 'seat-b:pile': pile } });
    expect(removeGeneral(start, 'seat-b', 'main').map((e) => e.kind)).toEqual(['RevealGeneralEffect', 'RemoveGeneralEffect']);
  });

  it('does not ask a waiting question of the removed General', () => {
    const start = table({ drawPile: deck }, { generals: { 'seat-b': ['t-sender', 't-waiter'], 'seat-c': [FILLER, 'filler-dong-zhuo', false] } });
    const asked = h.run(start, [{ kind: 'RevealGeneralEffect', seatId: 'seat-c', slot: 'main' }]);
    expect(asked.pendingChoice!.reason).toMatchObject({ abilityId: 't-sends' });
    // Kept, the Deputy asks next; removed, he does not.
    expect(h.decline(asked).pendingChoice?.reason).toMatchObject({ abilityId: 't-waits' });
    const s = h.use(asked);
    expect(seatB(s).generals!.deputy!.removed).toBe('t-waiter');
    expect(s.pendingChoice).toBeUndefined();
    expect(ids(s, 'seat-b:hand')).toEqual([]);
  });

  it('gives nothing for a Soldier, a Lord or a seat out of play', () => {
    const base = make(FILLER, kw('zhen-ji'));
    const withB = (change: object): GameState => ({ ...base, seats: base.seats.map((x) => (x.id === 'seat-b' ? { ...x, ...change } : x)) });
    const generals = seatB(base).generals!;
    expect(removeGeneral(base, 'seat-b', 'deputy')).not.toEqual([]);
    expect(removeGeneral(removeFrom(base), 'seat-b', 'deputy')).toEqual([]);
    expect(removeGeneral(withB({ generals: { ...generals, main: { ...generals.main, lord: true } } }), 'seat-b', 'main')).toEqual([]);
    expect(removeGeneral(withB({ eliminated: true }), 'seat-b', 'deputy')).toEqual([]);
    expect(removeGeneral(withB({ retreat: { turnsLeft: 1 } }), 'seat-b', 'deputy')).toEqual([]);
  });
});

describe('the rounding draw after a removal', () => {
  const show = (s: GameState, slot: Slot) => h.run(s, [{ kind: 'RevealGeneralEffect', seatId: 'seat-b', slot }]);
  const hide = (s: GameState, slot: Slot) => h.run(s, [{ kind: 'HideGeneralEffect', seatId: 'seat-b', slot }]);
  const drawn = (s: GameState) => ids(s, 'seat-b:hand').length;

  it('pays the rounding draw when the Main General is revealed after the Deputy was removed', () => {
    const removed = removeFrom(make(FILLER, 't-odd', { revealed: false }));
    expect(drawn(removed)).toBe(0);
    const shown = show(removed, 'main');
    expect(drawn(shown)).toBe(1);
    expect(drawn(show(hide(shown, 'main'), 'main'))).toBe(1);
  });

  it('pays nothing for an even pair whose Deputy was removed', () => {
    const shown = show(removeFrom(make(FILLER, 't-four', { revealed: false })), 'main');
    expect(seatB(shown).generals!.main.revealed).toBe(true);
    expect(drawn(shown)).toBe(0);
  });

  it('does the same with the slots swapped', () => {
    const removed = removeFrom(make('t-odd', FILLER, { revealed: false }), 'main');
    expect(drawn(removed)).toBe(0);
    expect(drawn(show(removed, 'deputy'))).toBe(1);
  });
});

describe('a removal that waits tells nobody who the face-down General is', () => {
  // A Wei woman, a Shu man, a Wu woman and a Qun man.
  const HIDDEN = ['zhen-ji', 'zhang-fei', 'da-qiao', 'yu-ji'].map(kw);
  const TELLS = /soldier|zhen-ji|zhang-fei|da-qiao|yu-ji|Wei|Shu|Wu|Qun|male/i;
  const seen = (s: GameState) => redactStateForSeat(s, 'seat-c');

  it('in the options of another seat’s choice', () => {
    const views = HIDDEN.map((id) => {
      const start = table({}, { generals: { 'seat-a': ['t-offerer', FILLER], 'seat-b': [FILLER, id, false], 'seat-d': [FILLER, 't-odd', false] } });
      const asked = h.useSkill(start, 'seat-a', 't-offer');
      expect(asked.pendingChoice!.options[0].effects).toHaveLength(2);
      return seen(asked);
    });
    for (const view of views) {
      expect(JSON.stringify(view.pendingChoice)).not.toMatch(TELLS);
      expect(view).toEqual(views[0]);
    }
  });

  it('in a queue with the removals of two seats, while the first reveal waits on a question', () => {
    const views = HIDDEN.map((id) => {
      const start = {
        ...table({ drawPile: deck }, { generals: { 'seat-b': [kw('liu-bei'), kw('zhang-fei'), false], 'seat-d': [FILLER, id, false] } }),
        rules: { partnerReward: true },
      };
      const shown = h.run(start, [{ kind: 'RevealGeneralEffect', seatId: 'seat-b', slot: 'main' }]);
      const asked = h.run(shown, [...removeGeneral(shown, 'seat-b', 'deputy'), ...removeGeneral(shown, 'seat-d', 'deputy')]);
      expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-b', reason: { kind: 'partner-reward' } });
      expect((asked.resolutionQueue as { kind: string; seatId: string }[]).map((e) => [e.kind, e.seatId])).toEqual([
        ['RemoveGeneralEffect', 'seat-b'], ['RevealGeneralEffect', 'seat-d'], ['RemoveGeneralEffect', 'seat-d'],
      ]);
      return seen(asked);
    });
    for (const view of views) {
      expect(JSON.stringify(view.resolutionQueue)).not.toMatch(TELLS);
      expect(view).toEqual(views[0]);
    }
  });
});
