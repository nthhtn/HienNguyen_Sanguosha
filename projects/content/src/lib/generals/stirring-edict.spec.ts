import { redactStateForSeat } from 'engine';
import type { CardInstance, Effect, GameState, QueueItem, Seat } from 'engine';
import { abilityHint } from '../display';
import { isStrengthened } from '../shared/strengthened';
import { cardStep } from '../shared/steps';
import { skillTraits } from '../skillTraits';
import { bestowedCommand, reignOfZhangwu, stirringEdict } from './kingdom-wars-shu';
import { abilityLog, askedAbout, card, handIds, harness, hp, ids, kwMode, registry, table, TableOptions } from './skills.testing';

// Stand-ins for the Lord, until his record exists: with all his skills, and with the Edict alone.
registry.generals.set('t-edict-lord', { id: 't-edict-lord', kingdom: 'Shu', maxHp: 4, skills: [reignOfZhangwu, stirringEdict, bestowedCommand] });
registry.generals.set('t-edict-only', { id: 't-edict-only', kingdom: 'Shu', maxHp: 4, skills: [stirringEdict] });

const h = harness(kwMode);
const { play, pass, respond, choose, use, decline, select, run, useSkill } = h;
const LORD = 'seat-a';
const EDICT = 'kingdomWars:stirring-edict';
const BENEVOLENCE = 'kingdomWars:benevolence';
const pile = Array.from({ length: 12 }, (_, i) => card(`d${i}`, 'steal', 'diamond', 9));
const x = card('x', 'steal', 'heart', 3);
const y = card('y', 'steal', 'diamond', 4);
type Cards = Record<string, CardInstance[]>;

// seat-a is the Lord at 1 HP, seat-c another Shu player; the turn is seat-b's unless told otherwise.
const at = (cards: Cards = {}, generals: TableOptions['generals'] = {}, o: TableOptions = {}) =>
  table({ drawPile: pile, ...cards }, {
    owner: 'seat-b', ...o,
    hp: { [LORD]: 1, ...o.hp },
    kingdoms: { [LORD]: 'Shu', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun', ...o.kingdoms },
    generals: { [LORD]: ['t-edict-lord', 'filler-meng-huo'], ...generals },
  });
const withSeat = (s: GameState, seatId: string, over: Partial<Seat>): GameState => ({ ...s, seats: s.seats.map((q) => (q.id === seatId ? { ...q, ...over } : q)) });
const blow = (amount = 1, source: string | null = 'seat-b', target = LORD): Effect => ({
  kind: 'DamageEffect',
  damage: { source: source ? { kind: 'seat', seatId: source } : null, target: { kind: 'seat', seatId: target }, amount, nature: 'normal' },
});
const loseHp = (amount = 1): Effect => ({ kind: 'LoseHpEffect', seatId: LORD, amount });
const lord = (s: GameState) => s.seats.find((q) => q.id === LORD)!;
const logged = (s: GameState, id: string) => abilityLog(s).filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === id);
const kinds = (s: GameState) => s.log.map((e) => e.kind);
const dyingAsk = (s: GameState) => (s.pendingResponse?.reason?.kind === 'dying' ? [s.pendingResponse.reason.seatId, s.pendingResponse.respondingSeatId] : null);

// It has been used, and the dying is over.
function expectRescued(s: GameState, to = 2): void {
  expect(hp(s, LORD)).toBe(to);
  expect(logged(s, EDICT)).toHaveLength(1);
  expect(s.pendingResponse).toBeNull();
  expect(kinds(s)).not.toContain('SeatDyingEvent');
  expect(lord(s).lostSkills).toEqual([{ slot: 'main', skillId: bestowedCommand.id }]);
  expect(lord(s).gainedSkills).toEqual([{ slot: 'main', skillId: BENEVOLENCE }]);
}

it('is a Limited skill he may use, not a compulsory one, with its approved question', () => {
  expect(stirringEdict).toMatchObject({ id: EDICT, limited: true });
  expect(stirringEdict).not.toHaveProperty('compulsory');
  expect(stirringEdict).not.toHaveProperty('lord');
  expect(skillTraits(stirringEdict)).toEqual(['limited']);
  expect(abilityHint(EDICT)).toBe('Refill your hand and recover to 2 HP?');
  expect(abilityHint(EDICT, 'vi')).toBe('Bổ sung bài trên tay và hồi đến 2 Sinh lực?');
});

