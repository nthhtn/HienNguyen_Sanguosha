# Strategic Advantage Part 1 (Pack and Simple Cards) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tickable Strategic Advantage add-on for Guozhan with the Kingdom Wars deck that deals 39 of its 52 cards: The 31 familiar ones, Jing Fan, Breastplate, Iron Armor, Drowning, Fight Together and Alliance Feast.

**Architecture:**

- **Pack data:** A new content module, `packs.ts`, reads the pack's own card and printing files. `buildDeckSpec` adds the printings of the ticked packs to the deck. A card with no behaviour yet is left out of the deal, as `undealtCardIds` already does for decks.
- **Cards:** Each new card is its own file, built from existing effects and triggers. The engine does not change in this part.
- **Kingdom sizes:** Big and small Kingdoms are pure queries in `shared/kingdom.ts`, used by cards, bots and the game board.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `server`, `app`), Angular standalone components with signals.

**Spec:** `docs/superpowers/specs/2026-12-23-strategic-advantage-pack-design.md`. This is part 1 of its four parts. Parts 2 to 4 get their own plans once this one is merged.

## Global Constraints

- **Pack:** Id `strategicAdvantage`, `deckId: 'kingdomWars'`, `production: false`, `addOn: true`. English "Strategic Advantage", Vietnamese "Thế Bị Thiên".
- **Without the pack nothing moves:** The same seed deals the same game as before, in every mode. No new field appears in the state.
- **Identity decks never hold a pack card**, in Guozhan, Identity, Landlord or Hulao Gate.
- **Layering:** No game rule in an Angular component, no card id in the engine, no central switch over card ids.
- **UI text:** English labels in Title Case, sentences in sentence case. Vietnamese in sentence case, all of it draft. Ids are never shown. English card text calls Sha "Slash" and Shan "Dodge", as the existing cards do.
- **Docs:** Follow the documentation style in `CLAUDE.md`.
- **Git:** Never push to or merge into `main`. Commit messages end with the attribution line the session gives.

## Review Focus

- **A Breastplate wearer declines and the damage goes on:** Skills that already changed that damage must not change it twice (Task 4).
- **Fight Together when the only big Kingdom loses a player before the card resolves:** Targets fixed when it was played stay targets (Task 6).
- **Alliance Feast at an Ambitionist, with a second Ambitionist at the table:** Each is a Kingdom of one, never one group (Task 7).
- **Drowning on a player whose equipment went away while Wuxie was being answered:** Nothing happens, with no empty choice window (Task 5).
- **A mode change after ticking the pack in an online dialog:** The tick is dropped and the server is not sent a pack the mode refuses (Task 2).

## File Map

| File | Responsibility |
|---|---|
| `projects/content/data/packs/strategic-advantage/deck.json` | Which copies the pack adds |
| `projects/content/data/packs/strategic-advantage/cards.json` | Names and texts of its 14 new cards |
| `projects/content/data/locales/vi/pack-cards.json` | Vietnamese drafts of pack cards |
| `projects/content/src/lib/packs.ts` | Reads the two pack files |
| `projects/content/src/lib/cards/{drowning,fight-together,alliance-feast}.ts` | One Tool each |
| `projects/content/src/lib/cards/equipment/{iron-armor,breastplate}.ts` | One armor each |
| `projects/bots/src/lib/rules/strategic-advantage.ts` | Bot rules of the pack |
| `projects/app/src/app/wiki/rules/strategic-advantage.ts` | The rules page |

---

### Task 1: The pack holds and deals its cards

**Files:**
- Create: `projects/content/data/packs/strategic-advantage/deck.json`, `projects/content/data/packs/strategic-advantage/cards.json`, `projects/content/data/locales/vi/pack-cards.json`, `projects/content/src/lib/packs.ts`
- Modify: `projects/content/src/lib/modes/registry.ts` (`PACKS`, Guozhan `packIds`), `projects/content/src/lib/modes/guozhan.ts` (`buildDeckSpec`, `setup`), `projects/content/src/lib/display.ts` (`cardDisplayData`), `projects/content/src/public-api.ts`, `projects/app/src/app/i18n/review.spec.ts`, `scripts/i18n-status.ts`
- Test: `projects/content/src/lib/packs.spec.ts`, `projects/content/src/lib/modes/registry.spec.ts`, `projects/content/src/lib/modes/guozhan.spec.ts`

