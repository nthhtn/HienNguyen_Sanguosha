# Trận (Formation) Part 2 (Generals) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The 8 ordinary Generals of Trận are playable by humans and bots, locally and online, one commit each.

**Architecture:** Each General is a record with `pack: 'formation'` and skills in the Kingdom Wars variant files, on the rules of part 1. Where a skill needs something new, the addition is general, goes in with the first General that uses it, and names no General.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `server`, `app`), Angular.

**Spec:** `docs/superpowers/specs/2026-12-28-formation-pack-design.md`, "The 8 Generals", "Bots", "Game board". This is pull request 2 of its four. It stacks on pull request 1.

## Decisions of 2026-12-28 on top of the design

- **Swift Raid's distance:** Read before the Farm leaves, in Identity's Strategic Pass too.
- **A Sha moved to another player** (Da Qiao): The new target becomes its target, for Decoy Walls, and its only target, for Thousand Illusions, if the Sha had one target.
- **New texts** (difference notes and prompts): Approved, listed under "Approved texts" below.
- **Preview films:** Moved to pull request 4.

## Global Constraints

- **Texts:** Names, titles, skill names and wording are copied exactly from the design's General sections, EN into the record and VI into `data/locales/vi/kingdom-wars-generals.json`. Drop the "(call)" notes. New prompts come from "Approved texts". Any other new player-visible text is listed in the report.
- **Without the pack nothing moves:** Same seed, same game; stored games still load and replay. The one exception is Strategic Pass's distance. No new required field in the state.
- **Layering:** No skill or General id in the engine or in shared content code; no rule in a component.
- **Secrets:** Hidden Generals, hands and Kingdoms stay hidden from other seats, in state, log and events.
- **Same Kingdom:** Compare the owner's `ownGroup` with the other's `exposedGroup`, or the owner himself; check again after a reveal, which may make the owner an Ambitionist.
- **Not in this part:** Lord rules, Lord Liu Bei, Dragon Phoenix, films, the rules page.
- **Commits:** One per General, `feat(content): Kingdom Wars <Name>`, trailer `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never push to `main`, never merge.

## Review Focus

1. **The owner is hidden when the skill is asked.** The ask reveals the General first, and the skill still checks its condition afterwards. (Every trigger)
2. **The player concerned dies or is dying** between the trigger and the answer. (Tasks 1, 4, 7, 8)
3. **Many cards or much damage at once** ask once, as the design says. (Tasks 1, 4, 7)
4. **A rescue Peach is cancelled:** The dying round goes on and asks the next player. (Task 7)
5. **A private look** (Noble Candour) is on show to one seat only, also after reconnecting. (Task 5)

## What every General's task includes

1. **Record:** `data/decks/kingdom-wars/generals/<force>/<id>.json` and the identical object in `generals.json`, in the shape of `yue-jin.json`, plus `"pack": "formation"`. `source`: url `https://zhangshenxing.github.io/LTKGeneralList`, `crawledAt` `2026-12-28`. Yu Ji and Empress He use `https://raw.githubusercontent.com/QSanguosha-Rara/QSanguosha-For-Hegemony/master/lang/zh_CN/Package/FormationPackage.lua` instead.
2. **HP and gender:** `hpFrom: identity` for Deng Ai, Jiang Wei, Xu Sheng and Yu Ji; `manual` with an entry in `generals-manual.json` for the others.
3. **Skills** in `src/lib/generals/kingdom-wars-<force>.ts`, each id in `KINGDOM_WARS_VARIANT_BASE` or `VARIANTS_WITHOUT_BASE` (`src/lib/kingdomWarsBase.ts`).
4. **Difference note** in `differences.json` and as `differenceNote`.
5. **Synergistic Partners:** The pair in `synergistic-pairs.json`, absent partners too, and the mutual lists of partners already in the deck (both record copies and Vietnamese).
6. **Bots:** The design's "Bots" table, an entry per skill in `skill-danger.json`, and each skill in exactly one of `KINGDOM_WARS_RULES` or `LEGACY_HANDLED` (`coverage.spec.ts`).
7. **Text:** `display.ts`, `prose.json`, and Action History lines in `en.ts` and `vi.ts` for new outcomes.
8. **Tests:** A `describe` per skill in `kingdom-wars-<force>.spec.ts` covering its text, limits and every (call) point; both slots with max HP for a slot-only skill; a bot case per skill; and a whole-game case in `projects/sim/src/kingdomWars.spec.ts` style that seats the General in the slot its skills need, with the pack ticked, until each skill has fired.
9. **Art:** Nothing to add. A General without a picture shows the placeholder, which the pull request lists.

Kingdom Wars specs that count 60 Generals count the base deck only and stay as they are.

## Approved texts

