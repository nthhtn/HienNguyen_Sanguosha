# Strategic Advantage Part 2 (Treasures) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Strategic Advantage pack gains the Treasure slot, Jade Seal and Wooden Ox, and deals 41 of its 52 cards.

**Architecture:**

- **Secret pile:** Each seat gets a second equipment-side zone, `underTreasure`, a pile marked `secret`, created only in games whose deck holds a Treasure. Redaction hides its cards and, new here, their faces in the log.
- **One list of usable cards:** The engine function `usableHandCards` is the real hand plus that pile. Every play, response and conversion reads it. `handOf` and hand counts stay the real hand.
- **Worn active ability:** A worn card may have an ability its wearer starts, `CardDefinition.wornActive`, sent with the existing `UseSkillAction`. The engine names no card.
- **Jade Seal:** A modifier read by `bigKingdoms`, plus two triggers.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `server`, `app`), Angular standalone components with signals.

**Spec:** `docs/superpowers/specs/2026-12-23-strategic-advantage-pack-design.md`. This is part 2 of its four parts, built on part 1 (pull request nthhtn/HienNguyen_Sanguosha#140). Take in that branch's changes before starting.

## Global Constraints

- **Pack:** `strategicAdvantage` stays `production: false`.
- **Without the pack nothing moves:** The same seed deals the same game, and stored games replay with the same hashes. No new field appears in the state, and no logged event changes.
- **Layering:** No game rule in an Angular component, no card id in the engine, no central switch over card ids.
- **Not hand cards:** Cards under Wooden Ox never count for hand size or hand limit, and cannot be discarded, taken, shown or given as hand cards.
- **Secrecy:** Only the current wearer sees them. Everyone sees how many there are.
- **UI text:** English labels in Title Case, sentences in sentence case. Vietnamese in sentence case, all of it draft. Ids are never shown.
- **Docs:** Follow the documentation style in `CLAUDE.md`.
- **Git:** Never push to or merge into `main`. Commit messages end with the attribution line the session gives.

## Review Focus

- **Jade Seal played from under Wooden Ox:** It ends up worn, and only the other cards under the Ox are discarded (Task 6).
- **A Slash under the Ox with one real hand card and Sky Scorcher:** The Slash is not the "last hand card", so it gets no extra targets (Task 2).
- **The first pick of Wooden Ox is cancelled, or the move is declined:** Cancel leaves the use available. Declining the move spends it and keeps the Ox (Task 6).
- **The Ox itself used as a card** (red, so Fighting Saint turns it into a Slash): The cards under it are discarded (Task 6).
- **A wearer whose first General is revealed during its own Play Phase:** The Kingdom is the only big one at once, and no late Ascertain happens (Task 5).

## Decisions

**Which code reads which list**

| Reads `usableHandCards` | Stays the real hand |
|---|---|
| Playing a card (offer and check) | Hand count, hand limit, Discard Phase |
| Answering a window (offer and check) | Steal, Break and any pick from a hand |
| Conversions that take hand cards | Costs and gifts: Blaze's match, Axe, Kindness |
| Who may save a dying player | Looks: Ascertain, Blaze's shown card |
| Who may answer with Wuxie | "Last hand card" and "empty hand" rules |
| Playing a card to replace a judgment (Sima Yi's Devil) | Exchanging a card for a judgment (Zhang Jiao's Dark Magic) |
| The bot's "what do I hold" for plays and answers | The bot's hand counts |
| The Play buttons and the Response window | The hand count on a seat |

- **No other caller changes.** `handOf` in `projects/content` has about 100 callers, and all of them but Devil's fall in the right-hand column. Bewilder looks its claimed card up with `handOf`, but it belongs to the Identity deck, which never holds the pack.

**Smaller things settled here**

- **Once per Play Phase** is counted by player and card, not by copy. A player who gets the Ox back in the same Play Phase cannot use it again. An extra Play Phase gives a new use.
- **"Usable" includes answers and rescues:** A Peach under the Ox can save someone, and a Wuxie under it can cancel a Tool.
- **Another card's effect that moves the Ox** to a player (Clever Change) is a loss, not Wooden Ox's own move, so its cards are discarded.
- **One legal target for Jade Seal's Ascertain:** It is used on that player with no question.
- **A replaced Draw Phase:** A player who skips or replaces the draw gets no extra card.
- **Skills that count seats** (`exposedKingdomCounts`) are not touched by Jade Seal. It changes only which Kingdom is big.
- **The fifth slot shows only in games with Treasures.** Other games keep their four slots.
- **The wearer's cards under the Ox** lie in the same row as the hand, after a labelled divider, on both layouts. Plays then work as they do for hand cards. The number on the Ox opens a window that lists them.

**Leftovers from part 1**

- **`bigKingdoms` repeats a loop:** Fixed in Task 5 with one shared counter.
- **Invariants only at the end of a game:** Partly changed in Task 9. Running all of `checkInvariants` at every step gives false alarms: Seats have 0 HP while Generals are chosen, a dead seat keeps cards while a decision interrupts its discard, and several seats can be below 1 HP in one chain. The checks on where cards lie move to their own function and run at every step of the pack's games.

**Found on the way:** A card put among God Zhuge Liang's Stars is named in every player's log today, although the zone is secret. Task 1 fixes this for both piles when the log is sent, so stored logs and hashes do not change.

## File Map

| File | Responsibility |
|---|---|
| `projects/engine/src/lib/rules/usableCards.ts` | `usableHandCards` |
| `projects/engine/src/lib/domain/redact.ts` | Hides faces moved into another seat's secret pile |
| `projects/engine/src/lib/rules/legality.ts`, `pipeline/resolve.ts` | Plays, answers, conversions, worn abilities |
| `projects/content/src/lib/cards/equipment/jade-seal.ts` | Jade Seal |
| `projects/content/src/lib/cards/equipment/wooden-ox.ts` | Wooden Ox |
| `projects/content/src/lib/shared/kingdom.ts` | Big Kingdoms with Jade Seal |
| `projects/bots/src/lib/rules/treasures.ts` | Bot rules of both cards |
| `projects/app/src/app/game-board/equip-slots.ts` | Slot labels, icons, and which slots a seat shows |
| `projects/app/src/app/game-board/treasure-cards-dialog.ts` | The wearer's list of cards under the Ox |

---

### Task 1: Secret piles stay secret in the log

**Files:**
- Modify: `projects/engine/src/lib/domain/redact.ts` (`redactEventsForSeat`, `redactStateForSeat`), `projects/engine/src/public-api.ts`, `projects/sim/src/leaks.ts` (`hiddenCards`, `findEventLeaks`, `findStepLeaks`), `projects/app/src/app/game-board/playback/displayed-state.ts` (`faceIn`)
- Test: `projects/engine/src/lib/domain/redact.spec.ts`, `projects/sim/src/leaks.spec.ts`, the spec beside `displayed-state.ts`

**Interfaces:**
- Produces, exported by the engine: `isFaceUpZone(zone: Pick<CardZone, 'kind' | 'secret'>): boolean`, true when the kind is face up and the zone is not secret. `isFaceUpZoneKind` stays.
- Produces: `findEventLeaks(state: GameState, events: readonly EngineEvent[], viewerSeatId: string)`, judged on the events as that seat gets them.

- [ ] **Step 1: Record today's games**, before any change. A throwaway spec in `projects/sim/src` plays seeds 1 to 5 with `random` bots in Guozhan (both decks), Identity, Landlord and Hulao Gate, and writes the `stateHash` (`projects/server/src/game/engineGame.ts`) of each final state to a file outside the repository. Task 9 compares with it. Do not commit it.
- [ ] **Step 2: Write the failing tests.** In `redact.spec.ts`, with a state where `seat-a` owns the secret pile `seat-a:stars` and an event `moved` that is a `CardMovedEvent` into it with `card: peach`:

```ts
it('names a card moved into a secret pile to its owner only', () => {
  const [own] = redactEventsForSeat(state, [moved], 'seat-a');
  const [other] = redactEventsForSeat(state, [moved], 'seat-b');
  expect(own).toEqual(moved);
  expect(other).toEqual({ kind: 'CardMovedEvent', cardInstanceId: 'p', fromZoneId: 'seat-a:hand', toZoneId: 'seat-a:stars' });
  expect(moved.card).toBeDefined();
});
it('hides it in the log of the state as well', () => {
  const log = redactStateForSeat({ ...state, log: [moved] }, 'seat-b').log;
  expect(JSON.stringify(log)).not.toContain('peach');
});
```

In `leaks.spec.ts`: An unmasked view of another seat's secret pile gives a leak from `findViewLeaks`, and `findEventLeaks(state, [moved], 'seat-b')` has one entry while `'seat-a'` has none.

In the displayed-state spec: `seat-b` watches a card go from `seat-a`'s hand into its secret pile and then to the discard pile. While it lies in the pile it shows `definitionId: 'hidden'`, even though the target state shows its face.

- [ ] **Step 3: Run** `npx jest redact leaks displayed-state --selectProjects engine sim app`. Expected: FAIL.
- [ ] **Step 4: Implement.** Drop `card` from each `CardMovedEvent` whose destination is secret and not the viewer's, in one helper used by both redact functions. Cache the masked copy per event, as `maskedEvents` does. Do not touch `MoveCardEffect`: The stored log must not change.
- [ ] **Step 5: Run the same command, then** `npx jest --selectProjects engine sim server`. Expected: PASS.
- [ ] **Step 6: Commit** `fix(engine): keep cards moved into a secret pile out of other players' logs`

---

### Task 2: One list of usable cards

**Files:**
- Create: `projects/engine/src/lib/rules/usableCards.ts`
- Modify: `projects/engine/src/lib/domain/types.ts` (`Seat`), `projects/engine/src/lib/rules/legality.ts`, `projects/engine/src/lib/pipeline/resolve.ts` (`PlayCardAction`, `RespondAction`), `projects/engine/src/lib/pipeline/effects.ts` (`holdsRescue`), `projects/engine/src/lib/pipeline/toolLifecycle.ts` (`holdsCounter`), `projects/engine/src/public-api.ts`, `projects/content/src/lib/generals/skills.testing.ts` (`table`)
- Test: `projects/engine/src/lib/rules/usableCards.spec.ts`, `projects/content/src/lib/cards/usableCards.spec.ts`

**Interfaces:**
- Produces: `Seat.underTreasure?: { zoneId: string }`, typed as the seat's other zone references. Absent in games with no Treasure.
- Produces: `usableHandCards(state: GameState, seatId: string): CardInstance[]`, the hand in order, then the pile. `[]` for an unknown seat.
- Produces, for tests: `table(cards, { treasures: true })` gives every seat `underTreasure` and a zone `${id}:treasure` of kind `pile` with `secret: true`. Without the option nothing is added.

- [ ] **Step 1: Write the failing tests** in the content spec, on `table(..., { treasures: true })`, `h` being the harness with `stubMode` and `kw` the one with `kwMode`:

```ts
const under = { 'seat-a:treasure': [card('s', 'sha')] };
it('plays a card from under a Treasure', () => {
  const s = h.play(table(under, { treasures: true }), 's', 'seat-b');
  expect(ids(s, 'seat-a:treasure')).toEqual([]);
  expect(s.turn.cardPlays).toEqual({ sha: 1 });
});
it('never offers it for discard, nor counts it toward the limit', () => {
  const s = table({ ...under, 'seat-a:hand': [card('h', 'peach')] }, { treasures: true, phase: 'Discard', hp: { 'seat-a': 0 } });
  expect(cardsOverHandLimit(s, 'seat-a', registry)).toBe(1);
  expect(() => h.act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: 's' })).toThrow();
});
it('refuses another seat’s card', () => {
  expect(() => h.play(table({ 'seat-b:treasure': [card('s', 'sha')] }, { treasures: true }), 's', 'seat-b')).toThrow('does not hold card');
});
```

Also, each with a card that lies only under the Treasure:
  - A Dodge answers a Slash.
  - A Peach saves its dying holder, and another seat holding one is asked to save them.
  - A Wuxie opens the Wuxie window for its holder.
  - Fighting Saint offers a red card as a Slash (`eligibleIds` holds it).
  - With Sky Scorcher worn, a Slash under the Treasure and one real hand card: The play offers have no `pickTargets`. The same with a Fighting Saint conversion of a red card under the Treasure. A Slash that is the only real hand card still has `pickTargets`, whatever lies under the Treasure.
  - Steal at `seat-b`, which holds no hand and no equipment but one card under a Treasure, is not offered.

- [ ] **Step 2: Run** `npx jest usableCards --selectProjects engine content`. Expected: FAIL.
- [ ] **Step 3: Implement.** Use the helper in: The response loop and the Play loop of legal actions, `conversionCards`, both action checks, `holdsRescue` and `holdsCounter`. Leave the Discard loop and `DiscardCardAction`. For conversions:
  - `conversionVia` sets `fromHandOnly` only when enough accepted cards are in the real hand.
  - `playConversionCards` judges a card from under a Treasure with `fromHandOnly: false`, so it never earns the "last hand card" bonus.
- [ ] **Step 4: Run the same command, then** `npx jest --selectProjects engine content`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): one list of the cards a seat can use as if in hand`

---

### Task 3: Worn cards with an ability to start

**Files:**
- Modify: `projects/engine/src/lib/registry/types.ts`, `projects/engine/src/lib/domain/types.ts` (`Turn`, `EquipmentOwner`), `projects/engine/src/lib/pipeline/effects.ts` (`IncrementEffect`), `projects/engine/src/lib/rules/legality.ts` (`activeSkillActions`), `projects/engine/src/lib/pipeline/resolve.ts` (`enterNextPhase`, `UseSkillAction`), `projects/engine/src/public-api.ts`
- Test: `projects/engine/src/lib/pipeline/wornActive.spec.ts`

**Interfaces:**
- Produces:

```ts
export type EquipmentOwner = Extract<AbilityOwner, { kind: 'equipment' }>;
export interface WornActive {
  usesPerPlayPhase: number;
  canUse(state: GameState, ctx: { seatId: string; owner: EquipmentOwner }, registry: ContentRegistry): boolean;
  // As ActiveSkill.start: a cancellable first selection must be its only effect.
  start(state: GameState, ctx: { seatId: string; owner: EquipmentOwner }, registry: ContentRegistry): unknown[];
}
// On CardDefinition:
wornActive?: WornActive;
// On Turn: uses in this Play Phase, dropped when a Play Phase begins.
phaseUses?: Record<string, number>;
```

- Produces: `IncrementEffect` scope `'phase'`, adding to `turn.phaseUses`. `wornUseKey(seatId: string, definitionId: string): string` gives `${seatId}/worn/${definitionId}`.

- [ ] **Step 1: Write the failing tests** with a test-only card `test-box` whose `wornActive` allows 1 use, needs a hand card, and starts with a cancellable selection of one hand card that is then discarded:
  - The wearer is offered `{ kind: 'UseSkillAction', seatId: 'seat-a', owner: { kind: 'equipment', seatId: 'seat-a', cardInstanceId: 'box' } }` in its Play Phase, and no other seat is.
  - Using it and confirming logs an `AbilityUsedEvent` with `abilityId: 'test-box'` and `outcome: 'used'`, sets `turn.phaseUses` to `{ 'seat-a/worn/test-box': 1 }`, and the offer is gone.
  - Cancelling leaves `turn.phaseUses` undefined and the offer in place.
  - After an extra Play Phase begins in the same turn (`EXTRA_PLAY_FLAG`), it is offered again.
  - `UseSkillAction` for a card the seat does not wear throws.
  - A game with no such card never has a `phaseUses` key in its turn.
- [ ] **Step 2: Run** `npx jest wornActive --selectProjects engine`. Expected: FAIL.
- [ ] **Step 3: Implement.** List worn abilities after the Generals' skills. Share the "cancellable first selection" code with Generals' skills instead of copying it.
- [ ] **Step 4: Run the same command, then** `npx jest --selectProjects engine content bots server`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(engine): worn cards can have an ability to start`

