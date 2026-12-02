# Identity Mode, Stage 2: Role-Aware Bots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The shipped `rule-based` bot plays a whole Identity game sensibly from its own redacted view: It picks a General, works out who is friendly from public evidence, attacks and rescues by role, and never reads another seat's hidden role. The simulator plays and measures Identity games.

**Architecture:** The bot detects an Identity game from its own view (its seat has a `role`) and swaps two seams: `isAlly` (who is a friend) and the target ranker (whom to hit). Everything else in the ladder (cards, skills, responses) is reused. A new `botViewOf` gives bots a view without the seed. The simulator gets an Identity runner, a balance report and a role-leak check.

**Tech Stack:** TypeScript, Jest (`npx jest <path>`), the existing `bots`, `sim`, `engine` and `content` projects.

**Spec:** `docs/superpowers/specs/2026-12-02-identity-mode-design.md` (section "Bots"), plus the rule text in this plan's "Bot rules" section. Stage 1 plan: `docs/superpowers/plans/2026-12-02-identity-mode-stage-1-engine.md`.

**Stacking.** This plan is built in its own worktree, stacked on Stage 1:
- **Branch from** `claude/identity-mode-game-0664ad` (Stage 1, PR 111), for example `claude/identity-mode-bots`.
- **PR base** is the Stage 1 branch while PR 111 is open; retarget to `main` once PR 111 merges.
- **If PR 111 changes** (review fixes), rebase this branch onto it before opening the PR.

## Global Constraints

- **Honest bots.** A bot decides from `botViewOf(state, seatId)` and the engine's legal actions only. It never reads another living seat's hidden `role`, and never the seed.
- **Guozhan unchanged.** Every existing bots, sim, server and app spec passes at every task's end. Identity behavior switches on only when the bot's own seat has a `role`.
- **Deterministic.** No `Math.random` or `Date` in a policy.
- **Role names.** `lord`, `loyalist`, `rebel`, `traitor`.
- **Rule text first.** The "Bot rules" section below is written before the code; Task 7 copies it into `docs/architecture/how-bots-decide.md`.
- **Docs style.** Bullets, capitalized, per `CLAUDE.md`.

## Bot rules (written before the code)

**What a bot knows about roles.**
- **Known.** Its own role, the Lord's role (public), and the role of any seat with `roleRevealed` (a dead seat).
- **Unknown.** Every other living seat.

**Evidence.** A seat's **loyalty score** toward the Lord is built only from the public log:
- **+1** for each time it healed the Lord or played a card that helped the Lord (Peach on the Lord, a Wuxie that cancelled a hostile Tool aimed at the Lord).
- **-2** for each hostile act aimed at the Lord (damage whose source is that seat, or a hostile card it played at the Lord outside a response).
- **-1** for each hostile act aimed at a seat that scored 2 or more (a suspected Loyalist).
- A score of **2 or more** reads as *likely loyal*, **-2 or less** as *likely rebel*, anything else as *unknown*.
- The hostile cards are the same set `targeting.ts` already uses.

**Who is an ally** (`isAlly`, which every existing rule already consults):
- **Lord:** a likely-loyal seat.
- **Loyalist:** the Lord, and likely-loyal seats.
- **Rebel:** likely-rebel seats. The Lord is never an ally.
- **Traitor:** the Lord, while at least 2 seats other than the Lord and the Traitor itself still live; nobody else. With only one other seat left (the final duel) the Lord is a foe.

