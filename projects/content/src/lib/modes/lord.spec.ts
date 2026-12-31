import { redactEventsForSeat, redactStateForSeat, resolve } from 'engine';
import type { Action, EngineEvent, GameState, Kingdom, Player, Seat } from 'engine';
import { card, handIds, harness, hp, kwMode, registry, table } from '../generals/skills.testing';
import { withFormationCall } from '../shared/formation';
import { exposedKingdom, isAmbitionist, kingdomHasRoom, livingLordOf, lordFallen } from '../shared/kingdom';
import { generalPool, guozhanMaxSeats, guozhanMode } from './guozhan';

// 't-liege' (Shu) has a Lord version in the Formation pack, 't-lord'. 't-mate' makes an odd pair with either.
beforeAll(() => {
  registry.generals.set('t-liege', { id: 't-liege', kingdom: 'Shu', maxHp: 4, skills: [] });
  registry.generals.set('t-lord', { id: 't-lord', kingdom: 'Shu', maxHp: 4, skills: [], lordOf: 't-liege', pack: 'formation' });
  registry.generals.set('t-mate', { id: 't-mate', kingdom: 'Shu', maxHp: 3, skills: [] });
  registry.generals.set('t-even', { id: 't-even', kingdom: 'Shu', maxHp: 4, skills: [] });
});

const h = harness(kwMode);
const real = harness(guozhanMode);
const PACK = { addOnPackIds: ['formation'] };
const IDS = ['seat-a', 'seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f'];
const seatOf = (s: GameState, id: string) => s.seats.find((x) => x.id === id)!;
const patch = (s: GameState, id: string, change: Partial<Seat>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === id ? { ...x, ...change } : x)) });
const allegiances = (s: GameState) => s.seats.map((x) => x.allegiance ?? null);
const changes = (s: GameState) => s.log.flatMap((e) => (e.kind === 'AllegianceChangedEvent' ? [[e.seatId, e.allegiance]] : []));
const AS_LORD: Action = { kind: 'ConfirmRevealsAction', seatId: 'seat-b', slots: ['main'], asLord: true };
const DECK = Array.from({ length: 20 }, (_, i) => card(`d${i}`, 'shan'));

// How a seat sits: its Kingdom, and shown for it ('k'), shown as an Ambitionist ('a') or hidden ('h').
type Sits = [Kingdom, 'k' | 'a' | 'h'];
function seated(sits: Sits[], cards: Record<string, ReturnType<typeof card>[]> = {}, rules: GameState['rules'] = PACK): GameState {
  const s = table({ drawPile: DECK, ...cards }, {
    seats: sits.length,
    kingdoms: Object.fromEntries(sits.map(([k], i) => [IDS[i], k])),
    generals: Object.fromEntries(sits.map(([, how], i) => [IDS[i], ['filler-xu-huang', 'filler-dong-zhuo', how !== 'h'] as [string, string, boolean]])),
  });
  return { ...s, rules, seats: s.seats.map((x, i) => (sits[i][1] === 'h' ? x : { ...x, allegiance: sits[i][1] === 'k' ? 'kingdom' as const : 'ambitionist' as const })) };
}
const LIEGE = (deputy = 't-mate'): Partial<Seat> => ({ generals: { main: { generalDefinitionId: 't-liege', revealed: false }, deputy: { generalDefinitionId: deputy, revealed: false } } });
// seat-b (Shu) holds the General with a Lord version, face down, and its first turn has just begun.
const window = (others: Sits[], o: { deputy?: string; cards?: Record<string, ReturnType<typeof card>[]>; rules?: GameState['rules']; via?: typeof h; hp?: number } = {}) => {
  const sits: Sits[] = [others[0], ['Shu', 'h'], ...others.slice(1)];
  const s = patch(seated(sits, o.cards, o.rules), 'seat-b', { ...LIEGE(o.deputy), ...(o.hp ? { combinedHp: o.hp } : {}) });
  return (o.via ?? h).act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
};
// A table where seat-b is the Lord of Shu already.
const lordly = (others: Sits[], cards: Record<string, ReturnType<typeof card>[]> = {}) =>
  patch(seated([others[0], ['Shu', 'k'], ...others.slice(1)], cards), 'seat-b', {
    generals: { main: { generalDefinitionId: 't-lord', revealed: true, lord: true }, deputy: { generalDefinitionId: 't-mate', revealed: true } },
  });