---

### Task 4: The Treasure slot

**Files:**
- Create: `projects/app/src/app/game-board/equip-slots.ts`
- Modify: `projects/engine/src/lib/registry/types.ts` (`EquipSlot`, `EQUIP_SLOTS`), `projects/content/src/lib/modes/guozhan.ts` (`setup`), `projects/app/src/app/game-board/seat-tile.ts`, `projects/app/src/app/game-board/phone/phone-seat-tile.ts`, `projects/app/src/app/game-board/phone/seat-details-dialog.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Test: `projects/content/src/lib/modes/guozhan.spec.ts`, `seat-tile.spec.ts`, `phone/phone-seat-tile.spec.ts`, `phone/seat-details-dialog.spec.ts`

**Interfaces:**
- Consumes: `Seat.underTreasure` (Task 2).
- Produces: `EquipSlot` with `'treasure'`, last in `EQUIP_SLOTS`.
- Produces, in `equip-slots.ts`: `SLOT_ICONS: Record<EquipSlot, { label: MessageKey; icon: string }>`, replacing the two copies in the tiles, and `shownSlots(seat: Seat): EquipSlot[]`, which leaves out `treasure` when the seat has no `underTreasure`.
- Produces: `slot.treasure`, "Treasure" / "Bảo vật".

- [ ] **Step 1: Write the failing tests.** In `guozhan.spec.ts`, with a registry that has a test Treasure among the pack's cards (id `jade-seal`, `equipSlot: 'treasure'`):

```ts
it('gives seats a secret pile under their Treasure only when the deck holds one', () => {
  const withPack = createGame(guozhanMode, withTreasure, seats, 7, { deck: 'kingdomWars', addOnPackIds: ['strategicAdvantage'] });
  expect(withPack.seats[0].underTreasure).toEqual({ zoneId: 'seat-0:treasure' });
  expect(withPack.zones.find((z) => z.id === 'seat-0:treasure')).toEqual({ id: 'seat-0:treasure', kind: 'pile', ownerSeatId: 'seat-0', secret: true, cards: [] });
  const without = createGame(guozhanMode, withTreasure, seats, 7, { deck: 'kingdomWars' });
  expect(without.seats.some((s) => 'underTreasure' in s)).toBe(false);
  expect(without.zones.some((z) => z.id.endsWith(':treasure'))).toBe(false);
});
```

  - Both tiles and Seat Details: Four slots for a seat without `underTreasure`, five with it, the fifth labelled "Treasure".
- [ ] **Step 2: Run** `npx jest guozhan seat-tile seat-details --selectProjects content app`. Expected: FAIL.
- [ ] **Step 3: Implement.** `setup` looks at the built deck: Any card whose definition has `equipSlot: 'treasure'` turns the zones on.
  - **Wide tile:** The Treasure takes a third column of the equipment grid, centred over both rows, so the tile keeps its height.
  - **Phone tile:** Five boxes in the row instead of four, only when shown.
  - **Seat Details:** Five columns, or three beside Judgment cards.
- [ ] **Step 4: Run the same command, then** `npm run verify`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: a Treasure slot in games whose deck holds one`

