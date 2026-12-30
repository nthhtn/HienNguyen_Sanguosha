# Trận (Formation) Part 1 (Rules) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tickable Trận add-on for Kingdom Wars whose rules (slot-only skills, the half-HP cost, sieges, formation skills and the formation call) work for humans and bots, proven with stand-in Generals. The real Generals come in part 2.

**Architecture:**

- **Flags on skills, no ids:** A `SkillDefinition` says it is Main-only, costs half an HP or is a formation skill. The engine reads the flags in one place each. No skill or General id appears in shared code.
- **The call is the skill's own active use:** `withFormationCall` in content gives a formation skill an `active` part and one step. The existing `UseSkillAction`, secret choice and avatar button carry it, so there is no new action, no protocol change and no server change.
- **Pack Generals are data:** A Kingdom Wars record may name its `pack`. The pool, the seat limit and the Wiki leave it out unless that pack is on.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `server`, `app`), Angular standalone components with signals.

**Spec:** `docs/superpowers/specs/2026-12-28-formation-pack-design.md`, "Shared rules", "Game board" and "Bots". This is pull request 1 of its four.

## Global Constraints

- **Pack:** Id `formation`, `deckId: 'kingdomWars'`, `production: false`, `addOn: true`. English "Formation", Vietnamese "Trận".
- **Without the pack nothing moves:** The same seed deals and plays the same game as before, and stored games still load and replay. No new required field in the state.
- **Not in this part:** Any of the 8 Generals, Synergistic Partners, everything under "Lord rules", Illusions, skills held only while a condition lasts, the rules page.
- **Layering:** No game rule in an Angular component, no skill or General id in the engine or in shared content code.
- **Text:** Both languages for every new key, in `en.ts` and `vi.ts`. English labels in Title Case, sentences in sentence case; Vietnamese in sentence case. Ids are never shown.
- **Docs:** The style rules in `CLAUDE.md`.
- **Git:** Never push to `main`, never merge. Commit trailer: `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- **Test command:** `npx jest <file pattern> --selectProjects <project>` from the repo root. The pattern goes first: `--selectProjects` swallows what follows it.
- **Stand-ins in content specs:** `harness()` reads the fixed `registry` that `generals/skills.testing.ts` exports, so a spec adds its stand-in Generals to that map first. `table()` seats at most 6, all with a Kingdom shown and no `allegiance` unless the spec says otherwise: State the Kingdom, the reveal and the allegiance of every seat that matters.

## Review Focus

1. **A hidden player of another Kingdom is asked to join.** Everyone else must see exactly what they would see if a member of the Kingdom refused. (Task 5)
2. **One hidden player sits past both ends of the row** (a small table). They are asked once, not twice. (Task 5)
3. **The caller, or someone in the row, is lured away.** A lured player has no formation, and the call goes past them. (Tasks 4 and 5)
4. **A skill blocks reveals during the caller's turn** (Femme Fatale). The call is not offered, since nobody could answer it. (Task 5)
5. **A player whose Generals were both turned face down again,** already decided as an Ambitionist, is asked. They can only refuse. (Task 5)

## File Map

| File | Change |
|---|---|
| `projects/engine/src/lib/skills/slotSkills.ts` | New: Which skills and how much HP a General has in a slot |
| `projects/engine/src/lib/registry/types.ts` | The flags `slotOnly`, `halfHpCost`, `formation`; two modifiers for other seats |
| `projects/engine/src/lib/skills/generalSkills.ts` | Reads skills through `slotSkills`; when a formation skill is in play |
| `projects/engine/src/lib/rules/generalSelection.ts` | Max HP with the cost |
| `projects/content/src/lib/modes/registry.ts`, `guozhan.ts` | Pack entry, pool, seat limit, rounding draw |
| `projects/content/src/lib/kingdomWarsGenerals.ts`, `registry.ts`, `wikiKingdomWarsGenerals.ts` | A record's `pack` |
| `projects/content/src/lib/shared/kingdom.ts` | `besiegersOf`, `kingdomHasRoom` |
| `projects/content/src/lib/shared/formation.ts` | New: Formation mates, siege marks, the call |
| `projects/content/src/lib/shared/queries.ts`, `abilities.ts` | Read the two modifiers |
| `projects/content/src/lib/skillTraits.ts` | Traits `mainOnly`, `deputyOnly`, `formation` |
| `projects/bots/src/lib/` | HP, values and danger by slot; making and answering a call |
| `projects/app/src/app/` | Names, tags, max HP preview, call button and question, siege mark |
| `projects/sim/src/formation.spec.ts` | New: Whole bot games with stand-ins |
| `.claude/skills/add-general/` | Kingdom Wars packs, and records without the crawl |

---

### Task 1: The pack entry, and Generals that belong to a pack

**Files:**

- Modify: `projects/content/src/lib/modes/registry.ts` (`PACKS`, `MODE_REGISTRATIONS.guozhan`)
- Modify: `projects/content/src/lib/modes/guozhan.ts` (`guozhanPool`, `guozhanMaxSeats`, `setup`)
- Modify: `projects/content/src/lib/kingdomWarsGenerals.ts`, `registry.ts`, `wikiKingdomWarsGenerals.ts`, `projects/content/src/public-api.ts`
- Modify: `projects/app/src/app/online/room-labels.ts`, `i18n/en.ts`, `i18n/vi.ts`, `wiki/wiki-kingdom-wars-generals.ts`
- Test: `modes/registry.spec.ts`, `modes/guozhan.spec.ts`, `registry.spec.ts`, `wikiKingdomWarsGenerals.spec.ts` (content); `room-labels.spec.ts`, `setup.spec.ts` (app); `rooms/roomService.spec.ts`, `rooms/setup.spec.ts` (server)

**Interfaces:**

- Produces:

```ts
// kingdomWarsGenerals.ts: on KingdomWarsGeneralRecord
pack?: string; // The add-on pack the General belongs to. Absent: the base deck.
// registry.ts
export function kingdomWarsGeneralDefinition(rec: KingdomWarsGeneralRecord): GeneralDefinition; // carries `pack`
// guozhan.ts
export function guozhanMaxSeats(registry: ContentRegistry, deck?: DeckId, addOnPackIds?: readonly string[]): number;
// wikiKingdomWarsGenerals.ts
export function recordsShown(records: readonly KingdomWarsGeneralRecord[], addOnPackIds: readonly string[]): KingdomWarsGeneralRecord[];
export function wikiKingdomWarsGenerals(addOnPackIds?: readonly string[]): WikiKingdomWarsGeneral[];
export function wikiKingdomWarsGeneralTabs(addOnPackIds?: readonly string[]): WikiTab<WikiKingdomWarsGeneral>[];
```

- [ ] **Step 1: Write the failing content tests**

```ts
// modes/registry.spec.ts
const setup = { modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage', 'formation'] };
expect(checkRoomSetup(setup, { production: false })).toEqual({ ok: true });
expect(checkRoomSetup(setup, { production: true })).toEqual({ ok: false, reason: 'development_only' });
expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['identity', 'formation'] }, { production: false })).toEqual({ ok: false, reason: 'pack_not_accepted' });

