import type { GameState } from 'engine';
import { conversionsOf, fitsPick, revealBlockedFor, skillsInPlay } from 'engine';
import { SHA_FLAGS } from '../../shared/queries';
import { card, harness, kwMode, registry, seat, table, TableOptions } from '../../generals/skills.testing';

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

// Sky Scorcher of the pack (spec "Sky Scorcher"): a Sha at any number of players of different Kingdoms; a dodge ends it.
describe('Sky Scorcher (Strategic Advantage)', () => {
  const scorcher = card('ss', 'strategic-sky-scorcher', 'diamond', 12);
  const hidden: [string, string, boolean] = ['filler-xu-huang', 'filler-dong-zhuo', false];
  // Round the table from seat-a (Wu): b and c Wei, d Shu, e with none shown, f with none shown.
  const field = (cards: Cards = {}, o: TableOptions = {}) =>
    table({ 'seat-a:hand': [card('s1', 'sha'), card('k', 'peach')], 'seat-a:equip': [scorcher], ...cards }, {
      seats: 6, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Shu', 'seat-e': 'Wei', 'seat-f': 'Wei' },
      ...o, generals: { 'seat-e': hidden, 'seat-f': hidden, ...o.generals },
    });
  const pickOf = (s: GameState) => {
    const offer = legal(s, 'seat-a').find((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's1');
    return offer?.kind === 'PlayCardAction' ? offer.pickTargets : undefined;
  };
  const may = (s: GameState, ...ids: string[]) => fitsPick(pickOf(s)!, ids.map(seat));

  it('is a weapon of range 4 under the name players know', () => {
    expect(registry.cards.get('strategic-sky-scorcher')).toMatchObject({ name: 'Sky Scorcher', equipSlot: 'weapon', weaponRange: 4 });
  });

  it('takes one player of each Kingdom and any with none shown, whatever else is in hand', () => {
    const s = field();
    expect(pickOf(s)).toMatchObject({ eligibleIds: ['seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f'], min: 1, max: 4 });
    expect(may(s, 'seat-b')).toBe(true);
    expect(may(s, 'seat-b', 'seat-d', 'seat-e', 'seat-f')).toBe(true);
    expect(may(s, 'seat-b', 'seat-c')).toBe(false);
  });

  it('an Ambitionist differs from everyone', () => {
    const s = field();
    const rebel = { ...s, seats: s.seats.map((x) => (x.id === 'seat-c' ? { ...x, allegiance: 'ambitionist' as const } : x)) };
    expect(may(rebel, 'seat-b', 'seat-c', 'seat-d')).toBe(true);
  });

  it('leaves out a player it cannot target, and offers no pick for one alone', () => {
    // Seat d behind an extra horse is still in range 4; one away from the table is not a target.
    const s = field();
    expect(pickOf({ ...s, turn: { ...s.turn, away: ['seat-b'] } })!.eligibleIds).not.toContain('seat-b');
    expect(pickOf({ ...s, turn: { ...s.turn, away: ['seat-b', 'seat-c', 'seat-d', 'seat-e'] } })).toBeUndefined();
  });

  it('an extra target of another rule may repeat a Kingdom', () => {
    const s = field({}, { flags: { [SHA_FLAGS.extraTarget]: true } });
    expect(pickOf(s)!.max).toBe(5);
    expect(may(s, 'seat-b', 'seat-c', 'seat-d', 'seat-e')).toBe(true);
  });

  it('Close Combat lets only a near player repeat a Kingdom', () => {
    const ding = { generals: { 'seat-a': ['kingdomWars:ding-feng', 'filler-dong-zhuo', true] as [string, string, boolean] } };
    // Seat b (near) repeats seat c's Kingdom.
    expect(may(field({}, ding), 'seat-b', 'seat-c', 'seat-d')).toBe(true);
    // Seats c and d are both far.
    const far = field({}, { ...ding, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Qun', 'seat-c': 'Wei', 'seat-d': 'Wei', 'seat-e': 'Wei', 'seat-f': 'Wei' } });
    expect(may(far, 'seat-c', 'seat-d')).toBe(false);
    expect(may(far, 'seat-b', 'seat-c')).toBe(true);
  });

  it('a dodge ends the Sha for those it has not reached; damage dealt stays', () => {
    let s = pass(play(field({ 'seat-d:hand': [card('d1', 'shan')] }), 's1', 'seat-b', 'seat-d', 'seat-e'));
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
    s = respond(s, 'd1');
    expect(s.pendingResponse).toBeNull();
    expect(hp(s)).toEqual([4, 3, 4, 4, 4, 4]);
    expect(s.log).toContainEqual(expect.objectContaining({ kind: 'AbilityUsedEvent', abilityId: 'strategic-sky-scorcher', outcome: 'sha-stopped' }));
    expect(Object.keys(s.turn.flags ?? {})).toEqual([]);
  });

  it('a dodge by the last target stops nothing', () => {
    const s = respond(pass(play(field({ 'seat-d:hand': [card('d1', 'shan')] }), 's1', 'seat-b', 'seat-d')), 'd1');
    expect(hp(s)).toEqual([4, 3, 4, 4, 4, 4]);
    expect(s.log.some((e) => e.kind === 'AbilityUsedEvent' && e.outcome === 'sha-stopped')).toBe(false);
    expect(Object.keys(s.turn.flags ?? {})).toEqual([]);
  });

  it('armor that stops the Sha is no dodge', () => {
    // A black Sha has no effect on Black Shield's wearer.
    const s = pass(play(field({ 'seat-b:equip': [card('bs', 'black-shield')] }), 's1', 'seat-b', 'seat-d'));
    expect(hp(s)).toEqual([4, 4, 4, 3, 4, 4]);
  });

  it('a target who dies does not stop the rest', () => {
    let s = play(field({ 'seat-a:hand': [card('s1', 'sha')] }, { hp: { 'seat-b': 1 } }), 's1', 'seat-b', 'seat-d');
    s = pass(s);
    while (s.pendingResponse && s.pendingResponse.allowedCardIds?.[0] !== 'shan') s = pass(s);
    expect(s.seats[1].eliminated).toBe(true);
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
  });

  it('a Sha at one target works as usual', () => {
    const s = respond(play(field({ 'seat-b:hand': [card('d1', 'shan')] }), 's1', 'seat-b'), 'd1');
    expect(s.turn.flags).toBeUndefined();
    expect(s.log.some((e) => e.kind === 'AbilityUsedEvent')).toBe(false);
  });
});
