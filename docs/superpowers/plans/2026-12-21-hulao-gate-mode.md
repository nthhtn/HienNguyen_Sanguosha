# Hulao Gate Mode Implementation Plan

Note: What changed during the build is in [the design's "Changes during the build"](../specs/2026-12-21-hulao-gate-mode-design.md#changes-during-the-build).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A four-seat Single General mode, a fixed two-form Lü Bu against three Allies who retreat and regroup, playable offline Vs Bots and in online rooms.

**Architecture:**

- **Engine:** Four generic additions: A `Seat.retreat` status with Retreat and Regroup effects, a mode hook for what an unsaved death does, a cut-short-turn effect, and a few small hooks (silent HP reset, unarmed extra Sha targets, deck filter).
- **Content:** A `hulao-gate` mode module beside `landlord.ts` holds the roles, deal, flip, Retreat triggers and win rule. Its skills are mode skills in `ContentRegistry.skills`.
- **Setup:** The Lü Bu seat reaches the engine as `GameRules.lubuSeatId`; online, the server turns the `lubu` lobby side into it.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `protocol`, `server`, `app`), Angular standalone components with signals, TypeBox schemas.

**Spec:** `docs/superpowers/specs/2026-12-21-hulao-gate-mode-design.md`

## Global Constraints

- **Layering:** No game rule in an Angular component; the engine never reads Hulao Gate roles or ids.
- **No central conditional:** Hulao Gate code lives in its own files. Shared code gains generic hooks only.
- **Stored games:** Every new `GameRules` and `Seat` field is optional; absent keeps today's behaviour. Identity, Landlord and Kingdom Wars play exactly as before.
- **Mode id and roles:** Mode `hulao-gate`; roles `lubu`, `vanguard`, `center`, `marshal`; lobby sides `lubu` (1) and `ally` (3); skills `asura`, `divine-wrath`, `divine-halberd`, `ally-reforge`; reused skills `matchless`, `horsemanship` (the plan first named them `wushuang` and `mashu`).
- **Registry entry:** `style: 'single'`, `packIds: ['identity', 'okf']`, `defaultPackId: 'identity'`, `production: false`, `minSeats: 4`, `maxSeats: 4`.
- **Numbers:**
  - Lü Bu: 8 max HP and 8 HP; 8 opening cards; first turn. Second form: 4 max HP and 4 HP, flips at HP 4 or less, once.
  - Allies: 4 candidates each (disjoint). Opening cards: Vanguard 4, Center 3, Marshal 5.
  - Retreat counter 2; Regroup draws 4 at full HP. Death penalty: Draw 1 or recover 1 HP.
  - Divine Wrath: Draw 2 extra, hand limit +2. Divine Halberd: Up to 3 Sha targets when no weapon is equipped.