| Where | EN | VI |
|---|---|---|
| Note: Deng Ai | Military Farm is the same. Swift Raid and Grain Supply replace the awakened skill. | Đồn điền giữ nguyên. Kỹ năng thức tỉnh được thay bằng Cấp tập và Tư lương. |
| Note: Jiang Wei | Instigate is the same. Heaven's Cover and Inherited Will replace the awakened skill. | Khiêu hấn giữ nguyên. Kỹ năng thức tỉnh được thay bằng Thiên phúc và Di chí. |
| Note: Xu Sheng, Yu Ji | His skill is different from Identity's. | Kỹ năng khác với Vương triều chiến. |
| Note: The other four | A new General for Kingdom Wars. Identity has no General like this. | Tướng mới của Quốc chiến. Vương triều chiến không có Tướng này. |
| Guardian Aid | Choose an Equipment card / Choose who receives it / Choose whose card to discard | Chọn một lá Trang bị / Chọn người nhận trang bị / Chọn người bị bỏ bài |
| Grain Supply | Choose a Farm to give {player} | Chọn một Điền để đưa cho {người} |
| Noble Candour, target | {player} shows you their hand | {người} cho bạn xem bài trên tay |
| Noble Candour, choice | Look at Their Hand / Look at Their Generals | Xem bài trên tay / Xem Tướng đang úp |
| Noble Candour, discard | You may discard a black card | Bạn có thể bỏ một lá đen |
| Decoy Walls | Choose a card to discard | Chọn một lá bài để bỏ |
| Thousand Illusions | Discard an Illusion to cancel {card} on {player}? | Bỏ một Huyễn để hủy {lá bài} nhắm vào {người}? |
| Poisoned Wine | Choose a hand card to discard | Chọn một lá bài trên tay để bỏ |

`C` below is `projects/content/src/lib`, `E` is `projects/engine/src/lib`, `B` is `projects/bots/src/lib`.

---

### Task 1: Deng Ai

- [ ] **Shared, "damaged and survived":** One helper in `C/shared` that offers a trigger after a player takes damage and is alive, once per damage: After `DamageDealtEvent` when their HP is above 0, else after `SeatSavedEvent` when that seat's last HP drop was damage, not HP loss. Yu Ji uses it too.
- [ ] **Military Farm:** `CLEARED_WORDING` `'deng-ai': ['屯田']`; no new code. It runs as in Identity, asking per card moved.
- [ ] **Distance:** `B/fire.ts` (`skillDistance`) also counts `distanceToOthersFrom`.
- [ ] **Swift Raid:** The conversion of `strategicPass` (`C/generals/mountain.ts:218`) without its awakening check; `slotOnly: 'main'`, `halfHpCost: true`. `playConversionCards` (`E/rules/legality.ts:391`) keeps a card converted from the stash in place while it looks for targets, for Strategic Pass as well. Validation on use must agree with the offer.
- [ ] **Grain Supply:** `slotOnly: 'deputy'`. The helper above, for a player of the owner's Kingdom, himself included; then choose a Farm; it moves to that player's hand (`MoveCardEffect`, `onlyFrom` the stash). Nothing is asked with no Farm. Re-check in the step that the player lives, is still of the Kingdom, and a Farm is left.
- [ ] **Bots:** Swift Raid as Steal; Grain Supply for itself and allies.
- [ ] **Tests, besides the common ones:** The last Farm reaches a target at distance 2, in both decks; Farms stay when he is turned face down and count again once he is face up; 2 damage asks once; damage that brings to dying asks after the rescue, not on death; HP loss does not ask; an Ambitionist, a foe and a player with no Kingdom shown give no ask; with Zhen Ji in the other slot only Farms are used and given.

### Task 2: Cao Hong

- [ ] **Partner:** Cao Ren.
- [ ] **Guardian Aid:** End Phase trigger with steps, as Dauntless. Pick an Equipment from hand or worn, then a receiver with that slot free (himself included), move it there, then optionally pick a player at distance 1 from the receiver and one of their cards (hand unseen, or worn; never the Judgment slot).
  - Move `freeSlotSeats` (Direct Instruction, `C/generals/mountain.ts:493`) to shared, with an option for the owner. A Treasure follows the same rule.
  - Distance is worked out after the move. Leave the receiver out by hand: `seatDistance(x, x)` is not 0.
  - When he picks himself, he chooses which of his own cards, seeing his hand.
  - A worn Wooden Ox moved this way loses the cards under it, as with any move not its own.
- [ ] **Crane Wing:** `withFormationCall` as `row`, `distanceTo` with `formationMates`, as the `wing` stand-in.
- [ ] **Bots:** Equip an ally's free slot, then discard from a foe only.
- [ ] **Tests, besides the common ones:** No free slot anywhere: that card is not offered; a mount given to the receiver changes who is at distance 1; stop after the first half; the +1 stacks with a mount and is gone at 3 alive, when lured, and when he is face down.

