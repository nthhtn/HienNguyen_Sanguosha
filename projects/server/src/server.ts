import { AdminService } from './admin/adminService';
import { GameHistory } from './game/history';
import { FastifyInstance } from 'fastify';
import { AccountService } from './auth/accounts';
import { seedDevAccount } from './auth/devAccount';
import { createGoogleClient } from './auth/google';
import { AuthRateLimits } from './auth/rateLimits';
import { buildContentRegistry, guozhanMaxSeats } from 'content';
import { MIN_SEATS } from 'protocol';
import { ServerConfig } from './config';
import { buildApp } from './http/app';
import { ConsoleMailer } from './mail/mailer';
import { createMemoryRepositories } from './persistence/memory/memoryRepositories';
import { migrateToLatest } from './persistence/migrate';
import { createDb } from './persistence/postgres/db';
import { createPostgresRepositories } from './persistence/postgres/postgresRepositories';
import { Repositories } from './persistence/repositories';
import { retryWhileUnreachable } from './persistence/retry';
import { backfillSeatResults } from './profile/backfill';
import { ProfileService } from './profile/profileService';
import { ROOM_TICK_MS, RoomService } from './rooms/roomService';

const HOUSEKEEPING_MS = 60 * 60_000;

export interface RunningServer {
  app: FastifyInstance;
  close(): Promise<void>;
}

// Everything the process runs, wired from config: the store (Postgres,
// migrated on start, or in memory), accounts, rooms (restored from the store,
// running games included, rebuilt from their stored actions), the HTTP app,
// the room tick every 5 s, and an hourly clean-up of rate-limit windows, idle
// guests, and dead sessions and reset tokens. `seedDevAccount` adds the local
// development account (player@sgs.com). Closing stops the game timers
// first, then the HTTP app and the store.
export async function createServer(config: ServerConfig, options: { logger?: boolean; seedDevAccount?: boolean } = {}): Promise<RunningServer> {
  const store = await openStore(config.databaseUrl, config.databaseSsl);
  const accounts = new AccountService({ repos: store.repos, mailer: new ConsoleMailer(), publicOrigin: config.publicOrigin });
  if (options.seedDevAccount) await seedDevAccount(accounts);
  const rateLimits = new AuthRateLimits();
  const registry = buildContentRegistry();
  const rooms = new RoomService({
    repos: store.repos,
    seatLimits: { min: MIN_SEATS, max: guozhanMaxSeats(registry) },
    production: config.production,
    registry,
    buildId: config.buildId,
    logError: (err, message) => app.log.error(err, message),
  });
  const app = await buildApp({
    accounts,
    rooms,
    history: new GameHistory(store.repos),
    profile: new ProfileService({ repos: store.repos }),
    admin: config.admin ? new AdminService({ ...config.admin, repos: store.repos }) : null,
    google: config.google ? createGoogleClient({ ...config.google, redirectUri: `${config.publicOrigin}/api/auth/google/callback` }) : null,
    publicOrigin: config.publicOrigin,
    production: config.production,
    cookieSecure: config.cookieSecure,
    staticDir: config.staticDir,
    adminStaticDir: config.adminStaticDir,
    trustProxy: config.trustProxy,
    rateLimits,
    logger: options.logger ?? true,
  });
  // After the app, whose logger `logError` writes to: a room that fails to restore must not stop the start.
  await rooms.restore();
  // Old games get their seat results in the background; a failure only means they are tried again at the next start.
  void backfillSeatResults({ repos: store.repos, registry, log: (message, err) => app.log.error(err, message) }).catch((err: unknown) => app.log.error(err, 'Filling in seat results failed'));

  const housekeeping = setInterval(() => {
    rateLimits.prune(Date.now());
    accounts.purgeIdleGuests().catch((err: unknown) => app.log.error(err, 'Purging idle guests failed'));
    accounts.purgeExpired().catch((err: unknown) => app.log.error(err, 'Purging expired sessions and reset tokens failed'));
  }, HOUSEKEEPING_MS);
  housekeeping.unref();

  const roomTick = setInterval(() => void rooms.tick(), ROOM_TICK_MS);
  roomTick.unref();

  return {
    app,
    close: async () => {
      clearInterval(roomTick);
      clearInterval(housekeeping);
      await rooms.stop();
      await app.close();
      await store.close();
    },
  };
}

async function openStore(databaseUrl: string | null, databaseSsl: boolean): Promise<{ repos: Repositories; close(): Promise<void> }> {
  if (!databaseUrl) return { repos: createMemoryRepositories(), close: async () => undefined };
  const db = createDb(databaseUrl, databaseSsl);
  // A database that is briefly away (restarting, or the network) must not stop the start.
  await retryWhileUnreachable(() => migrateToLatest(db), { log: (message) => console.error(message) });
  return { repos: createPostgresRepositories(db), close: () => db.destroy() };
}