- **Deck:** Identity deck without Lightning and Indulgence; Supply Shortage stays. Banned Generals: Lü Bu, Zuo Ci, Yu Ji and the God Generals.
- **UI text:** English Title Case for labels, sentence case for sentences. Vietnamese is sentence case and draft (terms in the spec's table). Ids are never shown as they are.
- **Skill rules:** Use the `add-general-skill` skill to classify Asura, Divine Wrath, Divine Halberd and `ally-reforge` before writing them. The rule text is spec rules 7 to 15.
- **Process:** `npm run verify` and `npx jest` pass before the branch is handed over. Never push to or merge into `main`.

## Review Focus

- **Lü Bu dies in one hit from 8 HP to 0 or less:** He is dying, is not saved, and the Allies win; he never flips (Task 8 test).
- **Lü Bu is saved from dying at 1 HP:** He flips once back above 0 HP and takes the extra turn (Task 8 test).
- **The third Ally retreats while an effect is still resolving, or together with Lü Bu:** Lü Bu's death wins for the Allies; otherwise Lü Bu wins at once with no further trigger (Task 8 test).
- **A retreating Ally is named by an area card, Duel, Matchless or the death penalty:** It is skipped everywhere (Task 2 and Task 8 tests).
- **A regrouping Ally when the deck has fewer than 4 cards:** The draw pile reshuffles as for any draw, no crash (Task 3 test).
- **A room whose lobby has two Lü Bu members or none:** Start stays disabled and the server refuses it (Task 9 test).

---

### Task 1: Groundwork for a second sides mode

**Files:**
- Modify: `projects/app/src/app/online/lobby-sides.ts`, `projects/app/src/app/online/room-labels.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`, `projects/app/src/app/library/library-mode.ts`, `projects/content/src/lib/modes/registry.ts`
- Test: `projects/app/src/app/online/lobby-sides.spec.ts`, `projects/content/src/lib/modes/registry.spec.ts`

**Interfaces:**
- Produces: `ModeRegistration.inLibrary?: false` (registry flag; `landlord` sets it); `lobby.sidesNeeded` renders from a mode's `sides.list` ids with `lobby.side.<id>` names; a spec that every side id of every registered mode has `lobby.side.<id>` and `lobby.moveTo.<id>` in both catalogs.

- [ ] **Step 1: Write the failing specs.** A registry spec iterates `MODE_REGISTRATIONS` and asserts the two catalog keys exist for every side id (English and Vietnamese). A library spec asserts `LIBRARY_MODES` omits exactly the registrations with `inLibrary === false`. A lobby spec asserts the needed-sides hint for Landlord still reads as today.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes/registry.spec.ts projects/app/src/app/online/lobby-sides.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Replace the hard-coded `landlord` filter in `library-mode.ts` with the flag. Make the hint list sides by joining each `lobby.side.<id>` name with its count. Keep the existing key text so Landlord does not change.
- [ ] **Step 4: Run the same command plus** `npx jest projects/app/src/app/library`. Expected: PASS.
- [ ] **Step 5: Commit** `refactor: make the lobby sides hint and the library exclusion generic`.

### Task 2: Engine, the Retreat status

**Files:**
- Modify: `projects/engine/src/lib/domain/types.ts` (Seat), `projects/engine/src/lib/pipeline/effects.ts`, `projects/engine/src/lib/pipeline/events.ts`, `projects/engine/src/lib/rules/playbackTiming.ts`, and every consumer the audit in Step 3 finds
- Test: `projects/engine/src/lib/pipeline/retreat.spec.ts`

**Interfaces:**
- Produces:
  - `Seat.retreat?: { turnsLeft: number }`.
  - Effects `{ kind: 'RetreatSeatEffect'; seatId: string; turns: number }` and `{ kind: 'RegroupSeatEffect'; seatId: string; draw: number }`.
  - Events `SeatRetreatedEvent { seatId }` and `SeatRegroupedEvent { seatId }`.
  - `isInPlay(seat: Seat): boolean` exported from `engine`: Not eliminated and not retreating.

- [ ] **Step 1: Write the failing tests** in `retreat.spec.ts`:
  - Retreat moves the hand, equipment and judgment cards to the discard pile, clears chain, face-down and the other statuses, sets `turnsLeft`, and leaves `eliminated` false.
  - Regroup sets HP to max HP, clears `retreat`, draws the given count.
  - A retreating seat is not a legal target of Sha, Duel or an area card, is skipped by "all other players" effects, and does not count in distance or the number of living seats.
  - Damage and healing effects aimed at a retreating seat do nothing.
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/pipeline/retreat.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Audit and implement.**
  - Run `grep -rn "eliminated" projects/engine/src projects/content/src --include=*.ts`.
  - Replace each "is this seat alive" read with `isInPlay` where it means "can be played against" (targeting, distance, `livingSeatOrderFrom`, area-card seat lists, Matchless, win helpers).
  - Leave reads that mean "was removed from the game".
  - Add the two effects and events, and the playback timing entries.
- [ ] **Step 4: Run** `npx jest projects/engine projects/content`. Expected: PASS, so Identity, Landlord and Guozhan are unchanged.
- [ ] **Step 5: Commit** `feat(engine): add the Retreat seat status`.

### Task 3: Engine, turns with retreating seats, and the cut-short turn

**Files:**
- Modify: `projects/engine/src/lib/rules/phaseSequence.ts` (`advanceTurn`), `projects/engine/src/lib/pipeline/effects.ts`
- Test: `projects/engine/src/lib/rules/retreatTurns.spec.ts`

**Interfaces:**
- Consumes: Task 2's `Seat.retreat`, `RegroupSeatEffect`.
- Produces:
  - A retreating seat's turn comes up: With `turnsLeft > 0` it drops by 1 and the turn passes silently (no phases, no turn-start or turn-end triggers); at 0 the seat's turn is built as usual and `SeatRegroupDueEvent { seatId }` fires so a mode trigger can regroup it.
  - `{ kind: 'CutShortTurnEffect'; extraSeatId: string }`: Ends the turn in progress once the current resolution finishes, then `extraSeatId` takes an extra turn, and the order resumes after the seat whose turn was cut short (same `resumeAfterSeatId` mark as `GrantExtraTurnEffect`).

- [ ] **Step 1: Write the failing tests:**
  - A seat with `turnsLeft: 2` is skipped twice, its counter reads 1 then 0, and its third turn runs its phases.
  - A skipped turn raises no `PhaseChangedEvent`.
  - An extra turn granted to a retreating seat is skipped without changing the counter.
  - `CutShortTurnEffect` during a seat's Play Phase skips its remaining phases, plays the extra seat's turn, then continues with the seat after the cut-short one; during the extra seat's own turn it replaces that turn and the resume mark stays.
  - The `Regroup` draw reshuffles the discard pile when the draw pile has fewer than 4 cards.
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/rules/retreatTurns.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `advanceTurn` and the effect handler. The effect only records the cut (a turn flag the sequencer reads after the resolution stack empties), so the card or damage being resolved finishes first.
- [ ] **Step 4: Run** `npx jest projects/engine`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): skip retreating turns and cut a turn short`.

### Task 4: Engine, an unsaved death can be handled by the mode

**Files:**
- Modify: `projects/engine/src/lib/registry/types.ts` (`GameModeDefinition`), `projects/engine/src/lib/pipeline/effects.ts` (the dying resolution near line 563 to 581)
- Test: `projects/engine/src/lib/pipeline/unsavedDeath.spec.ts`

**Interfaces:**
- Produces: `GameModeDefinition.onUnsavedDeath?(state: GameState, seatId: string): Effect[] | null`. Called where the engine would eliminate a seat that was not saved. A non-null result replaces the elimination; the death events (`SeatDyingEvent`, the death-time triggers) still fire; `null` or an absent hook eliminates as today.

- [ ] **Step 1: Write the failing tests:** A mode whose hook returns `[RetreatSeatEffect]` leaves the seat not eliminated, in Retreat, after an unsaved dying; `after:SeatDyingEvent` triggers still run; with no hook, the seat is eliminated as before; a rescued seat never calls the hook.
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/pipeline/unsavedDeath.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the hook call. Add an event `SeatDiedEvent { seatId; killerSeatId? }` raised in both paths so a mode can trigger the death penalty without `SeatEliminatedEvent`.
- [ ] **Step 4: Run** `npx jest projects/engine projects/content`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): let a mode handle an unsaved death`.