### Task 3: Jiang Wei

- [ ] **Instigate:** `CLEARED_WORDING` `'jiang-wei': ['挑衅']`. In the same commit correct `data/generals/shu/jiang-wei.json` (挑嚣 to 挑衅) and `data/locales/vi/generals.json` ("Khiêu hiêu" to "Khiêu hấn").
- [ ] **Heaven's Cover:** `slotOnly: 'main'` in `withFormationCall(…, 'row')`; a conversion as See Through (`C/generals/fire.ts:217`), whose `accepts` also needs a formation of 2 or more and the turn owner in it.
- [ ] **Inherited Will:** `slotOnly: 'deputy'`, `halfHpCost: true`. It shares Astrology's trigger and step (`C/generals/shu.ts:108`) through a factory. A new, general marker on `AbilityModifiers` makes a Star Gazing in the seat's other slot always look at 5.

| Main has Star Gazing | Jiang Wei | What happens |
|---|---|---|
| Face up | Face up | The Main's only, 5 cards |
| Face up | Hidden | The Main's only, X cards |
| Hidden | Face up | Jiang Wei's only, X cards |
| Hidden | Hidden | The Main's only is offered, X cards |

  - A Main without Star Gazing, or silenced, leaves Jiang Wei's own, X cards.
  - It is never asked twice in one turn. The log names the skill that acted.
- [ ] **Bots:** Heaven's Cover as Wuxie. Instigate in Kingdom Wars: On a foe, when it holds a Shan or has 3 HP or more; Identity's bot stays as it is.
- [ ] **Tests, besides the common ones:** Wuxie in his own turn, a mate's and an outsider's; the row broken in mid-turn; a red card; the four rows above at 4 and at 6 players; the younger Zhuge Liang as Main; the Wuxie window opens when a converted card is the only one.

### Task 4: Jiang Wan and Fei Yi

- [ ] **Partner:** Wang Ping (`wang-ping`), not in the deck yet.
- [ ] **Shared, end of the Play Phase:** In `enterNextPhase` (`E/pipeline/resolve.ts:200`), leaving Play first offers triggers for a new event, before the Discard Phase works out how many cards to discard. With nothing listening, log, state and replays are identical. Any marker it needs is optional in the state and gone afterwards, and `phaseWaitsForPlayer` is false meanwhile.
- [ ] **Quiet Growth:** At that moment, if the log since his Play Phase began has no damage above 0 with him as source, he may draw 2. The cards count toward the hand limit. A Play Phase cut short by Threaten Emperor counts; a skipped one or his death does not.
- [ ] **Keep the Realm:** After a player of his Kingdom, himself included, loses their last hand card and it is not their turn, he may have them draw 1. Model: Deathly Counsel's trigger with `isLastMoveOfStep`. How the card was lost does not matter.
- [ ] **Bots:** Quiet Growth always; Keep the Realm for itself and allies.
- [ ] **Tests, besides the common ones:** Chain damage and damage to himself stop Quiet Growth, HP loss does not; 2 cards drawn at the hand limit are discarded; a whole hand lost at once asks once; the last Shan played asks; the loser's own turn does not; an eliminated player is not asked about; a replay of a stored game without the pack is unchanged.

### Task 5: Jiang Qin

- [ ] **Partner:** Zhou Tai.
- [ ] **Shared, a private look:** An option on `choiceOf` for a secret choice that shows cards or Generals to one seat and closes with Done, on the usual 30 s clock. Nothing is logged but that it happened. Open it from its own step, so no faces wait in the queue.
- [ ] **Noble Candour:** Once per Play Phase, on another player with a hand card or a face-down General, while he has a hand card. The target looks at his whole hand. Then he chooses, if both are possible: Look at their hand and perhaps discard a black card of it (Strike at the Heart, `C/generals/wind.ts:441`, with `colourFor`), or look at their face-down Generals (as Ascertain, `C/cards/ascertain.ts:72`). Everyone sees which he chose and a discarded card.
- [ ] **Limit:** Per Play Phase through `phaseUses`, not per turn.
- [ ] **Soaring Birds:** `withFormationCall` as `siege`, `doubleShanFor` with `besiegersOf`, as the `birds` stand-in.
- [ ] **App:** The look dialog names the player whose cards are shown.
- [ ] **Bots:** On a foe: The hand if they hold cards, else the Generals; then the best black card.
- [ ] **Tests, besides the common ones:** Every third seat's state, queue, log and events hold no faces at each step, and are the same whatever was seen; an option with nothing to see is not offered; a hand with no black card closes with Done; the skill suits that change a colour; a Sha from either besieger, and from an outsider; with Lü Bu still 2 Shan.

