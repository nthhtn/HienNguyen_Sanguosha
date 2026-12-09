import { hashPassword } from '../auth/password';
import type { GameSeat } from '../persistence/records';
import { ProfileService } from '../profile/profileService';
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

  describe('per-user stats', () => {
    const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);

    // A finished two-seat game with the user on seat-1; `won` decides who won.
    async function play(repos: ReturnType<typeof createMemoryRepositories>, userId: string, options: { visibility: 'open' | 'solo'; at: number; won: boolean | null; deck?: string; main?: string | null; otherUserId?: string }) {
      const room = await repos.rooms.create({ visibility: options.visibility, seatCount: 2, rules: {}, now: NOW });
      const person = await repos.rooms.addPlayer({ roomId: room.id, userId, kind: 'human', displayName: 'Ann', now: NOW });
      const other = await repos.rooms.addPlayer({ roomId: room.id, userId: options.otherUserId ?? null, kind: options.otherUserId ? 'human' : 'bot', displayName: 'Rival', now: NOW });
      const seats: GameSeat[] = [
        { seatId: 'seat-0', roomPlayerId: other.id, name: 'Rival', kind: options.otherUserId ? 'human' : 'bot' },
        { seatId: 'seat-1', roomPlayerId: person.id, name: 'Ann', kind: 'human' },
      ];
      const game = await repos.games.create({ roomId: room.id, seed: 1, seats, rules: options.deck ? { deck: options.deck } : {}, buildId: 'b', now: NOW });
      const result = options.won === null ? { endedAt: 1, winningSeatIds: [], losingSeatIds: [] } : { endedAt: 1, winningSeatIds: [options.won ? 'seat-1' : 'seat-0'], losingSeatIds: [options.won ? 'seat-0' : 'seat-1'] };
      await repos.games.update(game.id, { status: 'finished', result, finishedAt: minutes(options.at) });
      await repos.games.saveSeatResults([{ gameId: game.id, seatId: 'seat-1', userId, mainGeneralId: options.main === undefined ? 'cao-cao' : options.main, deputyGeneralId: null, kingdom: 'Wei', allegiance: 'kingdom', eliminated: options.won === false, won: options.won }]);
      return game;
    }

    it('lists the new columns, and a user with no games has all zeros', async () => {
      const { admin, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      const gus = await repos.users.createGuest({ displayName: 'Gus', now: NOW });
      await play(repos, ann.id, { visibility: 'solo', at: 1, won: true });
      await play(repos, ann.id, { visibility: 'open', at: 2, won: true });
      await play(repos, ann.id, { visibility: 'open', at: 3, won: false });
      await play(repos, ann.id, { visibility: 'open', at: 4, won: null });
      await play(repos, ann.id, { visibility: 'open', at: 5, won: true });
      const rows = Object.fromEntries((await admin.listUsers()).map((r) => [r.displayName, r]));
      expect(rows['Ann']).toMatchObject({ games: 5, wins: 3, losses: 1, noResult: 1, soloGames: 1, onlineGames: 4, currentStreak: 1, bestStreak: 2, eliminated: 1 });
      expect(rows['Gus']).toMatchObject({ id: gus.id, games: 0, wins: 0, losses: 0, noResult: 0, soloGames: 0, onlineGames: 0, currentStreak: 0, bestStreak: 0, winRate: null });
    });

    it("returns a user's stats, a guest's too, and null for an unknown id", async () => {
      const { admin, repos } = await setup();
      const gus = await repos.users.createGuest({ displayName: 'Gus', now: NOW });
      await play(repos, gus.id, { visibility: 'solo', at: 1, won: true, deck: 'identity' });
      const profile = await admin.userProfile(gus.id, 'all');
      expect(profile).toMatchObject({ displayName: 'Gus', totals: { games: 1, wins: 1 }, byMode: [{ deck: 'identity', games: 1 }], allGenerals: [{ generalId: 'cao-cao', games: 1 }] });
      expect(await admin.userProfile('00000000-0000-4000-8000-000000000000', 'all')).toBeNull();
      expect(await admin.userGames('00000000-0000-4000-8000-000000000000')).toBeNull();
    });

    it("equals the player's own Profile for the same user and mode (parity)", async () => {
      const { admin, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      await play(repos, ann.id, { visibility: 'solo', at: 1, won: true });
      await play(repos, ann.id, { visibility: 'open', at: 2, won: false, main: 'liu-bei' });
      for (const mode of ['all', 'solo', 'online'] as const) {
        const { byMode, allGenerals, ...shared } = (await admin.userProfile(ann.id, mode))!;
        expect(shared).toEqual(await new ProfileService({ repos }).stats(ann, mode));
        expect(byMode.length + allGenerals.length).toBeGreaterThan(0);
      }
    });

    it("lists a user's finished games newest first, with a game that has no seat result row", async () => {
      const { admin, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      const older = await play(repos, ann.id, { visibility: 'open', at: 1, won: true });
      const newer = await play(repos, ann.id, { visibility: 'open', at: 2, won: false, main: 'liu-bei' });
      const room = await repos.rooms.create({ visibility: 'open', seatCount: 2, rules: {}, now: NOW });
      const person = await repos.rooms.addPlayer({ roomId: room.id, userId: ann.id, kind: 'human', displayName: 'Ann', now: NOW });
      const bare = await repos.games.create({ roomId: room.id, seed: 1, seats: [{ seatId: 'seat-1', roomPlayerId: person.id, name: 'Ann', kind: 'human' }], rules: {}, buildId: 'b', now: NOW });
      await repos.games.update(bare.id, { status: 'finished', result: { endedAt: 1, winningSeatIds: ['seat-1'], losingSeatIds: [] }, finishedAt: minutes(3) });
      const { games } = (await admin.userGames(ann.id))!;
      expect(games.map((g) => g.gameId)).toEqual([bare.id, newer.id, older.id]);
      expect(games.map((g) => [g.outcome, g.mainGeneralId])).toEqual([['win', null], ['loss', 'liu-bei'], ['win', 'cao-cao']]);
    });

    it("totals the Generals and the modes over every user's seat results, guests included, and follows the mode", async () => {
      const { admin, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: NOW });
      const gus = await repos.users.createGuest({ displayName: 'Gus', now: NOW });
      await play(repos, ann.id, { visibility: 'solo', at: 1, won: true });
      await play(repos, ann.id, { visibility: 'open', at: 2, won: false, deck: 'identity' });
      await play(repos, gus.id, { visibility: 'open', at: 3, won: true });
      const generals = await admin.generalTotals('all');
      expect(generals).toEqual({ mode: 'all', generals: [{ generalId: 'cao-cao', players: 2, games: 3, wins: 2, losses: 1, winRate: 2 / 3 }] });
      const modes = await admin.modeTotals('all');
      expect(modes.modes.map((m) => [m.deck, m.games, m.players])).toEqual([['kingdomWars', 2, 2], ['identity', 1, 1]]);
      const solo = await admin.generalTotals('solo');
      expect(solo.generals).toEqual([{ generalId: 'cao-cao', players: 1, games: 1, wins: 1, losses: 0, winRate: 1 }]);
      expect((await admin.modeTotals('online')).modes.map((m) => m.deck)).toEqual(['identity', 'kingdomWars']);
    });

    it("carries no email, password hash or user id of another player in a user's games", async () => {
      const { admin, repos } = await setup();
      const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'secret-hash', displayName: 'Ann', now: NOW });
      const rival = await repos.users.createRegistered({ email: 'rival@example.com', passwordHash: 'rival-hash', displayName: 'Rival', now: NOW });
      await play(repos, ann.id, { visibility: 'open', at: 1, won: true, otherUserId: rival.id });
      const json = JSON.stringify(await admin.userGames(ann.id));
      for (const secret of ['rival@example.com', 'ann@example.com', 'secret-hash', 'rival-hash', rival.id, ann.id]) expect(json).not.toContain(secret);
    });
  });
});