### Task 5: Engine and content, small generic hooks

**Files:**
- Modify: `projects/engine/src/lib/pipeline/effects.ts`, `projects/engine/src/lib/registry/types.ts`, `projects/engine/src/lib/domain/types.ts` (`GameRules`), `projects/content/src/lib/cards/sha.ts`, `projects/content/src/lib/modes/setupHelpers.ts`, `projects/protocol/src/` (the rules schema)
- Test: `projects/engine/src/lib/pipeline/resetHp.spec.ts`, `projects/content/src/lib/cards/shaUnarmed.spec.ts`, `projects/content/src/lib/modes/setupHelpers.spec.ts`, `projects/protocol/src/schemas/rooms.spec.ts`

**Interfaces:**
- Produces:
  - `{ kind: 'ResetHpEffect'; seatId: string; maxHp: number; hp: number }`: Sets both silently (no HP events, no Recover), and clears `chained` and `faceDown`.
  - `AbilityModifiers.extraTargetsWhenUnarmed?: Record<string, number>`, read in `sha.ts` beside `extraTargetsWhenLastCard`: With no weapon equipped, the Sha may take that many extra targets, each within range.
  - `roleModeTable(..., options?: { excludeCardIds?: string[]; openingHand?: (seatId: string) => number })`: Drops the cards from the deck before the shuffle and sets each seat's opening hand count (default 4 for all).
  - `GameRules.lubuSeatId?: string`, accepted by the protocol schema.

- [ ] **Step 1: Write the failing tests:**
  - `ResetHpEffect` from 8/1 to 4/4 raises no HP-changed or Recover event and clears chain and face-down.
  - A Sha with `extraTargetsWhenUnarmed: { sha: 2 }` allows 3 targets unarmed and 1 with a weapon worn; every target must be in range.
  - `roleModeTable` with `excludeCardIds: ['lightning', 'indulgence']` leaves neither in the deck (use the real ids; confirm them in `projects/content/src/lib/cards/`), and `openingHand` gives hands of 8, 4, 3, 5.
  - The rules schema accepts and rejects `lubuSeatId` like `landlordSeatId`.