describe('Stirring Edict: when', () => {
  it.each<[string, Effect]>([['damage', blow()], ['damage with no source', blow(1, null)], ['losing HP', loseHp()]])('asked as he enters dying by %s, before anyone is asked for a Peach', (_how, drop) => {
    const peaches = { 'seat-b:hand': [card('p1', 'peach', 'heart')], [`${LORD}:hand`]: [card('p2', 'peach', 'heart')] };
    const asked = run(at(peaches), [drop]);
    expect(asked.pendingChoice).toMatchObject({ seatId: LORD, verb: 'use', options: [{ id: 'use' }, { id: 'decline' }] });
    expect(askedAbout(asked)).toBe(EDICT);
    expect(kinds(asked)).not.toContain('SeatDyingEvent');
    expectRescued(use(asked));
  });

  it('in his own turn as in another’s', () => {
    const s = use(run(at({}, {}, { owner: LORD }), [loseHp()]));
    expectRescued(s);
    expect([s.turn.ownerSeatId, s.phase]).toEqual([LORD, 'Play']);
  });

  it('not while he stays above 0 HP, nor for another player who is dying', () => {
    expect(askedAbout(run(at({}, {}, { hp: { [LORD]: 2 } }), [blow()]))).toBeNull();
    const other = run(at({}, {}, { hp: { 'seat-c': 1 } }), [blow(1, 'seat-b', 'seat-c')]);
    expect(dyingAsk(other)).toEqual(['seat-c', 'seat-c']);
  });

  it('not when he is back above 0 HP before his dying step comes', () => {
    const s = run(at({}, {}, { hp: { [LORD]: 2 } }), [{ kind: 'DyingEffect', seatId: LORD, order: [LORD], rescueCardIds: { any: ['peach'], self: [] }, entering: true }]);
    expect(askedAbout(s)).toBeNull();
    expect(kinds(s)).toEqual(['SeatSavedEvent']);
  });

  it('declined: the Peach round goes on, he is not asked again in it, and nothing is lost', () => {
    const s = decline(run(at({ [`${LORD}:hand`]: [card('p', 'peach', 'heart')], 'seat-b:hand': [card('p2', 'peach', 'heart')] }), [blow(2)]));
    expect(dyingAsk(s)).toEqual([LORD, 'seat-b']);
    // -1 HP: one Peach is not enough, so the round is run again.
    const again = respond(s, 'p2');
    expect(dyingAsk(again)).toEqual([LORD, LORD]);
    const saved = respond(again, 'p');
    expect(hp(saved, LORD)).toBe(1);
    expect(kinds(saved)).toContain('SeatSavedEvent');
    expect(logged(saved, EDICT)).toEqual([]);
    expect([lord(saved).lostSkills, lord(saved).gainedSkills, lord(saved).marks]).toEqual([undefined, undefined, undefined]);
    // Declining did not use it up.
    const next = run(saved, [blow()]);
    expect(askedAbout(next)).toBe(EDICT);
    const used = use(next);
    expect([hp(used, LORD), logged(used, EDICT).length]).toEqual([2, 1]);
    expect(lord(used).gainedSkills).toEqual([{ slot: 'main', skillId: BENEVOLENCE }]);
  });

  it('once per game: after it he is asked for a Peach like anyone', () => {
    const s = run(use(run(at(), [blow()])), [blow(2)]);
    expect(askedAbout(s)).toBeNull();
    expect(dyingAsk(s)).toEqual([LORD, LORD]);
  });

  it.each<[string, Partial<Seat>]>([
    ['silenced', { silenced: true }],
    ['with the skills of that General lost', { silencedSlots: ['main'] }],
    ['without this skill', { lostSkills: [{ slot: 'main', skillId: EDICT }] }],
  ])('%s he is not asked', (_how, over) => {
    const s = run(withSeat(at(), LORD, over), [blow()]);
    expect(askedAbout(s)).toBeNull();
    expect(dyingAsk(s)).toEqual([LORD, LORD]);
  });

  it('silenced while he is asked, Use does nothing and the Peach round goes on', () => {
    const s = use(withSeat(run(at(), [blow()]), LORD, { silencedSlots: ['main'] }));
    expect(dyingAsk(s)).toEqual([LORD, LORD]);
    expect(handIds(s, LORD)).toEqual([]);
  });

  it('a game paused at the question survives a JSON round trip', () => {
    const asked = run(at(), [blow()]);
    expect(use(JSON.parse(JSON.stringify(asked)) as GameState)).toEqual(use(asked));
  });
});

