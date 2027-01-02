# Thế (Momentum) Part 1 (Rules) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tickable Thế add-on for Kingdom Wars whose one new rule, removing a General, works for humans and bots, proven with stand-in Generals. The real Generals come in part 2.

**Architecture:**

- **A Soldier is a real General:** The registry gets 8 Soldiers without skills (4 Kingdoms, 2 genders). Whoever reads a General's gender, Kingdom, name or skills needs no change.
- **The slot remembers who left:** `GeneralInstance.removed` holds the removed General's id. It is the one mark that says "this is a Soldier here", and it feeds printed HP, results and Seat Details.
- **Engine effect, content helper:** `RemoveGeneralEffect` swaps the General and logs the event. `removeGeneral` in content decides the Soldier, reveals first, and discards stored cards.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `server`, `protocol`, `app`), Angular standalone components with signals.

**Spec:** `docs/superpowers/specs/2026-12-30-momentum-pack-design.md`, "Shared rule: Removing a General", "How it is built" and "Game board". This is pull request 1 of its four.

## Global Constraints

- **Pack:** Id `momentum`, `deckId: 'kingdomWars'`, `production: false`, `addOn: true`. English "Momentum", Vietnamese "Thế".
- **Soldier:** "Soldier" in English, "Binh sĩ" in Vietnamese.
- **Without the pack nothing moves:** The same seed deals and plays the same game as before, and stored games still load and replay. No new required field in the state.
- **Not in this part:** Any of the 8 Generals, the Lord, Way of Peace, Collapse, changing a Deputy, new pictures, the rules page.
- **Layering:** No game rule in an Angular component, no skill or General id in the engine or in shared content code.
- **Text:** Both languages for every new key, in `en.ts` and `vi.ts`. English labels in Title Case, sentences in sentence case; Vietnamese in sentence case. Ids are never shown.
- **Docs:** The style rules in `CLAUDE.md`.
- **Git:** Never push to `main`, never merge. Commit trailer: `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- **Test command:** `npx jest <file pattern> --selectProjects <project>` from the repo root. The pattern goes first: `--selectProjects` swallows what follows it.
- **Stand-ins in content specs:** `harness()` reads the fixed `registry` that `generals/skills.testing.ts` exports, so a spec adds its stand-in Generals to that map first. `table()` seats at most 6, all revealed by default.

## Review Focus

1. **A question of the removed General is still waiting.** Two skills were triggered at once, and the first removes the other's General. The second is not asked. (Task 3)
2. **Zhou Tai is removed at 0 HP.** Without his stored cards the player is dying and can be saved. The player must not live on at 0 HP, nor die unasked. (Task 3)
3. **A face-down Deputy is removed while the Main General is face down too.** The reveal bonuses come before the removal, and the rounding draw comes later, once, when the Main General is revealed. (Task 4)
4. **A player with a Soldier becomes the Lord.** The max HP counts the removed General's HP, and there is no partner bonus. (Task 4)
5. **Reveal and removal arrive in one batch.** The board shows the General first and the Soldier after it, and past history lines keep the General's name. (Task 5)

## File Map

| File | Change |
|---|---|
| `projects/engine/src/lib/domain/types.ts`, `seatGenerals.ts` | `removed` on a seated General; helpers that read it |
| `projects/engine/src/lib/registry/types.ts` | Flags `soldier` and `keepsCards` |
| `projects/engine/src/lib/pipeline/effects.ts`, `events.ts`, `resolve.ts` | The effect, its event, the waiting question, the Lord's HP |
| `projects/content/src/lib/soldiers.ts` | New: The 8 Soldiers, their ids and names |
| `projects/content/src/lib/shared/removal.ts` | New: `removeGeneral` |
| `projects/content/src/lib/modes/registry.ts`, `guozhan.ts`, `commonTriggers.ts` | Pack entry, pool, bonuses, the dying round as a function |
| `projects/content/src/lib/generals/` | `keepsCards` on three skills; Zou Shi |
| `projects/protocol/src/finalSeats.ts`, `version.ts` | Results name the removed General; version 6 |
| `projects/sim/src/` | Invariants, tallies, whole games with stand-ins |
| `projects/app/src/app/` | Names, playback, Action History, General window, preview board |

---

### Task 1: The pack entry

**Files:**

- Modify: `projects/content/src/lib/modes/registry.ts` (`PACKS`, `MODE_REGISTRATIONS.guozhan.packIds`)
- Modify: `projects/app/src/app/online/room-labels.ts`, `i18n/en.ts`, `i18n/vi.ts`
- Test: `modes/registry.spec.ts` (content); `room-labels.spec.ts`, `setup.spec.ts` (app); `rooms/roomService.spec.ts`, `rooms/setup.spec.ts` (server)

**Interfaces:**

- Produces: The pack id `momentum`, last in `PACKS` and in Guozhan's `packIds`; the key `roomPack.momentum`.

- [ ] **Step 1: Write the failing tests**

```ts
// modes/registry.spec.ts
const setup = { modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage', 'formation', 'momentum'] };
expect(checkRoomSetup(setup, { production: false })).toEqual({ ok: true });
expect(checkRoomSetup(setup, { production: true })).toEqual({ ok: false, reason: 'development_only' });
expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['identity', 'momentum'] }, { production: false })).toEqual({ ok: false, reason: 'pack_not_accepted' });