- [ ] **Step 2: Run** the four spec files. Expected: FAIL.
- [ ] **Step 3: Implement** each hook. The defaults keep every existing mode's output byte-identical (seeded games must not change).
- [ ] **Step 4: Run** `npx jest projects/engine projects/content projects/protocol`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add the silent HP reset, unarmed extra targets, deck filter and lubuSeatId`.

### Task 6: Content, the rules module

**Files:**
- Create: `projects/content/src/lib/modes/hulaoGateRules.ts`
- Test: `projects/content/src/lib/modes/hulaoGateRules.spec.ts`

**Interfaces:**
- Produces:
  - `type HulaoGateRole = 'lubu' | 'vanguard' | 'center' | 'marshal'`; `const HULAO_GATE_SEATS = 4`.
  - `HULAO_GATE_SIDES = [{ id: 'lubu', count: 1 }, { id: 'ally', count: 3 }] as const satisfies readonly ModeSide[]`.
  - `OPENING_HANDS: Record<HulaoGateRole, number>` = lubu 8, vanguard 4, center 3, marshal 5; `ALLY_ROLES_IN_TURN_ORDER = ['vanguard', 'center', 'marshal']`; `RETREAT_TURNS = 2`; `REGROUP_DRAW = 4`; `ALLY_CANDIDATES = 4`; `BANNED_GENERAL_IDS`; `EXCLUDED_CARD_IDS`.
  - `hulaoGateResult(state: GameState): GameResult | null`: Lü Bu eliminated → `winningSide: 'ally'` with all three Allies winning; all three Allies retreating or eliminated → `'lubu'`; Lü Bu's death is checked first.

- [ ] **Step 1: Write the failing tests:** Lü Bu eliminated, with all Allies in Retreat, gives an Ally win; all three Allies retreating with Lü Bu alive gives a Lü Bu win; two retreating gives `null`; `seatRoles` lists all four roles; `winningSeatIds` and `losingSeatIds` partition the seats.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes/hulaoGateRules.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the constants and `hulaoGateResult` after `landlordRules.ts`.
- [ ] **Step 4: Run it again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): Hulao Gate rules module`.

### Task 7: Content, the mode skills

**Files:**
- Create: `projects/content/src/lib/modes/hulaoGateSkills.ts`
- Modify: `projects/content/src/lib/registry.ts` (`skills` map), `projects/content/src/lib/display.ts` (`ABILITY_HINTS`, `MODE_SKILL_NAMES` and the prompt tables), the Vietnamese `prose.json` (draft)
- Test: `projects/content/src/lib/modes/hulaoGateSkills.spec.ts`

**Interfaces:**
- Consumes: Task 5's `extraTargetsWhenUnarmed`, the existing `handLimitBonus` modifier and Recast.
- Produces `SkillDefinition` exports `asura`, `divineWrath`, `divineHalberd`, `allyReforge`, and the existing `matchless` and `horsemanship` reachable by id from the mode's grants.
  - `asura`: After the Prepare Phase, once, optional: Pick a hand card and a judgment card of the same suit; discard both. Offered only when such a pair exists. Same timing as Soar.
  - `divineWrath` (compulsory): +2 cards at its owner's Draw Phase; `modifiers.handLimitBonus` returns 2.
  - `divineHalberd`: `modifiers.extraTargetsWhenUnarmed: { sha: 2 }`.
  - `allyReforge`: Play Phase, any number of times: Discard a Weapon from hand, draw 1 (calls the existing Recast path).

- [ ] **Step 1: Write the failing tests** for each skill, with the spec's values: Asura with a matching suit, with no match (nobody asked), and used once per phase; Divine Wrath draws 4 in the Draw Phase and lifts the hand limit by 2 only while held; Divine Halberd allows 3 targets unarmed and 1 armed; `allyReforge` turns a Weapon into 1 card and refuses a non-Weapon.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes/hulaoGateSkills.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the skills. Put the `add-general-skill` classification table in a comment above each, as `landlordSkills.ts` does.
- [ ] **Step 4: Run** `npx jest projects/content`. Expected: PASS, including the display and Vietnamese catalog specs.
- [ ] **Step 5: Commit** `feat(content): Hulao Gate skills`.

