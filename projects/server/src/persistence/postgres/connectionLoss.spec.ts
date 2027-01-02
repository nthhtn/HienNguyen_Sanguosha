import { Kysely, sql } from 'kysely';
import { loadConfig } from '../../config';
import { createServer } from '../../server';
import { createDb } from './db';
import { FlakyProxy, startFlakyProxy } from './flakyProxy';
import { Database } from './schema';
import { createTestDatabase } from './testDatabase';

// Needs a running Postgres: `npm run db:up`, then `npm run test:db`.
const adminUrl = process.env['TEST_DATABASE_URL'];
const describeWithDb = adminUrl ? describe : describe.skip;

// An 'error' event nobody handles is an uncaught exception, which would end the server; Jest fails the test for it.
describeWithDb('A database connection that fails', () => {
  let proxy: FlakyProxy;
  let db: Kysely<Database>;
  let logged: jest.SpyInstance;
  const sleep = (seconds: number) => sql`SELECT pg_sleep(${seconds})`.execute(db);
  const answer = async () => (await sql<{ x: number }>`SELECT 1 AS x`.execute(db)).rows;
  const open = async (queryTimeoutMs?: number) => {
    proxy = await startFlakyProxy(adminUrl!);
    db = createDb(proxy.urlFor(adminUrl!), false, queryTimeoutMs);
    await answer();
  };

  beforeEach(() => {
    logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await db.destroy();
    await proxy.close();
    logged.mockRestore();
  });

  it('fails only the query it was running when the network drops, and the next query works', async () => {
    await open();
    const running = sleep(5);
    setTimeout(() => proxy.reset(), 200);
    await expect(running).rejects.toThrow();
    expect(await answer()).toEqual([{ x: 1 }]);
    expect(logged).toHaveBeenCalled();
  });

  it('fails only the transaction it was in when Postgres closes it, and the next query works', async () => {
    await open();
    const transaction = db.transaction().execute(async (tx) => {
      const { rows } = await sql<{ pid: number }>`SELECT pg_backend_pid() AS pid`.execute(tx);
      setTimeout(() => void sql`SELECT pg_terminate_backend(${rows[0].pid}::int)`.execute(db), 200);
      await sql`SELECT pg_sleep(5)`.execute(tx);
    });
    await expect(transaction).rejects.toThrow();
    // The socket closes just after the query has failed.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await answer()).toEqual([{ x: 1 }]);
  });

  it('gives up on a query that gets no answer, and does not use its connection again', async () => {
    await open(500);
    proxy.stall(true);
    await expect(sleep(0)).rejects.toThrow();
    // Only a new connection works: whatever the old one was sent is lost.
    proxy.stall(false);
    expect(await answer()).toEqual([{ x: 1 }]);
  }, 5000);

  it('gives up on a transaction that gets no answer', async () => {
    await open(500);
    await expect(
      db.transaction().execute(async (tx) => {
        proxy.stall(true);
        await sql`SELECT 1`.execute(tx);
      })
    ).rejects.toThrow();
    proxy.stall(false);
    expect(await answer()).toEqual([{ x: 1 }]);
  }, 5000);
});

describeWithDb('Starting the server while the database is unreachable', () => {
  it('waits for the database, then starts', async () => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const test = await createTestDatabase(adminUrl!);
    // Take a free port, and leave it closed until the server has tried it.
    const probe = await startFlakyProxy(test.url);
    const url = probe.urlFor(test.url);
    await probe.close();
    const starting = createServer(loadConfig({ DATABASE_URL: url }), { logger: false });
    starting.catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const proxy = await startFlakyProxy(test.url, Number(new URL(url).port));
    try {
      const server = await starting;
      expect((await server.app.inject({ method: 'GET', url: '/health' })).statusCode).toBe(200);
      await server.close();
    } finally {
      await proxy.close();
      await test.drop();
      logged.mockRestore();
    }
  }, 15_000);
});