// room-labels.spec.ts
expect(roomSetupLabel({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'momentum'] })).toBe('Guozhan · Kingdom Wars + Momentum');
expect(roomPackLabel('momentum', viTr)).toBe('Thế');
```

- [ ] **Step 2: Add the pack to the lists the other specs expect.**
  - `setup.spec.ts` (app): The add-ons become `['Strategic Advantage', 'Formation', 'Momentum']`, and ticking "Momentum" starts a game with `rules.addOnPackIds` equal to `['momentum']`.
  - `roomService.spec.ts`: Guozhan's packs gain `{ id: 'momentum', developmentOnly: true, addOn: true }`.
  - `rooms/setup.spec.ts`: All three add-ons give `{ addOnPackIds: ['strategicAdvantage', 'formation', 'momentum'] }`.

- [ ] **Step 3: Run.** `npx jest registry.spec room-labels setup.spec roomService.spec --selectProjects content app server`. Expected: FAIL (`unknown_pack`, missing names).

- [ ] **Step 4: Implement.** The entry is a copy of `formation`'s with the new id and the comment "Development only until the developer says otherwise".

- [ ] **Step 5: Run the same command.** Expected: PASS. Fix any other spec that lists every pack.

- [ ] **Step 6: Commit.** `feat(content): Momentum pack entry`

---

### Task 2: The 8 Soldiers

**Files:**

- Create: `projects/content/src/lib/soldiers.ts`, `soldiers.spec.ts`
- Modify: `projects/engine/src/lib/registry/types.ts`
- Modify: `projects/content/src/lib/registry.ts` (`buildGenerals`), `modes/guozhan.ts` (`generalPool`), `display.ts` (`generalTextData`), `generalDisplay.ts` (`generalDisplayData`), `projects/content/src/public-api.ts`
- Test: `modes/generalPool.spec.ts`, `registry.spec.ts`, `modes/guozhan.spec.ts` (content); `labels.spec.ts` (app)

**Interfaces:**

- Produces:

```ts
// engine registry/types.ts, on GeneralDefinition
soldier?: true; // Stands in for a removed General. Never dealt, listed or offered.
// content soldiers.ts
export const SOLDIERS: readonly GeneralDefinition[]; // 8; ids `kingdomWars:soldier-<wei|shu|wu|qun>-<male|female>`, maxHp 0, skills []
export function soldierIdFor(general: Pick<GeneralDefinition, 'kingdom' | 'gender'>): string; // no gender: male
export function soldierName(id: string, locale?: string): string | null; // null for any other id
```

- [ ] **Step 1: Write the failing tests**

```ts
// soldiers.spec.ts
const registry = buildContentRegistry();
it('has one Soldier for each Kingdom and gender, without skills', () => {
  expect(SOLDIERS.map((s) => `${s.kingdom}/${s.gender}`).sort()).toEqual(['Qun/female', 'Qun/male', 'Shu/female', 'Shu/male', 'Wei/female', 'Wei/male', 'Wu/female', 'Wu/male']);
  for (const s of SOLDIERS) expect(registry.generals.get(s.id)).toMatchObject({ soldier: true, skills: [], maxHp: 0 });
  expect(soldierIdFor(registry.generals.get('kingdomWars:zhen-ji')!)).toBe('kingdomWars:soldier-wei-female');
});
it('is named in both languages', () => {
  expect(generalDisplayData('kingdomWars:soldier-shu-male')).toEqual({ name: 'Soldier', title: null, skills: [] });
  expect(generalDisplayData('kingdomWars:soldier-shu-male', 'vi')?.name).toBe('Binh sĩ');
  expect(soldierName('kingdomWars:zhen-ji')).toBeNull();
});
it('is in no pool, with every pack ticked', () => {
  const pool = generalPool(registry, 'kingdomWars', ['strategicAdvantage', 'formation', 'momentum']);
  expect(pool.filter((id) => registry.generals.get(id)?.soldier)).toEqual([]);
});
it('is in no Wiki list', () => {
  expect(wikiKingdomWarsGenerals(['formation', 'momentum']).some((g) => g.id.includes('soldier'))).toBe(false);
});

