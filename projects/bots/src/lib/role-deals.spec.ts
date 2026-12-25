import type { EngineEvent, GameState } from 'engine';
import { dealsFor, fixedRoleOf, hasActedAgainst, isCertain, roleChances } from './role-deals';
import { identityTable as game, play, seatOf } from './testing';

const sha = (from: string, to: string): EngineEvent => play(from, 'sha', [to]);
const chances = (s: GameState, me: string, other: string) => roleChances(s, seatOf(s, me), seatOf(s, other));

describe('dealsFor', () => {
  it.each<[number, string, number]>([[4, 'lord', 3], [5, 'lord', 12], [6, 'lord', 20], [7, 'lord', 60], [8, 'lord', 105], [5, 'loyalist', 3], [8, 'loyalist', 30]])(
    '%i seats seen by the %s: %i deals',
    (n, role, count) => {
      const s = role === 'lord' ? game(n, { a: 'lord' }) : game(n, { a: 'lord', b: role });
      const deals = dealsFor(s, seatOf(s, role === 'lord' ? 'a' : 'b'));
      expect(deals).toHaveLength(count);
      expect(new Set(deals.map((d) => JSON.stringify(d))).size).toBe(count);
    },
  );
});

describe('fixedRoleOf', () => {
  it('knows self, the Lord and a dead seat, and nothing else', () => {
    const s = game(5, { a: 'lord', b: 'loyalist', c: 'rebel', d: 'rebel' }, [], ['d']);
    const of = (letter: string) => fixedRoleOf(seatOf(s, 'b'), seatOf(s, letter));
    expect([of('a'), of('b'), of('c'), of('d'), of('e')]).toEqual(['lord', 'loyalist', undefined, 'rebel', undefined]);
  });
});

