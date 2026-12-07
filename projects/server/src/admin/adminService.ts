import { timingSafeEqual } from 'node:crypto';
import type { AdminUserRow } from 'protocol';
import { verifyPassword } from '../auth/password';
import { hashToken, newToken } from '../auth/tokens';
import type { Repositories } from '../persistence/repositories';
import { toAdminUserRow } from './adminRow';

export const ADMIN_SESSION_MS = 8 * 60 * 60_000;

export interface AdminServiceDeps {
  username: string;
  passwordHash: string;
  repos: Repositories;
  now?: () => number;
}

// The one admin: a login that is not a player account, sessions held in memory
// (a restart signs the admin out), and the list of every user with their stats.
export class AdminService {
  // sha256 of the token to its expiry, in epoch milliseconds.
  private readonly sessions = new Map<string, number>();
  private readonly now: () => number;

  constructor(private readonly deps: AdminServiceDeps) {
    this.now = deps.now ?? Date.now;
  }

  // Null for a wrong pair. The password is always checked, so a wrong username costs the same as a wrong password.
  async signIn(username: string, password: string): Promise<{ token: string; expiresAt: Date } | null> {
    const passwordOk = await verifyPassword(password, this.deps.passwordHash);
    if (!passwordOk || !sameText(username, this.deps.username)) return null;
    const token = newToken();
    const expiresAt = this.now() + ADMIN_SESSION_MS;
    this.sessions.set(hashToken(token), expiresAt);
    return { token, expiresAt: new Date(expiresAt) };
  }

  isSignedIn(token: string): boolean {
    const key = hashToken(token);
    const expiresAt = this.sessions.get(key);
    if (expiresAt === undefined) return false;
    if (expiresAt <= this.now()) {
      this.sessions.delete(key);
      return false;
    }
    return true;
  }

  signOut(token: string): void {
    this.sessions.delete(hashToken(token));
  }

  async listUsers(): Promise<AdminUserRow[]> {
    return (await this.deps.repos.users.listWithStats()).map(toAdminUserRow);
  }
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