// modes/guozhan.spec.ts. `withStandIns(n)`: the real registry plus n Generals `kingdomWars:zz-<i>`,
// pack 'formation', maxHp 4, no skills, Kingdoms in rotation. `kw(n)` is the spec's own helper.
it('deals a ticked pack’s Generals, and none without it', () => {
  const ids = (addOnPackIds?: string[]) => {
    const s = createGame(guozhanMode, withStandIns(40), SEATS_8, 7, { deck: 'kingdomWars', ...(addOnPackIds ? { addOnPackIds } : {}) });
    return Object.values(s.generalSelection!.candidates).flat();
  };
  expect(ids(['formation']).some((id) => id.startsWith('kingdomWars:zz-'))).toBe(true);
  expect(ids(['strategicAdvantage']).some((id) => id.startsWith('kingdomWars:zz-'))).toBe(false);
});
it('plays the same game when the pack is not ticked', () => {
  const rules = { deck: 'kingdomWars' };
  expect(createGame(guozhanMode, withStandIns(40), SEATS_8, 7, rules)).toEqual(createGame(guozhanMode, registry, SEATS_8, 7, rules));
});
it('counts a ticked pack’s Generals for the seat limit', () => {
  // 50 base Generals seat 10. Ten more, all in the pack, seat 12.
  const reg = kw(50);
  for (let i = 0; i < 10; i++) reg.generals.set(`kingdomWars:zz-${i}`, { id: `kingdomWars:zz-${i}`, kingdom: 'Wei', maxHp: 4, pack: 'formation', skills: [] });
  expect(guozhanMaxSeats(reg, 'kingdomWars')).toBe(10);
  expect(guozhanMaxSeats(reg, 'kingdomWars', ['formation'])).toBe(12);
  expect(seatLimitsFor('guozhan', reg, ['kingdomWars', 'formation']).max).toBe(12);
});

// registry.spec.ts
const base = kingdomWarsGeneralRecords()[0];
expect(kingdomWarsGeneralDefinition({ ...base, pack: 'formation' }).pack).toBe('formation');
expect('pack' in kingdomWarsGeneralDefinition(base)).toBe(false);

