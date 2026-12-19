# Landlord Mode Implementation Plan

> **Later change:** The online Landlord Host/Random room setting described here was later replaced by lobby sides. See [2026-12-18-lobby-sides-design.md](../specs/2026-12-18-lobby-sides-design.md).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A three-seat Single General mode, one Landlord against two Peasants, playable offline Vs Bots and in online rooms.

**Architecture:**

- **Content:** A new `landlord` mode module beside `identity.ts` reuses the common triggers, the deck and Identity's first-chooser deal.
- **Skills:** The Landlord's two skills are mode skills, kept in a new `ContentRegistry.skills` map and granted with `GainSkillEffect`.
- **Setup:** The Landlord seat reaches the engine as `GameRules.landlordSeatId`. Online, the room stores a `landlord: 'host' | 'random'` choice that the server turns into that seat at game start.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `protocol`, `server`, `app`), Angular standalone components with signals, TypeBox schemas.

**Spec:** `docs/superpowers/specs/2026-12-18-landlord-mode-design.md`

## Global Constraints

- **Layering:** No game rule in an Angular component; the engine never reads the mode's roles except through the existing `lordSkillInert`.
- **No central conditional:** Landlord code lives in its own files. Shared code gains generic hooks only (`ContentRegistry.skills`, `extraShaPlays`, `modeIdOfState`).
- **Stored games:** Every new `GameRules` field is optional; absent keeps today's behaviour. Identity and Kingdom Wars play exactly as before.
- **Mode id and roles:** Mode `landlord`; roles `landlord`, `peasant`; skills `soar`, `domineer`; choice reason kind `peasant-reward`.
- **Registry entry:** `style: 'single'`, `packIds: ['identity', 'okf']`, `defaultPackId: 'identity'`, `production: false`, `minSeats: 3`, `maxSeats: 3`.
- **Numbers:** The Landlord is dealt 5 candidates, each Peasant 3. The Landlord gets +1 max HP and +1 HP. Starting hands are 4. The Peasant reward is draw 2 or recover 1.
- **UI text:** English Title Case for labels, sentence case for sentences. Vietnamese is sentence case and draft: Đấu địa chủ, Địa chủ, Nông dân, Phi dương, Bạt hỗ.
- **Skill rules:** Use the `add-general-skill` skill to classify Soar and Domineer before writing them. The rule text is spec rule 3 and its "Rule details".
- **Process:** `npm run verify` and `npx jest` pass before the branch is handed over. Never push to or merge into `main`.

## Review Focus

- **"Host" Landlord when the host is gone or bot-controlled at start:** The server falls back to a seeded random seat and does not crash (Task 6 test).
- **A Peasant dies as the second Peasant:** The game ends with no reward prompt (Task 4 test).
- **Soar with under 2 hand cards or an empty judgment area:** Nobody is asked (Task 3 test).
- **The host switches a Landlord room to Identity in the lobby:** The stored `landlord` choice is dropped, not sent to an Identity game (Task 6 test).
- **A dev scenario or restored local state with Landlord roles:** It resolves under the Landlord mode, not Identity (Task 7 test).

---

### Task 1: Engine and content hooks

**Files:**
- Modify: `projects/engine/src/lib/registry/types.ts` (`ContentRegistry`, `AbilityModifiers`)
- Modify: `projects/engine/src/lib/registry/lookup.ts` (`findSkill`)
- Modify: `projects/engine/src/lib/domain/types.ts` (`GameRules`, `DecisionReason`)
- Modify: `projects/content/src/lib/shared/queries.ts` (`shaLimit`, `shaPlayRevealOwner`)
- Test: `projects/engine/src/lib/registry/lookup.spec.ts`, `projects/content/src/lib/shared/queries.spec.ts` (create either if missing)

