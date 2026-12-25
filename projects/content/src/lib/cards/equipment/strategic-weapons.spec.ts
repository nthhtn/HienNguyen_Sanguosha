import type { GameState } from 'engine';
import { conversionsOf, revealBlockedFor, skillsInPlay } from 'engine';
import { SHA_FLAGS } from '../../shared/queries';
import { card, harness, kwMode, registry, table, TableOptions } from '../../generals/skills.testing';

const { legal, play, pass, respond, choose, select, use } = harness(kwMode);

type Cards = Record<string, ReturnType<typeof card>[]>;
const hp = (s: GameState) => s.seats.map((x) => x.combinedHp);

// Green Dragon Blade of the pack (spec "Green Dragon Blade"): a Sha's targets cannot reveal Generals until it has resolved.
describe('Green Dragon Blade (Strategic Advantage)', () => {
  const blade = card('gdb', 'strategic-green-dragon-blade', 'spade', 5);
  const hiddenAs = (id: string): [string, string, boolean] => [id, 'filler-dong-zhuo', false];
  const armed = (cards: Cards = {}, o: TableOptions = {}) => table({ 'seat-a:hand': [card('s1', 'sha')], 'seat-a:equip': [blade], ...cards }, o);
  const blocked = (s: GameState) => s.seats.filter((x) => revealBlockedFor(s, x.id, registry)).map((x) => x.id);

  it('is a weapon of range 3 under the name players know', () => {
    expect(registry.cards.get('strategic-green-dragon-blade')).toMatchObject({ name: 'Green Dragon Blade', equipSlot: 'weapon', weaponRange: 3 });
  });

  it('keeps a hidden target from answering with a skill, and logs its use', () => {
    // Zhao Yun could use his Sha as a Shan.
    const cards = { 'seat-b:hand': [card('x', 'sha')] };
    const o = { generals: { 'seat-b': hiddenAs('zhao-yun') } };
    const without = play(table({ 'seat-a:hand': [card('s1', 'sha')], ...cards }, o), 's1', 'seat-b');
    expect(legal(without, 'seat-b').some((a) => a.kind === 'UseConversionAction')).toBe(true);
    const s = play(armed(cards, o), 's1', 'seat-b');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    expect(blocked(s)).toEqual(['seat-b']);
    expect(legal(s, 'seat-b').some((a) => a.kind === 'UseConversionAction')).toBe(false);
    expect(s.log).toContainEqual(expect.objectContaining({ kind: 'AbilityUsedEvent', abilityId: 'strategic-green-dragon-blade', outcome: 'used' }));
  });

  it('asks no hidden General when it is targeted or hurt, and lets go when the Sha is over', () => {
    // Sima Yi would be asked for Feedback after the damage.
    const cards = { 'seat-a:hand': [card('s1', 'sha'), card('k', 'peach')] };
    const o = { generals: { 'seat-b': hiddenAs('sima-yi') } };
    expect(pass(play(table(cards, o), 's1', 'seat-b')).pendingChoice).toMatchObject({ seatId: 'seat-b' });
    const s = pass(play(armed(cards, o), 's1', 'seat-b'));
    expect(hp(s)).toEqual([4, 3, 4, 4]);
    expect(s.pendingChoice ?? null).toBeNull();
    expect(blocked(s)).toEqual([]);
    expect('revealBlocks' in s.turn).toBe(false);
    expect(skillsInPlay(s, 'seat-b', registry).length).toBeGreaterThan(0);
  });

  it('leaves a face-up General’s skills alone', () => {
    const s = play(armed({ 'seat-b:hand': [card('x', 'sha')] }, { generals: { 'seat-b': ['zhao-yun', 'filler-dong-zhuo', true] } }), 's1', 'seat-b');
    expect(conversionsOf(s, 'seat-b', registry).length).toBeGreaterThan(0);
  });

  it('holds every target until the last one’s steps are done', () => {
    // Two targets by Heaven's Justice's extra one.
    const s = armed();
    let t = play({ ...s, turn: { ...s.turn, flags: { [SHA_FLAGS.extraTarget]: true } } }, 's1', 'seat-b', 'seat-c');
    expect(blocked(t)).toEqual(['seat-b', 'seat-c']);
    t = pass(t);
    expect(t.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
    expect(blocked(t)).toEqual(['seat-b', 'seat-c']);
    expect(blocked(pass(t))).toEqual([]);
  });

  it('a target it kills still has its Generals revealed', () => {
    let s = play(armed({}, { hp: { 'seat-b': 1 }, generals: { 'seat-b': hiddenAs('filler-xu-huang') } }), 's1', 'seat-b');
    while (s.pendingResponse) s = pass(s);
    expect(s.seats[1]).toMatchObject({ eliminated: true, generals: { main: { revealed: true }, deputy: { revealed: true } } });
    expect('revealBlocks' in s.turn).toBe(false);
  });

  it('blocks the new target of a Sha that Displace moves', () => {
    let s = armed({ 'seat-b:hand': [card('x', 'peach')], 'seat-c:hand': [card('y', 'sha')] }, { generals: { 'seat-b': ['da-qiao', 'filler-dong-zhuo', true], 'seat-c': hiddenAs('zhao-yun') } });
    s = select(use(play(s, 's1', 'seat-b')), 'x');
    if (s.pendingChoice) s = choose(s, 'seat-c');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
    expect(blocked(s)).toEqual(['seat-b', 'seat-c']);
    expect(legal(s, 'seat-c').some((a) => a.kind === 'UseConversionAction')).toBe(false);
    expect(blocked(pass(s))).toEqual([]);
  });

  it('works when Coerce makes its wearer use the Sha, against the turn owner too', () => {
    const o = { generals: { 'seat-a': hiddenAs('zhao-yun'), 'seat-c': ['filler-xu-huang', 'filler-dong-zhuo', true] as [string, string, boolean] } };
    let s = table({ 'seat-a:hand': [card('co', 'coerce'), card('x', 'sha')], 'seat-b:equip': [blade], 'seat-b:hand': [card('s1', 'sha')] }, o);
    s = play(s, 'co', 'seat-b', 'seat-a');
    s = respond(s, 's1');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-a', allowedCardIds: ['shan'] });
    expect(blocked(s)).toEqual(['seat-a']);
    s = pass(s);
    expect(blocked(s)).toEqual([]);
    expect(hp(s)).toEqual([3, 4, 4, 4]);
  });

  it('leaves a Sha by anyone else alone', () => {
    const s = play(table({ 'seat-a:hand': [card('s1', 'sha')], 'seat-b:equip': [blade] }), 's1', 'seat-b');
    expect(blocked(s)).toEqual([]);
    expect(s.log.some((e) => e.kind === 'AbilityUsedEvent')).toBe(false);
  });
});