**Whom to attack** (the ranker; `HOLD_FIRE` means never):
- **Lord:** a likely-rebel seat ranks high. An unknown seat that has made no hostile act against the Lord is `HOLD_FIRE`; one that has is attackable. Likely-loyal seats are allies and filtered out.
- **Loyalist:** a likely-rebel seat ranks high. Unknown seats are `HOLD_FIRE` unless they made a hostile act against the Lord.
- **Rebel:** the Lord ranks highest (+1000 on top of the usual terms). Likely-loyal seats rank next. Unknown seats are `HOLD_FIRE`.
- **Traitor:** while the Lord has more than 2 HP, the likely-rebel seats rank first, then unknown seats; the Lord is an ally (rule above). When the Lord is the last other seat, the Lord ranks highest.
- **All roles:** the usual terms still apply (a kill that takes a seat to 0 HP +500, 20 per danger, hostile acts aimed at the bot or an ally +30 up to 3, -10 per HP). HOLD_FIRE overrides all of them.

**Rescue.** A dying seat is saved by its allies by the existing Peach rules, which read `isAlly`. So a Loyalist saves the Lord, a Rebel never does, and a Traitor does while the Lord is its ally.

**Selection.** A one-General choice scores the General's value from the Identity table plus the max HP tiebreak. It uses the existing `pairScore`, which already scores a choice with no Deputy.

## Review Focus

- **The Lord holding fire** on every unknown seat must never stop the turn from ending: The bot still passes or ends its phase.
- **The final duel** (the Lord and the Traitor are the last two): Both attack each other, no `HOLD_FIRE` stall.
- **A bot view** shows no other living seat's role and no seed.
- **Dead seats' roles** (public) are used: A dead Rebel is not counted as a suspect.
- **A one-General seat** is never treated as "not fully revealed" by the Guozhan exposure code.

---

## File Structure

- Create `projects/bots/src/lib/bot-view.ts`, `bot-view.spec.ts`: `botViewOf`.
- Create `projects/bots/src/lib/identity.ts`, `identity.spec.ts`: role knowledge, evidence, stance and `identityAlly`.
- Create `projects/bots/src/lib/identity-rank.ts`, `identity-rank.spec.ts`: the Identity ranker.
- Modify `projects/bots/src/lib/helpers.ts` (`isAlly`), `table-rank.ts` (`tableRankFor`), `rules/skills.ts:29`, `public-api.ts`.
- Modify the three bot call sites: `projects/sim/src/runGame.ts`, `projects/server/src/game/gameRunner.ts:412`, `projects/app/src/app/game.service.ts` (the bot call).
- Create `projects/sim/src/identity.ts`, `identity.spec.ts`; modify `projects/sim/src/cli.ts`, `leaks.ts`, `leaks.spec.ts` (or a new `roleLeaks.spec.ts`).
- Modify `docs/architecture/how-bots-decide.md`, `docs/architecture/bots-and-simulation.md`, `docs/deferrals.md`.

---

### Task 1: A bot view without the seed

**Files:**
- Create: `projects/bots/src/lib/bot-view.ts`, `bot-view.spec.ts`
- Modify: `projects/bots/src/public-api.ts`, `projects/sim/src/runGame.ts`, `projects/server/src/game/gameRunner.ts:412`, `projects/app/src/app/game.service.ts` (the line that passes a view to a bot)

**Interfaces:**
- Produces: `botViewOf(state: GameState, seatId: string): GameState`: `redactStateForSeat(state, seatId)` with `rng` replaced by a fixed placeholder (`createRng(0)`).

- [ ] **Step 1: Write the failing test** in `bot-view.spec.ts`: two states built from the same setup but different seeds give `botViewOf` results with equal `rng`; the view's seats, zones and `log` equal `redactStateForSeat`'s; and Guozhan and Identity states both work.
- [ ] **Step 2: Run** `npx jest projects/bots/src/lib/bot-view.spec.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `botViewOf` and export it.
- [ ] **Step 4: Use it** where each of the three call sites hands a view to a bot policy. Find the app call by searching `policy.decide` in `game.service.ts`.
- [ ] **Step 5: Verify** `npx jest projects/bots projects/sim projects/server projects/app`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: give bots a view without the seed`.

### Task 2: Reading roles from the public log

**Files:**
- Create: `projects/bots/src/lib/identity.ts`, `identity.spec.ts`
- Modify: `projects/bots/src/public-api.ts`