**Interfaces:**
- Produces:
  - `ContentRegistry.skills?: Map<string, SkillDefinition>`: Skills printed on no General (mode skills).
  - `findSkill(registry, id)`: Searches Generals first, then `registry.skills`.
  - `AbilityModifiers.extraShaPlays?: number`: Added to the Sha limit after the highest `shaLimit` is taken. Several sum.
  - `GameRules.landlordSeatId?: string`: Read only by the Landlord mode.
  - `DecisionReason` gains `| { kind: 'peasant-reward' }`.

- [ ] **Step 1: Write the failing tests**

```ts
it('finds a mode skill no General prints', () => {
  const soar: SkillDefinition = { id: 'test-mode-skill' };
  const registry: ContentRegistry = { cards: new Map(), generals: new Map(), skills: new Map([[soar.id, soar]]) };
  expect(findSkill(registry, 'test-mode-skill')).toBe(soar);
});
it('prefers a General skill over a mode skill of the same id', () => { /* General's object is returned */ });
```

```ts
it('adds extraShaPlays on top of the highest shaLimit', () => {
  // A seat holding a skill with { extraShaPlays: 1 } and no weapon: shaLimit === 2.
  // With Crossbow (shaLimit Infinity) as well: Infinity.
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx jest --selectProjects engine content -t "mode skill|extraShaPlays"`
Expected: FAIL (`skills` not on the type, limit 1).

- [ ] **Step 3: Implement**

- **`findSkill`:** Falls back to `registry.skills?.get(skillId)`.
- **`shaLimit`:** `base` stays the max of `shaLimit` modifiers; add the sum of `extraShaPlays` over the same abilities, then the existing `extraPlay` flag.
- **`shaPlayRevealOwner`:** Uses the same sum.
- **Comments:** One line each on the new type fields.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest --selectProjects engine content`
Expected: PASS, no other spec changed.

- [ ] **Step 5: Commit**

`git commit -m "feat(engine): mode skills, extra Sha plays and the Landlord rule fields"`

### Task 2: The Landlord mode (setup, deal, bonus, result)

**Files:**
- Create: `projects/content/src/lib/modes/landlordRules.ts`, `projects/content/src/lib/modes/landlord.ts`
- Modify: `projects/content/src/lib/modes/index.ts` (`MODES`, new `modeIdOfState`), `projects/content/src/lib/modes/registry.ts`, `projects/content/src/index.ts` (exports, if the barrel lists them)
- Test: `projects/content/src/lib/modes/landlord.spec.ts`, `projects/content/src/lib/modes/registry.spec.ts`

**Interfaces:**
- Consumes: `GameRules.landlordSeatId` (Task 1), `identityPool`, `buildDeckSpec`, `deckFor`, and the common triggers.
- Produces:
  - `type LandlordRole = 'landlord' | 'peasant'`, `LANDLORD_SEATS = 3`, `landlordResult(state: GameState): GameResult | null` in `landlordRules.ts`.
  - `landlordMode: GameModeDefinition` (id `'landlord'`) and `LANDLORD_SKILL_IDS = ['soar', 'domineer'] as const` in `landlord.ts`.
  - `modeIdOfState(state: Pick<GameState, 'seats'>): 'guozhan' | 'identity' | 'landlord'`: `landlord` when any seat's role is `landlord` or `peasant`, `identity` when any other role is set, else `guozhan`.
  - `MODE_REGISTRATIONS.landlord` as in the Global Constraints.

- [ ] **Step 1: Write the failing tests** (`landlord.spec.ts`)

- **`refuses any seat count but 3`:** `createGame(landlordMode, registry, seatsOf(4), 1)` throws; the same for 2.
- **`refuses a deck other than identity`:** Throws with `{ deck: 'kingdomWars' }`.
- **`seats the Landlord named by the rules`:** With `{ landlordSeatId: 'seat-2' }`, seat-2 has role `landlord`, the others `peasant`, every seat has `roleRevealed: true`, `turn.ownerSeatId === 'seat-2'` and `generalSelection.firstSeatId === 'seat-2'`.
- **`draws the Landlord at random when the rules name none`:** Over seeds 1 to 30 each seat is Landlord at least once; one seed gives the same Landlord twice (seeded).
- **`deals 5 to the Landlord, then 3 to each Peasant without the Landlord's pick`:** The Landlord's candidates have length 5 and the others are empty. After the Landlord chooses (`chooseAll`), each Peasant has 3, with no overlap and no Landlord pick.
- **`never deals a God General`:** Even with `addOnPackIds: ['god']`, no candidate's `pack` is `god`. Deals OKF Generals when `['okf']` is ticked (the pool grows by the OKF count).
- **`gives the Landlord +1 max HP, +1 HP and both skills on choosing`:** After the Landlord chooses a General with printed max HP h, `maxCombinedHp === h + 1`, `combinedHp === h + 1`, and `gainedSkills` holds `soar` and `domineer` on the `main` slot. `generalSelection.hpBonus` is `{ [landlord]: 1 }`.
- **`leaves Lord skills inert`:** A Landlord seated with Cao Cao has `escort` not in `skillsInPlay`.
- **`landlordResult`:**
  - **Landlord dies:** `winningSide 'peasant'`, both Peasants in `winningSeatIds`, even when one is eliminated.
  - **Both Peasants out:** `winningSide 'landlord'`.
  - **One Peasant out, Landlord alive:** null.
  - **`seatRoles`:** Holds all three roles.