---

### Task 5: Jade Seal

**Files:**
- Create: `projects/content/src/lib/cards/equipment/jade-seal.ts`, `projects/bots/src/lib/rules/treasures.ts`
- Modify: `projects/engine/src/lib/registry/types.ts` (`AbilityModifiers`), `projects/content/src/lib/shared/kingdom.ts`, `projects/content/src/lib/registry.ts`, `projects/content/src/lib/display.ts` (`STEP_SELECTION_TEXT`) and its Vietnamese prose, `projects/bots/src/lib/rules/kingdom-wars.ts`
- Test: `projects/content/src/lib/cards/equipment/treasures.spec.ts`, `projects/content/src/lib/shared/kingdomSize.spec.ts`, `projects/content/src/lib/packs.spec.ts`, `projects/content/src/lib/wiki.spec.ts`, `projects/bots/src/lib/rules/treasures.spec.ts`

**Interfaces:**
- Consumes: The `treasure` slot (Task 4), `makeEquipmentCard`.
- Produces: `AbilityModifiers.onlyBigKingdom?: true`, `jadeSealCard`, `jadeSealRule: BotRule`.
- Produces, in `kingdom.ts`: `countSeats(state: GameState, groupOf: (seatId: string) => string | null): Map<string, number>`, not exported from the package, used by both `exposedKingdomCounts` and `bigKingdoms`.

