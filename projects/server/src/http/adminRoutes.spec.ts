import { FastifyInstance } from 'fastify';
import type { AdminUsersResponse } from 'protocol';
import { AdminService } from '../admin/adminService';
import { AccountService } from '../auth/accounts';
import { hashPassword } from '../auth/password';
import { AuthRateLimits, RATE_LIMITS } from '../auth/rateLimits';
import { GameHistory } from '../game/history';
import { RecordingMailer } from '../mail/recordingMailer';
import { createMemoryRepositories } from '../persistence/memory/memoryRepositories';
import { ProfileService } from '../profile/profileService';
import { RoomService } from '../rooms/roomService';
import { buildApp } from './app';

const ORIGIN = 'http://localhost:4200';
const NOW = new Date('2026-12-07T10:00:00.000Z');

async function setup(options: { admin?: boolean; rateLimits?: AuthRateLimits } = {}) {
  const repos = createMemoryRepositories();
  const accounts = new AccountService({ repos, mailer: new RecordingMailer(), publicOrigin: ORIGIN });
  const rooms = new RoomService({ repos, seatLimits: { min: 2, max: 6 } });
  const admin = options.admin === false ? null : new AdminService({ username: 'owner', passwordHash: await hashPassword('correct horse'), repos });
  const app = await buildApp({ accounts, rooms, history: new GameHistory(repos), profile: new ProfileService({ repos }), admin, publicOrigin: ORIGIN, cookieSecure: false, rateLimits: options.rateLimits });
  return { app, repos, accounts };
}

const post = (app: FastifyInstance, url: string, payload: object = {}, cookies: Record<string, string> = {}) => app.inject({ method: 'POST', url, payload, headers: { origin: ORIGIN }, cookies });
const get = (app: FastifyInstance, url: string, cookies: Record<string, string> = {}) => app.inject({ method: 'GET', url, cookies });
const signIn = async (app: FastifyInstance) => {
  const res = await post(app, '/api/admin/sign-in', { username: 'owner', password: 'correct horse' });
  return res.cookies.find((c) => c.name === 'sgs_admin')?.value ?? '';
};

