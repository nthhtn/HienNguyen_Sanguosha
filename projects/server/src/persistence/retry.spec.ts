import { isUnreachable, retryWhileUnreachable } from './retry';

const refused = () => Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });

function setup(failures: unknown[]) {
  const waits: number[] = [];
  const log = jest.fn();
  let calls = 0;
  const work = async () => {
    calls += 1;
    if (failures.length > 0) throw failures.shift();
    return 'ready';
  };
  const run = (giveUpAfterMs?: number) => retryWhileUnreachable(work, { log, wait: async (ms) => void waits.push(ms), ...(giveUpAfterMs === undefined ? {} : { giveUpAfterMs }) });
  return { run, waits, log, calls: () => calls };
}

describe('retryWhileUnreachable', () => {
  it('tries again, waiting longer each time up to 15 s, until the database answers', async () => {
    const { run, waits, log } = setup(Array.from({ length: 6 }, refused));
    await expect(run()).resolves.toBe('ready');
    expect(waits).toEqual([1000, 2000, 4000, 8000, 15_000, 15_000]);
    expect(log).toHaveBeenCalledTimes(6);
  });

  it('gives up with the last error once it has waited long enough', async () => {
    const { run, waits } = setup(Array.from({ length: 50 }, refused));
    await expect(run(5000)).rejects.toThrow('ECONNREFUSED');
    expect(waits).toEqual([1000, 2000]);
  });

  it('fails at once on an error that waiting cannot fix', async () => {
    const { run, calls } = setup([Object.assign(new Error('password authentication failed'), { code: '28P01' })]);
    await expect(run()).rejects.toThrow('password');
    expect(calls()).toBe(1);
  });
});

describe('isUnreachable', () => {
  it.each(['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', '57P03', '57P01', '53300', '08006'])('is true for %s', (code) => {
    expect(isUnreachable(Object.assign(new Error('x'), { code }))).toBe(true);
  });

  it.each(['Connection terminated unexpectedly', 'Connection terminated due to connection timeout', 'timeout exceeded when trying to connect'])('is true for pg’s "%s", which has no code', (message) => {
    expect(isUnreachable(new Error(message))).toBe(true);
  });

  it('is false for a failing migration', () => {
    expect(isUnreachable(Object.assign(new Error('relation exists'), { code: '42P07' }))).toBe(false);
  });
});