// wikiKingdomWarsGenerals.spec.ts
const packed = { ...base, id: 'zz', pack: 'formation' };
expect(recordsShown([base, packed], [])).toEqual([base]);
expect(recordsShown([base, packed], ['formation'])).toEqual([base, packed]);
```

- [ ] **Step 2: Run them.** `npx jest modes/registry.spec modes/guozhan.spec src/lib/registry.spec wikiKingdomWarsGenerals.spec --selectProjects content`. Expected: FAIL (`unknown_pack`, missing exports).

- [ ] **Step 3: Implement.**
  - **Entry:** `formation` in `PACKS` with a comment "Development only until the developer says otherwise". Add it last in `guozhan.packIds`.
  - **Pool:** `guozhanPool(registry, deck, addOnPackIds = [])` passes the packs to `generalPool`. `setup` passes `rules?.addOnPackIds` to it and to `guozhanMaxSeats`.
  - **Seat limit:** The registration becomes `maxSeats: (registry, rules) => guozhanMaxSeats(registry, DEFAULT_DECK_ID, rules?.addOnPackIds)`. `guozhanMode.maxSeats` passes them on in the same way, widening its type if needed.
  - **Wiki:** The page passes `libraryAddOnPackIds(inject(FEATURE_FLAGS).productionContent)`, as `wiki-generals.ts` does. `assets.spec.ts:137` passes `libraryAddOnPackIds(false)`, so part 2's Generals are checked for art.

- [ ] **Step 4: Keep the "60 Generals" specs about the base deck.** In `kingdomWarsAudit.spec.ts`, `registry.spec.ts` and `wikiKingdomWarsGenerals.spec.ts`, count records without a `pack`. The number stays 60.

- [ ] **Step 5: Write the failing name tests, then add the names.** Keys: `roomPack.formation`, "Formation" and "Trận".

```ts
// room-labels.spec.ts
expect(roomSetupLabel({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'formation'] })).toBe('Guozhan · Kingdom Wars + Formation');
expect(roomPackLabel('formation', viTr)).toBe('Trận');
```

  - `setup.spec.ts`: Ticking "Formation" starts a game with `rules.addOnPackIds` equal to `['formation']`, beside the Strategic Advantage case at line 377. The list of add-ons expected at line 374 becomes `['Strategic Advantage', 'Formation']`.
  - `roomService.spec.ts:657`: The listed packs of `guozhan` gain `{ id: 'formation', developmentOnly: true, addOn: true }`.
  - `rooms/setup.spec.ts`: `rulesForSetup` with both add-ons gives `{ addOnPackIds: ['strategicAdvantage', 'formation'] }`.

- [ ] **Step 6: Run.** `npx jest --selectProjects content server app`. Expected: PASS. Fix any spec that lists every pack.

- [ ] **Step 7: Commit.** `feat(content): Formation pack entry, and Kingdom Wars Generals that belong to a pack`

---

### Task 2: Main-only and Deputy-only skills

**Files:**

- Create: `projects/engine/src/lib/skills/slotSkills.ts`, `slotSkills.spec.ts`
- Modify: `projects/engine/src/lib/registry/types.ts`, `skills/generalSkills.ts`, `projects/engine/src/public-api.ts`
- Modify: `projects/bots/src/lib/fire.ts` (`skillDistance`), `projects/app/src/app/game-board/avatar-skills.ts` (`ownSkills`)
- Test: `projects/engine/src/lib/skills/generalSkills.spec.ts`, `projects/app/src/app/game-board/avatar-skills.spec.ts`

**Interfaces:**

- Produces:

```ts
// registry/types.ts, on SkillDefinition
slotOnly?: 'main' | 'deputy'; // In the other slot the skill does not exist.
// slotSkills.ts
export type GeneralSlot = 'main' | 'deputy';
/** The skills a General has in `slot`: its printed ones, less those tied to the other slot. */
export function slotSkills(general: Pick<GeneralDefinition, 'skills'> | undefined, slot: GeneralSlot): SkillDefinition[];
```

- [ ] **Step 1: Write the failing tests**

```ts
// generalSkills.spec.ts. A General with `slotOnly: 'main'` skill 'main-skill' and a plain skill 'plain'.
it('has a Main-only skill as Main, and not as Deputy', () => {
  expect(ids(skillsInPlay(asMain, 'seat-a', registry))).toEqual(['main-skill', 'plain']);
  expect(ids(skillsInPlay(asDeputy, 'seat-a', registry))).toEqual(['plain']);
  expect(ids(heldSkills(asDeputy, 'seat-a', registry))).toEqual(['plain']);
  expect(skillOf(asDeputy, { kind: 'general', seatId: 'seat-a', slot: 'deputy', skillId: 'main-skill' }, registry)).toBeUndefined();
});
it('never offers a hidden General’s skill in the wrong slot, so it cannot reveal the General', () => {
  expect(ids(skillsInPlay(hiddenDeputy, 'seat-a', registry, true))).toEqual(['plain']);
});
// The same pair of tests for `slotOnly: 'deputy'`.

// avatar-skills.spec.ts: `active` on a Main-only skill gives one button as Main and none as Deputy.
```

- [ ] **Step 2: Run.** `npx jest generalSkills avatar-skills --selectProjects engine app`. Expected: FAIL.

- [ ] **Step 3: Implement.** In `generalSkills.ts`, the three reads of a seat's own General (`skillsInPlay`, `heldSkills`, `skillOf`) go through `slotSkills`. The reads of a chosen Form stay as they are. `fire.ts` and `avatar-skills.ts` read the slot's skills the same way.

- [ ] **Step 4: Run.** `npx jest --selectProjects engine content bots app`. Expected: PASS.

- [ ] **Step 5: Commit.** `feat(engine): Main-only and Deputy-only skills`

---

### Task 3: The half-HP cost

**Files:**

- Modify: `projects/engine/src/lib/registry/types.ts`, `skills/slotSkills.ts`, `rules/generalSelection.ts:62`, `domain/factories.ts` (`createSeat`)
- Modify: `projects/content/src/lib/modes/guozhan.ts` (the rounding draw)
- Modify: `projects/bots/src/lib/general-values.ts` (`pairScore`), `rule-based.ts:135`
- Modify: `projects/app/src/app/game-board/general-selection.ts:399`, `scenario-kit/recipe.ts:172`
- Test: `slotSkills.spec.ts`, `generalSelection.spec.ts`, `modes/guozhan.spec.ts`, `general-values.spec.ts`, `general-selection.spec.ts`, the spec of `recipe.ts`

**Interfaces:**

- Consumes: `slotSkills`, `GeneralSlot` (Task 2).
- Produces:

```ts
// On SkillDefinition; only beside `slotOnly`
halfHpCost?: true; // In its slot, its General counts half an HP less.
// slotSkills.ts
type HpGeneral = Pick<GeneralDefinition, 'maxHp' | 'skills'>;
/** A General's HP in `slot` before halving: the printed value, 1 lower if a skill of that slot costs half an HP. */
export function slotHp(general: HpGeneral, slot: GeneralSlot): number;
/** Main and Deputy added: odd means half an HP is rounded away. */
export function pairHpSum(main: HpGeneral, deputy: HpGeneral): number;
/** A seat's max HP: the sum halved, rounded down. */
export function pairMaxHp(main: HpGeneral, deputy: HpGeneral): number;
```

- [ ] **Step 1: Write the failing tests**

```ts
// slotSkills.spec.ts. `cost`: 4 HP, a Main-only skill with halfHpCost. four, three: plain Generals.
expect([pairHpSum(cost, four), pairMaxHp(cost, four)]).toEqual([7, 3]);
expect([pairHpSum(cost, three), pairMaxHp(cost, three)]).toEqual([6, 3]);
expect([pairHpSum(four, cost), pairMaxHp(four, cost)]).toEqual([8, 4]); // Deputy: no cost