**Interfaces:**
- Produces, in `packs.ts`:

```ts
export interface PackPrinting { suit: CardPrinting['suit']; rank: number; alliance?: true }
export interface PackDeckEntry { cardId: string; printings: PackPrinting[] }
export interface PackCardData {
  id: string; pack: string; name: string; nameZh: string;
  category: 'tool' | 'equipment';
  subtype: 'weapon' | 'armor' | 'horse' | 'treasure' | null;
  range: number | null; mount: 'offensive' | 'defensive' | null; text: string;
}
export function packDeckEntries(packId: string): PackDeckEntry[]; // [] for a pack with no cards of its own
export function packCardData(id: string): PackCardData | null;
export function packCardIds(): string[];
```

- Produces: `buildDeckSpec(registry: ContentRegistry, deck: DeckDefinition, addOnPackIds: readonly string[] = [])`.

**Data:**

- `deck.json` is `{ "id": "strategicAdvantage", "entries": [...] }`. Copy all 52 printings from the spec's two tables ("The 52 cards"), with `"alliance": true` on each (连). A = 1, J = 11, Q = 12, K = 13. Use the ids in the spec's Terms table, and `sha`, `fire-attack`, `lightning-attack`, `shan`, `peach`, `wine`, `wuxie`, `wuxie-guo` for the familiar cards.
- `cards.json` is `{ "pack": "strategicAdvantage", "source": {...}, "cards": [...] }` with the 14 new cards. `source` repeats the site, URL and page date from the spec. Chinese names come from the spec. The English `text` is each card's **EN** line, with Sha written as Slash and Shan as Dodge.
- `pack-cards.json` maps each id to `{ "name", "text" }`: The Terms table's Vietnamese name and the card's **VI** line. Write "sát thương lửa" for "sát thương Hỏa" and "sát thương sét" for "sát thương Lôi", as the other card texts do.

- [ ] **Step 1: Write the failing data and dealing tests** in `packs.spec.ts`:

```ts
const entries = packDeckEntries('strategicAdvantage');
const copies = entries.flatMap((e) => e.printings);

it('holds 52 cards, 13 with an alliance mark', () => {
  expect(copies).toHaveLength(52);
  expect(copies.filter((p) => p.alliance)).toHaveLength(13);
});
it('has 14 new cards, each with English and Vietnamese text', () => {
  expect(packCardIds()).toHaveLength(14);
  for (const id of packCardIds()) {
    expect(cardDisplayData(id)?.text).toBeTruthy();
    expect(cardDisplayData(id, 'vi')?.text).toBeTruthy();
    expect(cardDisplayData(id, 'vi')?.name).not.toBe(cardDisplayData(id)?.name);
  }
});
it('names each card once, and only cards the pack or the game knows', () => {
  expect(new Set(entries.map((e) => e.cardId)).size).toBe(entries.length);
  for (const { cardId } of entries) expect(cardDisplayData(cardId)).not.toBeNull();
});
it('has no cards for a pack without a deck file', () => {
  expect(packDeckEntries('okf')).toEqual([]);
});
```

Also in `packs.spec.ts`, one `it.each` over all 22 card ids that compares the printings, written as `♠4` strings with `*` for a mark, with the spec's tables. For example `['sha', '♠4 ♠7 ♠8 ♣4 ♣6 ♣7 ♣8 ♥10 ♥J']` and `['threaten-emperor', '♠A* ♦A* ♦4*']`.

In `guozhan.spec.ts`:

```ts
it('adds the ticked pack to the Kingdom Wars deck', () => {
  const base = buildDeckSpec(registry, deckFor('kingdomWars'));
  const withPack = buildDeckSpec(registry, deckFor('kingdomWars'), ['strategicAdvantage']);
  expect(base).toHaveLength(108);
  const dealt = packDeckEntries('strategicAdvantage').filter((e) => registry.cards.has(e.cardId)).flatMap((e) => e.printings);
  expect(withPack).toHaveLength(108 + dealt.length);
});
it('keeps pack cards out of a game that did not tick the pack, and out of Identity', () => {
  for (const deck of ['kingdomWars', 'identity'] as const) {
    expect(buildDeckSpec(registry, deckFor(deck)).filter((e) => packCardData(e.definitionId))).toEqual([]);
  }
});
```

Also test that `createGame(guozhanMode, registry, seats, 7, { deck: 'kingdomWars', addOnPackIds: ['strategicAdvantage'] })` has as many cards in all zones as `withPack`.