- **`modeIdOfState`:** `landlord` for Landlord seats, `identity` for a Lord table, `guozhan` for no roles.

In `registry.spec.ts`:

- **Seat limits:** `seatLimitsFor('landlord', registry)` is `{ min: 3, max: 3 }`.
- **Pack checks:** `checkRoomSetup({ modeId: 'landlord', contentPackIds: ['identity', 'god'] }, { production: false })` is `pack_not_accepted`; with `['identity', 'okf']` it is ok; in production it is `development_only`.
- **Style:** `modeStyleOf('landlord') === 'single'`.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx jest --selectProjects content -t landlord`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

- **`landlordMode.setup`:** Mirrors `identityMode.setup` (zones, 4-card hands, `players`) with these differences:
  - **Roles:** From `rules.landlordSeatId`, else a seeded pick with `shuffle(seatIds, rng)[0]`, done before the deal so the seed order is fixed.
  - **Deal:** `shuffle(identityPool(registry, addOns), rng)`. The Landlord gets the first 5. `laterDeal` is `{ seatIds: peasants, pool: <a second seeded shuffle of the whole pool>, perSeat: 3 }`, as Identity's `dealCandidates` does. The engine leaves out the Landlord's pick when it deals the later seats, so the 4 unpicked Landlord candidates may reach a Peasant, as in Identity.
- **Triggers:** `judgmentPhaseTrigger`, `discardEliminatedSeatTrigger`, `drawPhaseTrigger`, `spareDealTrigger`, `hpDropTriggers` (both points), plus `landlordBonusTrigger` on `after:GeneralsChosenEvent` for the Landlord's seat. Its effects are `GrantMaxHpEffect` amount 1 and one `GainSkillEffect` per id in `LANDLORD_SKILL_IDS` on slot `main`. The Peasant reward joins in Task 4.
- **`maxSeats`:** Returns 3.
- **`MODES`:** Gains `landlord: landlordMode`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest --selectProjects content`
Expected: PASS. The `GainSkillEffect` for `soar` and `domineer` needs Task 3's skills; until then the test stubs `registry.skills` with two bare definitions.

- [ ] **Step 5: Commit**

`git commit -m "feat(content): Landlord mode setup, deal and result"`

### Task 3: Soar and Domineer

**Files:**
- Create: `projects/content/src/lib/modes/landlordSkills.ts`
- Modify: `projects/content/src/lib/registry.ts` (`buildContentRegistry` adds `skills: new Map(LANDLORD_SKILLS.map(...))`)
- Modify: `projects/content/src/lib/display.ts` (hint and prompt texts, as other skills have)
- Modify: The Vietnamese skill catalog the `add-general-skill` skill names (draft entries)
- Test: `projects/content/src/lib/modes/landlordSkills.spec.ts`