// generalSelection.spec.ts: choosing cost + four seats 3/3 HP; four + cost seats 4/4.
// guozhan.spec.ts, revealing both Generals: cost + four draws 1 card; cost + three draws none; four + cost draws none.
// general-values.spec.ts: with empty tables, bestPair prefers { main: four, deputy: cost } to the reverse.
// general-selection.spec.ts: the summary shows 3 for cost + four, and 4 after Swap.
// recipe spec: setGenerals(cost, four) gives maxCombinedHp 3.
```

- [ ] **Step 2: Run.** `npx jest slotSkills generalSelection guozhan general-values general-selection recipe --selectProjects engine content bots app`. Expected: FAIL.

- [ ] **Step 3: Implement.** Every listed place uses `pairMaxHp`, `pairHpSum` or `slotHp` in place of adding printed HP. `pairMaxHp` calls `combinedMaxHp`. `createSeat` passes the slot to its lookup: `maxHpLookup: (generalDefinitionId: string, slot: GeneralSlot) => number`. A General's own card in General Selection keeps showing the printed HP, as the slot is not chosen yet. One-General modes do not change.

- [ ] **Step 4: Check nothing still adds printed HP.** `grep -rnE "combinedMaxHp\(|\.maxHp \?\? 0\) \+" projects --include='*.ts' | grep -v spec`. Expected: `factories.ts`, `slotSkills.ts` and `general-selection.ts:353` (the printed HP on a General's own card, which stays). The grep misses the rounding draw in `guozhan.ts`, so check by eye that it uses `pairHpSum`.

- [ ] **Step 5: Run the four projects in full.** Expected: PASS.

- [ ] **Step 6: Commit.** `feat(engine): A General's HP can cost half a point in one slot`

---

### Task 4: Sieges, formation skills and their reach over other seats

**Files:**

- Create: `projects/content/src/lib/shared/formation.ts`, `formation.spec.ts`
- Modify: `projects/engine/src/lib/registry/types.ts`, `skills/generalSkills.ts`
- Modify: `projects/content/src/lib/shared/kingdom.ts`, `queries.ts` (`seatDistance`), `abilities.ts` (`answersNeededAgainst`), `skillTraits.ts`, `projects/content/src/public-api.ts`
- Modify: `projects/app/src/app/skill-traits.ts`, `i18n/en.ts`, `i18n/vi.ts`
- Modify: `projects/bots/src/lib/fire.ts` (`distance`)
- Test: `shared/kingdom.spec.ts`, `shared/queries.spec.ts`, `cards/sha.spec.ts`, `generalSkills.spec.ts`

**Interfaces:**

- Produces:

```ts
// registry/types.ts, on SkillDefinition: a skill that works through where players sit. In play only while its
// General is face up and at least 4 players are alive; it never asks to reveal.
formation?: 'row' | 'siege';
// On AbilityModifiers
distanceTo?(state: GameState, ownerSeatId: string, fromSeatId: string, toSeatId: string): number;
doubleShanFor?(state: GameState, ownerSeatId: string, attackerSeatId: string, targetSeatId: string): boolean;
// generalSkills.ts
export const FORMATION_MIN_LIVING = 4;
// kingdom.ts
/** The two neighbours besieging `seatId`, [before, after] in seat order, or null. */
export function besiegersOf(state: GameState, seatId: string): [string, string] | null;
// formation.ts
/** The others in `seatId`'s formation; none for a row of one, or while it is away. */
export function formationMates(state: GameState, seatId: string): string[];
/** The besieged seats, while a face-up General at the table has a siege skill in play; else none. */
export function besiegedSeatIds(state: GameState, registry: ContentRegistry): ReadonlySet<string>;
// queries.ts
/** What the table's formation-like abilities add to the distance from one seat to another. */
export function distanceAura(state: GameState, fromSeatId: string, toSeatId: string, registry: ContentRegistry): number;
```

- [ ] **Step 1: Write the failing siege tests** in `kingdom.spec.ts`

