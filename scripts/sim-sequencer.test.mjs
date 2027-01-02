// Proves that the CI jobs together run every sim spec, each exactly once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = fileURLToPath(new URL('..', import.meta.url));
const SimSequencer = createRequire(import.meta.url)('./sim-sequencer.cjs');

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
const groups = JSON.parse(/^ +group: (\[.*\])$/m.exec(workflow)[1]);

async function list(command, ...args) {
  const { stdout } = await promisify(execFile)(command, [...args, '--listTests'], { cwd: root });
  return stdout.split('\n').filter((line) => line.endsWith('.spec.ts'));
}

test('the matrix in ci.yml numbers its groups 1, 2, 3…', () => {
  assert.deepEqual(
    groups,
    groups.map((_, i) => i + 1),
  );
});

test('the short specs and the long groups together are exactly the sim specs jest finds', async () => {
  // Both sets come from the commands CI runs, the whole list from plain jest.
  const long = (group) =>
    list('npm', 'run', 'test:sim:long', '--', `--shard=${group}/${groups.length}`);
  const [all, short, ...split] = await Promise.all([
    list('npx', 'jest', '--selectProjects', 'sim'),
    list('npm', 'run', 'test:sim:short', '--'),
    ...groups.map(long),
  ]);
  assert.ok(all.length > 0);
  assert.ok(short.length > 0);
  assert.deepEqual([short, ...split].flat().sort(), all.sort());
  const names = (files) => files.map((f) => f.replace(/.*\/|\.spec\.ts$/g, '')).join(', ');
  console.log(`short: ${names(short)}`);
  split.forEach((files, i) => console.log(`long ${groups[i]}: ${names(files)}`));
});

test('a spec with no recorded duration still lands in one group', () => {
  const tests = ['okf2014', 'brandNew', 'god', 'anotherNew'].map((name) => ({
    path: `/sim/${name}.spec.ts`,
  }));
  const sequencer = new SimSequencer({});
  const split = [1, 2, 3].flatMap((shardIndex) =>
    sequencer.shard(tests, { shardIndex, shardCount: 3 }),
  );
  assert.deepEqual(split.map((t) => t.path).sort(), tests.map((t) => t.path).sort());
});
