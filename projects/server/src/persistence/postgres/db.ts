import { Kysely, PostgresDialect } from 'kysely';
import { Client, ClientConfig, Pool, PoolConfig } from 'pg';
import { Database } from './schema';

// Without a timeout an unreachable Postgres makes the start-up migration wait forever,
// so the server never listens and logs nothing.
export const CONNECT_TIMEOUT_MS = 15_000;

// How long one query may take. Without a limit, a connection that stays open but stops answering holds its query
// (and the room waiting for it) for many minutes, while /health still answers. Migrations run under it too.
export const QUERY_TIMEOUT_MS = 30_000;

// With `ssl` the connection is encrypted but the certificate chain is not verified: the
// Supabase pooler's chain is not in Node's trust store. Do not put `sslmode` in the URL,
// because `pg` lets the URL override this option.
export function poolConfig(url: string, ssl: boolean): PoolConfig {
  const base = { connectionString: url, connectionTimeoutMillis: CONNECT_TIMEOUT_MS };
  return ssl ? { ...base, ssl: { rejectUnauthorized: false } } : base;
}

// A client that closes its connection when a query takes too long, which fails the query. pg's own `query_timeout`
// fails the query but leaves the connection in the pool, where the next query would wait behind the lost one.
function clientWithTimeout(queryTimeoutMs: number): new (config?: string | ClientConfig) => Client {
  const query = Client.prototype.query as (this: Client, ...args: unknown[]) => unknown;
  class TimedClient extends Client {}
  TimedClient.prototype.query = function (this: Client, ...args: unknown[]) {
    const result = query.apply(this, args);
    if (!(result instanceof Promise)) return result;
    const timer = setTimeout(() => {
      console.error(`Postgres query got no answer in ${queryTimeoutMs} ms: closing its connection`);
      this.end().catch(logConnectionError);
    }, queryTimeoutMs);
    return result.finally(() => clearTimeout(timer));
  } as typeof Client.prototype.query;
  return TimedClient;
}

// Only the stack: the error carries the whole client.
function logConnectionError(err: Error): void {
  console.error('Postgres connection error', err.stack);
}

export function createDb(url: string, ssl = false, queryTimeoutMs = QUERY_TIMEOUT_MS): Kysely<Database> {
  const pool = new Pool({ ...poolConfig(url, ssl), Client: clientWithTimeout(queryTimeoutMs) });
  // A connection that fails (the network, Postgres restarting) emits 'error', and an 'error' event nobody handles ends
  // the process. The pool listens only while a connection is idle, so each one gets its own listener for when it is in
  // use; the query it was running is rejected as well. The pool drops the connection and opens another when needed.
  pool.on('connect', (client) => client.on('error', logConnectionError));
  // The same errors of idle connections, already logged by the listener above; without a listener the pool would throw.
  pool.on('error', () => undefined);
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}