### Task 6: Xu Sheng

- [ ] **Partner:** Ding Feng.
- [ ] **Decoy Walls:** `atStep(['sha-targeted'])` with the paused Sha, as Displace (`C/generals/wu.ts:145`). The target draws 1, then must discard 1 from hand or equipment, their choice, before the armor and the Shan. Each target is asked about on its own.
- [ ] **A moved Sha:** The new target is asked about too, once, even if the first was.
- [ ] **Bots:** For itself and allies; the target discards its least useful card.
- [ ] **Tests, besides the common ones:** Himself, a mate and a foe as target; a Sha from his own Kingdom; discarding the armor changes the Sha's result; a Sha moved by Da Qiao; every kind of Sha.

### Task 7: Yu Ji

- [ ] **Partner:** Zuo Ci (`zuo-ci`), not in the deck yet.
- [ ] **Storing:** Task 1's helper, for a player of his Kingdom, himself included. The top card goes face up on his General (`stashMove`); if its suit is there already, it is discarded. So there are at most 4.
- [ ] **Cancelling:** A sibling of `cancelsCardsOnOwner` in `C/shared/cancel.ts`: He may discard an Illusion to cancel a Basic or Tool card whose only target is of his Kingdom, before Wuxie. The card has been used and has no effect.

| Card | Where its target settles | What to add |
|---|---|---|
| Sha | `shaAt` and the aimed step (`C/cards/sha.ts`) | Whether it is the only target, kept when the Sha is moved |
| Tools, not delayed | `toolOnTargets` (`C/shared/tools.ts:11`) | The same mark on `ToolOnTargetEffect` |
| Capture, Starvation | `delayed-place` (`delayed.ts`) | The card goes to the discard pile |
| Lightning | Placed on oneself (`lightning.ts:34`) | Asked when used, never when it moves on |
| Peach, Wine on oneself | `peach.ts`, `wine.ts` | A step before the effect |
| A rescue Peach or Wine | `onAnswer` of the dying round (`E/pipeline/effects.ts:759`) | Cancelling drops the healing, and the round goes on |

  - Don't goes on with the card and is not asked again for it. Judgment-phase effects of a delayed Tool ask nothing.
  - The wine spent on a Sha, and the turn's use, stay spent.
  - Games without the skill keep the same log and the same results.
- [ ] **Bots:** Always store. Cancel a harmful card on itself or an ally, never a Peach.
- [ ] **Tests, besides the common ones:** Each row of the table, cancelled and not; a card aimed at 2 where one drops out is not offered; his own card and an ally's; a fourth and a fifth suit; Yu Ji hidden as he cancels; his death discards the Illusions; two damage stores one; damage that kills stores none.

### Task 8: Empress He

- [ ] **Poisoned Wine:** At the start of another player's Play Phase (`PhaseChangedEvent`), she may discard a hand card: That player counts as using Wine (`UseCardEffect` as wine, counted, no physical card), then she deals them 1 damage. It works on a player barred from Basic cards. If they already used their Wine this turn, they still take it and the damage.
- [ ] **With Yu Ji:** The Wine can be cancelled by an Illusion; the damage still lands.
- [ ] **Palace Revolt:** After `TurnAdvancedEvent` for any player, if the log of the turn that ended has a kill by her, she may draw 3. A shared helper reads the kills back to the turn before. Kills at the very end of the turn count, and so does a turn whose owner died.
- [ ] **Bots:** Poisoned Wine on a foe at 1 or 2 HP, never on an ally; Palace Revolt always.
- [ ] **Tests, besides the common ones:** The next Sha deals 2; no second Wine that turn; the target dies of it and she is the killer; a skipped Play Phase asks nothing; two kills draw 3; a kill in an extra turn counts for that turn only; she died in that turn.

### Task 9: Whole games, docs and the final check

- [ ] **Sim:** `projects/sim/src/formation.spec.ts` keeps its stand-ins and all counters above 0 with the real Generals in the deal. Its max HP check takes 1 off for any `halfHpCost` skill in its slot. Add bot games where every one of the 8 is seated in turn; keep the project's added time under about a minute.
- [ ] **Docs:** `docs/deferrals.md` (drop what this part closes; list missing pictures, films, voices, the Vietnamese draft), the pack's section in `docs/architecture/content-and-extensibility.md`, and `rules-engine.md` for the end of the Play Phase, private looks and cancelling an only target.
- [ ] **Checks:** Every Jest project, `npm run verify`, `npm run test:guardrails`, `npm run i18n:status`.
- [ ] **Look at it in the running app:** The 8 in the Wiki, the siege mark, the call and a private look.
- [ ] **Stop.** Push and open the pull request only when the developer says so.