```ts
// Seats a, b, c, d; `shown(...)` gives each its Kingdom, null for none.
expect(besiegersOf(shown('Wei', 'Shu', 'Wei', 'Wu'), 'seat-b')).toEqual(['seat-a', 'seat-c']);
expect(besiegersOf(shown('Wei', 'Wei', 'Wei', 'Wu'), 'seat-b')).toBeNull();  // Same Kingdom
expect(besiegersOf(shown('Wei', null, 'Wei', 'Wu'), 'seat-b')).toBeNull();   // No Kingdom shown
expect(besiegersOf(shown('Wei', 'Shu', null, 'Wu'), 'seat-b')).toBeNull();
// An Ambitionist at b is besieged by a and c; an Ambitionist at a besieges nobody, even beside another one at c.
// d dead or away: with a Wei, b Wu, c Wei, d away, seat-b is besieged by a and c; with b away, seat-b is not
// besieged; a Shu, b Wei, c away, d Wei: seat-a is besieged by d and b.
// Two players left: besiegersOf is null (one neighbour is not two).
```

- [ ] **Step 2: Write the failing skill tests.** `skills.testing.ts`'s `table` with six seats, and stand-ins built in the spec:

```ts
const wing: SkillDefinition = { id: 'wing', formation: 'row', modifiers: { distanceTo: (s, owner, from, to) => (from !== to && formationMates(s, owner).includes(to) ? 1 : 0) } };
const birds: SkillDefinition = {
  id: 'birds', formation: 'siege',
  modifiers: { doubleShanFor: (s, owner, attacker, target) => { const by = besiegersOf(s, target); return !!by && by.includes(owner) && by.includes(attacker); } },
};
```

```ts
// generalSkills.spec.ts
//  - Face up with 4 alive: in play. With 3 alive: not. With 4 alive, one of them away: in play.
//  - Face down: not in skillsInPlay, also with `withHiddenCompulsory` true.
// queries.spec.ts: seat-a (wing) and seat-b show Wei side by side, seat-d shows Shu.
//  - seatDistance(d, b) is 1 more than without the skill; seatDistance(d, a) is unchanged; seatDistance(a, b) is 2.
//  - With seat-a away, nothing is added: formationMates(state, 'seat-a') is [].
// sha.spec.ts: a and c show Wei, b shows Shu, a has birds.
//  - A Sha from a at b, and one from c at b, opens a window needing 2 Shan. One Shan does not dodge it.
//  - A Sha from d at b needs 1. A Sha from b at a needs 1. A Duel from a at b still asks b for 1 Sha a turn.
//  - With Lü Bu's Matchless as well, it still needs 2.
// formation.spec.ts, besiegedSeatIds:
//  Seats a and c show Wei, b shows Shu, every other seat is hidden.
//  - { 'seat-b' } while a's General with birds is face up; empty when it is face down, or with only `wing` at the table.
```

- [ ] **Step 3: Run.** `npx jest kingdom.spec queries.spec sha.spec generalSkills formation.spec --selectProjects engine content`. Expected: FAIL.

- [ ] **Step 4: Implement.**
  - **In play:** `add` in `skillsInPlay` returns early for a `formation` skill when its General is face down or fewer than `FORMATION_MIN_LIVING` seats are in play. Players away count as alive.
  - **Neighbours:** `besiegersOf` walks the seats in play that are not away. It needs at least 3 of them, and reads `exposedKingdom` for the neighbours and `exposedGroup` for the player.
  - **Distance:** `seatDistance` adds `distanceAura`, which sums `distanceTo` over every seat in play as `attackRange` does. A distance set to 1 still wins. `fire.ts` adds `distanceAura` to its own distance.
  - **Two Shan:** `answersNeededAgainst` checks `doubleShanFor` over every seat in play, only when `versus` is given. Only a Sha gives it.

- [ ] **Step 5: Traits.** `SkillTrait` gains `'mainOnly' | 'deputyOnly' | 'formation'`, first in the list `skillTraits` returns, in that order. Test: A skill with `slotOnly: 'main'` and `formation: 'row'` gives `['mainOnly', 'formation']`; every existing skill's traits are unchanged. The exhaustive `TRAIT_KEYS` in `projects/app/src/app/skill-traits.ts` needs them to compile, so add them there with these keys, and test that `SkillTraits` shows "Main-Only" for `['mainOnly']`:

| Key | English | Vietnamese |
|---|---|---|
| `wiki.trait.mainOnly` | Main-Only | Kỹ năng Chủ tướng |
| `wiki.trait.deputyOnly` | Deputy-Only | Kỹ năng Phó tướng |
| `wiki.trait.formation` | Formation Skill | Kỹ năng trận pháp |

- [ ] **Step 6: Run** `npx jest --selectProjects engine content bots app`. Expected: PASS.

- [ ] **Step 7: Commit.** `feat(content): Sieges and formation skills`

---

### Task 5: The formation call

**Files:**

- Modify: `projects/content/src/lib/shared/kingdom.ts`, `shared/formation.ts`, `projects/content/src/public-api.ts`
- Test: `projects/content/src/lib/shared/formation-call.spec.ts` (new)

**Interfaces:**

- Consumes: `formationOf`, `exposedGroup`, `isAmbitionist`, `seatsInKingdom`, `kingdomCap`; `formation` and `besiegersOf` (Task 4); `revealBlockedFor` (engine).
- Produces:

