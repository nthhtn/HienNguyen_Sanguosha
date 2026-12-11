import type { GameState } from 'engine';
import { isIdentityState, roleOf } from './identity-state';

const stateOf = (roles: (string | undefined)[]) =>
  ({ seats: roles.map((role, i) => ({ id: `seat-${i}`, role })) }) as unknown as Pick<GameState, 'seats'>;

describe('identity state', () => {
  it('isIdentityState is false for a Guozhan state and true once a seat has a role', () => {
    expect(isIdentityState(stateOf([undefined, undefined]))).toBe(false);
    expect(isIdentityState(stateOf([undefined, 'lord']))).toBe(true);
  });

  it('roleOf returns the role or undefined', () => {
    const state = stateOf(['lord', undefined]);
    expect(roleOf(state, 'seat-0')).toBe('lord');
    expect(roleOf(state, 'seat-1')).toBeUndefined();
    expect(roleOf(state, 'seat-9')).toBeUndefined();
  });

});