**Interfaces:**
- Consumes: the view's `seat.role`, `seat.roleRevealed`, `view.log` events (`DamageDealtEvent`, `CardPlayedEvent`, `HealEvent`).
- Produces (all pure, none imports `helpers.ts` or `targeting.ts` to avoid an import cycle):
  - `isIdentityView(view: GameState, me: Seat): boolean`: `me.role !== undefined`.
  - `knownRoleOf(view: GameState, me: Seat, other: Seat): string | undefined`: self, the Lord, or a seat with `roleRevealed`.
  - `loyaltyScore(view: GameState, seat: Seat): number`: the evidence rule above.
  - `stanceOf(view: GameState, me: Seat, other: Seat): 'loyal' | 'rebel' | 'unknown'`: from `knownRoleOf` when known (Loyalist counts as loyal, Rebel as rebel, Traitor as unknown), else from the score thresholds.
  - `identityAlly(view: GameState, me: Seat, other: Seat): boolean`: the "Who is an ally" rule.

- [ ] **Step 1: Write the failing tests** (names are the assertions, with hand-built `GameState` fixtures and logs):
  - `knownRoleOf shows self, the Lord and a dead seat's role, and nothing else`.
  - `loyaltyScore: a heal on the Lord is +1, damage to the Lord is -2, a hit on a likely-loyal seat is -1`.
  - `stanceOf reads a score of 2 as loyal, -2 as rebel, 1 as unknown`.
  - `identityAlly for each role` (Lord: likely-loyal only; Loyalist: Lord and likely-loyal; Rebel: likely-rebel only, never the Lord; Traitor: the Lord while 2 other seats live, not once one is left).
  - `a dead seat's revealed role overrides its score`.
  - `isIdentityView is false for a Guozhan seat`.