### Task 8: Content, the mode and its triggers

**Files:**
- Create: `projects/content/src/lib/modes/hulaoGate.ts`
- Modify: `projects/content/src/lib/modes/registry.ts`, `projects/content/src/lib/modes/index.ts`, `projects/content/src/public-api.ts`, `projects/content/src/lib/modes/identity.ts` (only to export what the pool needs)
- Test: `projects/content/src/lib/modes/hulaoGate.spec.ts`

**Interfaces:**
- Consumes: Tasks 2 to 7.
- Produces:
  - `hulaoGateMode: GameModeDefinition` with `id: 'hulao-gate'`, `maxSeats: () => 4`, `onUnsavedDeath` returning Retreat for an Ally and `null` for Lü Bu.
  - Registry entry `MODE_REGISTRATIONS['hulao-gate']` with `sides: { list: HULAO_GATE_SIDES, rules: (s) => ({ lubuSeatId: s['lubu'][0] }) }`.
  - `hulaoGatePool(registry, addOns): string[]`: The Identity pool less `BANNED_GENERAL_IDS`.

- [ ] **Step 1: Write the failing tests** (build the table with `setup` and drive it with the engine helpers the Landlord spec uses):
  - Setup: Refuses other seat counts and decks; the Lü Bu seat comes from `rules.lubuSeatId` or the seeded RNG; roles follow turn order; hands are 8/4/3/5; Lightning and Indulgence are absent; Lü Bu is dealt his fixed General at 8 HP with Matchless and Horsemanship; Allies get 4 disjoint candidates, none banned; Lü Bu has the first turn.
  - Flip: After damage takes him to 3 HP he is at 4/4 with Asura, Divine Wrath, Divine Halberd and the cut-short extra turn; his hand and equipment stay; chain and face-down clear; it fires once; a hit from 8 to 0 that is not saved never flips; a Peach at 0 HP leads to the flip after the rescue; an iron chain hitting him twice flips once, after the chain.
  - Retreat: An Ally's unsaved death retreats it, discards everything, fires the death events, and each living Ally gets draw 1 or recover 1 (recover offered only when hurt, retreating Allies not asked); its third turn regroups it at full HP with 4 cards and a normal Draw Phase.
  - Win: Both rules from Task 6 end the game through `checkWinCondition`.
  - Allies gain `ally-reforge` when they choose their General.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes/hulaoGate.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the mode like `landlord.ts`: The flip trigger on damage, HP loss and a rescue (reuse `hpDropTriggers`), the death penalty on `SeatDiedEvent`, the Regroup on `SeatRegroupDueEvent`.
- [ ] **Step 4: Run** `npx jest projects/content projects/engine`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): Hulao Gate mode`.

### Task 9: Server and protocol

**Files:**
- Modify: `projects/server/src/rooms/setup.ts`, `projects/server/src/rooms/roomService.ts`, `projects/protocol/src/schemas/rooms.ts`
- Test: `projects/server/src/rooms/roomGames.spec.ts`, `projects/server/src/rooms/roomService.spec.ts`, `projects/server/src/rooms/soloRooms.spec.ts`, `projects/protocol/src/schemas/rooms.spec.ts`

**Interfaces:**
- Consumes: The registry `sides` for `hulao-gate`.
- Produces: A started Hulao Gate room stores `rules.lubuSeatId` from the `lubu` member's seat; `checkRoomSetup` accepts exactly 4 members, 1 `lubu` and 3 `ally`, and refuses any other count or side mix; Vs Bots rooms open the lobby first, as Landlord does.

- [ ] **Step 1: Write the failing tests:** Start with 1 Lü Bu and 3 Allies stores `lubuSeatId` and plays; two Lü Bu members, none, or three members is refused; a bot-only Vs Bots room starts with a seeded Lü Bu seat; switching the room from Hulao Gate to Identity drops the sides.
- [ ] **Step 2: Run** `npx jest --selectProjects server protocol -t "Hulao"`. Expected: FAIL.
- [ ] **Step 3: Implement** by following the Landlord path in each file (grep `landlord` in each).
- [ ] **Step 4: Run** `npx jest --selectProjects server protocol`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): start Hulao Gate rooms from lobby sides`.

### Task 10: Bots and the simulator

