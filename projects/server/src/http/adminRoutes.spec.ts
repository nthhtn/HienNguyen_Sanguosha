import { FastifyInstance } from 'fastify';
import type { AdminGeneralNames, AdminGeneralsResponse, AdminModesResponse, AdminProfile, AdminUserGames, AdminUsersResponse } from 'protocol';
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
  const rooms = new RoomService({ repos, seatLimits: { min: 2, max: 6 }, production: false });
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

  describe('per-user detail', () => {
    const UNKNOWN = '00000000-0000-4000-8000-000000000000';

    // A finished game in which `userId` won on seat-1, with a deck, in a room of the given visibility.
    async function seedGame(repos: Awaited<ReturnType<typeof setup>>['repos'], userId: string, visibility: 'open' | 'solo', deck?: string) {
      const room = await repos.rooms.create({ visibility, seatCount: 2, rules: {}, now: NOW });
      const person = await repos.rooms.addPlayer({ roomId: room.id, userId, kind: 'human', displayName: 'Ann', now: NOW });
      const game = await repos.games.create({ roomId: room.id, seed: 1, seats: [{ seatId: 'seat-1', roomPlayerId: person.id, name: 'Ann', kind: 'human' }], rules: deck ? { deck } : {}, buildId: 'b', now: NOW });
      await repos.games.update(game.id, { status: 'finished', result: { endedAt: 1, winningSeatIds: ['seat-1'], losingSeatIds: [] }, finishedAt: NOW });
      await repos.games.saveSeatResults([{ gameId: game.id, seatId: 'seat-1', userId, mainGeneralId: 'cao-cao', deputyGeneralId: null, kingdom: 'Wei', allegiance: 'kingdom', eliminated: false, won: true }]);
      return game;
    }

    it("answers a registered user's stats, a guest's too, and follows ?mode", async () => {
      const { app, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      const gus = await repos.users.createGuest({ displayName: 'Gus', now: NOW });
      await seedGame(repos, ann.id, 'solo', 'identity');
      await seedGame(repos, ann.id, 'open');
      await seedGame(repos, gus.id, 'open');
      const cookies = { sgs_admin: await signIn(app) };
      const all = (await get(app, `/api/admin/users/${ann.id}/profile`, cookies)).json() as AdminProfile;
      expect(all).toMatchObject({ displayName: 'Ann', mode: 'all', totals: { games: 2, wins: 2 } });
      expect(all.byMode.map((m) => m.deck)).toEqual(['identity', 'kingdomWars']);
      expect(all.allGenerals).toEqual([{ generalId: 'cao-cao', games: 2, wins: 2, losses: 0, winRate: 1 }]);
      const solo = (await get(app, `/api/admin/users/${ann.id}/profile?mode=solo`, cookies)).json() as AdminProfile;
      expect(solo).toMatchObject({ mode: 'solo', totals: { games: 1 } });
      const guest = await get(app, `/api/admin/users/${gus.id}/profile`, cookies);
      expect(guest.statusCode).toBe(200);
      expect((guest.json() as AdminProfile).totals.games).toBe(1);
    });

    it('answers 404 for an unknown id and for a malformed one, and 400 for an unknown mode (Review Focus 1)', async () => {
      const { app, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      const cookies = { sgs_admin: await signIn(app) };
      for (const url of [`/api/admin/users/${UNKNOWN}/profile`, '/api/admin/users/not-a-uuid/profile', `/api/admin/users/${UNKNOWN}/games`, '/api/admin/users/not-a-uuid/games']) {
        const res = await get(app, url, cookies);
        expect(res.statusCode).toBe(404);
        expect(res.json().code).toBe('not_found');
      }
      const bad = await get(app, `/api/admin/users/${ann.id}/profile?mode=nope`, cookies);
      expect(bad.statusCode).toBe(400);
      expect(bad.json().code).toBe('invalid_body');
    });

    it("answers a user's finished games, and an empty list for a user with none (Review Focus 2)", async () => {
      const { app, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      const gus = await repos.users.createGuest({ displayName: 'Gus', now: NOW });
      const game = await seedGame(repos, ann.id, 'open', 'identity');
      const cookies = { sgs_admin: await signIn(app) };
      const { games } = (await get(app, `/api/admin/users/${ann.id}/games`, cookies)).json() as AdminUserGames;
      expect(games).toEqual([expect.objectContaining({ gameId: game.id, deck: 'identity', outcome: 'win', yourSeat: 'seat-1', mainGeneralId: 'cao-cao' })]);
      expect((await get(app, `/api/admin/users/${gus.id}/games`, cookies)).json()).toEqual({ games: [] });
      const body = (await get(app, `/api/admin/users/${ann.id}/games`, cookies)).body;
      expect(body).not.toContain('ann@example.com');
      expect(body).not.toContain('passwordHash');
    });

    it('answers 401 without the admin cookie, with a player session only, and with an unknown admin cookie (Review Focus 5)', async () => {
      const { app, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      const signUp = await post(app, '/api/auth/signup', { email: 'bo@example.com', password: 'secret-pass', displayName: 'Bo' });
      const player = signUp.cookies.find((c) => c.name === 'sgs_session')!.value;
      for (const url of [`/api/admin/users/${ann.id}/profile`, `/api/admin/users/${ann.id}/games`]) {
        for (const cookies of [{}, { sgs_admin: 'unknown' }, { sgs_session: player }] as Record<string, string>[]) {
          const res = await get(app, url, cookies);
          expect(res.statusCode).toBe(401);
          expect(res.json().code).toBe('not_signed_in');
        }
      }
    });

    it('is not there when no admin is configured', async () => {
      const { app } = await setup({ admin: false });
      expect((await get(app, `/api/admin/users/${UNKNOWN}/profile`)).statusCode).toBe(404);
      expect((await get(app, `/api/admin/users/${UNKNOWN}/games`)).statusCode).toBe(404);
    });
  });

  describe('general names', () => {
    it('answers the names with the admin cookie', async () => {
      const { app } = await setup();
      const res = await get(app, '/api/admin/general-names', { sgs_admin: await signIn(app) });
      expect(res.statusCode).toBe(200);
      expect((res.json() as AdminGeneralNames).names['cao-cao']).toMatchObject({ en: 'Cao Cao', vi: 'Tào Tháo', image: expect.stringMatching(/^\/images\//) });
    });

    it('answers 401 without the cookie, with an unknown one and with a player session only', async () => {
      const { app } = await setup();
      const signUp = await post(app, '/api/auth/signup', { email: 'bo@example.com', password: 'secret-pass', displayName: 'Bo' });
      const player = signUp.cookies.find((c) => c.name === 'sgs_session')!.value;
      for (const cookies of [{}, { sgs_admin: 'unknown' }, { sgs_session: player }] as Record<string, string>[]) {
        const res = await get(app, '/api/admin/general-names', cookies);
        expect(res.statusCode).toBe(401);
        expect(res.json().code).toBe('not_signed_in');
      }
    });

    it('is not there when no admin is configured', async () => {
      const { app } = await setup({ admin: false });
      expect((await get(app, '/api/admin/general-names')).statusCode).toBe(404);
    });
  });

  describe('totals across all users', () => {
    // A finished one-human game in which `userId` won on seat-1 with cao-cao.
    async function seed(repos: Awaited<ReturnType<typeof setup>>['repos'], userId: string, visibility: 'open' | 'solo', deck?: string) {
      const room = await repos.rooms.create({ visibility, seatCount: 2, rules: {}, now: NOW });
      const person = await repos.rooms.addPlayer({ roomId: room.id, userId, kind: 'human', displayName: 'P', now: NOW });
      const game = await repos.games.create({ roomId: room.id, seed: 1, seats: [{ seatId: 'seat-1', roomPlayerId: person.id, name: 'P', kind: 'human' }], rules: deck ? { deck } : {}, buildId: 'b', now: NOW });
      await repos.games.update(game.id, { status: 'finished', result: { endedAt: 1, winningSeatIds: ['seat-1'], losingSeatIds: [] }, finishedAt: NOW });
      await repos.games.saveSeatResults([{ gameId: game.id, seatId: 'seat-1', userId, mainGeneralId: 'cao-cao', deputyGeneralId: null, kingdom: 'Wei', allegiance: 'kingdom', eliminated: false, won: true }]);
    }

    it('answers the Generals and the modes with the admin cookie, and follows ?mode', async () => {
      const { app, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      const gus = await repos.users.createGuest({ displayName: 'Gus', now: NOW });
      await seed(repos, ann.id, 'solo', 'identity');
      await seed(repos, gus.id, 'open');
      const cookies = { sgs_admin: await signIn(app) };
      const generals = (await get(app, '/api/admin/generals', cookies)).json() as AdminGeneralsResponse;
      expect(generals).toEqual({ mode: 'all', generals: [{ generalId: 'cao-cao', players: 2, games: 2, wins: 2, losses: 0, winRate: 1 }] });
      const modes = (await get(app, '/api/admin/modes', cookies)).json() as AdminModesResponse;
      expect(modes.modes.map((m) => [m.deck, m.games, m.players])).toEqual([['identity', 1, 1], ['kingdomWars', 1, 1]]);
      const solo = (await get(app, '/api/admin/generals?mode=solo', cookies)).json() as AdminGeneralsResponse;
      expect(solo).toMatchObject({ mode: 'solo', generals: [{ players: 1, games: 1 }] });
      expect(((await get(app, '/api/admin/modes?mode=online', cookies)).json() as AdminModesResponse).modes.map((m) => m.deck)).toEqual(['kingdomWars']);
    });

    it('answers 400 for a bad mode', async () => {
      const { app } = await setup();
      const cookies = { sgs_admin: await signIn(app) };
      for (const url of ['/api/admin/generals?mode=nope', '/api/admin/modes?mode=nope']) {
        const res = await get(app, url, cookies);
        expect(res.statusCode).toBe(400);
        expect(res.json().code).toBe('invalid_body');
      }
    });

    it('answers 401 without the cookie, with an unknown one and with a player session only', async () => {
      const { app } = await setup();
      const signUp = await post(app, '/api/auth/signup', { email: 'bo@example.com', password: 'secret-pass', displayName: 'Bo' });
      const player = signUp.cookies.find((c) => c.name === 'sgs_session')!.value;
      for (const url of ['/api/admin/generals', '/api/admin/modes']) {
        for (const cookies of [{}, { sgs_admin: 'unknown' }, { sgs_session: player }] as Record<string, string>[]) {
          const res = await get(app, url, cookies);
          expect(res.statusCode).toBe(401);
          expect(res.json().code).toBe('not_signed_in');
        }
      }
    });

    it('is not there when no admin is configured', async () => {
      const { app } = await setup({ admin: false });
      expect((await get(app, '/api/admin/generals')).statusCode).toBe(404);
      expect((await get(app, '/api/admin/modes')).statusCode).toBe(404);
    });
  });
});
