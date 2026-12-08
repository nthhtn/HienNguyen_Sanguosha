import { Value } from '@sinclair/typebox/value';
import { AdminSignInBodySchema, AdminUserParamsSchema } from './index';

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

  it('accepts a UUID as a user id, and rejects anything else', () => {
    expect(Value.Check(AdminUserParamsSchema, { id: '0dafbbf8-527b-41c1-aa79-74260efde2cb' })).toBe(true);
    expect(Value.Check(AdminUserParamsSchema, { id: 'not-a-uuid' })).toBe(false);
    expect(Value.Check(AdminUserParamsSchema, { id: '' })).toBe(false);
    expect(Value.Check(AdminUserParamsSchema, { id: '0dafbbf8-527b-41c1-aa79-74260efde2cb-x' })).toBe(false);
  });
});
