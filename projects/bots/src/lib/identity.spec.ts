import type { CardPlayedEvent, DamageDealtEvent, EngineEvent, GameState, Seat } from 'engine';
import { hasGrudge, identityAlly, isIdentityView, knownRoleOf, loyaltyScore, stanceOf } from './identity';
import { table } from './testing';

// Seats a (Lord), b, c, d, e with the given roles; `roles` of undefined hides it as a bot's view would.
function game(log: EngineEvent[] = [], roles: Record<string, string | undefined> = {}, eliminated: string[] = []): GameState {
  const s = table({}, { seats: 5 });
  const seats = s.seats.map((seat): Seat => ({ ...seat, ...(roles[seat.id] ? { role: roles[seat.id] } : {}), ...(eliminated.includes(seat.id) ? { eliminated: true, roleRevealed: true as const } : {}) }));
  return { ...s, seats, log };
}
const seat = (s: GameState, id: string): Seat => s.seats.find((x) => x.id === id)!;
const seatT = (seatId: string) => ({ kind: 'seat' as const, seatId });
const hit = (from: string, to: string): EngineEvent => ({ kind: 'DamageDealtEvent', damage: { source: seatT(from), target: seatT(to), amount: 1, nature: 'normal' } } as DamageDealtEvent);
const peach = (from: string, to: string): EngineEvent => ({ kind: 'CardPlayedEvent', seatId: from, card: { as: 'peach', colour: 'red', physical: [] }, targets: [seatT(to)] } as CardPlayedEvent);
const areaHit = (from: string, to: string): EngineEvent => ({ kind: 'DamageDealtEvent', damage: { source: seatT(from), target: seatT(to), amount: 1, nature: 'normal', cause: { card: { as: 'hail-of-arrows', colour: 'red', physical: [] } } } } as DamageDealtEvent);
const roles = { 'seat-a': 'lord', 'seat-b': 'loyalist' };

describe('identity reading', () => {
  it("knownRoleOf shows self, the Lord and a dead seat's role, and nothing else", () => {
    const s = game([], { ...roles, 'seat-c': 'rebel', 'seat-d': 'rebel', 'seat-e': 'traitor' }, ['seat-e']);
    const me = seat(s, 'seat-b');
    expect(knownRoleOf(s, me, me)).toBe('loyalist');
    expect(knownRoleOf(s, me, seat(s, 'seat-a'))).toBe('lord');
    expect(knownRoleOf(s, me, seat(s, 'seat-e'))).toBe('traitor');
    expect(knownRoleOf(s, me, seat(s, 'seat-c'))).toBeUndefined();
  });

  it('loyaltyScore: a heal on the Lord is +1, damage to the Lord is -2, a hit on a likely-loyal seat is -1', () => {
    const s = game([peach('seat-b', 'seat-a'), hit('seat-c', 'seat-a')], roles);
    expect(loyaltyScore(s, seat(s, 'seat-b'))).toBe(1);
    expect(loyaltyScore(s, seat(s, 'seat-c'))).toBe(-2);
    const loyal = game([peach('seat-b', 'seat-a'), peach('seat-b', 'seat-a'), hit('seat-c', 'seat-b')], roles);
    expect(loyaltyScore(loyal, seat(loyal, 'seat-c'))).toBe(-1);
    expect(loyaltyScore(loyal, seat(loyal, 'seat-b'))).toBe(2);
  });

  it('stanceOf reads a score of 2 as loyal, -2 as rebel, 1 as unknown', () => {
    const s = game([peach('seat-c', 'seat-a'), peach('seat-c', 'seat-a'), peach('seat-d', 'seat-a'), hit('seat-e', 'seat-a')], { 'seat-a': 'lord', 'seat-b': 'rebel' });
    const me = seat(s, 'seat-b');
    expect(stanceOf(s, me, seat(s, 'seat-c'))).toBe('loyal');
    expect(stanceOf(s, me, seat(s, 'seat-e'))).toBe('rebel');
    expect(stanceOf(s, me, seat(s, 'seat-d'))).toBe('unknown');
  });

  it('identityAlly for each role', () => {
    const log = [peach('seat-c', 'seat-a'), peach('seat-c', 'seat-a'), hit('seat-d', 'seat-a')];
    const view = (me: string, role: string) => { const s = game(log, { 'seat-a': 'lord', [me]: role }); return { s, me: seat(s, me) }; };
    const lord = game(log, { 'seat-a': 'lord' });
    const l = seat(lord, 'seat-a');
    expect(identityAlly(lord, l, seat(lord, 'seat-c'))).toBe(true);
    expect(identityAlly(lord, l, seat(lord, 'seat-d'))).toBe(false);
    expect(identityAlly(lord, l, seat(lord, 'seat-e'))).toBe(false);
    const loyal = view('seat-b', 'loyalist');
    expect(identityAlly(loyal.s, loyal.me, seat(loyal.s, 'seat-a'))).toBe(true);
    expect(identityAlly(loyal.s, loyal.me, seat(loyal.s, 'seat-c'))).toBe(true);
    expect(identityAlly(loyal.s, loyal.me, seat(loyal.s, 'seat-d'))).toBe(false);
    const rebel = view('seat-b', 'rebel');
    expect(identityAlly(rebel.s, rebel.me, seat(rebel.s, 'seat-d'))).toBe(true);
    expect(identityAlly(rebel.s, rebel.me, seat(rebel.s, 'seat-a'))).toBe(false);
    expect(identityAlly(rebel.s, rebel.me, seat(rebel.s, 'seat-c'))).toBe(false);
    const traitor = view('seat-b', 'traitor');
    expect(identityAlly(traitor.s, traitor.me, seat(traitor.s, 'seat-a'))).toBe(true);
    expect(identityAlly(traitor.s, traitor.me, seat(traitor.s, 'seat-c'))).toBe(false);
    const duel = game([], { 'seat-a': 'lord', 'seat-b': 'traitor' }, ['seat-c', 'seat-d', 'seat-e']);
    expect(identityAlly(duel, seat(duel, 'seat-b'), seat(duel, 'seat-a'))).toBe(false);
    const three = game([], { 'seat-a': 'lord', 'seat-b': 'traitor' }, ['seat-d', 'seat-e']);
    expect(identityAlly(three, seat(three, 'seat-b'), seat(three, 'seat-a'))).toBe(true);
    const four = game([], { 'seat-a': 'lord', 'seat-b': 'traitor' }, ['seat-e']);
    expect(identityAlly(four, seat(four, 'seat-b'), seat(four, 'seat-a'))).toBe(true);
  });

  it("a dead seat's revealed role overrides its score", () => {
    const s = game([hit('seat-c', 'seat-a'), hit('seat-c', 'seat-a')], { 'seat-a': 'lord', 'seat-b': 'loyalist', 'seat-c': 'traitor' }, ['seat-c']);
    expect(loyaltyScore(s, seat(s, 'seat-c'))).toBe(-4);
    expect(stanceOf(s, seat(s, 'seat-b'), seat(s, 'seat-c'))).toBe('unknown');
  });

  it('isIdentityView is false for a Guozhan seat', () => {
    const s = game();
    expect(isIdentityView(s, seat(s, 'seat-a'))).toBe(false);
    const id = game([], { 'seat-a': 'lord' });
    expect(isIdentityView(id, seat(id, 'seat-a'))).toBe(true);
    expect(identityAlly(s, seat(s, 'seat-a'), seat(s, 'seat-b'))).toBe(false);
  });

  it('isIdentityView is false for a role that is not an Identity role', () => {
    const s = game([], { 'seat-a': 'warlord' });
    expect(isIdentityView(s, seat(s, 'seat-a'))).toBe(false);
  });

  it('a score read once is not stale when the same log array grows', () => {
    const log: EngineEvent[] = [peach('seat-b', 'seat-a')];
    const s = game(log, roles);
    expect(loyaltyScore(s, seat(s, 'seat-b'))).toBe(1);
    log.push(peach('seat-b', 'seat-a'));
    expect(loyaltyScore(s, seat(s, 'seat-b'))).toBe(2);
  });

  it('a score read once is not reused for a different Lord on the same log', () => {
    const log: EngineEvent[] = [peach('seat-b', 'seat-a')];
    expect(loyaltyScore(game(log, { 'seat-a': 'lord' }), seat(game(log, { 'seat-a': 'lord' }), 'seat-b'))).toBe(1);
    const other = game(log, { 'seat-c': 'lord' });
    expect(loyaltyScore(other, seat(other, 'seat-b'))).toBe(0);
  });
});