// modes/guozhan.spec.ts: a registry without the Soldiers and the real one deal the same game.
const rules = { deck: 'kingdomWars' };
const without = { ...registry, generals: new Map([...registry.generals].filter(([, g]) => !g.soldier)) };
expect(createGame(guozhanMode, registry, SEATS_8, 7, rules)).toEqual(createGame(guozhanMode, without, SEATS_8, 7, rules));

// labels.spec.ts
expect(generalDisplayName('kingdomWars:soldier-wu-female')).toBe('Soldier');
```

- [ ] **Step 2: Run.** `npx jest soldiers.spec guozhan.spec labels.spec --selectProjects content app`. Expected: FAIL (no `soldiers` module).

- [ ] **Step 3: Implement.**
  - **HP 0** is deliberate: A reader that forgets the removed General shows up as wrong HP.
  - **Order:** The Soldiers go last in `buildGenerals`, since a few test helpers take the first ids.
  - **Portrait:** Nothing to do. `generalSkinUrl` gives the placeholder for a `kingdomWars:` id without art, inside the frame in the Kingdom's colour.

- [ ] **Step 4: Keep Soldiers out of the specs that walk the whole registry.** `sim/src/kingdomWars.spec.ts` (three pools), `leakSorrow.spec.ts` and `leakBequeathed.spec.ts` filter by the `kingdomWars:` prefix. Add `&& !registry.generals.get(id)?.soldier`.

- [ ] **Step 5: Run.** `npx jest --selectProjects content app`, then `npx jest leakSorrow leakBequeathed kingdomWars.spec --selectProjects sim`. Expected: PASS.

- [ ] **Step 6: Commit.** `feat(content): Soldiers, who stand in for removed Generals`

---

### Task 3: Removing a General

**Files:**

- Modify: `projects/engine/src/lib/domain/types.ts`, `domain/seatGenerals.ts`, `registry/types.ts`, `pipeline/effects.ts`, `pipeline/events.ts`, `pipeline/resolve.ts`
- Create: `projects/content/src/lib/shared/removal.ts`, `removal.spec.ts`
- Modify: `projects/content/src/lib/modes/commonTriggers.ts`, `generals/mountain.ts` (`militaryFarm`), `generals/kingdom-wars-qun.ts` (`thousandIllusions`), `generals/wind.ts` (`refusingDeath`), `projects/content/src/public-api.ts`
- Test: `projects/engine/src/lib/pipeline/removeGeneral.spec.ts` (new)

**Interfaces:**

- Consumes: `soldierIdFor` (Task 2).
- Produces:

```ts
// domain/types.ts, on GeneralInstance
removed?: string; // The General that stood here before a Soldier took its place.
// domain/seatGenerals.ts
export function printedGeneralId(general: GeneralInstance): string; // `removed`, else `generalDefinitionId`
export function hasDeputyGeneral(generals: SeatGenerals): boolean;  // a Deputy that is no Soldier, face up or down
export function canBeRemoved(general: GeneralInstance | undefined): boolean; // there, no Lord, no Soldier
// registry/types.ts, on SkillDefinition
keepsCards?: 'stash' | 'pile'; // Where the seat keeps the cards this skill stores.
// pipeline/effects.ts
| { kind: 'RemoveGeneralEffect'; seatId: string; slot: 'main' | 'deputy'; soldierId: string; abilityId?: string }
// pipeline/events.ts
export interface GeneralRemovedEvent { kind: 'GeneralRemovedEvent'; seatId: string; slot: 'main' | 'deputy'; generalId: string; abilityId?: string }
// content modes/commonTriggers.ts, taken out of hpDropTriggers
export function dyingRound(state: GameState, seat: Seat, registry?: ContentRegistry, o?: { pointsBelowOne?: number; killerSeatId?: string }): Effect;
// content shared/removal.ts
export function removeGeneral(state: GameState, seatId: string, slot: 'main' | 'deputy', registry: ContentRegistry, abilityId?: string): Effect[];
```

- [ ] **Step 1: Write the failing engine tests** (`removeGeneral.spec.ts`, with `applyEffect` on a built state)

```ts
// seat-a: Main 'm' and Deputy 'd', both revealed, HP 3 of 4, a gained skill under the Deputy.
const removed = applyEffect(state, { kind: 'RemoveGeneralEffect', seatId: 'seat-a', slot: 'deputy', soldierId: 'soldier', abilityId: 'x' });
const seat = removed.state.seats[0];
expect(seat.generals!.deputy).toEqual({ generalDefinitionId: 'soldier', revealed: true, removed: 'd' });
expect(seat).toMatchObject({ combinedHp: 3, maxCombinedHp: 4, kingdom: state.seats[0].kingdom, gainedSkills: state.seats[0].gainedSkills });
expect(removed.events).toEqual([{ kind: 'GeneralRemovedEvent', seatId: 'seat-a', slot: 'deputy', generalId: 'd', abilityId: 'x' }]);
expect(hasDeputyGeneral(seat.generals!)).toBe(false);
expect(printedGeneralId(seat.generals!.deputy!)).toBe('d');
// Nothing happens, and nothing is logged, for: the same slot again, a Lord, an empty slot, an eliminated seat.
// HideGeneralEffect on the Soldier changes nothing and logs nothing.
// The Main General can be removed in the same way.
// A face-down General: throws `A face-down General is revealed before it is removed`.
```

- [ ] **Step 2: Write the failing content tests** (`removal.spec.ts`, through `harness(guozhanMode)`; a stand-in active skill of seat-a returns `removeGeneral(state, target, slot, registry, 't-remove')`)

```ts
it('puts a Soldier of the same Kingdom and gender in the place') // Zhen Ji as Deputy → 'kingdomWars:soldier-wei-female'
it('reveals a face-down Deputy first, with its bonuses')
  // The seat's log order: GeneralRevealedEvent, CardsDrawnEvent (rounding draw), GeneralRemovedEvent.