In `registry.spec.ts`:

```ts
expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'] }, { production: false })).toEqual({ ok: true });
expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'] }, { production: true })).toEqual({ ok: false, reason: 'development_only' });
expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['identity', 'strategicAdvantage'] }, { production: false })).toEqual({ ok: false, reason: 'pack_not_accepted' });
expect(checkRoomSetup({ modeId: 'identity', contentPackIds: ['identity', 'strategicAdvantage'] }, { production: false })).toEqual({ ok: false, reason: 'pack_not_accepted' });
```

- [ ] **Step 2: Pin today's shuffle before changing it.** In `guozhan.spec.ts` add a test that the Kingdom Wars deck for seed 7 and four seats, with no pack, has a fixed order: Join `definitionId`, suit and rank of every card in every zone and compare with an inline snapshot. Run it on the unchanged code so the snapshot records today's order.

Run: `npx jest --selectProjects content -t "order"`
Expected: PASS, with one snapshot written.

- [ ] **Step 3: Run the new tests**

Run: `npx jest packs.spec modes/registry.spec modes/guozhan.spec --selectProjects content`
Expected: FAIL, "Cannot find module './packs'"; the pinned order test passes.

- [ ] **Step 4: Implement.**
  - `packs.ts` as above. It may import data files only, so `display.ts` keeps passing `importGraph.spec.ts`.
  - `buildDeckSpec` still walks the registry in order. For each card it returns the deck's printings, then those of the ticked packs in the order given. A pack card (`packCardData(cardId)` set) with no entry in the deck or a ticked pack returns `[]`, for Identity as well. Do not copy `alliance` to the deck spec in this part.
  - `setup` passes `rules?.addOnPackIds`. `setupHelpers.ts` stays as it is.
  - `cardDisplayData` falls back to pack cards after Kingdom Wars cards.
  - Add `packCardIds()` to the card lists in `review.spec.ts` and `i18n-status.ts`.
- [ ] **Step 5: Run the tests**

Run: `npx jest --selectProjects content && npx jest i18n/review --selectProjects app`
Expected: PASS, the pinned order test included.

- [ ] **Step 6: Commit** `feat(content): Strategic Advantage pack holds and deals its own cards`

---

### Task 2: Ticking the pack, offline and online

**Files:**
- Modify: `projects/app/src/app/online/create-room-dialog.ts:116`, `projects/app/src/app/online/play-vs-bots-dialog.ts:126`, `projects/app/src/app/online/room-labels.ts`, `projects/app/src/app/online/my-games-list.ts`, `projects/protocol/src/history.ts`, `projects/server/src/views/history.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Test: `create-room-dialog.spec.ts`, `play-vs-bots-dialog.spec.ts`, `room-labels.spec.ts`, `my-games-list.spec.ts` (same folder), `projects/server/src/views/history.spec.ts` (new), `projects/app/src/app/setup/setup.spec.ts`, `projects/server/src/rooms/setup.spec.ts`

**Interfaces:**
- Consumes: Pack id `strategicAdvantage` in `PACKS` (Task 1).
- Produces: Message key `roomPack.strategicAdvantage`. `roomSetupLabel` lists add-ons after the base pack, joined with `" + "`. `GameSummary` gains `setup?: { modeId: string; contentPackIds: string[] }`.

- [ ] **Step 1: Write the failing tests.**
  - Create Room, with the pack offered and ticked: `rooms.create` is called with `modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage']`. With nothing ticked the call has neither key, as today.
  - Play Vs Bots: The same two cases for `rooms.createSolo`.
  - Create Room, tick the pack, then choose Identity: The call has `contentPackIds: ['identity']`.
  - Setup: With Guozhan chosen the Expansion group shows "Strategic Advantage", and Start passes `{ addOnPackIds: ['strategicAdvantage'] }`. With Identity chosen it does not show it.
  - Server: `rulesForSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'] }, 4)` equals `{ addOnPackIds: ['strategicAdvantage'] }`.
  - Past games: A stored game with `modeId: 'guozhan'` and `contentPackIds: ['kingdomWars', 'strategicAdvantage']` has that `setup` in its summary. One with nulls has no `setup` key. The list shows "Guozhan · Kingdom Wars + Strategic Advantage" for the first and no such line for the second.
  - Labels:

```ts
expect(roomSetupLabel({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'] })).toBe('Guozhan · Kingdom Wars + Strategic Advantage');
expect(roomSetupLabel({ modeId: 'identity', contentPackIds: ['identity', 'okf'] })).toBe('Identity + OKF');
expect(roomPackLabel('strategicAdvantage', viTr)).toBe('Thế Bị Thiên');
```

- [ ] **Step 2: Run them**

Run: `npx jest online/create-room online/play-vs-bots online/room-labels online/my-games-list setup history --selectProjects app server`
Expected: FAIL on the two dialogs, the labels and the past games. The server and Setup tests may already pass after Task 1; keep them.

- [ ] **Step 3: Implement.** In both dialogs the short form is sent only when no add-on is ticked. Add the two catalog lines and the label. `toGameSummary` copies the stored mode and packs into `setup`, and leaves it out when either is null (older games). The history list shows `roomSetupLabel(game.setup)` on a line of its own under the headline when `setup` is there.
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Commit** `fix(app): send ticked add-on packs with a Kingdom Wars room`

---

### Task 3: Big and small Kingdoms

**Files:**
- Modify: `projects/content/src/lib/shared/kingdom.ts`, `projects/content/src/public-api.ts`
- Test: `projects/content/src/lib/shared/kingdomSize.spec.ts`

**Interfaces:**
- Consumes: `exposedGroup(state, seatId)`, `isInPlay`.
- Produces:

```ts
export type KingdomSize = 'big' | 'small';
/** The groups (exposedGroup strings) that are big Kingdoms now: the largest shown, if it has 2 or more living players; ties are all big. */
export function bigKingdoms(state: GameState, registry: ContentRegistry): ReadonlySet<string>;
/** Whether the seat's shown Kingdom is big or small; null with no Kingdom shown, or while no Kingdom is big. */
export function kingdomSize(state: GameState, seatId: string, registry: ContentRegistry): KingdomSize | null;
/** Living seats of that size, in turn order from `fromSeatId`. */
export function seatsOfSize(state: GameState, size: KingdomSize, fromSeatId: string, registry: ContentRegistry): string[];
```

`registry` is unused here except to be passed on. Jade Seal reads it in part 2, and callers should not change then.

- [ ] **Step 1: Write the failing tests**, one per row. W, S, U, Q are shown seats of Wei, Shu, Wu and Qun, h is hidden, A is a shown Ambitionist, and † is eliminated.

| Table | Big | Small |
|---|---|---|
| W W S h | Both W | S |
| W W S S Q | W and S | Q |
| W S U Q | None | None |
| h h h h | None | None |
| W W A A | Both W | Both A, as two groups |
| W W† S S | Both S | W |
| W W† S U | None | None |