describe('a grudge against a seat that hit me', () => {
  // seat-c healed the Lord twice, so it looks loyal to every Loyalist.
  const helped = [peach('seat-c', 'seat-a'), peach('seat-c', 'seat-a')];

  it('a seat that looks loyal but has hit me is not my ally', () => {
    const before = game(helped, roles);
    expect(identityAlly(before, seat(before, 'seat-b'), seat(before, 'seat-c'))).toBe(true);
    const s = game([...helped, hit('seat-c', 'seat-b')], roles);
    expect(hasGrudge(s, seat(s, 'seat-b'), seat(s, 'seat-c'))).toBe(true);
    expect(identityAlly(s, seat(s, 'seat-b'), seat(s, 'seat-c'))).toBe(false);
  });

  it('the Lord hitting me creates no grudge', () => {
    const s = game([hit('seat-a', 'seat-b')], roles);
    expect(hasGrudge(s, seat(s, 'seat-b'), seat(s, 'seat-a'))).toBe(false);
    expect(identityAlly(s, seat(s, 'seat-b'), seat(s, 'seat-a'))).toBe(true);
  });

  it('area damage and damage I dealt myself create no grudge', () => {
    const s = game([areaHit('seat-c', 'seat-b'), hit('seat-b', 'seat-b')], roles);
    expect(hasGrudge(s, seat(s, 'seat-b'), seat(s, 'seat-c'))).toBe(false);
    expect(hasGrudge(s, seat(s, 'seat-b'), seat(s, 'seat-b'))).toBe(false);
  });

  it('a grudge against me is not a grudge against a third seat', () => {
    const s = game([hit('seat-c', 'seat-b')], roles);
    expect(hasGrudge(s, seat(s, 'seat-d'), seat(s, 'seat-c'))).toBe(false);
  });

  it('is read afresh when the same log array grows', () => {
    const log: EngineEvent[] = [];
    const s = game(log, roles);
    expect(hasGrudge(s, seat(s, 'seat-b'), seat(s, 'seat-c'))).toBe(false);
    log.push(hit('seat-c', 'seat-b'));
    expect(hasGrudge(s, seat(s, 'seat-b'), seat(s, 'seat-c'))).toBe(true);
  });
});