const die = (s: GameState, seatId: string, killer?: string, via = h) =>
  via.run(patch(s, seatId, { combinedHp: 0 }), [{ kind: 'DyingEffect', seatId, order: [], rescueCardIds: { any: ['peach'], self: ['wine'] }, ...(killer ? { killerSeatId: killer } : {}) }]);
const reveal = (s: GameState, seatId: string, slot: 'main' | 'deputy' = 'main') => h.run(s, [{ kind: 'RevealGeneralEffect', seatId, slot }]);

describe('the pool', () => {
  it('never holds a Lord General, so he is not counted for the seat limit either', () => {
    const small = { cards: registry.cards, generals: new Map([...registry.generals].filter(([id]) => id.startsWith('kingdomWars:'))) };
    const before = { pool: generalPool(small, 'kingdomWars', ['formation']), seats: guozhanMaxSeats(small, 'kingdomWars', ['formation']) };
    small.generals.set('kingdomWars:t-lord', { id: 'kingdomWars:t-lord', kingdom: 'Shu', maxHp: 4, skills: [], lordOf: 'kingdomWars:liu-bei', pack: 'formation' });
    expect(generalPool(small, 'kingdomWars', ['formation'])).toEqual(before.pool);
    expect(guozhanMaxSeats(small, 'kingdomWars', ['formation'])).toBe(before.seats);
  });
});

describe('becoming the Lord', () => {
  const OTHERS: Sits[] = [['Wei', 'k'], ['Wu', 'k'], ['Qun', 'k']];

  it('replaces the Main General and decides for the Kingdom', () => {
    const s = h.act(window(OTHERS), AS_LORD);
    expect(seatOf(s, 'seat-b')).toMatchObject({ allegiance: 'kingdom', generals: { main: { generalDefinitionId: 't-lord', revealed: true, lord: true } } });
    expect(livingLordOf(s, 'Shu')?.id).toBe('seat-b');
    expect(livingLordOf(s, 'Wei')).toBeNull();
    expect(changes(s)).toEqual([]);
  });

  it('keeps the damage taken', () => {
    expect(hp(h.act(window(OTHERS, { hp: 1 }), AS_LORD), 'seat-b')).toBe(1);
  });

  it('is not offered in a stored game without the pack, and a bot gets no window there', () => {
    for (const rules of [{}, { addOnPackIds: ['strategicAdvantage'] }]) {
      const s = window(OTHERS, { rules });
      expect(s.turn.startWindow).toBeUndefined();
      expect(s.phase).toBe('Play');
    }
  });

  it('gives the first-reveal and rounding draws of one ordinary reveal', () => {
    const others: Sits[] = [['Wei', 'h'], ['Wu', 'h'], ['Qun', 'h'], ['Wei', 'h']];
    const drawnBy = (action: Action) => {
      const s = h.act(window(others, { rules: { ...PACK, firstRevealDraw: true } }), action);
      expect(s.log.filter((e) => e.kind === 'GeneralRevealedEvent')).toHaveLength(2);
      return handIds(s, 'seat-b');
    };
    const both = { ...AS_LORD, slots: ['main', 'deputy'] } as Action;
    // 2 for the first reveal, 1 for the odd pair, 2 in the Draw Phase.
    expect(drawnBy(both)).toHaveLength(5);
    expect(drawnBy({ kind: 'ConfirmRevealsAction', seatId: 'seat-b', slots: ['main', 'deputy'] })).toEqual(drawnBy(both));
  });
});