- [ ] **Step 2: Run** `npx jest kingdomSize --selectProjects content`. Expected: FAIL.
- [ ] **Step 3: Implement** by counting `exposedGroup` over seats in play. Export all of it from the public API.
- [ ] **Step 4: Run it again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): big and small Kingdoms`

---

### Task 4: Jing Fan, Iron Armor and Breastplate

**Files:**
- Create: `projects/content/src/lib/cards/equipment/iron-armor.ts`, `projects/content/src/lib/cards/equipment/breastplate.ts`
- Modify: `projects/content/src/lib/cards/equipment/index.ts` (Jing Fan), `projects/content/src/lib/registry.ts`, `projects/content/src/lib/registry.spec.ts`, `projects/content/src/lib/display.ts` (`ABILITY_HINTS`), `projects/content/data/locales/vi/prose.json`, `projects/app/src/app/game-board/action-history.ts`, `projects/app/src/app/i18n/{en,vi}.ts`
- Test: `projects/content/src/lib/cards/equipment/strategic-armor.spec.ts`, `projects/app/src/app/game-board/action-history.spec.ts`

**Interfaces:**
- Consumes: `kingdomSize` (Task 3), `packCardData` (Task 1), `stopsSha`, `armorIgnored`, `abilityKey`, `discardMoves`, `makeEquipmentCard`.
- Produces: `jingFanCard`, `ironArmorCard`, `breastplateCard`. Ability outcomes `no-effect` (existing), `not-chained` and `prevented-damage`.

- [ ] **Step 1: Write the failing tests** on the four-seat stub table that `amass.spec.ts` uses.
  - **Jing Fan:** `seatDistance` to the seat opposite is 1 with it and 2 without. Playing it replaces a worn Red Hare.
  - **Iron Armor, cards:**
    - A Fire Attack, and a Slash made fire by Fire Fan, deal no damage and open no Dodge window. The play still counts toward the Slash limit.
    - A plain Slash and a Lightning Attack work as usual.
    - Blaze on the wearer opens no Wuxie window and shows no card.
    - A Fire Attack from a user who wears Black Pommel deals its damage.
  - **Iron Armor, chains:**
    - Kingdoms W W S h, S wears it: Chains leaves S unchained and logs `not-chained`.
    - W wears it instead: W is chained.
    - No big Kingdom: The wearer is chained.
    - A wearer already chained is unchained by Chains.
  - **Breastplate:**
    - At 1 HP, damage 1: The wearer is asked. Use puts the card in the discard pile, HP stays 1 and no `DamageDealtEvent` is logged.
    - At 2 HP, damage 1: No ask. At 2 HP, a Wine Slash for 2: Ask.
    - Decline: The damage lands once and the wearer is not asked again for it.
    - Losing HP (`LoseHpEffect`) never asks. A Black Pommel Slash never asks.
    - A chained wearer at 1 HP who prevents fire damage stays chained, and the others chained take nothing.
    - **Review Focus:** Damage of 3 at a wearer with 2 HP who has the skill `kingdomWars:celebrity`, from a seat with a hidden General: It becomes 2, the wearer declines, and 2 lands, not 1.
- [ ] **Step 2: Run** `npx jest strategic-armor --selectProjects content`. Expected: FAIL, unknown cards.
- [ ] **Step 3: Implement.**
  - **Jing Fan:** `makeEquipmentCard('jing-fan', 'Jing Fan', 'offensiveMount')`.
  - **Iron Armor** has three triggers:
    - `stopsSha('iron-armor', (card) => card.nature === 'fire' || card.as === 'fire-attack')`. This replaces the spec's `cancelsCardsOnOwner`: It already handles equipment, armor-ignoring Slashes and what bots read.
    - `before:ToolOnTargetEffect` at the wearer when `tool.as` is `blaze` or `burning-camps`, the wearer's own card included. It returns one `AbilityUsedEffect` with `no-effect`, and declares `stops` for bots with the same test.
    - `before:SetChainedEffect` with `chained: true` at the wearer, when not chained yet and `kingdomSize(...) === 'small'`. It returns one `AbilityUsedEffect` with `not-chained`.
  - **Breastplate** has one `before:DamageEffect` trigger. Conditions: The wearer is the target, `amount > 0`, `amount >= combinedHp`, armor is not ignored, and the wearer's `abilityKey` is not in `acted`. It returns an `AskUseEffect`: `effects` are the discard move and `AbilityUsedEffect` with `prevented-damage`; `otherwise` is the same damage with the key added to `acted`. Worn cards run after Generals' skills, so the amount is final.
  - Register all three at the end of the card list and add them to the sorted list in `registry.spec.ts`.
  - **Texts:**

| Use | English | Vietnamese |
|---|---|---|
| Breastplate hint | Discard it to prevent the damage | Bỏ lá này để ngăn sát thương |
| History, `not-chained` | {owner}'s {ability}: cannot be chained | {ability} của {owner}: không thể bị xích |
| History, `prevented-damage` | {owner}'s {ability} prevents the damage | {ability} của {owner} ngăn sát thương |

- [ ] **Step 4: Run** `npx jest --selectProjects content && npx jest action-history i18n --selectProjects app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): Jing Fan, Iron Armor and Breastplate`

---

### Task 5: Drowning

**Files:**
- Create: `projects/content/src/lib/cards/drowning.ts`
- Modify: `projects/content/src/lib/registry.ts`, `projects/content/src/lib/registry.spec.ts`, `projects/app/src/app/game-board/choice-description.ts`, `projects/app/src/app/i18n/{en,vi}.ts`
- Test: `projects/content/src/lib/cards/drowning.spec.ts`, `projects/app/src/app/game-board/choice-description.spec.ts`

**Interfaces:**
- Produces: `drowningCard`. A choice for the target with `reason: { kind: 'choice', card, userSeatId, targetSeatId }`, `verb: 'pick'`, not secret, and options `drowning-discard` and `drowning-damage`. Task 7 reuses this shape and the prompt below.

- [ ] **Step 1: Write the failing tests.**
  - Offered only at other living seats that wear something, and not at a seat protected from black Tools when the card is black (♣Q).
  - `drowning-discard`: All worn cards go to the discard pile. A worn Silver Lion heals its wearer 1.
  - `drowning-damage`: 1 thunder damage from the user, equipment stays, and a chained target passes it on.
  - Wuxie cancels it with no choice opened.
  - **Review Focus:** The target's last worn card leaves while the Wuxie window is open (change the zone in the test state): No choice opens and nothing happens.
- [ ] **Step 2: Run** `npx jest drowning --selectProjects content`. Expected: FAIL.
- [ ] **Step 3: Implement** with `toolOnTargets` and `onTarget`. The damage has the user as its source and the card as its cause. Discard with `discardMoves` over the cards worn when the choice opens.

| Use | English | Vietnamese |
|---|---|---|
| `drowning-discard` | Discard All Your Equipment | Bỏ toàn bộ trang bị |
| `drowning-damage` | Take 1 Thunder Damage | Chịu 1 sát thương sét |
| Prompt for a Tool's label choice | Choose one | Chọn một |

`describeChoice` gets a branch for a non-secret `pick` whose options are all labels. It uses the prompt above and the Choose button, so a Tool's choice no longer falls through to "Choose a card to discard".

- [ ] **Step 4: Run** `npx jest drowning registry --selectProjects content && npx jest choice-description --selectProjects app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): Drowning`

---

### Task 6: Fight Together

**Files:**
- Create: `projects/content/src/lib/cards/fight-together.ts`
- Modify: `projects/content/src/lib/cards/chains.ts` (`RECASTABLE_CARD_IDS`), `projects/content/src/lib/registry.ts`, `projects/content/src/lib/registry.spec.ts`
- Test: `projects/content/src/lib/cards/fight-together.spec.ts`

**Interfaces:**
- Consumes: `seatsOfSize` (Task 3), `recastEffects`, `toolOnTargets`.
- Produces: `fightTogetherCard`, whose `legalPlayTargets` returns `[]` (Recast, not for a conversion), then one target list per size that has members.

- [ ] **Step 1: Write the failing tests.** Kingdoms W W S h with seat a as W and the user:
  - Three offers: Recast, `[a, b]` and `[c]`. With no big Kingdom only Recast is offered.
  - At the big group with b chained: a becomes chained, b stays chained and draws 1.
  - At the small group with c in Iron Armor and unchained: c is not chained and draws nothing.
  - Recast: The card is discarded, the user draws 1, and no Wuxie is asked.
  - Wuxie on a stops only a. Wuxie Kingdom on Wei stops a and b.
  - A hidden user may play it at either group.
  - **Review Focus:** The big group is played, b is eliminated during a's Wuxie window: a is still chained, b is skipped and there is no error.
  - A target the card cannot affect (`untargetableBy`) is left out of its list.
- [ ] **Step 2: Run** `npx jest fight-together --selectProjects content`. Expected: FAIL.
- [ ] **Step 3: Implement.** `recastable: true`. Update the "exactly Chains and Ascertain" test to include `fight-together`.
- [ ] **Step 4: Run** `npx jest --selectProjects content`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): Fight Together`