- [ ] **Step 2: Run** `npx jest projects/bots/src/lib/identity.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the five functions in `identity.ts`; read events from `view.log ?? []` as `hostileActs` does.
- [ ] **Step 4: Run** the spec. Expected: PASS.
- [ ] **Step 5: Commit** `feat: bots read roles from the public log`.

### Task 3: Wire allies and fix the one-General exposure check

**Files:**
- Modify: `projects/bots/src/lib/helpers.ts:17-23` (`isAlly`), `projects/bots/src/lib/rules/skills.ts:29`, `projects/bots/src/lib/helpers.spec.ts` or `policies.spec.ts` (extend)

**Interfaces:**
- Consumes: `isIdentityView`, `identityAlly` (Task 2).
- Produces: `isAlly(self, other, view)` returns `identityAlly(...)` when `isIdentityView(view, self)`; otherwise unchanged. `rules/skills.ts:29` uses `allRevealed` semantics so a one-General seat is fully exposed once its General is revealed.

- [ ] **Step 1: Write the failing tests:**
  - `isAlly in an Identity game follows the role rules` (a Loyalist bot sees the Lord as an ally; a Rebel bot does not).
  - `isAlly in Guozhan is unchanged` (an existing case, kept green).
  - `a one-General revealed seat counts as fully exposed in the skills rule`.
- [ ] **Step 2: Run** `npx jest projects/bots`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the dispatch in `isAlly` and the exposure fix.
- [ ] **Step 4: Run** `npx jest projects/bots projects/sim`. Expected: PASS, with no Guozhan spec changed.
- [ ] **Step 5: Commit** `feat: bots read allies by role in Identity`.

### Task 4: The Identity target ranker

**Files:**
- Create: `projects/bots/src/lib/identity-rank.ts`, `identity-rank.spec.ts`
- Modify: `projects/bots/src/lib/table-rank.ts` (`tableRankFor`), `projects/bots/src/public-api.ts`

**Interfaces:**
- Consumes: `isIdentityView`, `stanceOf`, `identityAlly` (Task 2); `HOLD_FIRE`, `TABLE_WEIGHTS`, `dangerOf`, `seatDanger`, `hostileActs`.
- Produces: `identityRankFor(registry: ContentRegistry): TargetRanker`. `tableRankFor` returns it for a view where `isIdentityView` holds; the Guozhan path is untouched.

- [ ] **Step 1: Write the failing tests** (small hand-built views, the ranker called directly):
  - `a Rebel ranks the Lord above every other seat`.
  - `a Rebel holds fire on an unknown seat`.
  - `a Loyalist ranks a likely-rebel seat high and holds fire on an unknown seat`.
  - `a Loyalist attacks an unknown seat that has hit the Lord`.
  - `the Lord holds fire on an unknown seat with no hostile act, and attacks one that hit it`.
  - `a Traitor ranks likely-rebel seats first while the Lord has more than 2 HP`.
  - `in the final duel the Traitor ranks the Lord first and the Lord ranks the Traitor` (Review Focus).
  - `HOLD_FIRE is returned, never a number, for held seats`.
- [ ] **Step 2: Run** `npx jest projects/bots/src/lib/identity-rank.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `identityRankFor` with the Whom to attack rules; reuse `TABLE_WEIGHTS` for the shared terms and add the role terms as named constants beside them. Branch in `tableRankFor` on `isIdentityView(view, me)`.
- [ ] **Step 4: Run** `npx jest projects/bots`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Identity target ranking by role`.

### Task 5: The bot plays selection and a whole turn

**Files:**
- Test: `projects/bots/src/lib/identity-policy.spec.ts` (new)
- Modify: `projects/bots/src/lib/rule-based.ts` only if a failure shows it is needed

**Interfaces:**
- Consumes: Tasks 1 to 4; `identityMode` and `createGame` from `content`/`engine`.

- [ ] **Step 1: Write the failing tests** driving `ruleBasedPolicy.decide` on real Identity states from `createGame(identityMode, registry, seatIds, seed)`:
  - `the Lord's bot chooses first and picks the highest-valued candidate` (assert the action is a `ChooseGeneralsAction` with no `deputyId` and the best `pairScore`).
  - `a non-Lord bot's decide during the Lord stage is never asked` (legal is empty for it; the test asserts the engine gives it none, and `decide` is not called).
  - `a bot with only HOLD_FIRE seats still ends its turn`: the Lord's bot, in Play with no suspect, returns a legal pass or end-phase action rather than throwing (Review Focus).
  - `a Loyalist bot plays Peach on a dying Lord and a Rebel bot does not`.
- [ ] **Step 2: Run** `npx jest projects/bots/src/lib/identity-policy.spec.ts`. Expected: FAIL for any gap.
- [ ] **Step 3: Fix** whatever the tests show (most likely nothing in `rule-based.ts`; if `generalValues` lookups for an empty deputy id misbehave, fix in `general-values.ts`).
- [ ] **Step 4: Run** `npx jest projects/bots`. Expected: PASS.
- [ ] **Step 5: Commit** `test: the rule-based bot plays Identity selection and turns`.

### Task 6: The Identity runner, role leaks and balance report in the simulator

**Files:**
- Create: `projects/sim/src/identity.ts`, `identity.spec.ts`
- Modify: `projects/sim/src/leaks.ts`, `leaks.spec.ts`, `projects/sim/src/cli.ts`, `projects/sim/src/invariants.ts` (only if it assumes Guozhan and fails on Identity)

**Interfaces:**
- Consumes: `runGame` (generic over `ctx.mode`), `botViewOf`, `identityMode`.
- Produces:
  - `playIdentityGame(seats: number, seed: number, policy?: BotKind): RunGameResult`.
  - `runIdentityBalance(config: { games: number; seats: number | [number, number]; policy: string; firstSeed?: number }): IdentityBalanceReport` with, per seat count: games, unfinished, wins by `winningSide` (`lord`, `rebel`, `traitor`), average actions.
  - `formatIdentityBalance(report: IdentityBalanceReport): string`.
  - `findRoleLeaks(state: GameState, view: object, viewerSeatId: string): string[]`: a path for every other living, unrevealed seat's `role` found anywhere in `view`.
  - CLI: `identity-balance <games> <seats>|<min>-<max> [policy] [firstSeed]`.