describe('what other seats see of the window', () => {
  // Empress He (seat-a) killed in her turn, which has just ended: Palace Revolt asks her once seat-b's turn has begun, before
  // seat-b acts. seat-b's Main General has a Lord version ('t-liege') or none ('t-even').
  const asked = (main: string, kind: Player['kind']) => {
    const base = seated([['Qun', 'k'], ['Shu', 'h'], ['Wei', 'k'], ['Wu', 'k'], ['Wei', 'k']]);
    const he = patch(base, 'seat-a', { generals: { main: { generalDefinitionId: 'kingdomWars:empress-he', revealed: true }, deputy: { generalDefinitionId: 'filler-dong-zhuo', revealed: true } } });
    const s = patch(he, 'seat-b', { generals: { ...LIEGE().generals!, main: { generalDefinitionId: main, revealed: false } } });
    const killed = die({ ...s, players: IDS.slice(0, 5).map((seatId): Player => ({ id: seatId, seatId, kind, name: seatId })) }, 'seat-e', 'seat-a');
    return h.act(killed, { kind: 'EndPhaseAction', seatId: 'seat-a' });
  };
  const seen = (s: GameState, id: string) => ({ state: redactStateForSeat(s, id), events: redactEventsForSeat(s, s.log as EngineEvent[], id), legal: h.legal(s, id) });

  it.each<Player['kind']>(['human', 'bot'])('is the same whether or not a %s has a Lord version', (kind) => {
    const [withLord, without] = [asked('t-liege', kind), asked('t-even', kind)];
    for (const s of [withLord, without]) expect(s).toMatchObject({ turn: { ownerSeatId: 'seat-b' }, pendingChoice: { seatId: 'seat-a', reason: { abilityId: 'kingdomWars:palace-revolt' } } });
    // While she is asked, once she has answered and the window waits, and after a reveal of nothing.
    const plain = (s: GameState) => h.act(s, { kind: 'ConfirmRevealsAction', seatId: 'seat-b', slots: [] });
    const steps: Array<(s: GameState) => GameState> = [(s) => s, (s) => h.use(s), (s) => h.decline(s), (s) => plain(h.use(s))];
    for (const step of steps) {
      const [a, b] = [step(withLord), step(without)];
      for (const id of ['seat-a', 'seat-c', 'seat-d']) expect(seen(a, id)).toEqual(seen(b, id));
    }
    // seat-b itself is told.
    expect(h.legal(h.use(withLord), 'seat-b')).toHaveLength(2);
    expect(h.legal(h.use(without), 'seat-b')).toHaveLength(1);
  });
});

describe('the Lord as a Synergistic Partner', () => {
  const OTHERS: Sits[] = [['Wei', 'k'], ['Wu', 'k'], ['Qun', 'k']];
  const rules = { ...PACK, partnerReward: true };

  it('partners any Deputy, once', () => {
    let s = h.act(window(OTHERS, { deputy: 't-even', rules }), { ...AS_LORD, slots: ['main', 'deputy'] } as Action);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', reason: { kind: 'partner-reward' } });
    s = h.choose(s, 'draw');
    s = h.run(s, [{ kind: 'HideGeneralEffect', seatId: 'seat-b', slot: 'deputy' }]);
    expect(seatOf(s, 'seat-b').generals!.deputy!.revealed).toBe(false);
    expect(reveal(s, 'seat-b', 'deputy').pendingChoice).toBeUndefined();
  });

  it('is offered when the Deputy is revealed later, and not to the ordinary General', () => {
    expect(reveal(h.act(window(OTHERS, { deputy: 't-even', rules }), AS_LORD), 'seat-b', 'deputy').pendingChoice?.reason).toEqual({ kind: 'partner-reward' });
    expect(h.act(window(OTHERS, { deputy: 't-even', rules }), { kind: 'ConfirmRevealsAction', seatId: 'seat-b', slots: ['main', 'deputy'] }).pendingChoice).toBeUndefined();
  });

  it('needs the table rule', () => {
    expect(h.act(window(OTHERS, { deputy: 't-even' }), { ...AS_LORD, slots: ['main', 'deputy'] } as Action).pendingChoice).toBeUndefined();
  });
});