---

### Task 7: Alliance Feast

**Files:**
- Create: `projects/content/src/lib/cards/alliance-feast.ts`
- Modify: `projects/content/src/lib/registry.ts`, `projects/content/src/lib/registry.spec.ts`, `projects/app/src/app/i18n/{en,vi}.ts`, `projects/app/src/app/game-board/choice-description.ts`
- Test: `projects/content/src/lib/cards/alliance-feast.spec.ts`

**Interfaces:**
- Consumes: `exposedGroup`, `toolOnTargets` (its `extra` argument), the choice shape of Task 5.
- Produces: `allianceFeastCard`. Each target list is the user, then the players of one other shown Kingdom in turn order. Options `feast-recover` and `feast-draw`.

- [ ] **Step 1: Write the failing tests.** Kingdoms W S S Q, user a:
  - Two offers: `[a, b, c]` and `[a, d]`. A hidden user gets none.
  - At Shu: a draws 2 first, then b chooses, then c.
  - `feast-recover`: +1 HP. At full HP the option is disabled.
  - `feast-draw`: Draws 1 and becomes unchained. An unchained player draws too.
  - Wuxie on a stops only the draw of 2. Wuxie on b stops only b's choice.
  - One of two Shu players eliminated before a's draw resolves: a draws 1.
  - **Review Focus:** Two shown Ambitionists give two separate offers, each with X = 1. An Ambitionist user may choose Wei.
