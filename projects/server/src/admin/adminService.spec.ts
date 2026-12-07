import { hashPassword } from '../auth/password';
import { createMemoryRepositories } from '../persistence/memory/memoryRepositories';
import { ADMIN_SESSION_MS, AdminService } from './adminService';

const NOW = new Date('2026-12-07T10:00:00.000Z');

async function setup() {
  const repos = createMemoryRepositories();
  let now = NOW.getTime();
  const admin = new AdminService({ username: 'owner', passwordHash: await hashPassword('correct horse'), repos, now: () => now });
  return { admin, repos, advance: (ms: number) => (now += ms) };
}

describe('AdminService', () => {
  it('signs in with the right pair and refuses a wrong password or a wrong username', async () => {
    const { admin } = await setup();
    expect(await admin.signIn('owner', 'wrong')).toBeNull();
    expect(await admin.signIn('someone', 'correct horse')).toBeNull();
    const session = await admin.signIn('owner', 'correct horse');
    expect(session?.token).toEqual(expect.any(String));
    expect(session?.expiresAt.getTime()).toBe(NOW.getTime() + ADMIN_SESSION_MS);
  });

  it('knows a signed-in token, and not an unknown one or one that signed out', async () => {
    const { admin } = await setup();
    const { token } = (await admin.signIn('owner', 'correct horse'))!;
    expect(admin.isSignedIn(token)).toBe(true);
    expect(admin.isSignedIn('nope')).toBe(false);
    admin.signOut(token);
    expect(admin.isSignedIn(token)).toBe(false);
  });

  it('lets a session lapse after eight hours', async () => {
    const { admin, advance } = await setup();
    const { token } = (await admin.signIn('owner', 'correct horse'))!;
    advance(ADMIN_SESSION_MS - 1);
    expect(admin.isSignedIn(token)).toBe(true);
    advance(1);
    expect(admin.isSignedIn(token)).toBe(false);
  });

  it('lists every user, guests included, as rows', async () => {
    const { admin, repos } = await setup();
    await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
    await repos.users.createGuest({ displayName: 'Gus', now: NOW });
    const rows = await admin.listUsers();
    expect(rows.map((r) => [r.displayName, r.kind, r.email]).sort()).toEqual([['Ann', 'registered', 'ann@example.com'], ['Gus', 'guest', null]]);
  });
});