it('waits for the reveal’s own questions') // a partner pair: the partner choice is pending while the Deputy is still there
it('ends the removed General’s skills and keeps gained ones')
  // skillsInPlay(state, seat, registry) has no skill of the Deputy, and still the skill gained in that slot.
it('discards the Farms of a removed Deng Ai') // stash empty, the cards in the discard pile
it('discards the Illusions of a removed Yu Ji')
it('leaves stored cards alone when the other General is removed') // Deng Ai as Main, his Deputy removed: Farms stay
it('asks for a rescue when Zhou Tai is removed at 0 HP')
  // pile 3 cards, HP 0. After the removal: pile empty, pendingResponse.reason = { kind: 'dying', seatId }. A Peach saves; without one the seat is eliminated.
it('does not ask when Zhou Tai is removed above 0 HP') // his cards are discarded, no dying round
it('does not ask a waiting question of the removed General')
  // A stand-in Main skill and a stand-in Deputy skill both trigger on the same event. The Main’s removes the Deputy. The Deputy’s question never opens.
it('gives nothing for a Soldier, a Lord or a seat out of play') // removeGeneral(...) equals []
```

- [ ] **Step 3: Run.** `npx jest removeGeneral removal.spec --selectProjects engine content`. Expected: FAIL (unknown effect, missing module).

- [ ] **Step 4: Implement the engine part.**
  - **The effect** swaps only `generals[slot]`. HP, Kingdom, allegiance, `gainedSkills`, `silencedSlots` and `lostSkills` stay.
  - **`HideGeneralEffect`** also does nothing for a General with `removed`.
  - **The waiting question:** In `resolve.ts`, beside `askRevealBlocked`, an `AskUseEffect` whose owner's slot has `removed` and whose `skillOf` is undefined resolves to its `otherwise`. The `removed` test keeps every game without a removal as it is.
  - **Steps** need nothing: `applySkillStep` already drops a step whose skill is gone.

- [ ] **Step 5: Implement the content part.** `removeGeneral` returns `[]` unless the seat is in play and `canBeRemoved`. Otherwise, in this order:
  1. `RevealGeneralEffect`, only for a face-down General. What it triggers goes in front of the queue, so it is over before the next effect.
  2. `RemoveGeneralEffect` with `soldierIdFor` the General.
  3. `DiscardZoneEffect` for each place named by `keepsCards` on the General's skills in that slot (`slotSkills`), if the seat has that zone.
  4. `dyingRound`, only when `pile` was one of them, holds cards and the seat has 0 HP or less.

  `keepsCards` is `'stash'` on `militaryFarm` and `thousandIllusions`, and `'pile'` on `refusingDeath`. `hpDropTriggers` calls `dyingRound` and behaves as before.

- [ ] **Step 6: Run.** `npx jest --selectProjects engine content`. Expected: PASS.

- [ ] **Step 7: Commit.** `feat(engine): Remove a General, and a Soldier takes its place`

---

### Task 4: Everything that counts a pair of Generals

**Files:**

- Modify: `projects/content/src/lib/modes/guozhan.ts` (`revealBonusTriggers`), `generals/kingdom-wars-qun.ts` (`hideableSlots`)
- Modify: `projects/engine/src/lib/pipeline/resolve.ts` (`lordReveal`)
- Modify: `projects/protocol/src/finalSeats.ts`, `version.ts`
- Modify: `projects/sim/src/invariants.ts`, `tournament.ts`, `fitGenerals.ts`
- Test: `shared/removal.spec.ts`, `modes/partnerReward.spec.ts`, `modes/lord.spec.ts`, `generals/kingdom-wars-qun.spec.ts` (content); `finalSeats.spec.ts`, `version.spec.ts` (protocol); `invariants.spec.ts` (sim); `table.spec.ts` (bots)

**Interfaces:**

- Consumes: `printedGeneralId`, `hasDeputyGeneral`, `RemoveGeneralEffect`, `removeGeneral` (Task 3).
- Produces: `finalSeatViews` with the printed ids; its type does not change. `PROTOCOL_VERSION = 6`.

- [ ] **Step 1: Write the failing tests**

```ts
// removal.spec.ts, the rounding draw. Printed HP 4 and 3 (odd).
it('pays the rounding draw when the Main General is revealed after the Deputy was removed')
  // Both face down. Remove the Deputy: 0 cards. Reveal the Main: exactly 1 card. Hide and reveal it again: still 1.
