import type { GameState } from 'engine';
import { isIdentityState, lordPickOf, roleOf } from './identity-state';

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

  it('lordPickOf gives the Lord seat’s General once chosen and seen, else null', () => {
    const seats = (lordGenerals: unknown) =>
      ({ seats: [{ id: 'seat-0', role: 'rebel', generals: null }, { id: 'seat-1', role: 'lord', generals: lordGenerals }] }) as unknown as Pick<GameState, 'seats'>;
    expect(lordPickOf(seats(null))).toBeNull();
    expect(lordPickOf(seats({ main: { generalDefinitionId: 'hidden', revealed: false } }))).toBeNull();
    expect(lordPickOf(seats({ main: { generalDefinitionId: 'identity:cao-cao', revealed: true } }))).toBe('identity:cao-cao');
    expect(lordPickOf(stateOf([undefined, undefined]))).toBeNull();
  });
});