```ts
// kingdom.ts. Part 3 adds "or its Lord is alive" here.
export function kingdomHasRoom(state: GameState, kingdom: Exclude<Kingdom, 'hidden'>): boolean;
// formation.ts
/** A formation skill with its call: `active` offers it once per Play Phase, and a step of its own asks the players in turn. */
export function withFormationCall(skill: Omit<SkillDefinition, 'active' | 'formation'>, shape: 'row' | 'siege'): SkillDefinition;
/** The option ids of the question a call asks. */
export const FORMATION_CALL_OPTIONS = { main: 'join-main', deputy: 'join-deputy', refuse: 'decline' } as const;
/** Whether `choice` is a call's question. Reads the choice id's prefix, so it also holds in another seat's view. */
export function isFormationCallChoice(choice: Pick<PendingChoice, 'id'>): boolean;
```

**How the call runs** ("shows no Kingdom" is `exposedGroup(...) === null`; `exposedKingdom` is also null for a face-up Ambitionist, who is never asked):

1. **Offer:** `canUse` holds when the seat has not called this Play Phase (`state.turn.phaseUses`, key `` `${seatId}/formation-call` ``), shows a Kingdom that has room, and at least one player can be asked now. Two formation skills share the one call.
2. **Start:** An `IncrementEffect` with scope `phase` and that key, then the step `formation-call` with data `{ side: 'after', asked: [] }`.
3. **Each step** works out afresh whom to ask on `side`, starting with the side that follows the caller in turn order:
   - **Row:** The first player past the caller's row, not counting those away.
   - **Siege:** The player two seats away, if the one between shows another group than the caller's. The caller is never that player.
   - They are asked only if they show no Kingdom, are not in `asked` and may reveal (`revealBlockedFor`).
4. **Nobody to ask on this side:** Go on with `side: 'before'`; after that, stop. Stop at once when the Kingdom has no room, or the caller no longer shows it.
5. **The question** is an `OpenChoiceEffect`, then the same step with the player added to `asked`:
   - `id: 'formation-call/<caller>/<player>/<log length>'`, `verb: 'pick'`, `secret: true`, `reason` from `reasonOf(owner, playerId)`.
   - Options `join-main` and `join-deputy` ("Reveal Main General", "Reveal Deputy General"), one per General, only when the player's own Kingdom is the caller's and `isAmbitionist` says they would not be one. Each holds one `RevealGeneralEffect`.
   - Option `decline` ("Refuse"), always there, with no effects. All three show a `label`.

`withFormationCall` keeps the skill's own `onStep` for every other step name.

- [ ] **Step 1: Write the failing tests.** Six seats, `kwMode`, seat-a calls with `withFormationCall({ id: 'wing' }, 'row')`, seat-a's `allegiance` set to `'kingdom'`. Hidden seats have two Generals face down.

```ts
it('asks outward from the row, and goes on while they join', () => {
  // b and f hidden Wei, c Shu face up. The cap is 3.
  let s = h.useSkill(t, 'seat-a', 'wing');
  expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', secret: true });
  expect(optionIds(s)).toEqual(['join-main', 'join-deputy', 'decline']);
  s = h.choose(s, 'join-deputy');
  expect(formationOf(s, 'seat-a')).toEqual(['seat-a', 'seat-b']);
  expect(s.pendingChoice!.seatId).toBe('seat-f'); // c shows Shu, so that side is done
  s = h.choose(s, 'join-main');
  expect(formationOf(s, 'seat-a')).toEqual(['seat-f', 'seat-a', 'seat-b']);
  expect(s.pendingChoice ?? null).toBeNull();
});
it('stops a side at a refusal, and is offered once per Play Phase');       // b refuses: c, hidden, is not asked; f is
it('stops once the Kingdom is full');                                       // 4 seats, cap 2: b joins, d is not asked
it('is not offered', () => { /* each alone: Kingdom full; 3 alive; caller an Ambitionist; General face down; nobody hidden next to the row */ });
it('asks for a siege two seats away', () => { /* b Shu, c hidden: c is asked; b Wei: c is not; b an Ambitionist: c is; b hidden: c is not */ });
it('gives the usual reveal bonuses');                                       // rules.firstRevealDraw, no other reveal logged: the joiner draws 2; an odd HP pair draws nothing yet
it('answers "decline" when the time runs out');                             // defaultActionsFor
```

- [ ] **Step 2: Write the Review Focus tests** in the same file

```ts
it('gives a player of another Kingdom only a refusal, and shows others nothing', () => {
  // The same table twice, seat-b hidden Wei and hidden Shu; both refuse.
  const [wei, shu] = (['Wei', 'Shu'] as const).map((k) => h.useSkill(tableWithB(k), 'seat-a', 'wing'));
  expect(optionIds(shu)).toEqual(['decline']);
  for (const viewer of ['seat-a', 'seat-c']) {
    expect(redactStateForSeat(shu, viewer)).toEqual(redactStateForSeat(wei, viewer));
    expect(redactStateForSeat(h.choose(shu, 'decline'), viewer)).toEqual(redactStateForSeat(h.choose(wei, 'decline'), viewer));
  }
});
it('asks a player past both ends of the row only once');                    // a, b show Wei; c away; d hidden; e, f dead: d is past both ends, refuses, the call ends
it('skips players who are away');                                           // b away: c, hidden, is asked; caller away: not offered
it('is not offered while nobody may reveal');                               // state.turn.revealBlocks naming every hidden seat
it('gives a decided Ambitionist with both Generals face down only a refusal');
```

The two tables differ only in seat-b's Kingdom and General ids: Same HP, same cards.