describe('Stirring Edict: what', () => {
  it('draws to his max HP, recovers to 2, loses Bestowed Command, gains Benevolence, in that order', () => {
    const asked = run(at({ [`${LORD}:hand`]: [x] }), [blow()]);
    const s = use(asked);
    expectRescued(s);
    expect(handIds(s, LORD)).toEqual(['x', 'd0', 'd1', 'd2']);
    expect(s.log.slice(asked.log.length).filter((e) => e.kind !== 'ChoiceMadeEvent')).toEqual([
      expect.objectContaining({ kind: 'AbilityUsedEvent', abilityId: EDICT, outcome: 'used' }),
      { kind: 'CardsDrawnEvent', seatId: LORD, cardInstanceIds: ['d0', 'd1', 'd2'] },
      { kind: 'HealEvent', target: { kind: 'seat', seatId: LORD }, amount: 2 },
      { kind: 'SkillLostEvent', seatId: LORD, slot: 'main', skillId: bestowedCommand.id },
      { kind: 'SkillGainedEvent', seatId: LORD, slot: 'main', skillId: BENEVOLENCE },
      { kind: 'SeatSavedEvent', seatId: LORD },
    ]);
  });

  it.each([1, 3, 5])('from %s damage at 1 HP he still recovers to 2', (amount) => {
    expectRescued(use(run(at(), [blow(amount)])));
  });

  it.each([4, 5])('with %s cards in hand he draws none; worn cards do not count', (count) => {
    const hand = Array.from({ length: count }, (_, i) => card(`h${i}`, 'steal'));
    const s = use(run(at({ [`${LORD}:hand`]: hand }), [blow()]));
    expectRescued(s);
    expect(handIds(s, LORD)).toHaveLength(count);
    expect(kinds(s)).not.toContain('CardsDrawnEvent');
    expect(handIds(use(run(at({ [`${LORD}:equip`]: [card('m', 'red-hare', 'heart', 5)] }), [blow()])), LORD)).toHaveLength(4);
  });

  it('with a max HP of 1 he draws to 1 card and recovers to 1', () => {
    const s = use(run(at({}, {}, { maxHp: { [LORD]: 1 } }), [blow(2)]));
    expectRescued(s, 1);
    expect(handIds(s, LORD)).toEqual(['d0']);
  });

  it('counts his max HP as it is now', () => {
    expect(handIds(use(run(at({}, {}, { maxHp: { [LORD]: 5 } }), [blow()])), LORD)).toHaveLength(5);
  });

  it('with too few cards left he draws what there is', () => {
    const s = use(run(at({ drawPile: [x], discardPile: [y] }), [blow()]));
    expectRescued(s);
    // Both, the discarded one shuffled in under a new id.
    expect(handIds(s, LORD)).toHaveLength(2);
    expect([ids(s, 'drawPile'), ids(s, 'discardPile')]).toEqual([[], []]);
  });

  it('without Bestowed Command there is nothing to lose', () => {
    const s = use(run(at({}, { [LORD]: ['t-edict-only', 'filler-meng-huo'] }), [blow()]));
    expect(hp(s, LORD)).toBe(2);
    expect(kinds(s)).not.toContain('SkillLostEvent');
    expect(lord(s)).not.toHaveProperty('lostSkills');
    expect(lord(s).gainedSkills).toEqual([{ slot: 'main', skillId: BENEVOLENCE }]);
  });
});