- [ ] **Step 1: Write the failing tests.** In `kingdomSize.spec.ts`, at a table of Wei, Wei, Shu, Wu, all shown:
  - `seat-c` (Shu) wears the Seal: `bigKingdoms` is `new Set(['Shu'])`, both Wei seats are `'small'`, `seat-c` is `'big'`.
  - Its Generals are both hidden: Wei is big again.
  - The wearer is an Ambitionist: Only `ambitionist:seat-c` is big.
  - The wearer is eliminated: Wei is big again.

  In `treasures.spec.ts`:

```ts
const seal = card('js', 'jade-seal', 'club', 1);
const five = Array.from({ length: 5 }, (_, i) => card(`d${i}`, 'shan'));
const drawn = (o: TableOptions) => ids(h.run(table({ 'seat-a:equip': [seal], drawPile: five }, o), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count: 2 }]), 'seat-a:hand').length;
it('draws 1 more in the Draw Phase, only with a face-up General', () => {
  expect(drawn({})).toBe(3);
  expect(drawn({ generals: { 'seat-a': ['filler-xu-huang', 'filler-dong-zhuo', false] } })).toBe(2);
});
```

  Entering `seat-a`'s Play Phase with the Seal worn:
  - A selection of seats opens with every other living seat, `min: 1, max: 1` and no Cancel.
  - Picking `seat-b` logs a `CardPlayedEvent` with `card: { as: 'ascertain', colour: 'none', physical: [] }`, `targets` naming `seat-b`, and opens Ascertain's secret choice. `turn.cardPlays` has no `ascertain`.
  - A Wuxie held by `seat-b` is asked for, and cancels the look.
  - No other seat can be targeted (`untargetableBy`): Nothing opens. One can: It is used at once.
  - Both Generals hidden: Nothing opens. Revealing one later in that Play Phase makes the Kingdom big and opens no Ascertain.
  - Another seat's Play Phase opens nothing.

  Bot rule: Plays the Seal into an empty slot and over a Wooden Ox with no cards under it, but not over one with cards. For its Ascertain, picks a foe with a hidden General before other foes, and a foe before an ally.

  Counts: `packs.spec.ts` drops `jade-seal` from the missing list (12 copies missing, 40 dealt). `wiki.spec.ts` expects `inGame: true` for it.
