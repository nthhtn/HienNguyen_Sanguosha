import { Value } from '@sinclair/typebox/value';
import { AdminSignInBodySchema } from './index';

describe('admin schemas', () => {
  it('accepts a username and a password', () => {
    expect(Value.Check(AdminSignInBodySchema, { username: 'owner', password: 'x' })).toBe(true);
  });

  it('rejects an empty username, an empty password and a password over the cap', () => {
    expect(Value.Check(AdminSignInBodySchema, { username: '', password: 'x' })).toBe(false);
    expect(Value.Check(AdminSignInBodySchema, { username: 'owner', password: '' })).toBe(false);
    expect(Value.Check(AdminSignInBodySchema, { username: 'owner', password: 'x'.repeat(201) })).toBe(false);
  });

  it('rejects extra fields and a username over 100 characters', () => {
    expect(Value.Check(AdminSignInBodySchema, { username: 'owner', password: 'x', extra: 1 })).toBe(false);
    expect(Value.Check(AdminSignInBodySchema, { username: 'x'.repeat(101), password: 'x' })).toBe(false);
  });
});