describe('Stirring Edict: Benevolence', () => {
  it('works in his Play Phase: he gives hand cards and recovers 1 HP at the third', () => {
    const start = use(run(at({}, {}, { owner: LORD }), [loseHp()]));
    const two = choose(select(useSkill(start, LORD, BENEVOLENCE), 'd0', 'd1'), 'seat-c');
    expect([handIds(two, 'seat-c'), hp(two, LORD)]).toEqual([['d0', 'd1'], 2]);
    const three = choose(select(useSkill(two, LORD, BENEVOLENCE), 'd2'), 'seat-b');
    expect([handIds(three, 'seat-b'), hp(three, LORD)]).toEqual([['d2'], 3]);
    const four = choose(select(useSkill(three, LORD, BENEVOLENCE), 'd3'), 'seat-b');
    expect(hp(four, LORD)).toBe(3);
  });

  it('beside a Deputy General who has it and has given 2 cards, the count goes on: one more recovers 1 HP', () => {
    const start = at({ [`${LORD}:hand`]: [x, y, card('z', 'steal', 'club', 2)] }, { [LORD]: ['t-edict-lord', 'kingdomWars:liu-bei'] }, { owner: LORD });
    const given = choose(select(useSkill(start, LORD, BENEVOLENCE), 'x', 'y'), 'seat-c');
    const rescued = use(run(given, [loseHp()]));
    expectRescued(rescued);
    // Offered once, not once per copy.
    expect(h.legal(rescued, LORD).filter((a) => a.kind === 'UseSkillAction')).toHaveLength(1);
    expect(hp(choose(select(useSkill(rescued, LORD, BENEVOLENCE), 'z'), 'seat-c'), LORD)).toBe(3);
  });

  it('is not his before', () => {
    expect(h.legal(at({ [`${LORD}:hand`]: [x] }, {}, { owner: LORD }), LORD).some((a) => a.kind === 'UseSkillAction')).toBe(false);
  });
});

describe('Stirring Edict: the Banner', () => {
  it('stays while he is asked and if he declines, and ends when he uses it', () => {
    const asked = run(at(), [blow()]);
    const strong = (s: GameState) => [LORD, 'seat-c'].map((id) => isStrengthened(s, id, registry));
    expect([strong(asked), strong(decline(asked)), strong(use(asked))]).toEqual([[true, true], [true, true], [false, false]]);
  });

  it('ends in the middle of an ally’s Sha: the next target has its armor again', () => {
    // Zhang Fei's Sha at the Lord, then at seat-b, who wears a Black Shield.
    const sha: QueueItem = cardStep('sha-use', { as: 'sha', colour: 'black', physical: [] }, 'seat-c', { kind: 'seat', seatId: LORD }, { picked: ['seat-b'] });
    const start = at({ 'seat-b:equip': [card('bs', 'black-shield')], [`${LORD}:hand`]: [card('p', 'peach', 'heart')] }, { 'seat-c': ['kingdomWars:zhang-fei', 'filler-meng-huo'] }, { owner: 'seat-c' });
    const asked = pass(run(start, [sha]));
    expect(askedAbout(asked)).toBe(EDICT);
    const used = use(asked);
    expect(used.pendingResponse).toBeNull();
    expect(hp(used, 'seat-b')).toBe(4);
    const kept = respond(decline(asked), 'p');
    expect(kept.pendingResponse?.respondingSeatId).toBe('seat-b');
    expect(hp(pass(kept), 'seat-b')).toBe(3);
  });
});