- [ ] **Step 2: Run** `npx jest treasures kingdomSize packs wiki coverage --selectProjects content bots`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Big Kingdom:** The living wearer's `exposedGroup`, found through `activeAbilities`, is the only member of the set when it is not null.
  - **Draw:** A `before:DrawPhaseEffect` trigger that passes the effect on with `count + 1` and its `abilityKey` in `acted`.
  - **Ascertain:** An `after:PhaseChangedEvent` trigger. It opens a selection whose card step `jade-seal-target` returns a `UseCardEffect`. Legal targets come from Ascertain's own `legalPlayTargets`, asked with `via` set so Recast is left out.
  - **Texts for `jade-seal-target`:** "Choose a player to use Ascertain on." / "Chọn một người chơi để dùng Tri Kỷ Tri Bỉ."
- [ ] **Step 4: Run the same command, then** `npx jest --selectProjects content bots`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): Jade Seal`

---

### Task 6: Wooden Ox

**Files:**
- Create: `projects/content/src/lib/cards/equipment/wooden-ox.ts`
- Modify: `projects/content/src/lib/cards/equipment/index.ts` (`makeEquipmentCard`), `projects/content/src/lib/registry.ts`, `projects/content/src/lib/display.ts` (`STEP_SELECTION_TEXT`) and its Vietnamese prose, `projects/bots/src/lib/rules/treasures.ts`, `projects/bots/src/lib/rules/kingdom-wars.ts`, `projects/bots/src/lib/helpers.ts`, `projects/bots/src/lib/waste.ts` (`usedCardOfPlay`), `projects/bots/src/lib/responses.ts` (`handCount`)
- Test: `treasures.spec.ts` in `content` and `bots`, `packs.spec.ts`, `projects/server/src/views/game.spec.ts`

**Interfaces:**
- Consumes: `usableHandCards`, `Seat.underTreasure` (Task 2), `WornActive` (Task 3), `equipSlotOf`.
- Produces: `woodenOxCard`, `OX_CAPACITY = 5`, `woodenOxRule: BotRule`. `makeEquipmentCard`'s extras accept `wornActive`.
- Produces: `AbilityUsedEvent` with `abilityId: 'wooden-ox'` and `outcome: 'passed'`, `targetSeatId` the receiver. Task 7 writes its history line.

- [ ] **Step 1: Write the failing tests.** `useOx(s)` submits the wearer's offered `UseSkillAction`:

```ts
const ox = card('ox', 'wooden-ox', 'diamond', 5);
const start = (more: Record<string, CardInstance[]> = {}) =>
  table({ 'seat-a:equip': [ox], 'seat-a:hand': [card('p', 'peach'), card('q', 'shan')], ...more }, { treasures: true });