**Files:**
- Create: `projects/bots/src/lib/hulaoGate.ts`, `projects/sim/src/hulaoGate.ts`
- Modify: `projects/bots/src/lib/helpers.ts`, `projects/bots/src/lib/skills.ts`, `projects/bots/src/lib/table-rank.ts`
- Test: `projects/bots/src/lib/hulaoGate.spec.ts`, `projects/sim/src/hulaoGate.spec.ts`

**Interfaces:**
- Consumes: `landlord.ts` in bots for the two-sides view.
- Produces: A bot view that treats `lubu` and the three Ally roles as two public sides; bot rules for Asura, `ally-reforge`, Divine Halberd target counts and the death penalty (recover when hurt, else draw); retreating seats are never chosen as targets; the sim helper `playHulaoGateGame(seed: number)`.

- [ ] **Step 1: Write the failing tests:** A bot Ally never targets a retreating seat or a fellow Ally; the death penalty picks recover when hurt and draw otherwise; a bot uses Asura on Supply Shortage with a same-suit card; a bot reforges a spare Weapon; 30 seeded bot-only games all end with a result, none throws, and both sides win at least once.
- [ ] **Step 2: Run** `npx jest --selectProjects bots sim -t "Hulao"`. Expected: FAIL.
- [ ] **Step 3: Implement** the bot view beside the Landlord one without changing Identity's policy.
- [ ] **Step 4: Run** `npx jest --selectProjects bots sim`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(bots): play Hulao Gate on both sides`.

### Task 11: App

**Files:**
- Modify:
  - **Setup and services:** `projects/app/src/app/setup/setup.ts`, `projects/app/src/app/game.service.ts`, `projects/app/src/app/labels.ts`.
  - **Board:** `projects/app/src/app/game-board/role-badge.ts`, `projects/app/src/app/game-board/victory-board.ts`, `projects/app/src/app/game-board/victory-columns.ts`, the seat tile component in `projects/app/src/app/game-board/`.
  - **Online:** `projects/app/src/app/online/room-labels.ts`.
  - **Catalogs:** `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`.
  - **Wiki:** `projects/app/src/app/wiki/rules/rules-pages.ts`, `projects/app/src/app/wiki/wiki.routes.ts`.
- Create: `projects/app/src/app/wiki/rules/identity/hulao-gate.ts`
- Test: The matching `*.spec.ts` beside each, plus `identity-pages.en.spec.ts` and `identity-pages.vi.spec.ts`

**Interfaces:**
- Consumes: The registry entry and the engine state; no rule logic in components.
- Produces: The offline "Lü Bu" field ("You" or "Random") passing `lubuSeatId`; role badges "Lü Bu", "Vanguard", "Center", "Marshal"; a Retreat tile showing turns left; a flip notice and the form label ("Divine Lü Bu", "Enraged God of War"); victory headlines "Lü Bu Wins" and "Allies Win"; English and Vietnamese (draft) catalog entries; a Hulao Gate rules page under Landlord.

- [ ] **Step 1: Write the failing component specs:** The setup field appears only for this mode and sets the rule; badges render for the four roles; a seat in Retreat shows its turns left; the victory window names the side; every new catalog key exists in both languages with no id shown raw.
- [ ] **Step 2: Run** `npx jest --selectProjects app -t "Hulao"`. Expected: FAIL.
- [ ] **Step 3: Implement** by following the Landlord additions in each file.
- [ ] **Step 4: Run** `npx jest --selectProjects app` and `npm run i18n:status`. Expected: PASS; the new Vietnamese shows as draft.
- [ ] **Step 5: Commit** `feat(app): Hulao Gate in setup, the board and the rules wiki`.

### Task 12: Docs and final checks

**Files:**
- Modify: `docs/deferrals.md` (remove "Lobby sides before Hulao Gate" if done; add anything left), `docs/architecture/content-and-extensibility.md`, `docs/superpowers/specs/2026-12-21-hulao-gate-mode-design.md` (status and "Changes during the build")

- [ ] **Step 1: Update the docs** under the project's documentation style (bullets, capitals, short cells).
- [ ] **Step 2: Run** `npm run verify`, then `npx jest`. Expected: Both pass.
- [ ] **Step 3: Look at it in a browser:** Start the dev server, play a Vs Bots Hulao Gate game through the flip and one Retreat, and note what looks wrong.
- [ ] **Step 4: Commit** `docs: record Hulao Gate`.