- [ ] **Step 2: Run** `npx jest alliance-feast --selectProjects content`. Expected: FAIL.
- [ ] **Step 3: Implement.** Pass the Kingdom's players as `extra`, so the user's own step can count those still in play. Labels: "Recover 1 HP" and "Draw 1 Card and Unchain"; in Vietnamese "Hồi 1 Sinh lực" and "Rút 1 lá và tháo xích".
- [ ] **Step 4: Run** `npx jest --selectProjects content && npx jest choice-description i18n --selectProjects app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): Alliance Feast`

---

### Task 8: Bots play the pack

**Files:**
- Create: `projects/bots/src/lib/rules/strategic-advantage.ts`
- Modify: `projects/bots/src/lib/rules/kingdom-wars.ts`, `projects/bots/src/lib/rules/coverage.ts`, `projects/bots/src/lib/rules/coverage.spec.ts`, `projects/bots/src/lib/rule-based.ts:195-213`, `projects/bots/src/lib/card-play.ts` (`ARMOR_ORDER`)
- Test: `projects/bots/src/lib/rules/strategic-advantage.spec.ts`

**Interfaces:**
- Consumes: The cards and option ids of Tasks 4 to 7.
- Produces: `drowningRule`, `fightTogetherRule`, `allianceFeastRule`, `breastplateRule`, all in `KINGDOM_WARS_RULES`. The bot asks a rule's `choose` for a Tool's own choice too, by `reason.card.as`.

- [ ] **Step 1: Write the failing tests** with the `table` and `decideWith` helpers.
  - **Drowning:** Played at the attackable foe wearing the most cards. Kept when only allies wear something.
  - **Drowning as target:** Damage at 3 HP with 2 worn cards. Discard at 2 HP with 2 worn cards, and at 4 HP with 1.
  - **Fight Together:** Played at the group where unchained foes outnumber unchained allies, the bot counted as an ally. Recast when neither group does.
  - **Alliance Feast:** Played at the smallest foe Kingdom. Never at one with a player the bot holds fire on.
  - **Alliance Feast as target:** Recover when hurt, else draw.
  - **Breastplate:** Use.
  - **Armor:** Over an empty slot any armor is worn. Iron Armor replaces a worn Silver Lion, and Eight Trigrams replaces Iron Armor.