it('puts a card under it, then moves with its cards', () => {
  const asked = h.select(useOx(start({ 'seat-a:treasure': [card('u', 'wuxie')] })), 'p');
  expect(ids(asked, 'seat-a:treasure')).toEqual(['u', 'p']);
  expect(asked.pendingSelection).toMatchObject({ of: 'seats', eligibleIds: ['seat-b', 'seat-c', 'seat-d'], max: 1 });
  const s = h.select(asked, 'seat-b');
  expect(ids(s, 'seat-b:equip')).toEqual(['ox']);
  expect(ids(s, 'seat-b:treasure')).toEqual(['u', 'p']);
  expect(ids(s, 'discardPile')).toEqual([]);
});
it('discards the cards under it when it is lost', () => {
  const s = h.run(start({ 'seat-a:treasure': [card('u', 'wuxie')] }), [{ kind: 'MoveCardEffect', cardInstanceId: 'ox', toZoneId: 'seat-b:hand' }]);
  expect(ids(s, 'discardPile')).toEqual(['u']);
});
it('lets Jade Seal be played from under it', () => {
  const s = h.play(start({ 'seat-a:treasure': [seal, card('u', 'wuxie')] }), 'js');
  expect(ids(s, 'seat-a:equip')).toEqual(['js']);
  expect(ids(s, 'discardPile').sort()).toEqual(['ox', 'u']);
  expect(s.log.some((e) => e.kind === 'CardMovedEvent' && e.cardInstanceId === 'js' && e.toZoneId === 'discardPile')).toBe(false);
});
```

  More rules:
  - Not offered with five cards under it, with an empty hand, or a second time in the phase. A receiver who gets it back in the same phase is still refused.
  - Cancelling the first pick leaves it usable. Cancelling the move keeps the Ox and its cards, and the use is spent.
  - A seat that wears a Treasure is not a receiver. With no receiver, no second question opens.
  - Fighting Saint using the Ox itself as a Slash discards the cards under it. So do Break, Clever Change moving it to another seat, and the wearer's death (each card is moved to the discard pile once).
  - The new wearer can play the cards, the former one cannot.

  Secrecy, for the state after `p` was put under the Ox:
  - `redactStateForSeat(s, 'seat-b')` contains neither `peach` nor `wuxie`, but shows 2 cards in `seat-a:treasure`. After the move, `seat-b` sees both and `seat-a` sees neither.
  - In the server's `game.spec.ts`, `toGameUpdate` for another seat shows the count and no face, in `view` and in `events`.

  Bot rule:
  - With more hand cards than its hand limit and nothing better to play, it uses the Ox and puts its least useful card under it. Within its limit it does not.
  - It moves the Ox to the ally with the fewest hand cards if that ally has at most 1. Otherwise it keeps it, and never picks a foe.
  - It plays a Dodge from under the Ox when hit.

  Counts: `packs.spec.ts` lists 6 missing ids, 11 copies missing, 41 dealt.
- [ ] **Step 2: Run** `npx jest treasures packs coverage --selectProjects content bots && npx jest views/game --selectProjects server`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Start:** A cancellable pick of one hand card (`handOf`), then card steps `wooden-ox-store` and `wooden-ox-pass`.
  - **Moving:** First the cards to the receiver's pile, the `passed` event, and last the Ox. `onUnequip` then finds the former pile empty.
  - **Losing:** `onUnequip` moves everything in the former wearer's pile to the discard pile. This is the only place that does. Do not add the pile to `discardEliminatedSeatTrigger`.
  - **Treasure under a Treasure:** In `makeEquipmentCard`, when the card played lies in the wearer's `underTreasure` pile and a Treasure is being replaced, move it to the `processing` zone first. Every other play keeps its events.
  - **Bots:** `handCards` stays the real hand for counts. Only the two named lookups change to `usableHandCards`.
  - **Texts:** "Choose a hand card to put under Wooden Ox." / "Chọn một lá trên tay để úp dưới Mộc Ngưu Lưu Mã.", then "You may move Wooden Ox to another player." with Cancel labelled "Keep It" / "Bạn có thể chuyển Mộc Ngưu Lưu Mã cho người chơi khác." with "Giữ lại".
- [ ] **Step 4: Run the same command, then** `npx jest --selectProjects content bots server`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): Wooden Ox`