describe('the Lord with a removed Deputy General', () => {
  // A 5 HP Lord in a registry of its own, so the shared 't-lord' stays at 4.
  const own = { cards: registry.cards, generals: new Map(registry.generals) };
  beforeAll(() => {
    for (const [id, general] of registry.generals) own.generals.set(id, general);
    own.generals.set('t-lord', { ...registry.generals.get('t-lord')!, maxHp: 5 });
  });

  // 't-mate' (3) was removed: the Soldier there has no HP of its own.
  const becomeLord = (from = own) => {
    const base = window([['Wei', 'k'], ['Wu', 'k'], ['Qun', 'k']], { rules: { ...PACK, partnerReward: true } });
    const deputy = { generalDefinitionId: 'kingdomWars:soldier-shu-male', revealed: true, removed: 't-mate' };
    const s = patch(base, 'seat-b', { allegiance: 'kingdom', combinedHp: 3, maxCombinedHp: 3, generals: { ...seatOf(base, 'seat-b').generals!, deputy } });
    return resolve(s, AS_LORD, { registry: from, mode: kwMode }).state;
  };

  it('reads the removed General’s printed HP', () => {
    expect(seatOf(becomeLord(), 'seat-b')).toMatchObject({ maxCombinedHp: 4, combinedHp: 4, generals: { main: { generalDefinitionId: 't-lord', lord: true } } });
  });

  it('pays the rounding draw once, for the Lord’s HP and the removed General’s', () => {
    const drawn = (s: GameState) => s.log.flatMap((e) => (e.kind === 'CardsDrawnEvent' && e.seatId === 'seat-b' ? [e.cardInstanceIds.length] : []));
    // 4 and 3: 1 card, then the 2 of the Draw Phase. Neither place can be turned face down, so it never comes again.
    const s = becomeLord(registry);
    expect(drawn(s)).toEqual([1, 2]);
    const again = (['main', 'deputy'] as const).reduce((x, slot) => reveal(h.run(x, [{ kind: 'HideGeneralEffect', seatId: 'seat-b', slot }]), 'seat-b', slot), s);
    expect(drawn(again)).toEqual([1, 2]);
    // 5 and 3 is even.
    expect(drawn(becomeLord())).toEqual([2]);
  });

  it('makes no pair with a Soldier', () => {
    expect(becomeLord().pendingChoice).toBeUndefined();
  });
});