- [ ] **Step 3: Run.** `npx jest formation-call --selectProjects content`. Expected: FAIL (`withFormationCall` missing).

- [ ] **Step 4: Implement** as described above.

- [ ] **Step 5: Run.** `npx jest --selectProjects engine content`. Expected: PASS.

- [ ] **Step 6: Commit.** `feat(content): The formation call`

---

### Task 6: Bots

**Files:**

- Modify: `projects/bots/src/lib/general-values.ts`, `danger.ts`, `table.ts` (`seatDanger`), `rule-based.ts`
- Test: `general-values.spec.ts`, `danger.spec.ts`, `projects/bots/src/lib/formation-call.spec.ts` (new)

**Interfaces:**

- Consumes: `slotSkills`, `GeneralSlot`, `findSkill` (engine); `FORMATION_CALL_OPTIONS`, `isFormationCallChoice`, `withFormationCall` (content).
- Produces:

```ts
// DeckTable: what a General is worth in one slot, where that differs. Part 2 fills it.
slotValues?: Readonly<Record<string, { main?: number; deputy?: number }>>;
export function generalValueIn(tables: PickTables, generalId: string, slot?: GeneralSlot): number; // slotValues first, then values
export function generalDanger(generalId: string, registry: ContentRegistry, slot?: GeneralSlot): number; // that slot's skills only
// dangerOf's result and seatDanger's `danger` parameter: (generalId: string, slot?: GeneralSlot) => number
```

- [ ] **Step 1: Write the failing tests**

```ts
// general-values.spec.ts: `kingdomWars:g` is worth 1 as Main and 0 as Deputy by
// slotValues, `kingdomWars:h` is worth 0.5; same HP. The prefix matters: Other ids read the Identity table.
expect(bestPair(tables, registry, [pair(H, G), pair(G, H)])).toEqual(pair(G, H));
// danger.spec.ts: a General whose only 'high' skill is Main-only has danger 2 as Main and 0 as Deputy.
// (skillDanger rates by skill id: give the stand-in's skill the id of one already rated 'high'.)
// formation-call.spec.ts, with ruleBasedPolicy:
//  - Offered the call among its Play Phase actions, the bot makes it before any attack.
//  - Asked, a bot of that Kingdom answers 'join-main'; a bot of another Kingdom answers 'decline'.
```

- [ ] **Step 2: Run.** `npx jest --selectProjects bots`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement.** `pairScore` and `seatDanger` pass each General's slot. In `rule-based.ts`:
  - **Calling:** Just before the `early` rules, take an offered `UseSkillAction` whose skill has `formation`. Only with `features.rules`, so the frozen policies stay frozen.
  - **Answering:** First among the choice answers, for `isFormationCallChoice`: `join-main` when offered, else `decline`.

- [ ] **Step 4: Run.** `npx jest --selectProjects bots sim`. Expected: PASS. The frozen-policy specs are unchanged.

- [ ] **Step 5: Commit.** `feat(bots): Slot-aware General values, and formation calls`

---

### Task 7: The game board

**Files:**

- Modify: `projects/app/src/app/game-board/avatar-skills.ts`, `choice-description.ts`, `action-history.ts`, `game-board.ts`, `seat-tile.ts`, `phone/phone-board.ts`, `phone/phone-seat-tile.ts`
- Create: `projects/app/src/app/game-board/siege-mark.ts`
- Modify: `projects/app/src/app/i18n/en.ts`, `vi.ts`
- Test: The spec beside each file

**Interfaces:**

- Consumes: `besiegedSeatIds`, `isFormationCallChoice` (content); `SkillTrait` (Task 4); `findSkill` (engine).
- Produces: `SiegeMark` (selector `app-siege-mark`), built like `BigKingdomCrown`; input `besieged = input(false)` on `SeatTile` and `PhoneSeatTile`; `besiegedSeatIds` input on `PhoneBoard`.

| Key | English | Vietnamese |
|---|---|---|
| `avatar.formationCall` | Formation Call: {name} | Kêu gọi lập trận: {name} |
| `seat.besieged` | Besieged | Bị vây |
| `choice.label.joinMain` | Reveal Main General | Lật Chủ tướng |
| `choice.label.joinDeputy` | Reveal Deputy General | Lật Phó tướng |
| `choice.label.refuse` | Refuse | Từ chối |
| `choice.formationCall.title` | Formation Call | Kêu gọi lập trận |
| `choice.formationCall.prompt` | {seat} calls on you to reveal a General and join their formation | {seat} kêu gọi bạn lật Tướng để lập trận cùng |
| `history.formationCall` | {owner} made a formation call with {ability} | {owner} kêu gọi lập trận bằng {ability} |

- [ ] **Step 1: Write the failing tests**

```ts
// avatar-skills.spec.ts: a skill with `formation` and `active` is labelled 'Formation Call: …'; its `action` is the
//   engine's. While the engine does not offer it (face down, already called, nobody to ask) there is no button at all.
//   Every other skill keeps its disabled button and its label.
// choice-description.spec.ts, with a call's pending choice:
//   describeChoice(state, 'seat-1') → { title: 'Formation Call', prompt: 'Seat 0 calls on you to reveal a General and join their formation', confirmLabel: 'Choose' }
//   Its option labels in Vietnamese: 'Lật Chủ tướng', 'Lật Phó tướng', 'Từ chối'. The same with only 'decline' on offer.
// action-history.spec.ts: the call's AbilityUsedEvent (outcome 'used', a formation skill) reads 'Seat 0 made a formation call with …'.
// game-board.spec.ts, modelled on 'GameBoard: the big Kingdom crown':
//   four seats: 0 Wei with a siege General face up, 1 Shu, 2 Wei, 3 hidden → only seat-1 has '.siege-mark'; that General face down → none.
// phone-board spec: the same table marks the same seat.
```