describe('roleChances', () => {
  it('a Loyalist at 5 seats knows no hidden seat is a Loyalist', () => {
    const c = chances(game(5, { a: 'lord', b: 'loyalist' }), 'b', 'c');
    expect(c.loyalist).toBe(0);
    expect(c.rebel).toBeCloseTo(2 / 3);
    expect(c.traitor).toBeCloseTo(1 / 3);
  });

  it("the design's example: a Sha at the Lord", () => {
    const s = game(5, { a: 'lord', b: 'loyalist' }, [sha('c', 'a')]);
    expect(chances(s, 'b', 'c').rebel).toBeCloseTo(20 / 21);
    expect(chances(s, 'b', 'd').rebel).toBeCloseTo(11 / 21);
  });

  it('attacking a likely Rebel makes a seat look more loyal', () => {
    expect(chances(game(5, { a: 'lord' }, [sha('c', 'a'), sha('d', 'c')]), 'a', 'd').loyalist).toBeGreaterThan(0.4);
  });

  it("a dead seat's role updates every other seat", () => {
    expect(chances(game(5, { a: 'lord', c: 'loyalist' }, [], ['c']), 'a', 'd').loyalist).toBe(0);
  });

  it('the fourth like act adds nothing', () => {
    const after = (n: number) => chances(game(5, { a: 'lord' }, Array<EngineEvent>(n).fill(sha('c', 'a'))), 'a', 'c').rebel;
    expect(after(3)).toBeGreaterThan(after(2));
    expect(after(4)).toBe(after(3));
  });

  it("the bot's own acts teach it nothing; acts at it do", () => {
    expect(chances(game(5, { a: 'lord' }, [sha('a', 'c')]), 'a', 'c').loyalist).toBeCloseTo(0.25);
    expect(chances(game(5, { a: 'lord' }, [sha('c', 'a')]), 'a', 'c').loyalist).toBeLessThan(0.05);
  });

  it('a face-up God General is the Traitor; a face-down one is not read', () => {
    const showing = (revealed: boolean) => game(5, { a: 'lord' }, [], [], { generals: { 'seat-c': ['god-guan-yu', 'filler-xu-huang', revealed] } });
    expect(chances(showing(true), 'a', 'c')).toEqual({ loyalist: 0, rebel: 0, traitor: 1 });
    expect(chances(showing(true), 'a', 'd').traitor).toBe(0);
    expect(chances(showing(false), 'a', 'c').traitor).toBeCloseTo(0.25);
  });

  it('chances add up to 1 for every hidden seat', () => {
    const s = game(8, { a: 'lord', b: 'rebel' }, [sha('c', 'a'), sha('d', 'c'), play('e', 'peach', ['a']), sha('c', 'b')]);
    for (const letter of ['c', 'd', 'e', 'f', 'g', 'h']) {
      const c = chances(s, 'b', letter);
      expect(c.loyalist + c.rebel + c.traitor).toBeCloseTo(1);
    }
  });

  it('the Lord is none of the three', () => {
    expect(chances(game(5, { a: 'lord', b: 'rebel' }), 'b', 'a')).toEqual({ loyalist: 0, rebel: 0, traitor: 0 });
  });

  it('a log that grows is read afresh', () => {
    const log: EngineEvent[] = [];
    const s = game(5, { a: 'lord' }, log);
    const before = chances(s, 'a', 'c').rebel;
    log.push(sha('c', 'a'));
    expect(chances(s, 'a', 'c').rebel).toBeGreaterThan(before);
  });

  it('two viewers of one log each get their own reading', () => {
    const log = [sha('c', 'a')];
    expect(chances(game(5, { a: 'lord' }, log), 'a', 'd').loyalist).toBeGreaterThan(0);
    expect(chances(game(5, { a: 'lord', b: 'loyalist' }, log), 'b', 'd').loyalist).toBe(0);
  });

  it('a death with no new log entry is read afresh', () => {
    const log: EngineEvent[] = [];
    expect(chances(game(5, { a: 'lord' }, log), 'a', 'd').loyalist).toBeCloseTo(0.25);
    expect(chances(game(5, { a: 'lord', c: 'loyalist' }, log, ['c']), 'a', 'd').loyalist).toBe(0);
  });

  it('an impossible table gives a third each, never NaN', () => {
    const third = { loyalist: 1 / 3, rebel: 1 / 3, traitor: 1 / 3 };
    expect(chances(game(5, { a: 'lord', b: 'traitor', c: 'traitor' }, [], ['c']), 'b', 'd')).toEqual(third);
    expect(chances(game(3, { a: 'lord', b: 'rebel' }), 'b', 'c')).toEqual(third);
  });
});

describe('freeing the Lord', () => {
  it('breaking a delayed Tool off the Lord makes a seat look loyal, not hostile', () => {
    const moved = { kind: 'CardMovedEvent', cardInstanceId: 'c1', fromZoneId: 'seat-a:judgment', toZoneId: 'discardPile' } as EngineEvent;
    const s = game(5, { a: 'lord' }, [play('c', 'break', ['a']), moved]);
    expect(chances(s, 'a', 'c').loyalist).toBeGreaterThan(0.25);
    expect(hasActedAgainst(s, seatOf(s, 'c'), ['seat-a'])).toBe(false);
  });
});

describe('isCertain', () => {
  it('is true only when one role is left', () => {
    const s = game(5, { a: 'lord', b: 'rebel', d: 'loyalist', e: 'traitor' }, [], ['d', 'e']);
    expect(isCertain(chances(s, 'b', 'c'))).toBe(true);
    expect(isCertain(chances(game(5, { a: 'lord', b: 'rebel' }, [sha('c', 'a')]), 'b', 'c'))).toBe(false);
  });
});

describe('hasActedAgainst', () => {
  it('sees hostile acts at the named seats only, not help', () => {
    const s = game(5, { a: 'lord' }, [sha('c', 'a'), play('d', 'peach', ['a'])]);
    expect(hasActedAgainst(s, seatOf(s, 'c'), ['seat-a'])).toBe(true);
    expect(hasActedAgainst(s, seatOf(s, 'c'), ['seat-b'])).toBe(false);
    expect(hasActedAgainst(s, seatOf(s, 'd'), ['seat-a'])).toBe(false);
  });
});