it('pays nothing for an even pair whose Deputy was removed') // printed 4 and 4
it('does the same with the slots swapped') // the Main removed first, the Deputy revealed later: 1 card

// partnerReward.spec.ts: a listed pair, the Deputy removed before the Main is revealed → no partner choice.
// lord.spec.ts: seat-b holds 't-liege' (4, face down) and 't-mate' (3), 't-mate' removed. Give 't-lord' 5 HP in a registry of its own.
//   Becoming the Lord: max HP goes from floor(7/2) = 3 to floor(8/2) = 4. No partner choice.
// kingdom-wars-qun.spec.ts, Impetus for Conflicts:
//   target with a face-up Main and a Soldier Deputy → offered, and the only option is 'main'.
//   target that is a Lord with a Soldier Deputy → not offered.

// finalSeats.spec.ts
expect(finalSeatViews(stateWith({ deputy: { generalDefinitionId: 'kingdomWars:soldier-wei-male', revealed: true, removed: 'kingdomWars:zhen-ji' } }))[0].deputyGeneralId).toBe('kingdomWars:zhen-ji');

// invariants.spec.ts
//   Two seats with the same Soldier id → no violation. The same `removed` id on two seats → violation.
//   A Soldier of another Kingdom than its seat → violation. A Soldier without `removed`, or `removed` under a General that is no Soldier → violation.
//   A Soldier face down, or marked `lord` → violation.
//   A compulsory skill logged for a General removed later, before its reveal → still a violation.