- [ ] **Step 2: Run.** `npx jest avatar-skills choice-description action-history game-board phone --selectProjects app`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - **Tags:** Nothing to do. General Selection, the General window and the Wiki show Task 4's traits already. No real General has one before part 2, so no screen test here.
  - **Call question:** `describeChoice` answers `isFormationCallChoice` first. The three labels join `LABEL_OPTIONS` under `join-main`, `join-deputy` and `decline`.
  - **History:** `action-history.ts` uses the new line when `findSkill(registry, event.abilityId)?.formation` is set. Pass it the registry if it has none.
  - **Siege mark:** `game-board.ts` computes `besieged = besiegedSeatIds(visible, registry)` beside `bigKingdoms`, and passes it down the same way. The host class is `siege-mark`, `role="img"`, `aria-label` from `seat.besieged`. A plain two-sided bracket shape in the current style, at the crown's size, next to the Kingdom name; on the phone tile, in the name row.
  - **No rule in a component:** The board only asks content which seats are besieged.

- [ ] **Step 4: Run.** `npx jest --selectProjects app`. Expected: PASS.

- [ ] **Step 5: Commit.** `feat(app): Slot tags, siege mark and formation call on the game board`

---

### Task 8: Whole games, the `add-general` skill, docs and the final check

**Files:**

- Create: `projects/sim/src/formation.spec.ts`
- Modify: `.claude/skills/add-general/SKILL.md`, `input-sheet.md`
- Modify: `docs/architecture/content-and-extensibility.md`, `rules-engine.md`, `docs/deferrals.md`

- [ ] **Step 1: Write the whole-game spec,** shaped like `strategicAdvantage.spec.ts`.
  - **Registry:** The real one plus 24 stand-ins, `kingdomWars:zz-<i>`, 6 per Kingdom, pack `formation`. The Kingdom is `i % 4` and the kind `floor(i / 4) % 4`, so each Kingdom gets all four kinds: `withFormationCall` as `row` (with `wing`'s modifier), as `siege` (with `birds`'), a Main-only skill with `halfHpCost`, and a Deputy-only one.
  - **Games:** Sizes 2, 4, 6, 8 and the maximum; both bots; half with `['formation']`, half with `['formation', 'strategicAdvantage']`. Start with 24 seeds, and raise them only if a counter below stays 0.
  - **Checks:** The same as that spec (no engine error, leak, misplaced card or broken invariant; a result in 20000 actions).
  - **Counters that must not be 0:** Calls made, players who joined, refusals, besieged players seen, seats whose max HP includes the cost.

- [ ] **Step 2: Run.** `npx jest formation.spec --selectProjects sim`. Expected: PASS. An engine error here is a bug in Tasks 1 to 7: fix it there, with a test of its own.

- [ ] **Step 3: Update the `add-general` skill.**
  - **Step 1, counterparts:** An add-on pack may extend either deck. Trận (`formation`) extends Kingdom Wars. Name the deck and the pack in the sheet's counterpart row.
  - **Step 5, Kingdom Wars:** Replace "ask how its record gets made" with how to make it by hand:
    - Write the record in `generals/<force>/<id>.json` and the identical object in `generals.json`. `wikiKingdomWarsGenerals.spec.ts` compares the two.
    - Set `pack`, and `source` with the page the confirmed text came from and the date.
    - `hpFrom` is `identity` when the Identity General has the same HP and gender, else `manual`, with an entry in `generals-manual.json`.
  - **Skill flags:** `slotOnly`, `halfHpCost`, and `withFormationCall` for a formation skill. Test a slot-only skill in both slots, with the max HP.
  - **Bots:** A slot-only skill may need `slotValues`.
  - **Input sheet:** Rows for the add-on pack, and per skill for the slot, the half-HP cost and the formation kind.

- [ ] **Step 4: Update the docs.**
  - `content-and-extensibility.md`: Kingdom Wars packs with Generals, and the flags above.
  - `rules-engine.md`: Slot-only skills, the max HP rule, when a formation skill is in play, and how a call runs.
  - `docs/deferrals.md`: The Trận parts still to come, the native review of the new Vietnamese, and a look in the running app if Step 6 was skipped.

- [ ] **Step 5: Run every normal check.** `npm run verify`, `npm test`, `npm run test:guardrails` and `npm run i18n:status`. The first three pass; the last lists the new Vietnamese as draft where it tracks it.

- [ ] **Step 6: Look at it in the running app.** Start a Guozhan game with Formation ticked, on the desktop and at phone size. The checkbox, its name in both languages and a normal game work. No real General uses the new parts yet, so tags, mark and call are seen first in part 2.

- [ ] **Step 7: Commit.** `test(sim): Whole games with the Formation rules`, and `docs: Kingdom Wars packs in add-general and the architecture guide`

- [ ] **Step 8: Stop.** Report what passed and what was not checked. Push the branch and open the pull request only when the developer says so.