- [ ] **Step 1: Write the failing tests:**
  - `findRoleLeaks finds a role left in a view and finds none in a redacted one`.
  - `playIdentityGame finishes for 4 to 8 seats with the rule-based bot` (3 seeds each, a result exists, every winning seat's role belongs to `winningSide`).
  - `every step's bot view has no role leak` (play 5 games; at each decision, `findRoleLeaks(state, botViewOf(state, seatId), seatId)` is empty).
  - `runIdentityBalance counts wins and unfinished games` (2 games, 5 seats).
- [ ] **Step 2: Run** `npx jest projects/sim/src/identity.spec.ts projects/sim/src/leaks.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the runner, report and leak finder; add the CLI command. Where a bot crashes on an Identity game (a Guozhan-only rule reading a Kingdom or allegiance it does not have), fix it with a guard in the bot code, never an Identity `if` inside a card.
- [ ] **Step 4: Run** `npx jest projects/sim projects/bots`. Expected: PASS.
- [ ] **Step 5: Run the balance sweep** once: `npx ts-node` or the repo's way of running the CLI (see `projects/sim/src/cli.ts`) with `identity-balance 200 5-8 rule-based 1`. Save the printed table for Task 7.
- [ ] **Step 6: Commit** `feat: simulate and measure Identity games`.

### Task 7: Acceptance, docs and deferrals

**Files:**
- Modify: `docs/architecture/how-bots-decide.md`, `docs/architecture/bots-and-simulation.md`, `docs/deferrals.md`

- [ ] **Step 1: Judge the sweep.** Acceptance: no unfinished and no thrown game at 5 to 8 seats, and `lord` and `rebel` each win at least 15% of games at every seat count. If a side is under 15%, adjust the role terms in `identity-rank.ts` (named constants) and re-run, up to three rounds; then record the final numbers either way.
- [ ] **Step 2: Docs.** Add an "Identity" section to `how-bots-decide.md` with the Bot rules from this plan, in plain words and the doc style; add `botViewOf`, `identity.ts`, `identity-rank.ts`, `playIdentityGame` and the `identity-balance` command to `bots-and-simulation.md`, with the sweep's table.
- [ ] **Step 3: Deferrals.** In `docs/deferrals.md` remove the two Stage 2 entries this stage resolved (bots using `allRevealed`; stripping `state.rng` from the bot view) and add: bots do not infer roles from anything but the public log (no memory beyond it); the balance numbers and the date; Identity bots are not tuned for Lord skills (none are implemented).
- [ ] **Step 4: Verify** `npm run verify` and `npx jest`. Expected: PASS, with no Guozhan spec changed.
- [ ] **Step 5: Commit** `docs: Identity bot rules and balance results`.

---

## Self-review

- **Spec coverage.** "Role-aware policies" (Rebels attack the Lord, Loyalists protect the Lord, the Traitor balances): Tasks 2 to 4. "Guessing roles from actions toward the Lord, never reading a hidden role": Tasks 2 and 6 (leak check). "Simulation": Task 6. The deferred items (allRevealed, strip the seed): Tasks 1 and 3. Online and app wiring stay in Stages 3 and 4; the only app and server edits here are the one-line `botViewOf` swaps.
- **Open for the builder.** Exact event fields for "helped the Lord" (read `HealEvent` and `CardPlayedEvent` as `targeting.ts` does), and the numeric role terms in the ranker (start from the values in the rules and tune only in Task 7).
- **Deviations to confirm.** Unknown seats are held fire on by every role except the Traitor, so early play is passive until evidence appears; this is the standard cautious style but may make games long. The sweep's average actions will show it.
