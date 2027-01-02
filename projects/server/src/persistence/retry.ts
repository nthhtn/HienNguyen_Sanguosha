// The waits between tries: 1 s, doubling up to this.
const FIRST_WAIT_MS = 1000;
const MAX_WAIT_MS = 15_000;
// How long to keep trying in all. Well inside the 15 minutes Render allows a service to start.
const GIVE_UP_AFTER_MS = 5 * 60_000;

const NETWORK_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN']);
// Postgres: connection exceptions (class 08), too many connections, and shutting down, crashed or starting up.
const POSTGRES_CODES = /^(08...|53300|57P0[123])$/;
// What pg and its pool say, without a code, when a connection closes or cannot be opened in time.
const CONNECTION_MESSAGES = /^(Connection terminated|timeout exceeded when trying to connect)/;

// Whether the error says the database cannot be reached now, so the same work may succeed later.
// A wrong password or a failing migration is not one.
export function isUnreachable(err: unknown): boolean {
  const { code, message } = (err ?? {}) as { code?: unknown; message?: unknown };
  if (typeof code === 'string') return NETWORK_CODES.has(code) || POSTGRES_CODES.test(code);
  return typeof message === 'string' && CONNECTION_MESSAGES.test(message);
}

export interface RetryOptions {
  log: (message: string) => void;
  giveUpAfterMs?: number;
  wait?: (ms: number) => Promise<void>;
}

// Runs `work`, again and again while the database cannot be reached. Any other error, and the last one
// once the waits add up to `giveUpAfterMs`, is thrown.
export async function retryWhileUnreachable<T>(work: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { log, giveUpAfterMs = GIVE_UP_AFTER_MS, wait = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)) } = options;
  let waited = 0;
  for (let waitMs = FIRST_WAIT_MS; ; waitMs = Math.min(waitMs * 2, MAX_WAIT_MS)) {
    try {
      return await work();
    } catch (err) {
      if (!isUnreachable(err) || waited + waitMs > giveUpAfterMs) throw err;
      log(`Database unreachable (${(err as Error).message}): trying again in ${waitMs / 1000} s`);
    }
    await wait(waitMs);
    waited += waitMs;
  }
}