describe('Stirring Edict: in the middle of something bigger', () => {
  it('a Tool with several targets goes on to the others after the rescue', () => {
    const start = at({ 'seat-d:hand': [card('bar', 'barbarians', 'spade', 13)] }, {}, { owner: 'seat-d' });
    const asked = pass(play(start, 'bar'));
    expect(askedAbout(asked)).toBe(EDICT);
    const next = use(asked);
    expect([hp(next, LORD), next.pendingResponse?.respondingSeatId]).toEqual([2, 'seat-b']);
    const s = pass(pass(next));
    expectRescued(s);
    expect(['seat-b', 'seat-c', 'seat-d'].map((id) => hp(s, id))).toEqual([3, 3, 4]);
    expect(ids(s, 'discardPile')).toEqual(['bar']);
  });

  it('a hit passed along a chain goes on past him', () => {
    const chained = ['seat-c', LORD, 'seat-d'].reduce((s, id) => withSeat(s, id, { chained: true }), at());
    const fire: Effect = { kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-c' }, amount: 1, nature: 'fire' } };
    const asked = run(chained, [fire]);
    expect(askedAbout(asked)).toBe(EDICT);
    const s = use(asked);
    expectRescued(s);
    expect(['seat-b', 'seat-c', 'seat-d'].map((id) => hp(s, id))).toEqual([4, 3, 3]);
  });

  it('two drops in one resolution: used at the first, he takes the second from 2 HP', () => {
    const asked = run(at(), [blow(), blow()]);
    expect(askedAbout(asked)).toBe(EDICT);
    expectRescued(use(asked), 1);
    const deep = use(run(at(), [blow(), blow(2)]));
    expect([askedAbout(deep), dyingAsk(deep), logged(deep, EDICT).length]).toEqual([null, [LORD, LORD], 1]);
  });

  it('two drops in one resolution: declined and saved at the first, he is asked again at the second', () => {
    const asked = run(at({ [`${LORD}:hand`]: [card('p', 'peach', 'heart')] }), [blow(), blow()]);
    const second = respond(decline(asked), 'p');
    expect(askedAbout(second)).toBe(EDICT);
    const s = use(second);
    expect([hp(s, LORD), logged(s, EDICT).length, s.pendingResponse]).toEqual([2, 1, null]);
  });
});

describe('Stirring Edict: beside other skills of the same dying', () => {
  const RESURRECTION = 'kingdomWars:resurrection';
  const pangTong: TableOptions['generals'] = { [LORD]: ['t-edict-lord', 'kingdomWars:pang-tong'] };

  it.each([true, false])('Resurrection of his Deputy (shown: %s) is asked first; used, the Edict is kept', (shown) => {
    let s = run(at({ [`${LORD}:hand`]: [x] }, pangTong), [blow()]);
    if (!shown) {
      const hidden = withSeat(at({ [`${LORD}:hand`]: [x] }, pangTong), LORD, { generals: { main: { generalDefinitionId: 't-edict-lord', revealed: true }, deputy: { generalDefinitionId: 'kingdomWars:pang-tong', revealed: false } } });
      s = run(hidden, [blow()]);
    }
    expect(askedAbout(s)).toBe(RESURRECTION);
    s = use(s);
    expect([askedAbout(s), hp(s, LORD), handIds(s, LORD).length]).toEqual([null, 3, 3]);
    expect(askedAbout(run(s, [blow(3)]))).toBe(EDICT);
  });

  it('Resurrection declined, he is asked for the Edict; used, Resurrection is kept', () => {
    const asked = decline(run(at({}, pangTong), [blow()]));
    expect(askedAbout(asked)).toBe(EDICT);
    const s = use(asked);
    expectRescued(s);
    expect(s.pendingChoice).toBeUndefined();
    expect(askedAbout(run(s, [blow(2)]))).toBe(RESURRECTION);
    // Both declined: the Peach round.
    expect(dyingAsk(decline(asked))).toEqual([LORD, LORD]);
  });

  it.each([true, false])('With the Tide draws for the attacker’s Kingdom before he is asked (shown: %s)', (shown) => {
    const tide: TableOptions['generals'] = { 'seat-d': ['kingdomWars:tian-feng', 'filler-jia-xu', shown] };
    let s = run(at({}, tide, { kingdoms: { 'seat-b': 'Qun' } }), [blow()]);
    if (!shown) s = use(s);
    expect(handIds(s, 'seat-d')).toEqual(['d0']);
    expect(askedAbout(s)).toBe(EDICT);
    s = use(s);
    expectRescued(s);
    expect(handIds(s, 'seat-d')).toEqual(['d0']);
  });

  it('a skill for a player who survived damage has its say after it (Grain Supply)', () => {
    const farm = card('f', 'steal', 'club', 2);
    const s = use(run(at({ 'seat-c:stash': [farm] }, { 'seat-c': ['filler-xu-huang', 'kingdomWars:deng-ai'] }), [blow()]));
    expect(hp(s, LORD)).toBe(2);
    expect(askedAbout(s)).toBe('kingdomWars:grain-supply');
  });

  it('Complete Kill in play changes nothing', () => {
    const asked = run(at({ 'seat-c:hand': [card('p', 'peach', 'heart')] }, { 'seat-b': ['kingdomWars:jia-xu', 'filler-dong-zhuo'] }), [blow()]);
    expect(askedAbout(asked)).toBe(EDICT);
    expectRescued(use(asked));
    expect(dyingAsk(decline(asked))).toEqual([LORD, LORD]);
  });

  it('Heartbroken: nobody died, so it does nothing; having killed her, he has no Edict left on that General', () => {
    const cai: TableOptions['generals'] = { [LORD]: ['t-edict-lord', 'filler-meng-huo'], 'seat-b': ['kingdomWars:cai-wenji', 'filler-dong-zhuo'] };
    const saved = use(run(at({}, cai), [blow()]));
    expectRescued(saved);
    expect(saved.pendingChoice).toBeUndefined();
    let s = run(at({}, cai, { hp: { 'seat-b': 1 } }), [blow(1, LORD, 'seat-b')]);
    while (s.pendingResponse) s = pass(s);
    if (s.pendingChoice) s = choose(s, s.pendingChoice.options[0].id);
    expect(lord(s).silencedSlots).toEqual(['main']);
    s = run(s, [blow()]);
    expect(askedAbout(s)).toBeNull();
    expect(dyingAsk(s)).toEqual([LORD, LORD]);
  });
});

describe('Stirring Edict: against Dragon Phoenix', () => {
  // seat-b's Sha brings him to dying; `worn` is the weapon seat-b wears.
  const worn = card('worn', 'dragon-phoenix', 'spade', 2);
  const struck = (hand: CardInstance[], drawPile = pile) => pass(decline(play(at({ 'seat-b:hand': [card('s', 'sha')], 'seat-b:equip': [worn], [`${LORD}:hand`]: hand, drawPile }), 's', LORD)));

  it('the weapon takes its hand card first, and the refill makes up for it', () => {
    const asked = struck([x]);
    expect(askedAbout(asked)).toBe(EDICT);
    expect([handIds(asked, 'seat-b'), handIds(asked, LORD)]).toEqual([['x'], []]);
    const s = use(asked);
    expectRescued(s);
    expect(handIds(s, LORD)).toHaveLength(4);
    expect(logged(s, 'dragon-phoenix')).toHaveLength(1);
  });

  it('it takes one card only, also when he declines', () => {
    const s = decline(struck([x, y]));
    expect(handIds(s, LORD)).toHaveLength(1);
    expect(logged(s, 'dragon-phoenix')).toHaveLength(1);
    expect(dyingAsk(s)?.[0]).toBe(LORD);
  });

  it('the card taken being his own Dragon Phoenix: it goes to the bottom, he draws 2, then he is asked', () => {
    const asked = struck([card('dp', 'dragon-phoenix', 'spade', 2)]);
    expect(askedAbout(asked)).toBe(EDICT);
    expect(handIds(asked, 'seat-b')).toEqual([]);
    expect(ids(asked, 'drawPile').at(-1)).toBe('dp');
    expect(handIds(asked, LORD)).toEqual(['d0', 'd1']);
    const s = use(asked);
    expectRescued(s);
    expect(handIds(s, LORD)).toEqual(['d0', 'd1', 'd2', 'd3']);
  });

  it('with that weapon the last card of the pile, the refill may draw it back', () => {
    const s = use(struck([card('dp', 'dragon-phoenix', 'spade', 2)], pile.slice(0, 3)));
    expectRescued(s);
    expect(handIds(s, LORD)).toEqual(['d0', 'd1', 'd2', 'dp']);
  });
});

describe('Stirring Edict: what others see', () => {
  it('nothing of his hand or his draws, whatever he answers: only that he was asked, as for any face-up General', () => {
    const face = (id: string, other: boolean) => (other ? card(id, 'duel', 'spade', 1) : card(id, 'steal', 'heart', 3));
    const game = (other: boolean) => run(at({ [`${LORD}:hand`]: [face('x', other)], drawPile: pile.map((c) => face(c.instanceId, other)) }), [blow()]);
    const sent = (s: GameState) => JSON.parse(JSON.stringify(redactStateForSeat(s, 'seat-b')));
    for (const answer of [(s: GameState) => s, use, decline]) expect(sent(answer(game(true)))).toEqual(sent(answer(game(false))));
    const view = redactStateForSeat(use(game(false)), 'seat-b');
    expect(view.zones.find((z) => z.id === `${LORD}:hand`)!.cards.map((c) => c.definitionId)).toEqual(['hidden', 'hidden', 'hidden', 'hidden']);
    expect(logged(decline(game(false)), EDICT)).toEqual([]);
  });
});
