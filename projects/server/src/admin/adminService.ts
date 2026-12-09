import { timingSafeEqual } from 'node:crypto';
import type { AdminGeneralsResponse, AdminModesResponse, AdminProfile, AdminUserGames, AdminUserRow, ProfileMode } from 'protocol';
import { verifyPassword } from '../auth/password';
import { hashToken, newToken } from '../auth/tokens';
import type { Repositories } from '../persistence/repositories';
import type { ProfileGameRow } from '../persistence/records';
import { computeAdminProfile, computeGeneralTotals, computeModeTotals, computeStreak } from '../profile/stats';
import { toAdminGames } from './adminGames';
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

  // Two reads, grouped in code: never a query per user. The streaks use the Profile's rule.
  async listUsers(): Promise<AdminUserRow[]> {
    const { users, games } = this.deps.repos;
    const [records, results] = await Promise.all([users.listWithStats(), games.listAllSeatResults()]);
    const byUser = new Map<string, ProfileGameRow[]>();
    for (const row of results) byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row]);
    return records.map((record) => {
      const rows = byUser.get(record.user.id) ?? [];
      const { current, best } = computeStreak(rows);
      return toAdminUserRow(record, { soloGames: rows.filter((r) => r.visibility === 'solo').length, onlineGames: rows.filter((r) => r.visibility === 'open').length, currentStreak: current, bestStreak: best });
    });
  }

  // The Profile numbers of any user, a guest too; null for an unknown id.
  async userProfile(userId: string, mode: ProfileMode): Promise<AdminProfile | null> {
    const user = await this.deps.repos.users.findById(userId);
    if (!user) return null;
    const rows = await this.deps.repos.games.listSeatResultsForUser(userId);
    return computeAdminProfile({ displayName: user.displayName, memberSince: user.createdAt, rows, mode });
  }

  // Every General humans played, across all users (the Generals page).
  async generalTotals(mode: ProfileMode): Promise<AdminGeneralsResponse> {
    return { mode, generals: computeGeneralTotals(await this.deps.repos.games.listAllSeatResults(), mode) };
  }

  // Every game mode, across all users (the Modes page).
  async modeTotals(mode: ProfileMode): Promise<AdminModesResponse> {
    return { mode, modes: computeModeTotals(await this.deps.repos.games.listAllSeatResults(), mode) };
  }

  // The user's finished games, newest first; null for an unknown id.
  async userGames(userId: string): Promise<AdminUserGames | null> {
    const { users, games } = this.deps.repos;
    if (!(await users.findById(userId))) return null;
    const [entries, rows] = await Promise.all([games.listFinishedForUser(userId), games.listSeatResultsForUser(userId)]);
    return { games: toAdminGames(entries, rows) };
  }
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