describe('while the Lord lives', () => {
  // Six seats, so a Kingdom holds 3: seats a, c and d fill Shu, e is a Shu Ambitionist.
  const FULL: Sits[] = [['Shu', 'k'], ['Shu', 'k'], ['Shu', 'k'], ['Shu', 'a'], ['Wei', 'k']];

  it('he is no Ambitionist in a full Kingdom, and its living Ambitionists rejoin', () => {
    const s = h.act(window(FULL), AS_LORD);
    expect(allegiances(s)).toEqual(['kingdom', 'kingdom', 'kingdom', 'kingdom', 'kingdom', 'kingdom']);
    expect(changes(s)).toEqual([['seat-e', 'kingdom']]);
    expect(exposedKingdom(s, 'seat-e')).toBe('Shu');
  });

  it('an ordinary reveal into the same Kingdom is an Ambitionist', () => {
    const s = h.act(window(FULL), { kind: 'ConfirmRevealsAction', seatId: 'seat-b', slots: ['main'] });
    expect(seatOf(s, 'seat-b').allegiance).toBe('ambitionist');
  });

  it('he rejoins too when his Deputy General made him an Ambitionist, in seat order', () => {
    const base = window(FULL);
    const s = h.act(patch(base, 'seat-b', { allegiance: 'ambitionist', generals: { ...seatOf(base, 'seat-b').generals!, deputy: { generalDefinitionId: 't-mate', revealed: true } } }), AS_LORD);
    expect(changes(s)).toEqual([['seat-b', 'kingdom'], ['seat-e', 'kingdom']]);
  });

  it('leaves the dead, and Ambitionists of other Kingdoms, as they were', () => {
    const base = window([['Shu', 'k'], ['Shu', 'a'], ['Wei', 'a'], ['Shu', 'a'], ['Wei', 'k']]);
    const s = h.act(patch(base, 'seat-c', { eliminated: true }), AS_LORD);
    expect(changes(s)).toEqual([['seat-e', 'kingdom']]);
    expect(allegiances(s)).toEqual(['kingdom', 'kingdom', 'ambitionist', 'ambitionist', 'kingdom', 'kingdom']);
  });

  it('rejoining comes before the reveal bonuses', () => {
    const s = h.act(window([['Shu', 'a'], ['Wu', 'h'], ['Qun', 'h'], ['Wei', 'h']], { rules: { ...PACK, firstRevealDraw: true } }), AS_LORD);
    const kinds = s.log.map((e) => e.kind);
    const revealed = kinds.indexOf('GeneralRevealedEvent');
    expect(kinds.slice(revealed, revealed + 3)).toEqual(['GeneralRevealedEvent', 'AllegianceChangedEvent', 'CardsDrawnEvent']);
  });

  it('wins on the spot when everyone alive is then of the Kingdom', () => {
    const s = real.act(window([['Shu', 'a'], ['Shu', 'k'], ['Shu', 'a']], { via: real }), AS_LORD);
    expect(s.result).toMatchObject({ winningKingdom: 'Shu', winningSeatIds: ['seat-a', 'seat-b', 'seat-c', 'seat-d'] });
  });

  it('does not win while a living player is hidden', () => {
    expect(real.act(window([['Shu', 'a'], ['Shu', 'h'], ['Shu', 'k']], { via: real }), AS_LORD).result).toBeNull();
  });

  it('the Kingdom has room for everyone', () => {
    const s = lordly([['Shu', 'k'], ['Shu', 'k'], ['Shu', 'h'], ['Shu', 'h'], ['Wei', 'k']]);
    expect(kingdomHasRoom(s, 'Shu')).toBe(true);
    expect(isAmbitionist(s, seatOf(s, 'seat-d'))).toBe(false);
    const out = reveal(reveal(s, 'seat-d'), 'seat-e');
    expect(allegiances(out).slice(0, 5)).toEqual(Array(5).fill('kingdom'));
  });
});

