# Identity Lord Skills and Zuo Ci Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Switch on the nine Lord skills in Identity and deal Zuo Ci with Forms, so both deferrals close.

**Architecture:** Lord skills stay stubs gated by `lordSkillInert`; each gets triggers or an active skill in its General's content file. Escort and Fierce General share one `before:OpenResponseEffect` trigger that chains the same window across the Lord's Force, copying how `WuxieCheckEffect.order` chains windows. Amber Sky and Takeover are active skills a non-Lord seat starts through `UseSkillAction` with the Lord as `owner`. Zuo Ci reuses Guozhan's spare-General deal.

**Tech Stack:** TypeScript, Angular (one UI file), Jest (`npx jest <path>`; projects engine, content, bots, sim).

**Spec:** `docs/superpowers/specs/2026-12-04-identity-lord-skills-zuo-ci-design.md`

## Global Constraints

- **Force:** A "member of Wei, Shu or Wu" is any seat whose General's printed Force matches; Zuo Ci uses his chosen Form's Force, and none before he picks one.
- **Lord only:** Every Lord skill works only while its holder has `role === 'lord'` (`lordSkillInert`); Guozhan never has a Lord, so nothing changes there.
- **No role `if`:** A card or skill never reads a role; Force-based skills read printed Force.
- **No protocol change:** If a task seems to need one, stop and ask.
- **Hidden info:** A seat's secret Forms never reach another viewer (`spareGenerals` stays redacted).
- **UI text:** Title Case for labels and buttons, sentence case for sentences; Vietnamese is sentence case and starts as a draft. Add every new string to `projects/app/src/app/i18n/en.ts` and `vi.ts`.
- **Docs:** Bullets over paragraphs, bold the key term, capitalize every list item and table cell.
- **Verify:** `npm run verify` and the full `npx jest` pass before the last commit.

## Review Focus

