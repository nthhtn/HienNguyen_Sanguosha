import type { CardPlayedEvent, DamageDealtEvent, EngineEvent, GameState, Seat } from 'engine';
import { HOLD_FIRE } from './helpers';
import { hostileActsAgainstLord } from './identity';
import { identityRankFor } from './identity-rank';
import { tableRankFor } from './table-rank';
import { registry, table } from './testing';

const rank = identityRankFor(registry);
const seatT = (seatId: string) => ({ kind: 'seat' as const, seatId });
const hit = (from: string, to: string): EngineEvent => ({ kind: 'DamageDealtEvent', damage: { source: seatT(from), target: seatT(to), amount: 1, nature: 'normal' } } as DamageDealtEvent);
const sha = (from: string, to: string): EngineEvent => ({ kind: 'CardPlayedEvent', seatId: from, card: { as: 'sha', colour: 'black', physical: [] }, targets: [seatT(to)] } as CardPlayedEvent);
// Seats a..e; `roles` as the bot sees them (a Lord is public), `dead` seats are eliminated and revealed.
function game(roles: Record<string, string>, log: EngineEvent[] = [], dead: string[] = [], hp: Record<string, number> = {}): GameState {
  const s = table({}, { seats: 5 });
  const seats = s.seats.map((x): Seat => ({ ...x, ...(roles[x.id] ? { role: roles[x.id] } : {}), ...(hp[x.id] ? { combinedHp: hp[x.id] } : {}), ...(dead.includes(x.id) ? { eliminated: true, roleRevealed: true as const } : {}) }));
  return { ...s, seats, log };
}
const at = (s: GameState, id: string): Seat => s.seats.find((x) => x.id === id)!;
const score = (s: GameState, me: string, target: string) => rank(s, at(s, me), at(s, target));
// c is a likely rebel (hit the Lord twice).
const rebelC = [hit('seat-c', 'seat-a'), hit('seat-c', 'seat-a')];

