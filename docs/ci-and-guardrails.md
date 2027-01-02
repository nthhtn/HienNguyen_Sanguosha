# CI and guardrails

How a change is checked before it merges, and what the agent may not do. The
design and its reasoning are in
`docs/superpowers/specs/2026-10-28-ci-and-agent-guardrails-design.md`.

## `npm run verify`

One command runs the static checks, in this order, and stops at the first failure:

1. `npm run assets:check`: Fails when the generated files in
   `projects/content/assets/` are out of date with their masters in `assets-src/`
   (a hash comparison against `asset-lock.json`, standard-library Python only; it fails
   with the file's name and says to run `npm run assets:build`).
2. `npm run lint`: ESLint (typescript-eslint and angular-eslint).
3. `npm run typecheck`: `tsc --noEmit` over protocol, server, bots, sim, the
   app, and the spec files of the app, engine and content. Jest does not
   typecheck, so this is the only thing that catches a type error in a spec.
4. `npm run build`: Engine, content and the Angular app. The CSS budget warning
   on `judgment-stage.ts` is a warning, not a failure.

Cheap checks come first, so a typo fails in seconds. Tests are not part of
`verify`; they are separate commands:

- `npm test`: The whole jest suite. Most of its time is the `sim` project, which plays
  whole bot games: On a CI runner those files add up to well over an hour of worker time, so
  run one project or one file while working (`npx jest --selectProjects content`).
- `npm run test:coverage`: Every project except `sim`, with coverage. Then
  `npm run coverage:check` fails if statements, lines or functions are below 90%.
  Branches are reported, not gated.
- `npm run test:sim`: The `sim` project, without coverage, longest file first. Add
  `-- --shard=1/4` to run a part of it.
- `npm run test:sim:short` and `npm run test:sim:long`: The two halves of `test:sim` that CI
  runs. Long means over 90 s in a CI run, or no recorded time.
- `npm run test:scripts`: The tests for `scripts/` (`node --test`). They prove that the
  short `sim` files and the long groups together are exactly the files jest finds.
- `npm run test:guardrails`: The tests for the deny rules below (`node --test`).
- `npm run test:assets`: The tests for the asset pipeline (`scripts/assetlib`, Python
  `unittest`; they need Pillow, and `ffmpeg` for the video tests, which skip without it; CI installs both).
- `npm run test:db` (needs Postgres, `npm run db:up`): The server specs against a
  real database.

## GitHub Actions

`.github/workflows/ci.yml` runs on every pull request to `main` and on pushes to
`main`, with the jobs below. It needs no secrets and has read-only `contents`
permission. A new push to a pull request cancels its in-flight run.

| Job | Runs | Required to merge |
| --- | --- | --- |
| `verify` | `npm run verify`: Lint, typecheck, build | Yes |
| `unit` | `npm run test:coverage` against a `postgres:17` service, so the database specs run too | Through `test` |
| `sim-short` | `npm run test:sim:short` | Through `test` |
| `sim-long` | `npm run test:sim:long`, split over three parallel groups | No |
| `tooling` | `npm run test:guardrails`, `npm run test:scripts` and `npm run test:assets` | Through `test` |
| `test` | Nothing itself: Passes only when `unit`, `sim-short` and `tooling` succeeded | Yes |
| `coverage` | `npm run coverage:check` on the artifact `unit` uploaded: Fails below 90% statements, lines or functions | No |

"Required" is set in the repository's branch ruleset (Settings, Rules), not in
the workflow: The ruleset's "Require status checks to pass" rule lists `verify`
and `test`. `coverage` is deliberately left out, so a red `coverage` is a warning
on the pull request and the merge button stays enabled. It reads the coverage
`unit` already measured, so the suite runs once. If `unit` fails, `coverage` is
skipped.

- **`unit`** also writes a coverage table to the run summary and uploads `coverage/`
  as an artifact.
- **`tooling`** installs Pillow and `ffmpeg` for the asset tests.
- **`test`** runs with `if: always()`. Without it a failed job would leave `test`
  skipped, and the ruleset counts a skipped check as passed. A new required test job
  must be added to its `needs`.

### The `sim` jobs

The `sim` project plays whole bot games, and its slowest files take many minutes. So only the
short files hold up a merge.

- **Short files** (`sim-short`) are required. They include the invariant and leak tests.
- **Long files** (`sim-long`) are optional: They run on every pull request and on `main`, and a
  failure is a warning. They play many Generals together and can find bugs the other tests
  miss, so wait for them before merging a change to the engine, or to Generals and cards.
- **The line between them** is 90 s, `LONG_SECONDS` in `scripts/sim-long.cjs`.

How the long files are split:

- **Limit:** One file cannot be split, so the slowest file sets the shortest possible run.

- **Balance:** `scripts/sim-sequencer.cjs` hands each file, longest first, to the group
  with the least work so far. Jest's own `--shard` splits by a hash of the path, which
  can put the slowest files together.
- **Times:** They are in `scripts/sim-durations.json`, in seconds, taken from a CI run. When
  the groups drift apart, copy new ones from the `PASS sim …` lines of the `sim-short` and `sim-long` job logs. A file
  whose time crosses 90 s changes sides.
- **New files** need no change: Jest finds them, and a file with no recorded time counts as
  300 s, so it is optional. Add its time when you know it.
- **Number of groups:** Edit the `group` list in `ci.yml`. It must stay 1, 2, 3…, which
  `npm run test:scripts` checks.

Opening a pull request is not gated locally: Run `npm run verify` yourself first
if you want to know before CI does.

## Merging is human-only

`.claude/settings.json` denies, for Claude Code:

- `gh pr merge` in any form, and `gh api` calls that merge, touch `refs/heads/main`
  or `git/refs`, write `contents`, or use `graphql`;
- `git push` to `main` in any spelling (`origin main`, `HEAD:main`,
  `HEAD:refs/heads/main`, `+main`, with options before or after), also behind
  `git -C dir` or `git -c k=v`;
- Any force push (`-f`, `--force`, `--force-with-lease`, `+refspec`);
- `git push` with no branch named (`git push`, `git push origin`,
  `git push origin HEAD`) and `--all`, `--mirror` and `--tags`, because they push
  whatever branch is checked out, which could be `main`. Push a feature branch
  with `git push -u origin <branch>`.

Feature branches whose name merely contains "main" are not affected. You merge in
the GitHub UI or in your own terminal.

These rules stop the agent's ordinary routes. They are not a security boundary:
the `gh` login has the `repo` scope with admin rights, so anything that bypasses
Claude Code's permission check could still merge. One route is open on purpose:
nothing stops the agent editing `.claude/settings.json`. Review changes to `.claude/`
like any other change.

`.claude/settings.local.json` is gitignored, for per-machine settings.