- [ ] **Step 2: Extend `coverage.spec.ts`** so the required ids are the Kingdom Wars deck plus the pack's cards that the registry has. A card of a later part is not required until it is registered.
- [ ] **Step 3: Run** `npx jest rules --selectProjects bots`. Expected: FAIL.
- [ ] **Step 4: Implement.** `ARMOR_ORDER` becomes `['eight-trigrams', 'iron-armor', 'silver-lion', 'breastplate', 'black-shield', 'wood-armor']`, which keeps today's order for today's cards. Put `jing-fan` and `iron-armor` in `LEGACY_HANDLED`. Policies without the rule registry behave as before.
- [ ] **Step 5: Run** `npx jest --selectProjects bots`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(bots): play the first Strategic Advantage cards`

---

### Task 9: The Wiki and the big Kingdom crown

**Files:**
- Modify: `projects/content/src/lib/wiki.ts`, `projects/app/src/app/wiki/{wiki-cards,wiki-labels,wiki.routes}.ts`, `projects/app/src/app/wiki/rules/{rules-pages,rules-shell}.ts`, `projects/app/src/app/game-board/seat-tile.ts`, `projects/app/src/app/game-board/phone/phone-seat-tile.ts`, the two board components that render them, `projects/app/src/app/i18n/{en,vi}.ts`
- Create: `projects/app/src/app/wiki/rules/strategic-advantage.ts`
- Test: `projects/content/src/lib/wiki.spec.ts`, `projects/app/src/app/wiki/wiki-pages.spec.ts`, `projects/app/src/app/wiki/rules/rules-shell.spec.ts`, `seat-tile.spec.ts` and the phone tile's spec

**Interfaces:**
- Consumes: `packCardData`, `packDeckEntries`, `libraryAddOnPackIds`, `kingdomSize`.
- Produces: `wikiCards(category, deck?, addOnPackIds: readonly string[] = [])` and `wikiCardTabs` with the same third argument. `WikiPack` gains `'StrategicAdvantage'`. Seat tiles gain an input `bigKingdom: boolean`, false by default.

- [ ] **Step 1: Write the failing tests.**
  - `wikiCards` for Kingdom Wars without packs is unchanged (6 basic, 19 tools, 20 equipment). With the pack: 26 tools and 27 equipment.
  - A pack card has `expansion: 'StrategicAdvantage'`, its text and `inGame` from the registry. Jade Seal is there with `inGame: false`, under the Treasures tab.
  - Slash keeps `count: 21` and gains the pack's 9 copies as printings tagged `StrategicAdvantage`, so the entry shows them as extra copies.
  - With `productionContent` true the Wiki shows no pack card, no pack copies and no rules page, and opening the page's address goes to the rules Overview.
  - A shown card with no picture shows its name and text, and no broken image.
  - Seat tile: With `bigKingdom` true there is a crown labelled "Big Kingdom" / "Thế lực lớn"; else none. The board passes true only in a game whose `rules.addOnPackIds` holds the pack.
- [ ] **Step 2: Run** `npx jest wiki --selectProjects content && npx jest wiki seat-tile --selectProjects app`. Expected: FAIL.
- [ ] **Step 3: Implement.** The board calls `kingdomSize(state, seatId, registry) === 'big'`; the tile only draws. The crown uses a Material icon that is already in the font, beside the Kingdom name, and clears the chain and banner on both tiles. The rules page follows the shape of the other rules pages and covers:
  - What the pack is, and that not all of its cards are in the game yet.
  - Big and small Kingdoms, in the words of the spec's "Kingdoms" section, without Jade Seal.
  - An example: Wei 2, Shu 1, one player hidden.
- [ ] **Step 4: Run the same command, then** `npx jest --selectProjects app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): show Strategic Advantage in the Wiki and mark big Kingdoms`

---

### Task 10: Whole games, docs and a look

**Files:**
- Create: `projects/sim/src/strategicAdvantage.spec.ts`
- Modify: `docs/architecture/content-and-extensibility.md`, `docs/deferrals.md`, `docs/superpowers/specs/2026-12-23-strategic-advantage-pack-design.md`

- [ ] **Step 1: Write the simulation test** on the model of the first test in `kingdomWars.spec.ts`: 20 seeds, tables of 2, 4, 6 and the largest allowed, random and rule-based bots, rules `{ deck: 'kingdomWars', addOnPackIds: ['strategicAdvantage'] }`. Expect a result in every game, no engine error, no leak and no broken invariant. Expect `drowning`, `fight-together`, `alliance-feast`, `iron-armor`, `breastplate` and `jing-fan` to come up in the logs.
- [ ] **Step 2: Name what is missing.** In `packs.spec.ts`:

```ts
it('deals 39 cards for now; these wait for later parts', () => {
  const missing = packDeckEntries('strategicAdvantage').filter((e) => !registry.cards.has(e.cardId));
  expect(missing.map((e) => e.cardId).sort()).toEqual(['burning-camps', 'imperial-order', 'jade-seal', 'lure-tiger', 'strategic-green-dragon-blade', 'strategic-sky-scorcher', 'threaten-emperor', 'wooden-ox']);
  expect(missing.flatMap((e) => e.printings)).toHaveLength(13);
});
```

- [ ] **Step 3: Run** `npx jest --selectProjects sim content`. Expected: PASS. Fix any failure in the task that owns the code.
- [ ] **Step 4: Write the docs.**
  - The architecture guide says how an add-on pack brings cards: Its data files, `packs.ts` and `buildDeckSpec`.
  - Deferrals list the 12 missing pictures, the missing voices and bot tuning.
  - The spec gets a "Changes during the build" section, starting with: Iron Armor uses `stopsSha` and its own Tool trigger, and refusing a chain needed no engine change.
- [ ] **Step 5: Run everything**

Run: `npm run verify && npx jest`
Expected: Both pass. Report the numbers.

- [ ] **Step 6: Look at it** with the `run` skill, in a wide window and at phone size. Start a local Guozhan game with the pack ticked, and play each of the six new cards at least once. Look at the crown, at a card without a picture in the hand and on a seat, and at the Wiki pages in both languages. Say what was not reached.
- [ ] **Step 7: Commit** `test(sim): Strategic Advantage games; docs`
- [ ] **Step 8: Hand over.** The developer decides on the push and the pull request.