- **Duel flip:** A seat answering a Duel Sha for the Lord must turn the Duel back as the Lord (the original responder), not as itself (`duelCard.onResponse` at `projects/content/src/lib/cards/duel.ts:66` uses the answerer's `seatId`). Pinned in Task 9.
- **No eligible helper:** When no other seat of the Force holds a matching card, no extra window opens and the hit lands exactly as before. Pinned in Task 9.
- **Zuo Ci's Force changes:** Before he picks a Form he is in no Force; after a Wei Form he answers Escort; after a Shu Form he no longer does. Pinned in Task 1 and Task 9.
- **Rescued scope:** A Peach from Sun Quan himself or from a non-Wu seat still heals 1; from another Wu seat it heals 2. Pinned in Task 6.
- **Per-user use count:** Two Wu seats may each Compete with Sun Ce once per turn, the Lord never sees the button on his own seat, and a seat with no matching card sees no button. Pinned in Task 7 and Task 8.

---

### Task 0: Classify each Lord skill (add-general-skill gate)

**Files:**
- Modify: `docs/superpowers/specs/2026-12-04-identity-lord-skills-zuo-ci-design.md` (one confirmed table, edge-case answers and storyboard per skill, under "The nine Lord skills")

**Interfaces:**
- Produces: for each of the nine skills, a mechanics table the developer confirmed with "Correct". Tasks 2 to 9 write their tests from it.

- [x] **Step 1: For each skill, run `add-general-skill` through step 5:** quote the wording, fill the table from `.claude/skills/add-general-skill/mechanics.md` (grep each pattern name before using it), stop on every `unclear` or `gap` row and ask the developer one question per row, then wait for "Correct". Expected `gap` rows: who uses a card (Escort, Fierce General) and a seat using the Lord's skill (Amber Sky, Takeover), both already decided in the design as approach A and the Play Phase button, so each question restates that choice and asks for confirmation.
- [x] **Step 2: Run `add-general-skill-preview`** for the skills that resolve in several steps (Escort, Fierce General, Exaltation, Violent Tyrant, Takeover, Seem Foolish) and wait for each storyboard to be confirmed.
- [x] **Step 3: Commit** the confirmed tables and storyboards into the design doc as `docs: confirm Lord skill mechanics`. Zuo Ci needs no table, since his skills are unchanged and only his deal is new. **Done 2026-12-07:** all nine tables and storyboards are confirmed in the design doc, with films for all nine skills. Rulings to carry into the tests: Fierce General's helper Sha answers the demand only; Amber Sky and Takeover are once per turn per seat.

### Task 1: `seatForce`

**Files:**
- Create: `projects/content/src/lib/shared/force.ts`
- Test: `projects/content/src/lib/shared/force.spec.ts`

**Interfaces:**
- Produces: `seatForce(state: GameState, seatId: string, registry: ContentRegistry): Kingdom | null` (`Kingdom` from `engine`). Later tasks call it to test Force membership.

- [x] **Step 1: Write failing tests** in `force.spec.ts` using `table` and `harness` from `projects/content/src/lib/generals/skills.testing.ts`: a seat with a Wei General returns `'Wei'`; a Zuo Ci seat with no chosen Form returns `null`; the same seat with `forms.chosen` naming a Shu General returns `'Shu'` and, after the pick changes to a Wu General, `'Wu'`; a seat with a silenced slot ignores its Form (as `seatGender` does).
- [x] **Step 2: Run** `npx jest projects/content/src/lib/shared/force.spec.ts`. Expected: FAIL (module missing).
- [x] **Step 3: Implement** `seatForce` in `force.ts`, modeled on `seatGender` (`projects/content/src/lib/shared/gender.ts:10`): prefer `seat.forms.chosen` (honouring `slotSilenced`), else the seat's General `kingdom` from the registry; a Zuo Ci seat (a General with a skill that has `spareGenerals`) with no chosen Form returns `null`.
- [x] **Step 4: Run the test.** Expected: PASS.
- [x] **Step 5: Commit** `feat: seatForce reads a seat's printed or Form Force`.

### Task 2: Bloodline (hand limit)

**Files:**
- Modify: `projects/engine/src/lib/rules/handLimit.ts`, `projects/engine/src/lib/registry/types.ts` (`AbilityModifiers`), `projects/content/src/lib/generals/fire.ts:311`
- Modify (callers, add the `registry` argument): `projects/engine/src/lib/rules/phaseSequence.ts:32`, `projects/engine/src/lib/pipeline/resolve.ts:220` and `:642`, `projects/engine/src/lib/rules/legality.ts:96`, `projects/engine/src/lib/rules/defaultActions.ts:30`, `projects/content/src/lib/generals/wu.ts:115`, `.../kingdom-wars-qun.ts:270`, `.../mountain.ts:96`, `projects/bots/src/lib/rule-based.ts:116`, `projects/app/src/app/game-board/game-board.ts:485`, `projects/app/src/app/game-board/phase-indicator.ts:71`
- Test: `projects/content/src/lib/generals/lord-skills.spec.ts` (create), `projects/engine/src/lib/rules/handLimit.spec.ts`

**Interfaces:**
- Produces: `AbilityModifiers.handLimitBonus?(state: GameState, seatId: string): number` (in `modifiers`, like `distanceToOthersFrom`) and `handLimit(state: GameState, seatId: string, registry: ContentRegistry): number` (registry now required, so the compiler finds every caller; `handLimit` sums it over the seat's skills in play).

- [x] **Step 1: Write failing tests.** In `handLimit.spec.ts`: a seat holding a skill with `handLimitBonus` returning 2 has `combinedHp + 2`. In `lord-skills.spec.ts`: a Lord Yuan Shao at 4 HP with 3 other living seats has limit 10; after one seat is eliminated, 8; a non-Lord Yuan Shao has limit 4 (inert).
- [x] **Step 2: Run** `npx jest projects/engine/src/lib/rules/handLimit.spec.ts projects/content/src/lib/generals/lord-skills.spec.ts`. Expected: FAIL.
- [x] **Step 3: Implement** the `handLimitBonus` on `AbilityModifiers`; make `handLimit` sum it over `skillsInPlay(state, seatId, registry)`; update every caller listed above; give `bloodline` `modifiers: { handLimitBonus: (state, seatId) => 2 * (living seats other than seatId) }` and `compulsory: true`.
- [x] **Step 4: Run** the two specs, then `npm run typecheck`. Expected: PASS, no type errors.
- [x] **Step 5: Commit** `feat: Bloodline raises the hand limit`.

### Task 3: Seem Foolish

**Files:**
- Modify: `projects/content/src/lib/generals/mountain.ts:301`
- Test: `projects/content/src/lib/generals/lord-skills.spec.ts`

**Interfaces:**
- Consumes: `GainSkillEffect`, `GrantMaxHpEffect`, `heal(seatId, n)` (`shared/skills.ts:48`), `hpOf`, `isLiving`.

- [x] **Step 1: Write failing tests:** a Lord Liu Shan at the lowest HP (or tied) at the start of his turn gains 1 max HP and 1 HP and then holds `fierce-general` (`gainedSkills`); at higher-than-lowest HP nothing happens; a second qualifying turn does nothing (once per game); a non-Lord Liu Shan does nothing.
- [x] **Step 2: Run** `npx jest projects/content/src/lib/generals/lord-skills.spec.ts -t "Seem Foolish"`. Expected: FAIL.
- [x] **Step 3: Implement** `seemFoolish` with one `after:PhaseChangedEvent` trigger (`phase === 'Start'`, own turn, `hpOf(owner) <= min over living seats`) whose effects are `GrantMaxHpEffect` (+1, which also raises current HP, so no separate heal), a seat-mark `IncrementEffect` that makes it once per game, and `GainSkillEffect { skillId: 'fierce-general', slot: owner.slot }`; the skill is `compulsory: true` and `limited: true`, with an `ABILITY_HINTS` line in English and Vietnamese. Model: `goddessLuo` (`kingdom-wars-wei.ts:77`) and `soulPosition` (`mountain.ts:415`).
- [x] **Step 4: Run the test.** Expected: PASS.
- [x] **Step 5: Commit** `feat: Seem Foolish`.

### Task 4: Zuo Ci in Identity

**Files:**
- Modify: `projects/content/src/lib/modes/commonTriggers.ts` (receive `spareDeals` moved from `guozhan.ts:103`), `projects/content/src/lib/modes/guozhan.ts`, `projects/content/src/lib/modes/identity.ts`
- Test: `projects/content/src/lib/modes/identity.spec.ts` (update pinned lines 40, 58, 67, 98-107)

**Interfaces:**
- Produces: exported `spareDeals(state: GameState, seatId: string, registry?: ContentRegistry): Effect[]`; Identity `setup` state carries `spareGenerals: string[]`.

- [x] **Step 1: Write failing tests:** the Identity pool includes `zuo-ci` and `IDENTITY_EXCLUDED_GENERAL_IDS` is empty; at 8 seats the spare pool has 10 Generals and holds no General with a `spareGenerals` skill and none dealt to a seat; a seat that chooses Zuo Ci holds 2 Forms (`seat.forms.held`) that other viewers see only as a count; with a short pool he holds fewer; a Guozhan game still deals Forms as before.
- [x] **Step 2: Run** `npx jest projects/content/src/lib/modes`. Expected: FAIL.
- [x] **Step 3: Implement** by moving `spareDeals` to `commonTriggers.ts` and exporting it (Guozhan imports it); in Identity `dealCandidates` return `spare` = the leftover of `rest` after the other seats' candidates, less any General whose skills have `spareGenerals`; set `spareGenerals: spare` in the Identity state; add the same `after:GeneralsChosenEvent` spare-deal trigger to Identity's `triggers`; empty `IDENTITY_EXCLUDED_GENERAL_IDS`.
- [x] **Step 4: Run** `npx jest projects/content projects/sim`. Expected: PASS, including the 100-game Identity play and leak checks.
- [x] **Step 5: Commit** `feat: Identity deals Zuo Ci with Forms`.

### Task 5: Exaltation and Violent Tyrant

**Files:**
- Modify: `projects/content/src/lib/generals/forest.ts:32-33`
- Test: `projects/content/src/lib/generals/lord-skills.spec.ts`

**Interfaces:**
- Consumes: `seatForce` (Task 1), `JudgmentEvent { seatId, card }` (`engine/.../events.ts:172`), `colourFor` (`shared/suits.ts`), `DamageDealtEvent.damage.source`, `choiceOf` with an `ability` reason (`shared/skills.ts`), model `targetChooses` (`cards/equipment/gender-swords.ts:11`).

- [x] **Step 1: Write failing tests.** Exaltation: another Wei seat flips a black Judgment card (any Judgment, e.g. Lightning) and is asked; accepting draws Cao Pi a card; declining or a red card draws none; a Shu seat's flip or Cao Pi's own flip asks nobody. Violent Tyrant: another living seat deals damage (chain damage too) and is asked; accepting flips a Judgment for Dong Zhuo, and a spade heals him 1; Dong Zhuo's own damage and `source: null` damage ask nobody; a non-Lord Dong Zhuo is inert.
- [x] **Step 2: Run** `npx jest projects/content/src/lib/generals/lord-skills.spec.ts -t "Exaltation|Violent Tyrant"`. Expected: FAIL.
- [x] **Step 3: Implement** both as `after:` triggers that open a choice for the other seat (the flipper, or the damage source) with `use` and `decline`, using an `ability` reason so bots decline through the existing branch. Exaltation uses `before:JudgmentDoneEffect` (the final card, with an `acted` mark so it asks once per Judgment, model Heaven's Envy at `wei.ts:169`) and `seatForce(...) === 'Wei'`, and `ABILITY_HINTS` gets an English and Vietnamese line; Violent Tyrant uses `after:DamageDealtEvent` and a judgment read through `onJudged` for the spade check; it also needs a `READERS` entry in `judgmentOutcome.ts`, a `violent-tyrant` case in the bots' `goodForJudged` (a spade is good for the judged seat) and an `ABILITY_HINTS` line in English and Vietnamese.
- [x] **Step 4: Run the tests.** Expected: PASS.
- [x] **Step 5: Commit** `feat: Exaltation and Violent Tyrant`.

### Task 6: Rescued

**Files:**
- Modify: `projects/content/src/lib/generals/wu.ts:212`
- Test: `projects/content/src/lib/generals/lord-skills.spec.ts`

**Interfaces:**
- Consumes: `CardPlayedEvent.inResponseTo.dyingSeatId` (`events.ts:97`), `seatForce`.

- [x] **Step 1: Write failing tests:** during Sun Quan's dying round a Peach from another Wu seat heals 2; from a Shu seat heals 1; from Sun Quan himself heals 1; a non-Lord Sun Quan heals 1; the heal never exceeds max HP.
- [x] **Step 2: Run** `npx jest projects/content/src/lib/generals/lord-skills.spec.ts -t Rescued`. Expected: FAIL.
- [x] **Step 3: Implement** `rescued` as a `before:HealEffect` trigger on the owner that rewrites the effect to `amount: 2` when the latest `CardPlayedEvent` in the log is a Peach with `inResponseTo.dyingSeatId === owner.seatId` from a seat other than the owner with `seatForce(...) === 'Wu'`.
- [x] **Step 4: Run the tests.** Expected: PASS.
- [x] **Step 4b: Tables.** Add an `ABILITY_HINTS` line in English and Vietnamese for `rescued`. A card played as a Peach (`card.as`) counts. Confirmed in Task 0 (films exist).
- [x] **Step 5: Commit** `feat: Rescued`.

### Task 7: A seat uses a skill owned by the Lord

**Files:**
- Modify: `projects/engine/src/lib/registry/types.ts` (`ActiveSkill`), `projects/engine/src/lib/rules/legality.ts:130` (`activeSkillActions`), `projects/engine/src/lib/pipeline/resolve.ts:796`, `projects/app/src/app/game-board/avatar-skills.ts:36`, `projects/app/src/app/i18n/en.ts`, `vi.ts`
- Test: `projects/engine/src/lib/rules/legality.spec.ts`, `projects/engine/src/lib/pipeline/resolve.spec.ts`, `projects/app/src/app/game-board/avatar-skills.spec.ts`

**Interfaces:**
- Produces: `ActiveSkill.forOthers?: true`. `activeSkillActions` also offers `{ kind: 'UseSkillAction', seatId: volunteer, owner: lordOwner }` in the volunteer's own Play Phase when the Lord's in-play skill has `forOthers` and `canUse(state, { seatId: volunteer, owner })` holds. The use counter key includes the user's seat id, so each volunteer is limited once per turn on their own.

- [x] **Step 1: Write failing tests:** a non-Lord seat sees the action for the Lord's `forOthers` skill, the Lord's own seat does not; after one volunteer uses it, a second volunteer still sees it and the first does not (once per turn each); applying the action skips the volunteer's General reveal and calls `skill.active.start` with `{ seatId: volunteer, owner }`; `avatarSkills` shows a button for the foreign skill on the volunteer's own avatar.
- [x] **Step 2: Run** `npx jest projects/engine/src/lib/rules/legality.spec.ts projects/engine/src/lib/pipeline/resolve.spec.ts projects/app/src/app/game-board/avatar-skills.spec.ts`. Expected: FAIL.
- [x] **Step 3: Implement** as described in Interfaces. At `resolve.ts:796` resolve the skill from `owner.seatId`, not `action.seatId`. Label the button with the skill's name through the existing skill-name lookup, so no new key is needed unless the build shows one missing.
- [x] **Step 4: Run** the three specs and `npx jest projects/engine`. Expected: PASS (existing Guozhan active skills unchanged).
- [x] **Step 5: Commit** `feat: a seat may use a skill owned by the Lord`.

### Task 8: Amber Sky and Takeover

**Files:**
- Modify: `projects/content/src/lib/generals/wind.ts:275`, `projects/content/src/lib/generals/mountain.ts:435`
- Test: `projects/content/src/lib/generals/lord-skills.spec.ts`

**Interfaces:**
- Consumes: Task 7's `forOthers`, `selectionOf` with a `give`-style continuation (model: Kindness in `shu.ts`), `competeStart`/`competeStep` (`shared/compete.ts`; model `rouseTheTiger`, `fire.ts:73`), `isAwakened(state, seat, 'soul-position')` (`shared/awaken.ts:7`), `MoveCardEffect`.

- [x] **Step 1: Write failing tests.** Amber Sky: another seat holding a Shan or Lightning sees the button in its Play Phase; using it gives that card into Zhang Jiao's hand; a seat holding neither sees no button; the Lord's own seat never does. Takeover: another Wu seat with a hand card sees the button only if Sun Ce also has one; when Sun Ce wins the Compete both discarded cards go to his hand, otherwise nothing moves; after Soul Position has awakened, Sun Ce is asked first and declining ends it with no Compete.
- [x] **Step 2: Run** `npx jest projects/content/src/lib/generals/lord-skills.spec.ts -t "Amber Sky|Takeover"`. Expected: FAIL.
- [x] **Step 3: Implement** both as `active` skills with `forOthers: true`, `usesPerTurn: 1` and a `canUse` that returns false for `ctx.seatId === ctx.owner.seatId` (and false when the Force or hand conditions fail). Takeover's `onStep` calls `competeStep` first; its result step moves both cards from the discard pile to Sun Ce's hand when `won`.
- [x] **Step 4: Run the tests.** Expected: PASS.
- [x] **Step 5: Commit** `feat: Amber Sky and Takeover`.

### Task 9: Escort and Fierce General

**Files:**
- Create: `projects/content/src/lib/shared/lordAnswer.ts`
- Modify: `projects/content/src/lib/generals/wei.ts:51`, `projects/content/src/lib/generals/shu.ts:158`, `projects/content/src/lib/cards/duel.ts:66`
- Test: `projects/content/src/lib/generals/lord-skills.spec.ts`

**Interfaces:**
- Consumes: `seatForce` (Task 1); the window shape `PendingResponse` (`engine/.../types.ts:146`); the chaining model `applyWuxieCheck` (`engine/.../toolLifecycle.ts:90`).
- Produces: `lordAnswerTrigger(options: { cardId: 'shan' | 'sha'; force: Kingdom }): SkillTrigger` returning a `before:OpenResponseEffect` trigger.

- [x] **Step 1: Write failing tests** for each skill (Shan from a Wei seat for Cao Cao; Sha from a Shu seat for Liu Bei), run against a Sha attack, a Duel and Barbarians: the Lord is asked first; after he passes, each other living seat of the Force that holds a matching card is asked in turn order from him, others are skipped; the first answer settles the window and the answering seat plays from its own hand; passing everyone lets the original effect run (the hit lands); a Duel answered by a helper turns back as the Lord; a Rebel from the Force may answer; a seat outside the Force is never asked; a Zuo Ci holding a Wei Form is asked and one with no Form is not; no eligible helper means no extra window; a non-Lord Cao Cao is inert.
- [x] **Step 2: Run** `npx jest projects/content/src/lib/generals/lord-skills.spec.ts -t "Escort|Fierce General"`. Expected: FAIL.
- [x] **Step 3: Implement** `lordAnswerTrigger` in `lordAnswer.ts`: it matches an `OpenResponseEffect` whose `pendingResponse.respondingSeatId === owner.seatId` and whose `allowedCardIds` include `cardId`, and rewrites it so a pass leads to a copy of the same window addressed to the next eligible seat (living, `seatForce === force`, not the Lord, holding a matching card or `answeringConversions` conversion, as Wuxie's `holdsCounter` checks), with the window `id` suffixed by the asker. The last link keeps the original `context.effect`. Every link keeps `onAnswer` and `sourceCard`. In `duelCard.onResponse` use the Duel's original responder rather than the answerer's `seatId`. Give `escort` `triggers: [lordAnswerTrigger({ cardId: 'shan', force: 'Wei' })]` and `fierceGeneral` the same with `'sha'` and `'Shu'`.
- [x] **Step 4: Run** the tests and `npx jest projects/content projects/engine`. Expected: PASS.
- [x] **Step 5: Commit** `feat: Escort and Fierce General`.

### Task 10: Switch on and close the deferrals

**Files:**
- Modify: `projects/content/src/lib/modes/identity.ts` (`IMPLEMENTED_LORD_SKILL_IDS`), `projects/content/src/lib/modes/identity.spec.ts`, `projects/content/src/lib/lordFlags.spec.ts` (if it pins counts), `docs/deferrals.md`, `docs/architecture/` pages that mention inert Lord skills or Zuo Ci, `docs/superpowers/specs/2026-12-02-identity-mode-design.md`
- Test: full suite plus a simulation run

- [x] **Step 1: Write failing tests:** `IMPLEMENTED_LORD_SKILL_IDS` holds exactly `escort`, `exaltation`, `violent-tyrant`, `seem-foolish`, `takeover`, `amber-sky`, `rescued`, `bloodline`, `fierce-general`; at 8 seats the Lord gets 11 candidates and `identityMaxSeats` is still 8; a dealt Lord always has a working Lord skill or a plain General.
- [x] **Step 2: Run** `npx jest projects/content/src/lib/modes`. Expected: FAIL.
- [x] **Step 3: Implement** by listing the nine ids in `IMPLEMENTED_LORD_SKILL_IDS`; update the pinned numbers in `identity.spec.ts`; remove the entries "Identity Lord skills are inert" and "Zuo Ci is left out of Identity" from `docs/deferrals.md`; reword "Identity bots are not tuned for Lord skills" to say the skills now exist and bots only answer their windows legally (decline or pass); update the docs that describe the old state.
- [x] **Step 4: Run** `npm run verify`, the full `npx jest`, and `npm run sim -- identity-balance 100 5-8 rule-based 1` (use the command in `docs/architecture/bots-and-simulation.md` if its name differs). Expected: all green, every game finishes, the leak check finds no hidden role or Form.
- [x] **Step 5: Commit** `feat: switch on the Identity Lord skills and Zuo Ci`.

---

**Spec coverage:** Force rule (Task 1, 5, 6, 9); nine skills (Tasks 2, 3, 5, 6, 8, 9); Zuo Ci (Tasks 1, 4); approach A (Task 9); Play Phase buttons (Tasks 7, 8); switch-on, docs and deferrals (Task 10); bot tuning and Lord skills in Guozhan are non-goals and untouched.