---

### Task 7: Wooden Ox on the board

**Files:**
- Create: `projects/app/src/app/game-board/treasure-cards-dialog.ts`
- Modify: `projects/app/src/app/game-board/game-board.ts`, `hand-view.ts`, `action-list.ts`, `response-description.ts`, `action-history.ts`, `seat-tile.ts`, `round-table.ts`, `phone/phone-board.ts`, `phone/phone-seat-tile.ts`, `phone/seat-details-dialog.ts`, `projects/app/src/app/labels.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Test: The spec beside each changed component, and `treasure-cards-dialog.spec.ts`

**Interfaces:**
- Consumes: `usableHandCards`, `Seat.underTreasure`, the `passed` outcome (Task 6).
- Produces: `HandView.underCards = input<CardInstance[]>([])` and `HandView.underLabel = input('')`. Both tiles get `underCount = input(0)`.

| Key | English | Vietnamese |
|---|---|---|
| `hand.under` | Under {treasure} ({n}) | Dưới {treasure} ({n}) |
| `seat.underCount` | {n} cards under {treasure} | {n} lá dưới {treasure} |
| `history.putUnderTreasure` | {seat} put a card under {treasure} | {seat} úp một lá dưới {treasure} |
| `history.putNamedUnderTreasure` | {seat} put {card} under {treasure} | {seat} úp {card} dưới {treasure} |
| `history.passedTreasure` | {seat} moved {treasure} to {target} | {seat} chuyển {treasure} cho {target} |

- [ ] **Step 1: Write the failing tests:**
  - **Hand:** With two hand cards and one under card, the row has three cards, the third after a divider reading "Under Wooden Ox (1)", with a Play button when the engine offers its play. With no under cards the row is as today. The seat's hand count stays 2. On the phone board the third card can be picked and played.
  - **Response window:** A Dodge under the Ox is among the cards to answer with. The dying prompt names Wine that lies under the Ox.
  - **Action list:** An offered worn ability is a button reading "Use Wooden Ox". A General's skill still is not in this list.
  - **Seat tiles and Seat Details:** A worn Ox with 3 cards under it shows the number 3, for every viewer, with the `seat.underCount` label. With 0 there is no number.
  - **Window:** The wearer's own number opens a list with the three card names. Another player's number opens nothing.
  - **History:** The wearer reads "put Peach (…) under Wooden Ox" and everyone else "put a card under Wooden Ox". Moving the Ox gives one line, with no line for each card under it.
- [ ] **Step 2: Run** `npx jest game-board --selectProjects app`. Expected: FAIL.
- [ ] **Step 3: Implement.** The components show what the state and the legal actions hold and decide no rule. The Treasure's name comes from the worn card, not from a fixed id. The overlap width of the phone hand counts all cards in the row.
- [ ] **Step 4: Run the same command, then** `npm run verify`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): show, open and play the cards under Wooden Ox`

