import type { GameState } from 'engine';
import { createRng } from 'engine';
import { dealRoles, identityResult, IDENTITY_MAX_SEATS, IDENTITY_MIN_SEATS, roleSet } from './identityRules';
import type { IdentityRole } from './identityRules';

// A minimal table: only what the win check reads (role, eliminated, id, turn number).
function table(seats: [IdentityRole, boolean][]): GameState {
  return {
    seats: seats.map(([role, eliminated], i) => ({ id: `seat-${i}`, index: i, role, eliminated })),
    turn: { turnNumber: 7 },
  } as unknown as GameState;
}

const count = (roles: IdentityRole[], r: IdentityRole) => roles.filter((x) => x === r).length;

describe('identity roles', () => {
  it('roleSet counts match the table for 4 to 8 seats', () => {
    const table: [number, number, number, number][] = [
      [4, 0, 2, 1],
      [5, 1, 2, 1],
      [6, 1, 3, 1],
      [7, 2, 3, 1],
      [8, 2, 4, 1],
    ];
    expect(IDENTITY_MIN_SEATS).toBe(4);
    expect(IDENTITY_MAX_SEATS).toBe(8);
    for (const [n, loyalist, rebel, traitor] of table) {
      const roles = roleSet(n);
      expect(roles).toHaveLength(n);
      expect(count(roles, 'lord')).toBe(1);
      expect(count(roles, 'loyalist')).toBe(loyalist);
      expect(count(roles, 'rebel')).toBe(rebel);
      expect(count(roles, 'traitor')).toBe(traitor);
    }
  });

  it('roleSet throws for 3 and 9', () => {
    expect(() => roleSet(3)).toThrow();
    expect(() => roleSet(9)).toThrow();
  });

  it('dealRoles is deterministic for a seed and uses every role once', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const first = dealRoles(ids, createRng(42));
    const second = dealRoles(ids, createRng(42));
    expect(first.roles).toEqual(second.roles);
    expect(first.rng).toEqual(second.rng);
    expect(Object.keys(first.roles).sort()).toEqual(ids);
    expect(Object.values(first.roles).sort()).toEqual([...roleSet(6)].sort());
  });
});

describe('identityResult', () => {
  it('all Rebels and the Traitor dead: the Lord side wins', () => {
    const result = identityResult(
      table([['lord', false], ['loyalist', true], ['rebel', true], ['rebel', true], ['traitor', true]]),
    );
    expect(result).toEqual({
      endedAt: 7,
      winningSide: 'lord',
      winningSeatIds: ['seat-0', 'seat-1'],
      losingSeatIds: ['seat-2', 'seat-3', 'seat-4'],
    });
  });

  it('the Lord dead with a Rebel alive: Rebels win', () => {
    const result = identityResult(
      table([['lord', true], ['loyalist', false], ['rebel', false], ['rebel', true], ['traitor', false]]),
    );
    expect(result?.winningSide).toBe('rebel');
    expect(result?.winningSeatIds).toEqual(['seat-2', 'seat-3']);
    expect(result?.losingSeatIds).toEqual(['seat-0', 'seat-1', 'seat-4']);
  });

  it('the Lord dead and only the Traitor alive: the Traitor wins', () => {
    const result = identityResult(
      table([['lord', true], ['loyalist', true], ['rebel', true], ['traitor', false]]),
    );
    expect(result?.winningSide).toBe('traitor');
    expect(result?.winningSeatIds).toEqual(['seat-3']);
    expect(result?.losingSeatIds).toEqual(['seat-0', 'seat-1', 'seat-2']);
  });

  it('the Lord and the Traitor die together, nobody else alive: Rebels win', () => {
    const result = identityResult(
      table([['lord', true], ['loyalist', true], ['rebel', true], ['traitor', true]]),
    );
    expect(result?.winningSide).toBe('rebel');
    expect(result?.winningSeatIds).toEqual(['seat-2']);
  });

  it('the Lord alive and a Traitor alive after the Rebels are dead: no result yet', () => {
    expect(
      identityResult(table([['lord', false], ['rebel', true], ['rebel', true], ['traitor', false]])),
    ).toBeNull();
  });
});