describe('when the Lord dies', () => {
  const TABLE: Sits[] = [['Wei', 'k'], ['Shu', 'k'], ['Shu', 'h'], ['Shu', 'k'], ['Wu', 'k']];

  it('every living member becomes an Ambitionist; the dead Lord does not', () => {
    const s = die(lordly(TABLE), 'seat-b');
    expect(allegiances(s)).toEqual(['kingdom', 'kingdom', 'ambitionist', null, 'ambitionist', 'kingdom']);
    expect(changes(s)).toEqual([['seat-c', 'ambitionist'], ['seat-e', 'ambitionist']]);
    expect([lordFallen(s, 'Shu'), lordFallen(s, 'Wei'), livingLordOf(s, 'Shu')]).toEqual([true, false, null]);
    expect(kingdomHasRoom(s, 'Shu')).toBe(false);
    expect(kingdomHasRoom(s, 'Wei')).toBe(true);
  });

  it('an ordinary member dying changes nothing', () => {
    expect(changes(die(lordly(TABLE), 'seat-c'))).toEqual([]);
  });

  it('the kill reward counts the Kingdom as it was', () => {
    // The Lord, seat-c and seat-e are shown.
    expect(handIds(die(lordly(TABLE), 'seat-b', 'seat-a'), 'seat-a')).toHaveLength(3);
  });

  it('a killer of his own Kingdom discards its hand, then becomes an Ambitionist', () => {
    const s = die(lordly(TABLE, { 'seat-c:hand': [card('c1', 'sha')] }), 'seat-b', 'seat-c');
    expect(handIds(s, 'seat-c')).toEqual([]);
    const kinds = s.log.map((e) => e.kind);
    expect(kinds.lastIndexOf('CardMovedEvent')).toBeLessThan(kinds.indexOf('AllegianceChangedEvent'));
    expect(seatOf(s, 'seat-c').allegiance).toBe('ambitionist');
  });

  it('a hidden killer of his own Kingdom draws like any other, keeps its hand and is not changed', () => {
    const s = die(lordly(TABLE, { 'seat-d:hand': [card('c1', 'sha')] }), 'seat-b', 'seat-d');
    // The Lord, seat-c and seat-e are shown.
    expect(handIds(s, 'seat-d')).toHaveLength(1 + 3);
    expect(handIds(s, 'seat-d')).toContain('c1');
    expect(seatOf(s, 'seat-d').allegiance).toBeUndefined();
    expect(changes(s)).toEqual([['seat-c', 'ambitionist'], ['seat-e', 'ambitionist']]);
  });

  it('an Ambitionist killer draws for the Kingdom as it was, and stays one', () => {
    // An Ambitionist of another Kingdom: while the Lord lives his own has none.
    const s = die(lordly([['Wei', 'a'], ...TABLE.slice(1)], { 'seat-a:hand': [card('c1', 'sha')] }), 'seat-b', 'seat-a');
    expect(handIds(s, 'seat-a')).toHaveLength(1 + 3);
    expect(seatOf(s, 'seat-a').allegiance).toBe('ambitionist');
  });

  it('a hidden member is an Ambitionist when it reveals, and when it dies', () => {
    const fallen = die(lordly(TABLE), 'seat-b');
    expect(seatOf(reveal(fallen, 'seat-d'), 'seat-d').allegiance).toBe('ambitionist');
    const dead = die(fallen, 'seat-d', 'seat-a');
    expect(seatOf(dead, 'seat-d').allegiance).toBe('ambitionist');
    expect(handIds(dead, 'seat-a')).toHaveLength(3);
  });

  it('settles his Kingdom before the next death is paid for', () => {
    // seat-a kills the Lord and seat-c with one effect: seat-c dies as an Ambitionist.
    const base = patch(patch(lordly([['Wei', 'k'], ['Shu', 'k'], ['Shu', 'k'], ['Wu', 'k']]), 'seat-b', { combinedHp: 0 }), 'seat-c', { combinedHp: 0 });
    const dying = (seatId: string) => ({ kind: 'DyingEffect' as const, seatId, order: [], rescueCardIds: { any: ['peach'], self: ['wine'] }, killerSeatId: 'seat-a' });
    const s = h.run(base, [dying('seat-b'), dying('seat-c')]);
    expect(changes(s)).toEqual([['seat-c', 'ambitionist'], ['seat-d', 'ambitionist']]);
    expect(handIds(s, 'seat-a')).toHaveLength(3 + 3);
    // The other way round, seat-c dies as a member, and the change reaches only the living.
    const t = h.run(base, [dying('seat-c'), dying('seat-b')]);
    expect(changes(t)).toEqual([['seat-d', 'ambitionist']]);
    expect(handIds(t, 'seat-a')).toHaveLength(3 + 2);
  });

  it('the Kingdom cannot win any more: its last two members play on, each alone', () => {
    const s = die(lordly([['Wei', 'k'], ['Shu', 'k'], ['Shu', 'k']]), 'seat-b', undefined, real);
    const left = die(s, 'seat-a', undefined, real);
    expect(left.result).toBeNull();
    expect(die(left, 'seat-c', undefined, real).result).toMatchObject({ winningSeatIds: ['seat-d'] });
  });
});

describe('a formation call', () => {
  it('goes on in a full Kingdom while its Lord lives', () => {
    registry.generals.set('t-caller', { id: 't-caller', kingdom: 'Shu', maxHp: 4, skills: [withFormationCall({ id: 't-row' }, 'row')] });
    const others: Sits[] = [['Shu', 'k'], ['Shu', 'k'], ['Shu', 'h'], ['Wei', 'k'], ['Wei', 'k']];
    const offered = (s: GameState) =>
      h.legal(patch(s, 'seat-a', { generals: { main: { generalDefinitionId: 't-caller', revealed: true }, deputy: { generalDefinitionId: 't-mate', revealed: true } } }), 'seat-a').some((a) => a.kind === 'UseSkillAction');
    expect(offered(lordly(others))).toBe(true);
    expect(offered(seated([others[0], ['Shu', 'k'], ...others.slice(1)]))).toBe(false);
  });
});
