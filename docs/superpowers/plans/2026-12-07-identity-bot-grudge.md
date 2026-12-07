# Identity Bot Grudge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Identity bot treats a seat that has dealt it damage as a foe, so Unyielding and every other ally question follow.

**Architecture:** `identityAlly` in `projects/bots/src/lib/identity.ts` returns false for a non-Lord seat with a grudge against `me`. The grudge set is read once per log inside the existing `readingOf` cache.

**Tech Stack:** TypeScript, Jest (`npx jest --selectProjects bots`).

**Spec:** `docs/superpowers/specs/2026-12-07-identity-bot-grudge-design.md`

## Global Constraints

- **Identity only:** `identityAlly` runs only for an Identity view (`isIdentityView`); Guozhan is untouched.
- **Area damage:** Damage caused by Hail of Arrows or Barbarians (`damage.cause.card.as`) never creates a grudge.
- **Lord exempt:** A grudge never applies to the Lord seat (`knownRoleOf(...) === 'lord'`).
- **Cache:** Read once per log, with `readingOf`; never per pair of seats.
- **Docs:** Bullets over paragraphs; capitalize every list item.
- **Verify:** `npx jest` and `npm run typecheck` pass before the last commit.

## Review Focus

- **Friendly fire:** Two Rebels hit each other by Duel once: they stop being allies of each other. Accepted by the spec; the sweep must still finish every game.
- **Dead attacker:** A grudge against a seat that later dies changes nothing (`identityAlly` is not asked about dead seats; `isAlly` already returns false for them).
- **Self damage:** Damage a seat deals to itself creates no grudge.

---

### Task 1: The grudge in `identityAlly`

**Files:**
- Modify: `projects/bots/src/lib/identity.ts` (`LogReading`, `readingOf`, `identityAlly`)
- Test: `projects/bots/src/lib/identity.spec.ts`

**Interfaces:**
- Produces: `hasGrudge(view: GameState, me: Seat, other: Seat): boolean` (exported): whether `other` has dealt non-area damage to `me`, per the public log, and is not the Lord. `identityAlly` returns false when it holds.
- Consumes (existing): `game(log, roles, eliminated)`, `seat`, `hit`, `peach` helpers in `identity.spec.ts`; `readingOf`, `seatTarget`.

- [ ] **Step 1: Write the failing tests** in `identity.spec.ts` (use `hit` from the helpers; add `areaHit(from, to)` for `cause: { card: { as: 'hail-of-arrows', ... } }`):
  - `'a seat that looks loyal but has hit me is not my ally'`: roles `{ 'seat-a': 'lord', 'seat-b': 'loyalist' }`, log `[peach('seat-c','seat-a'), peach('seat-c','seat-a'), hit('seat-c','seat-b')]`; for `me = seat-b`, `identityAlly(s, me, seat-c)` is false and `hasGrudge(s, me, seat-c)` is true. Without the `hit`, `identityAlly` is true.
  - `'the Lord hitting me creates no grudge'`: log `[hit('seat-a','seat-b')]`; `hasGrudge(s, seat-b, seat-a)` false and `identityAlly(s, seat-b, seat-a)` true.
  - `'area damage creates no grudge'`: log `[areaHit('seat-c','seat-b')]`; `hasGrudge` false.
  - `'damage I dealt myself creates no grudge'` and `'a grudge against me is not a grudge against a third seat'`: `hit('seat-c','seat-b')` gives `hasGrudge(s, seat-d, seat-c)` false.
  - `'a grudge is read once per log'`: after one call, a second call with the same log array and an appended hit reads fresh (same style as the existing "not stale when the log grows" test).
- [ ] **Step 2: Run** `npx jest --selectProjects bots identity.spec`. Expected: FAIL (`hasGrudge` is not exported).
- [ ] **Step 3: Implement** `hasGrudge` and the `identityAlly` check: add `grudges: Map<string, Set<string>>` (victim to attackers) to `LogReading`, filled in one pass over `DamageDealtEvent`s with a seat source and seat target, a source other than the target, an amount above 0, and a cause card other than `hail-of-arrows` or `barbarians`. In `identityAlly`, after the self check: `if (!otherIsLord && hasGrudge(view, me, other)) return false;`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Identity bots hold a grudge against seats that hit them`.

### Task 2: Unyielding is used against that seat, then the sweep

**Files:**
- Test: `projects/bots/src/lib/skills.spec.ts`
- Modify: `docs/deferrals.md` (the "Identity bots are not tuned for Lord skills" neighbours: add a line only if the sweep shows a change worth recording)

**Interfaces:**
- Consumes: `asking(state, 'unyielding', targetSeatId)` and `decide`, `picked` from `testing.ts`; `identityAlly` from Task 1.

- [ ] **Step 1: Write the failing test** `'a Loyalist Xiahou Dun uses Unyielding against a loyal-looking seat that hit him'`: an Identity table (roles on the seats, `log` with `peach('seat-c','seat-a')` twice and `hit('seat-c','seat-b')`), `seat-b` the bot; `picked(decide(asking(state, 'unyielding', 'seat-c')))` is `'use'`; with the `hit` removed it is `'decline'`.
- [ ] **Step 2: Run** `npx jest --selectProjects bots skills.spec -t Unyielding`. Expected: PASS after Task 1 (this step pins the behaviour the developer saw); if it fails, the cause is in `wantsSkill`, not the grudge: debug it.
- [ ] **Step 3: Run the sweep after:** `npm run sim -- identity-balance 100 4-8 rule-based 1 > /tmp/grudge/after.txt`. Expected: no unfinished games at any seat count and each side at 15% or more at every seat count the baseline met it. Compare with `/tmp/grudge/before.txt` and put both tables in the PR description.
- [ ] **Step 4: Run** `npx jest` and `npm run typecheck`. Expected: all green.
- [ ] **Step 5: Commit** `test: Unyielding against a seat that hit the bot`.