**Interfaces:**
- Produces: `soar: SkillDefinition`, `domineer: SkillDefinition`, `LANDLORD_SKILLS: readonly SkillDefinition[]`.

- [ ] **Step 1: Classify both skills with the `add-general-skill` skill**

Write the mechanics list it produces into the top comment of `landlordSkills.ts`.

- [ ] **Step 2: Write the failing tests**

- **`Domineer draws 1 at the start of the Prepare Phase`:** The Landlord's hand grows by 1 on `PhaseChangedEvent` phase `Start`, with no ask.
- **`Domineer allows a second Sha in the Play Phase`:** After one Sha, a second Sha is still a legal play; a third is not, without a weapon.
- **`Domineer only works for its holder`:** A Peasant's draw and Sha limit are unchanged.
- **`Soar asks at the start of the Judgment Phase`:** The Landlord holds Indulgence in its judgment area and 2 or more hand cards, so it is asked. Using Soar asks it to pick 2 hand cards, then 1 judgment card. Both hand cards go to the discard pile, the judgment card is discarded, and the judgment does not happen.
- **`Soar is not asked`:** Not with 1 hand card, not with an empty judgment area, and not in another seat's turn.
- **`Soar declined`:** The judgment resolves as usual.

- [ ] **Step 3: Run the tests to see them fail**

Run: `npx jest --selectProjects content -t "Soar|Domineer"`
Expected: FAIL.

- [ ] **Step 4: Implement**

- **`domineer`:** `{ id: 'domineer', compulsory: true, modifiers: { extraShaPlays: 1 }, triggers: [on<PhaseChangedEvent>('after:PhaseChangedEvent', …phase 'Start', own seat → draw 1)] }`.
- **`soar`:** An optional trigger at Judgment Phase start, shaped like Divine Wisdom in `kingdom-wars-shu.ts`: `ask` → `onStep` picks 2 hand cards → picks 1 judgment card → `used`, discards.
  - **Timing check:** It must run before the judgment trigger reads the area; confirm against `judgmentPhaseTrigger` in `commonTriggers.ts`, and use a `before:` point if `after:PhaseChangedEvent` comes too late.

- [ ] **Step 5: Run the tests to see them pass, plus Task 2's**

Run: `npx jest --selectProjects content`
Expected: PASS; remove Task 2's stub of `registry.skills`.

- [ ] **Step 6: Commit**

`git commit -m "feat(content): Landlord skills Soar and Domineer"`

### Task 4: The Peasant reward

**Files:**
- Modify: `projects/content/src/lib/modes/landlord.ts` (new trigger)
- Test: `projects/content/src/lib/modes/landlord.spec.ts`

**Interfaces:**
- Consumes: `DecisionReason { kind: 'peasant-reward' }` (Task 1).
- Produces: A choice with option ids `recover` and `draw`, labels `Recover 1 HP` and `Draw 2 Cards` (the same ids and labels as the partner reward, so the history and bot code can share them).

- [ ] **Step 1: Write the failing tests**

- **`offers the surviving Peasant draw 2 or recover 1 when wounded`:** A Peasant is eliminated, and the other, at 2 of 3 HP, gets `pendingChoice.reason.kind === 'peasant-reward'` with both options. `recover` heals 1 and `draw` draws 2.
- **`draws 2 with no prompt at full HP`:** No pending choice; the hand grows by 2.
- **`gives nothing when the game is over`:** The second Peasant's elimination ends the game; no choice, no draw.
- **`gives nothing for the Landlord's death`:** The game ends.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx jest --selectProjects content -t "Peasant"`
Expected: FAIL.

- [ ] **Step 3: Implement**

`peasantRewardTrigger` on `after:SeatEliminatedEvent` with `afterSkills: true`.

- **Condition:** The victim is a Peasant, `landlordResult(state) === null`, and a living Peasant remains.
- **Effect:** `OpenChoiceEffect` when that Peasant is hurt, else `DrawCardsEffect` count 2.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest --selectProjects content`
Expected: PASS.