describe('identity target ranking', () => {
  it('hostileActsAgainstLord counts hits and hostile cards on the Lord only', () => {
    const s = game({ 'seat-a': 'lord' }, [hit('seat-c', 'seat-a'), sha('seat-c', 'seat-a'), sha('seat-c', 'seat-d')]);
    expect(hostileActsAgainstLord(s, at(s, 'seat-c'))).toBe(2);
    expect(hostileActsAgainstLord(s, at(s, 'seat-d'))).toBe(0);
  });

  it('a Rebel ranks the Lord above every other seat', () => {
    const peachC = (): EngineEvent => ({ kind: 'CardPlayedEvent', seatId: 'seat-c', card: { as: 'peach', colour: 'red', physical: [] }, targets: [seatT('seat-a')] } as CardPlayedEvent);
    const s = game({ 'seat-a': 'lord', 'seat-b': 'rebel' }, [peachC(), peachC()], [], { 'seat-c': 1 });
    expect(score(s, 'seat-b', 'seat-a')).toBeGreaterThan(score(s, 'seat-b', 'seat-c'));
    for (const t of ['seat-d', 'seat-e']) expect(score(s, 'seat-b', 'seat-a')).toBeGreaterThan(score(s, 'seat-b', t));
  });

  it('a Rebel holds fire on an unknown seat', () => {
    const s = game({ 'seat-a': 'lord', 'seat-b': 'rebel' });
    expect(score(s, 'seat-b', 'seat-c')).toBe(HOLD_FIRE);
  });

  it('a Rebel attacks a likely-loyal seat below the Lord and holds fire on a likely-rebel one', () => {
    const peachC = (): EngineEvent => ({ kind: 'CardPlayedEvent', seatId: 'seat-c', card: { as: 'peach', colour: 'red', physical: [] }, targets: [seatT('seat-a')] } as CardPlayedEvent);
    const s = game({ 'seat-a': 'lord', 'seat-b': 'rebel' }, [peachC(), peachC(), hit('seat-d', 'seat-a'), hit('seat-d', 'seat-a')]);
    expect(score(s, 'seat-b', 'seat-c')).toBeGreaterThan(HOLD_FIRE);
    expect(score(s, 'seat-b', 'seat-a')).toBeGreaterThan(score(s, 'seat-b', 'seat-c'));
    expect(score(s, 'seat-b', 'seat-d')).toBe(HOLD_FIRE);
  });

  it('a Loyalist ranks a likely-rebel seat high and holds fire on an unknown seat', () => {
    const s = game({ 'seat-a': 'lord', 'seat-b': 'loyalist' }, rebelC);
    expect(score(s, 'seat-b', 'seat-c')).toBeGreaterThan(0);
    expect(score(s, 'seat-b', 'seat-d')).toBe(HOLD_FIRE);
    expect(score(s, 'seat-b', 'seat-a')).toBe(HOLD_FIRE);
  });

  it('a Loyalist attacks an unknown seat that has hit the Lord', () => {
    const s = game({ 'seat-a': 'lord', 'seat-b': 'loyalist' }, [hit('seat-c', 'seat-a')]);
    expect(score(s, 'seat-b', 'seat-c')).toBeGreaterThan(HOLD_FIRE);
    expect(score(s, 'seat-b', 'seat-d')).toBe(HOLD_FIRE);
  });

  it('the Lord holds fire on an unknown seat with no hostile act, and attacks one that hit it', () => {
    const s = game({ 'seat-a': 'lord' }, [hit('seat-c', 'seat-a')]);
    expect(score(s, 'seat-a', 'seat-d')).toBe(HOLD_FIRE);
    expect(score(s, 'seat-a', 'seat-c')).toBeGreaterThan(HOLD_FIRE);
    const rebels = game({ 'seat-a': 'lord' }, rebelC);
    expect(score(rebels, 'seat-a', 'seat-c')).toBeGreaterThan(0);
  });

  it('a Traitor ranks likely-rebel seats first and holds fire on the Lord while another seat lives', () => {
    const s = game({ 'seat-a': 'lord', 'seat-b': 'traitor' }, rebelC, [], { 'seat-a': 4 });
    expect(score(s, 'seat-b', 'seat-c')).toBeGreaterThan(score(s, 'seat-b', 'seat-d'));
    expect(score(s, 'seat-b', 'seat-d')).toBeGreaterThan(HOLD_FIRE);
    expect(score(s, 'seat-b', 'seat-a')).toBe(HOLD_FIRE);
  });

  it('a Traitor holds fire on a Lord at 2 HP with three seats alive', () => {
    const s = game({ 'seat-a': 'lord', 'seat-b': 'traitor' }, [], ['seat-d', 'seat-e'], { 'seat-a': 2 });
    expect(score(s, 'seat-b', 'seat-a')).toBe(HOLD_FIRE);
  });

  it('in the final duel the Traitor ranks the Lord first and the Lord ranks the Traitor', () => {
    const s = game({ 'seat-a': 'lord', 'seat-b': 'traitor' }, [], ['seat-c', 'seat-d', 'seat-e']);
    expect(Number.isFinite(score(s, 'seat-b', 'seat-a'))).toBe(true);
    // The Lord does not know the Traitor's role and sees no hostile act: the last other seat is still attacked.
    const quiet = game({ 'seat-a': 'lord', 'seat-b': 'traitor' }, [], ['seat-c', 'seat-d', 'seat-e']);
    expect(Number.isFinite(score(quiet, 'seat-a', 'seat-b'))).toBe(true);
    expect(score(game({ 'seat-a': 'lord', 'seat-b': 'traitor' }, [], ['seat-d', 'seat-e']), 'seat-b', 'seat-a')).toBe(HOLD_FIRE);
  });

  it('HOLD_FIRE is returned, never a number, for held seats', () => {
    for (const role of ['lord', 'loyalist', 'rebel', 'traitor']) {
      const s = game({ 'seat-a': 'lord', ...(role === 'lord' ? {} : { 'seat-b': role }) });
      const me = role === 'lord' ? 'seat-a' : 'seat-b';
      for (const t of s.seats) if (t.id !== me) expect(() => score(s, me, t.id)).not.toThrow();
    }
    const s = game({ 'seat-a': 'lord', 'seat-b': 'rebel' });
    expect(Object.is(score(s, 'seat-b', 'seat-d'), HOLD_FIRE)).toBe(true);
  });

  it('tableRankFor uses the Identity ranker for an Identity view', () => {
    const s = game({ 'seat-a': 'lord', 'seat-b': 'rebel' });
    const t = tableRankFor(registry);
    expect(t(s, at(s, 'seat-b'), at(s, 'seat-c'))).toBe(HOLD_FIRE);
    expect(t(s, at(s, 'seat-b'), at(s, 'seat-a'))).toBe(score(s, 'seat-b', 'seat-a'));
  });
});