// bots: seatDanger of a seat whose face-up Deputy is a Soldier equals that of its Main General alone.
```

- [ ] **Step 2: Run.** `npx jest removal.spec partnerReward lord.spec kingdom-wars-qun finalSeats version invariants --selectProjects content protocol sim bots`. Expected: FAIL on the rounding draw (HP 0), the Lord's HP, the results and the invariants.

- [ ] **Step 3: Implement.**
  - **Rounding draw and `lordReveal`:** Look up `printedGeneralId` of each General.
  - **Partner reward:** The Lord branch also needs `hasDeputyGeneral`. The pair table needs nothing, since no Soldier is in it.
  - **`hideableSlots`:** Leave out a General with `removed`.
  - **Results, `tournament.ts`, `fitGenerals.ts`:** `printedGeneralId`.
  - **Invariants:** Uniqueness and `checkCompulsoryWhileHidden` read the printed id; the Kingdom is checked for both ids.
  - **Protocol version:** 6, as the game's log can now hold an event an open older page does not know.

- [ ] **Step 4: Run.** `npx jest --selectProjects engine content protocol bots server`, then `npx jest invariants tournament fitGenerals --selectProjects sim`. Expected: PASS.

- [ ] **Step 5: Commit.** `feat(content): Pair bonuses, the Lord and results know a removed General`

---

### Task 5: The game board

**Files:**

- Modify: `projects/app/src/app/game-board/playback/displayed-state.ts`, `playback/beats.ts`
- Modify: `projects/app/src/app/game-board/action-history.ts`, `compete-result.ts`, `judgment-description.ts`, `ability-description.ts`
- Modify: `projects/app/src/app/game-board/general-info-dialog.ts`, `seat-avatar.ts`, `phone/seat-details-dialog.ts`
- Modify: `projects/app/src/app/i18n/en.ts`, `i18n/vi.ts`, `dev/scenarios/play-board.ts`
- Test: The spec beside each of them, and `action-history.vi.spec.ts`

**Interfaces:**

- Consumes: `GeneralRemovedEvent`, `printedGeneralId`, `GeneralInstance.removed`.
- Produces: `GeneralInfoDialogData.removedGeneralId?: string`; the preview board `soldier-board`.

**Texts:**

| Key | English | Vietnamese |
|---|---|---|
| `history.generalRemoved` | {seat}'s General {general} was removed | Tướng {general} của {seat} bị loại bỏ |
| `history.generalRemovedBy` | {seat}'s General {general} was removed by {ability} | Tướng {general} của {seat} bị loại bỏ bởi {ability} |
| `general.standsInFor` | Stands in for {general}, who was removed. | Thay cho {general} đã bị loại bỏ. |
| `preview.soldier-board.title` | Soldier | Binh sĩ |
| `preview.soldier-board.description` | A seat whose Deputy General was removed. | Một người chơi đã bị loại bỏ Phó tướng. |

- [ ] **Step 1: Write the failing tests**

```ts
// displayed-state.spec.ts. Before: the Deputy 'd' face down. Target: Soldier 's', removed 'd'.
const afterReveal = foldEvent(before, { kind: 'GeneralRevealedEvent', seatId: 'seat-1', slot: 'deputy' }, target);
expect(afterReveal.seats[1].generals!.deputy).toEqual({ generalDefinitionId: 'd', revealed: true });
const afterRemoval = foldEvent(afterReveal, { kind: 'GeneralRemovedEvent', seatId: 'seat-1', slot: 'deputy', generalId: 'd' }, target);
expect(afterRemoval.seats[1].generals!.deputy).toEqual({ generalDefinitionId: 's', revealed: true, removed: 'd' });
// Revealing the Main while the target's Deputy is already removed leaves the displayed Deputy as it was.
// Once the Soldier is displayed, a later reveal of the Main keeps him.