describe('admin routes', () => {
  it('are not there when no admin is configured', async () => {
    const { app } = await setup({ admin: false });
    expect((await post(app, '/api/admin/sign-in', { username: 'owner', password: 'x' })).statusCode).toBe(404);
    expect((await post(app, '/api/admin/sign-out')).statusCode).toBe(404);
    expect((await get(app, '/api/admin/users')).statusCode).toBe(404);
  });

  describe('sign-in', () => {
    it('sets a strict, HttpOnly cookie scoped to /api/admin for the right pair', async () => {
      const { app } = await setup();
      const res = await post(app, '/api/admin/sign-in', { username: 'owner', password: 'correct horse' });
      expect(res.statusCode).toBe(200);
      const cookie = res.cookies.find((c) => c.name === 'sgs_admin')!;
      expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api/admin' });
      expect(cookie.expires!.getTime()).toBeGreaterThan(Date.now());
    });

    it('answers a wrong password and a wrong username the same way (Review Focus 1)', async () => {
      const { app } = await setup();
      const wrongPassword = await post(app, '/api/admin/sign-in', { username: 'owner', password: 'nope' });
      const wrongUser = await post(app, '/api/admin/sign-in', { username: 'someone', password: 'correct horse' });
      expect(wrongPassword.statusCode).toBe(401);
      expect(wrongUser.statusCode).toBe(401);
      expect(wrongUser.json()).toEqual(wrongPassword.json());
      expect(wrongPassword.json().code).toBe('invalid_credentials');
      expect(wrongPassword.cookies).toEqual([]);
    });

    it('rejects a bad body', async () => {
      const { app } = await setup();
      const res = await post(app, '/api/admin/sign-in', { username: 'owner' });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('invalid_body');
    });

    it('limits attempts per username and per IP', async () => {
      const byUser = await setup({ rateLimits: new AuthRateLimits({ ...RATE_LIMITS, adminSignInPerUsername: { limit: 2, windowMs: 60_000 } }) });
      expect((await post(byUser.app, '/api/admin/sign-in', { username: 'owner', password: 'a' })).statusCode).toBe(401);
      expect((await post(byUser.app, '/api/admin/sign-in', { username: 'owner', password: 'b' })).statusCode).toBe(401);
      const third = await post(byUser.app, '/api/admin/sign-in', { username: 'owner', password: 'correct horse' });
      expect(third.statusCode).toBe(429);
      expect(third.json().code).toBe('rate_limited');

      const byIp = await setup({ rateLimits: new AuthRateLimits({ ...RATE_LIMITS, adminSignInPerIp: { limit: 1, windowMs: 60_000 } }) });
      expect((await post(byIp.app, '/api/admin/sign-in', { username: 'a', password: 'a' })).statusCode).toBe(401);
      expect((await post(byIp.app, '/api/admin/sign-in', { username: 'b', password: 'b' })).statusCode).toBe(429);
    });
  });

  describe('users', () => {
    it('lists registered users and guests with their stats', async () => {
      const { app, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      await repos.users.createGuest({ displayName: 'Gus', now: NOW });
      const room = await repos.rooms.create({ visibility: 'solo', seatCount: 2, rules: {}, now: NOW });
      const person = await repos.rooms.addPlayer({ roomId: room.id, userId: ann.id, kind: 'human', displayName: 'Ann', now: NOW });
      const game = await repos.games.create({ roomId: room.id, seed: 1, seats: [{ seatId: 'seat-1', roomPlayerId: person.id, name: 'Ann', kind: 'human' }], rules: {}, buildId: 'b', now: NOW });
      await repos.games.update(game.id, { status: 'finished', result: { endedAt: 1, winningSeatIds: ['seat-1'], losingSeatIds: [] }, finishedAt: NOW });
      await repos.games.saveSeatResults([{ gameId: game.id, seatId: 'seat-1', userId: ann.id, mainGeneralId: null, deputyGeneralId: null, kingdom: 'Wei', allegiance: 'kingdom', eliminated: false, won: true }]);

      const res = await get(app, '/api/admin/users', { sgs_admin: await signIn(app) });
      expect(res.statusCode).toBe(200);
      const { users } = res.json() as AdminUsersResponse;
      const byName = Object.fromEntries(users.map((u) => [u.displayName, u]));
      expect(byName['Ann']).toMatchObject({ kind: 'registered', email: 'ann@example.com', games: 1, wins: 1, losses: 0, winRate: 1 });
      expect(byName['Gus']).toMatchObject({ kind: 'guest', email: null, games: 0, wins: 0, winRate: null });
      expect(JSON.stringify(users)).not.toContain('passwordHash');
    });

    it('answers 401 without the admin cookie, with an unknown one, and with only a player session (Review Focus 2)', async () => {
      const { app } = await setup();
      const signUp = await post(app, '/api/auth/signup', { email: 'ann@example.com', password: 'secret-pass', displayName: 'Ann' });
      const player = signUp.cookies.find((c) => c.name === 'sgs_session')!.value;
      for (const cookies of [{}, { sgs_admin: 'unknown' }, { sgs_session: player }] as Record<string, string>[]) {
        const res = await get(app, '/api/admin/users', cookies);
        expect(res.statusCode).toBe(401);
        expect(res.json().code).toBe('not_signed_in');
      }
    });
  });

  describe('sign-out', () => {
    it('ends the session and clears the cookie (Review Focus 4)', async () => {
      const { app } = await setup();
      const token = await signIn(app);
      const res = await post(app, '/api/admin/sign-out', {}, { sgs_admin: token });
      expect(res.statusCode).toBe(204);
      expect(res.cookies.find((c) => c.name === 'sgs_admin')?.value).toBe('');
      expect((await get(app, '/api/admin/users', { sgs_admin: token })).statusCode).toBe(401);
    });

    it('clears the cookie of a session that has expired', async () => {
      const { app } = await setup();
      const res = await get(app, '/api/admin/users', { sgs_admin: 'stale' });
      expect(res.statusCode).toBe(401);
      expect(res.cookies.find((c) => c.name === 'sgs_admin')?.value).toBe('');
    });
  });
});