- [ ] **Step 5: Commit**

`git commit -m "feat(content): the Peasant reward"`

### Task 5: Bots and the simulator

**Files:**
- Create: `projects/bots/src/lib/landlord.ts`, `projects/sim/src/landlord.ts`
- Modify: `projects/bots/src/lib/helpers.ts` (`isAlly`), `projects/bots/src/lib/table-rank.ts`, `projects/bots/src/lib/rule-based.ts` (reward choice), `projects/bots/src/lib/skills.ts` (Soar's ask)
- Test: `projects/bots/src/lib/landlord.spec.ts`, `projects/sim/src/landlord.spec.ts`

**Interfaces:**
- Produces:
  - `isLandlordView(view: GameState, me: Seat): boolean`: `me.role` is `landlord` or `peasant`.
  - `landlordAlly(me: Seat, other: Seat): boolean`: Both are Peasants, other alive, not me.
  - `playLandlordGame(seed: number, policy?: BotKind, landlordSeatId?: string): RunGameResult` in sim.

- [ ] **Step 1: Write the failing tests**

- **Allies:** A Peasant's `isAlly` is true for the other living Peasant and false for the Landlord; the Landlord has no allies.
- **Targeting:** The table rank never scores the bot's own ally above an enemy; check it with the same fixture style as `identity-rank.spec.ts`.
- **Reward choice:** The bot picks `recover` at 1 or 2 HP and `draw` otherwise.
- **Soar:** The bot uses Soar holding Indulgence or Lightning with 3 or more hand cards. It declines with an empty judgment area, which isn't asked anyway, and when keeping 2 cards matters more: only Peach or Shan in hand.
- **Sim:** `playLandlordGame` over seeds 1 to 20 with `rule-based` finishes every game under the action cap, with a `winningSide` of `landlord` or `peasant`. Each also passes `invariants.ts`.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx jest --selectProjects bots sim -t -i landlord`
Expected: FAIL.

- [ ] **Step 3: Implement**

- **Ally checks:** `isAlly` and the table rank check `isLandlordView` before `isIdentityView`; Identity's code is unchanged.
- **Reward choice:** Handled beside the `partner-reward` branch in `rule-based.ts` (`recover` at HP ≤ 2, else `draw`).
- **Soar:** Its decision sits in `skills.ts` like `kingdomWars:divine-wisdom`, and it discards the two lowest-`keepRank` cards.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest --selectProjects bots sim`
Expected: PASS.

- [ ] **Step 5: Commit**

`git commit -m "feat(bots): Landlord and Peasant bots, Landlord simulator runs"`

### Task 6: Protocol and server

**Files:**
- Modify: `projects/protocol/src/schemas/rooms.ts` (`RoomRulesSchema`), `projects/protocol/src/rooms.ts` (`RoomSnapshot.rules` type, export `LandlordChoice`)
- Modify: `projects/server/src/rooms/setup.ts` (`rulesForSetup`), `projects/server/src/rooms/roomService.ts` (`startGame`), `projects/server/src/persistence/records.ts` (room `rules` type)
- Test: `projects/server/src/rooms/setup.spec.ts`, `projects/server/src/rooms/roomService.spec.ts`, `projects/protocol` schema spec

**Interfaces:**
- Produces:
  - `type LandlordChoice = 'host' | 'random'`.
  - `RoomRulesSchema` gains `landlord: Type.Optional(Union(Literal('host'), Literal('random')))`.
  - `RoomStoredRules = GameRules & { landlord?: LandlordChoice }` for the room record and snapshot.
  - `landlordSeatFor(choice: LandlordChoice | undefined, seats: readonly GameSeat[], hostPlayerId: string | null, hostIsPlaying: boolean): string | undefined`: A pure helper in `setup.ts`.

- [ ] **Step 1: Write the failing tests**

- **`rulesForSetup` keeps the choice for Landlord only:** It keeps `landlord: 'host'` for a `landlord` setup and drops it for `identity` and `guozhan`. An absent choice for a `landlord` setup becomes `'host'`.
- **`landlordSeatFor`:**
  - **`'host'`:** Returns the host's seat id.
  - **Host can't play:** `'host'` with a null host, or a host who isn't playing, returns undefined (random in the engine).
  - **`'random'`:** Returns undefined.
- **`startGame` for a Landlord room:** The stored game's `rules.landlordSeatId` is the host's seat, the stored rules have no `landlord` key, and the opening state's Landlord is that seat.
- **`lobby.setRules` from Landlord to Identity:** The room's rules lose `landlord`.
- **Validation:** Create-room with `landlord: 'boss'` is refused by the schema.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx jest --selectProjects protocol server -t -i landlord`
Expected: FAIL.

- [ ] **Step 3: Implement**

- **`rulesForSetup`:** Now reads `_rules.landlord` (rename the parameter).
- **`startGame`:** After `drawSeats`, sets `landlordSeatId` from `landlordSeatFor`, removes `landlord`, and passes the result to `openingState` and `games.create`.
- **"Host is playing":** The host member exists and is not `botControlled` or departed; use the member flags the room already keeps.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest --selectProjects protocol server`
Expected: PASS.

- [ ] **Step 5: Commit**

`git commit -m "feat(server): Landlord rooms and the Landlord choice"`

### Task 7: Offline Setup and the local game

**Files:**
- Modify: `projects/app/src/app/deck-picker.ts` (lists modes, not decks)
- Modify: `projects/app/src/app/setup/setup.ts` (mode signal, Landlord field)
- Modify: `projects/app/src/app/game.service.ts` (`startGame` takes a mode id; `rulesFor`, `maxSeatsFor`, `minSeatsFor` by mode; `startFromState` uses `modeIdOfState`)
- Modify: `projects/app/src/app/all-human-state.testing.ts`, `projects/app/src/app/scenario-kit/recipe.ts` (use `modeById(modeIdOfState(state))`)
- Test: `projects/app/src/app/setup/setup.spec.ts`, `projects/app/src/app/deck-picker.spec.ts`, `projects/app/src/app/game.service.spec.ts`

**Interfaces:**
- Consumes: `MODE_REGISTRATIONS`, `modeById`, `modeIdOfState`, `seatLimitsFor` (Task 2).
- Produces:
  - `GameService.startGame(seatCount, seed?, names?, rules?, modeId = 'guozhan')`.
  - `DeckPicker` renamed in behaviour to a mode list with `value: model<string>` (a mode id). Keep the selector and file to limit churn. Its options come from `MODE_REGISTRATIONS` in the order guozhan, identity, landlord, with label keys `setup.deck.kingdomWars`, `setup.deck.identity`, `setup.mode.landlord`. Identity and Landlord are gated by `includeIdentity`.

- [ ] **Step 1: Write the failing tests**

- **Mode list:** The Setup shows three radios. Choosing Landlord sets the seat count to 3 with no other option, shows the "Landlord" field ("You" checked, "Random"), and shows the "OKF" add-on but not "God Generals".
- **Start Game with Landlord and "You":** `startGame` is called with `modeId 'landlord'`, `rules.landlordSeatId === 'seat-0'` and `deck: 'identity'`. With "Random", no `landlordSeatId`.
- **`GameService.startGame(3, 1, [], { deck: 'identity', landlordSeatId: 'seat-0' }, 'landlord')`:** The state's seat-0 role is `landlord`, and it has no `firstRevealDraw` or `partnerReward`.
- **`startFromState`:** A state whose roles are `landlord` and `peasant` resolves its next action under `landlordMode`.
- **Kingdom Wars and Identity:** Starting either still makes the same rules as before (existing specs stay green).

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx jest --selectProjects app -t "Setup|DeckPicker|GameService"`
Expected: FAIL on the new cases.

- [ ] **Step 3: Implement**

- **Mode-keyed Setup:** It keeps a `modeId` signal; the deck is `MODE_REGISTRATIONS[modeId].defaultPackId`'s deck.
- **`rulesFor`:** Strips `firstRevealDraw` and `partnerReward` for every `single` mode, read through `modeStyleOf`.
- **Seat ranges:** Come from `seatLimitsFor`.
- **Catalog keys:**
  - `setup.mode.landlord`: "Landlord" / "Đấu địa chủ".
  - `setup.landlord`: "Landlord" / "Địa chủ".
  - `setup.landlord.you`: "You" / "Bạn".
  - `setup.landlord.random`: "Random" / "Ngẫu nhiên".

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest --selectProjects app`
Expected: PASS.

- [ ] **Step 5: Commit**

`git commit -m "feat(app): Landlord in the offline Setup"`

### Task 8: Online dialogs and lobby

**Files:**
- Modify: `projects/app/src/app/online/mode-picker.ts` (a `landlord` model shown when the mode is `landlord`)
- Modify: `projects/app/src/app/online/create-room-dialog.ts`, `play-vs-bots-dialog.ts`, `lobby-page.ts` (send and show `rules.landlord`)
- Modify: `projects/app/src/app/online/room-labels.ts` (`roomModeLabel` for `landlord`)
- Test: `mode-picker.spec.ts`, `create-room-dialog.spec.ts`, `play-vs-bots-dialog.spec.ts`, `lobby-page.spec.ts`

**Interfaces:**
- Consumes: `LandlordChoice`, `RoomRulesSchema.landlord` (Task 6).
- Produces: `ModePicker.landlord = model<LandlordChoice>('host')`; `picked` now emits `{ modeId, packId, landlord? }`.

- [ ] **Step 1: Write the failing tests**

- **Mode picker:** With a `landlord` offer, choosing it shows "Landlord" with "Host" (checked) and "Random". Choosing Identity hides it.
- **Create-room:** The request body has `rules.landlord: 'random'` after picking Random, and no `landlord` for other modes. Seat count is fixed at 3.
- **Play-vs-bots:** The same, labelled "You" instead of "Host", since the solo player is the host.
- **Lobby:** The host's pick sends `lobby.setRules` with `rules.landlord`; a guest sees the value, disabled.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx jest --selectProjects app -t -i "mode picker|create room|vs bots|lobby"`
Expected: FAIL on the new cases.

- [ ] **Step 3: Implement**

- **Catalog keys:**
  - `roomMode.landlord`: "Landlord" / "Đấu địa chủ".
  - `setup.landlord.host`: "Host" / "Chủ phòng".
  - The field reuses `setup.landlord`, `setup.landlord.you` and `setup.landlord.random` from Task 7.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest --selectProjects app`
Expected: PASS.

- [ ] **Step 5: Commit**

`git commit -m "feat(app): Landlord in the online room dialogs and lobby"`

### Task 9: The board: Roles, selection, reward, victory

**Files:**
- Modify: `projects/app/src/app/labels.ts` (`ROLE_KEYS`), `projects/app/src/app/game-board/role-badge.ts` (styles for `landlord`, `peasant`)
- Modify: `projects/app/src/app/game-board/victory-columns.ts` (`SIDE_OF_ROLE`, `SIDE_OF_WINNER`, `SIDE_ORDER` gain `LandlordSide` and `Peasants`), `victory-board.ts` (`SIDE_HEADLINES`)
- Modify: `projects/app/src/app/game-board/choice-description.ts`, `action-history.ts` (`peasant-reward`)
- Modify: `projects/app/src/app/i18n/en.ts`, `vi.ts`
- Test: The matching `*.spec.ts` files

**Interfaces:**
- Consumes: Role ids, `winningSide` values and the `peasant-reward` reason (Tasks 2 and 4).

- [ ] **Step 1: Write the failing tests**

- **Role names:** `roleDisplayName('landlord')` is "Landlord" ("Địa chủ" in Vietnamese); `'peasant'` is "Peasant" ("Nông dân").
- **Role badge:** It renders `data-role="landlord"` with the crown mark. Peasant has its own border style, so the roles don't differ by color alone.
- **Victory columns:** A Landlord result gives columns `LandlordSide` and `Peasants`, the winning one marked. The headlines are "Landlord wins" / "Địa chủ thắng" and "Peasants win" / "Nông dân thắng", each with a sub line (sentence case).
- **Choice description:** For `peasant-reward` the title is "Peasant Reward" / "Thưởng Nông dân". The prompt is "Your fellow Peasant has fallen: choose a reward" / "Đồng đội Nông dân đã trận vong: chọn một phần thưởng".
- **Action history:** "{seat} drew 2 cards as the Peasant reward" and "{seat} recovered 1 HP as the Peasant reward", with Vietnamese drafts "{seat} rút 2 lá bài nhờ thưởng Nông dân" and "{seat} hồi 1 Sinh lực nhờ thưởng Nông dân".
- **Selection waiting line:** While the Landlord chooses alone, the board shows the existing waiting line and the viewer's role badge (this is the `identitySelection` branch, which keys on roles, so it works unchanged; the test pins it).

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx jest --selectProjects app -t -i "landlord|peasant"`
Expected: FAIL.

- [ ] **Step 3: Implement the entries and styles**

Add the Vietnamese strings as drafts, so `npm run i18n:status` lists them.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest --selectProjects app`
Expected: PASS.

- [ ] **Step 5: Commit**

`git commit -m "feat(app): Landlord roles, reward and victory on the board"`

### Task 10: The Landlord rules page

**Files:**
- Create: `projects/app/src/app/wiki/rules/identity/landlord.ts`
- Modify: `projects/app/src/app/wiki/rules/rules-pages.ts` (`IDENTITY_RULES_PAGES` gains `/wiki/rules/identity/landlord`, label `rules.identity.group.landlord`), the rules routes, `en.ts`, `vi.ts`
- Test: `projects/app/src/app/wiki/rules/identity/identity-pages.en.spec.ts` and `.vi.spec.ts` (snapshots)

- [ ] **Step 1: Write the failing test**

The page renders the heading "Landlord" and six numbered rules matching spec rules 1 to 6, in English and Vietnamese, with the skill texts of Soar and Domineer.

- [ ] **Step 2: Run the test to see it fail**

Run: `npx jest --selectProjects app -t -i "rules"`
Expected: FAIL.

- [ ] **Step 3: Implement**

Follow `identity/winning.ts` for structure and catalog-key naming (`rules.identity.landlord.*`).

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest --selectProjects app -t -i "rules" -u` once for the new snapshots, then again without `-u`.
Expected: PASS; only the new snapshots were written.

- [ ] **Step 5: Commit**

`git commit -m "docs(wiki): Landlord rules page"`

### Task 11: Whole-branch check

- [ ] **Step 1: Run everything**

```bash
npm run verify
npx jest
npm run i18n:status
```

Expected: `verify` and `jest` pass; `i18n:status` lists only the new Vietnamese drafts.

- [ ] **Step 2: Play one game in the browser**

Run the app (the `run` skill), start Landlord Vs Bots as Landlord, and play until a skill fires. Confirm by eye: the role badges, the 5 candidates, the +1 HP, Domineer's draw, and the victory window.

- [ ] **Step 3: Update docs**

- **Spec status line:** "Implemented on branch `claude/single-general-play-modes-357743`".
- **Architecture docs:** `docs/architecture/content-and-extensibility.md` gains one bullet on mode skills (`ContentRegistry.skills`).
- **Commit:** `git commit -m "docs: Landlord mode implemented"`.