// beats.spec.ts: GeneralRemovedEvent → { kind: 'reveal', seatId, slot }.
// action-history.spec.ts: with `abilityId`, without it, and in Vietnamese, the lines of the table.
//   A 'revealedToUse' line from before the removal still names the General, not "Soldier".
// general-info-dialog.spec.ts: data { generalDefinitionId: 'kingdomWars:soldier-wei-male', removedGeneralId: 'kingdomWars:zhang-liao' }
//   → title 'Soldier', the line 'Stands in for Zhang Liao, who was removed.', and 'No skills listed.'
// seat-avatar.spec.ts and seat-details-dialog.spec.ts: a Soldier shows the name 'Soldier' and passes `removedGeneralId` to the window.
//   Seat Details shows the `general.standsInFor` line itself too.
```

- [ ] **Step 2: Run.** `npx jest displayed-state beats action-history general-info seat-avatar seat-details --selectProjects app`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - **`copyGenerals`:** For a slot whose target has `removed` and whose displayed General has not, keep the General: Its id is the target's `removed`, and it is face up if the event reveals that slot, else as displayed. The new fold copies its one slot from the target.
  - **History and question texts:** Where a line or a window names the General a skill belongs to (`generalIn`, and the owner's slot in `compete-result.ts`, `judgment-description.ts`, `ability-description.ts`), read `printedGeneralId`. Portraits of the seat keep reading the current one.
  - **No rule in a component:** The board reads `removed`; it never compares ids to find a Soldier.

- [ ] **Step 4: Add the preview board** `soldier-board` in `play-board.ts`, in the style of `lord-board`: 4 seats, seat 1 with a Soldier as Deputy and one gained skill in that slot. `reaches` checks `generals.deputy.removed`.

- [ ] **Step 5: Run.** `npx jest --selectProjects app`. Expected: PASS.

- [ ] **Step 6: Commit.** `feat(app): Soldiers and removed Generals on the game board`

---

### Task 6: Whole games, docs and the final check

**Files:**

- Create: `projects/sim/src/momentum.spec.ts`
- Modify: `docs/architecture/rules-engine.md`, `content-and-extensibility.md`, `docs/deferrals.md`

- [ ] **Step 1: Write the whole-game spec,** shaped like `formation.spec.ts`.
  - **Registry:** The real one plus 24 stand-ins `kingdomWars:zz-<i>`, 6 per Kingdom, pack `momentum`, printed HP 3 and 4 in turn. Three kinds: One removes another player's Deputy (once per turn), one removes its own General from either slot, one is compulsory and removes its own Deputy as the Play Phase ends. Each calls `removeGeneral`.
  - **Games:** 30 seeds; sizes 2, 4, 6, 8 and the maximum; both bots; the pack alone, with Trận, with Strategic Advantage, and with both.
  - **Checks:** Those of that spec: No engine error, leak, misplaced card or broken invariant, and a result in 20000 actions.
  - **Also:** After every action, `skillsInPlay` of a Soldier's slot holds gained or granted skills only.
  - **Counters that must not be 0:** Deputies removed face up, Deputies removed face down, Main Generals removed, rounding draws after a removal, Generals revealed beside a Soldier.

- [ ] **Step 2: Run.** `npx jest momentum.spec --selectProjects sim`. Expected: PASS. An engine error here is a bug in Tasks 2 to 4: Fix it there, with a test of its own. Raise the seeds only if a counter stays 0.

- [ ] **Step 3: Update the docs.**
  - `rules-engine.md`: A section "Removing a General" after "Skills tied to one slot".
  - `content-and-extensibility.md`: Soldiers, `removeGeneral` and `keepsCards`, and that a skill storing cards must name its place.
  - `docs/deferrals.md`: A section "Thế (Momentum) add-on pack" with the parts to come and the native Vietnamese review. Also Identity's Collapse, which triggers only when Dong Zhuo has more HP than everyone else, while the printed rule is "not the lowest".

- [ ] **Step 4: Run every normal check.** `npm run verify`, `npm test`, `npm run test:guardrails` and `npm run i18n:status`. The first three pass; the last lists the new Vietnamese as draft where it tracks it.

- [ ] **Step 5: Look at it in the running app,** on the desktop and at phone size, in both languages:
  - The Momentum checkbox, and a normal game with it ticked.
  - The `soldier-board` preview: Portrait, name, Kingdom colour, the General window and Seat Details.

- [ ] **Step 6: Commit.** `test(sim): Whole games with removed Generals`, and `docs: Removing a General`

- [ ] **Step 7: Stop.** Report what passed and what was not checked. Push the branch and open the pull request only when the developer says so.

## Notes for part 2

- **Gentlewoman** (Lady Mi) acts after her own General is removed, when her skill is already gone. It must start from `GeneralRemovedEvent.generalId`, and the rule about waiting questions in Task 3 needs an exception for it.
- **"Has a Deputy General"** is `hasDeputyGeneral`, for Dong Zhuo and Zhang Ren.