---

### Task 8: The rules page

**Files:**
- Modify: `projects/app/src/app/wiki/rules/strategic-advantage.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Test: `projects/app/src/app/wiki/wiki-pages.spec.ts`

- [ ] **Step 1: Write the failing tests.** The page has a "Treasures" heading ("Bảo vật") and names both cards. The Treasures tab shows both cards as in the game. With `productionContent` true neither is reachable.
- [ ] **Step 2: Run** `npx jest wiki --selectProjects app`. Expected: FAIL.
- [ ] **Step 3: Implement** a section after big and small Kingdoms with these points, in both languages:
  - A Treasure is Equipment with a slot of its own, one per player.
  - Wooden Ox: What can go under it, who sees it, that the cards are used like hand cards but are not hand cards, and when they are discarded.
  - Jade Seal: Its three effects, and that they need a face-up General. The big Kingdoms list gains the line that its wearer's Kingdom is the only big one.
  - The "not all cards are in the game yet" line stays.
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): Treasures on the Strategic Advantage rules page`

---

### Task 9: Whole games, docs and a look

**Files:**
- Modify: `projects/sim/src/invariants.ts`, `projects/sim/src/invariants.spec.ts`, `projects/sim/src/strategicAdvantage.spec.ts`, `docs/architecture/rules-engine.md`, `docs/architecture/event-chain.md`, `docs/architecture/content-and-extensibility.md`, `docs/architecture/bots-and-simulation.md`, `docs/architecture/frontend.md`, `docs/deferrals.md`, the design doc

**Interfaces:**
- Produces: `checkCardPlacement(state: GameState, registry?: ContentRegistry): string[]`, holding the existing checks for a card in two zones and for two cards in one slot, plus two new ones. `checkInvariants` calls it.

- [ ] **Step 1: Write the failing tests** in `invariants.spec.ts`: Six cards under a Treasure is a violation. So is one card under a seat that wears no Treasure. A Wooden Ox with five is fine.
- [ ] **Step 2: Run** `npx jest invariants --selectProjects sim`. Expected: FAIL.
- [ ] **Step 3: Implement**, then extend the pack's simulation: Call `checkCardPlacement` at every step beside the leak check, add `wooden-ox` and `jade-seal` to `PACK_CARDS`, and count how often a card went under the Ox, was played from there, and how often the Ox was moved. Expect the first two counts above 0. If the 20 seeds never move the Ox, add seeds rather than drop the count.
- [ ] **Step 4: Prove nothing else moved.** Play the games of Task 1, Step 1 again and compare. Expected: The same hashes. Then delete the throwaway spec.
- [ ] **Step 5: Write the docs.**
  - **Architecture:** `usableHandCards` against the real hand, the secret pile and its log rule, worn abilities, and the step-by-step check.
  - **Deferrals:** Both cards still have no picture. A pack game stored after part 1 does not replay after this part. The bot's Ox rules are not tuned.
  - **Design doc:** Add this part's settled points to "Changes during the build".
- [ ] **Step 6: Run everything**

Run: `npm run verify && npx jest`
Expected: Both pass. Report the numbers.

- [ ] **Step 7: Look at it** with the `run` skill, in a wide window and at phone size.
  - With the pack ticked: Put a card under the Ox, play it, answer with one, move the Ox, and wear Jade Seal through a Draw Phase and a Play Phase.
  - Look at the fifth slot, the divider in the hand, and the rules page in both languages.
  - Without the pack: Four slots.
  - Say what was not reached.
- [ ] **Step 8: Commit** `test(sim): Treasures in whole games; docs`
- [ ] **Step 9: Hand over.** The developer decides on the push and the pull request.
