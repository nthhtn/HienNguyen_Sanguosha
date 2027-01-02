# Thế (Momentum) Part 2 (Generals) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The 8 ordinary Generals of Thế are playable by humans and bots, locally and online, one commit each.

**Architecture:** Each General is a record with `pack: 'momentum'` and skills in the Kingdom Wars variant files, on the rules of part 1. Where a skill needs something new, the addition is general, goes in with the first General that uses it, and names no General.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `server`, `app`), Angular.

**Spec:** `docs/superpowers/specs/2026-12-30-momentum-pack-design.md`, "Shared rule: Removing a General", "The 8 Generals", "Bots", "Game board", "Notes for part 2".

**Branch:** `claude/momentum-pack-generals`, stacked on part 1 (pull request 152) at the developer's request.

## Decisions on top of the design

By the developer, 2026-12-31:

- **Pierce the Heart acts first:** Zhang Ren decides before any skill of the target that lowers or moves the damage (Celebrity, Heavenly Scent).
- **Save the Heir cannot be cancelled once it revealed her.** Used from face up, Cancel stays.

My reading, marked **(call)**, approved with this plan on 2026-12-31:

- **A Sha moved to another player** (Da Qiao): The new target counts for Arrowhead if besieged, and draws for Passion. This is the rule chosen for Trận.
- **Quiet Respect with fewer than 4 cards** in the draw pile: He looks at those there are and takes up to 2. With none, it is not offered.
- **Shared Shackles in his own Iron Armor:** He may use it. The other player is chained and he is not.
- **Bold Resolve, what uses up the first card:** Any card used, a Wuxie included. A Sha played in a Duel, or Chains discarded to draw a card, does not.

## Global Constraints

- **Texts:** Names, titles, skill names and wording are copied exactly from the design, EN into the record and VI into `data/locales/vi/kingdom-wars-generals.json`, without the "(call)" notes. New prompts come from "Texts" below. Any other new player-visible text is listed in the report.
- **Without the pack nothing moves:** The server hashes the state after every action and replays running games. New state fields are optional and written only when used. The pinned hashes in `kingdomWars.spec.ts` do not change.
- **Layering:** No skill, General or card id in the engine or in shared content code; no rule in a component.
- **Secrets:** Hidden Generals, hands, looked-at cards and Kingdoms stay hidden from other seats, in state, queue, log and events. A choice that shows faces opens from its own step, so none waits in the queue.
- **Steps of a removed General are dropped.** What must happen after a General removes itself goes behind the removal as direct effects.
- **Not in this part:** Lord rules, Lord Zhang Jiao, Way of Peace, films, the rules page, pictures.
- **Commits:** One per General, `feat(content): Kingdom Wars <Name>`, trailer `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never push to `main`, never merge.

## Review Focus

1. **The owner is hidden when the skill is asked.** The ask reveals the General first, and the skill checks its condition again afterwards. (Every trigger)
2. **Someone dies or is removed** between the trigger and the answer. (Tasks 1, 3, 5, 8)
3. **2 or more damage at once** asks once per point, and the log shows it. (Tasks 1, 2)
4. **The Deputy is already a Soldier.** Brutality, Pierce the Heart and Fallen Soul do nothing for it. (Tasks 4, 5, 6)
5. **A reconnect or a timeout in the middle** of a private look, a changed Compete or a taken-back Sha. (Tasks 1, 6, 8)

## What every General's task includes

1. **Record:** `data/decks/kingdom-wars/generals/<force>/<id>.json` and the identical object in `generals.json`, in the shape of `yue-jin.json`, plus `"pack": "momentum"`. `source`: url `https://gltjk.com/sanguosha/rules/`, `crawledAt` `2026-12-30`.
2. **HP and gender:** `hpFrom: identity` for Ma Dai and Sun Ce. `manual`, with an entry in `generals-manual.json`, for the others: Dong Zhuo too, who has 8 HP in Identity and 4 here.
3. **Skills** in `src/lib/generals/kingdom-wars-<force>.ts`, by the General's id and the skill's Chinese name. New ids go in `VARIANTS_WITHOUT_BASE` (`src/lib/kingdomWarsBase.ts`).
   - `sneak-attack`, `passion` and `collapse` are also Identity ids with other rules. Never give the new ones a base entry: They would inherit Identity's text, bot and judgment outcome.
4. **Difference note** in `differences.json` and as `differenceNote`.
5. **Synergistic Partners:** The pair in `synergistic-pairs.json`, and the mutual lists of the partners in the deck (both record copies and Vietnamese).
6. **Bots:** The design's "Bots" table, an entry per printed skill in `skill-danger.json`, and each skill that asks in exactly one of `KINGDOM_WARS_RULES` or `LEGACY_HANDLED` (`coverage.spec.ts`).
7. **Text:** `display.ts`, `prose.json`, and Action History lines in `en.ts` and `vi.ts` for new outcomes.
8. **Tests:** A `describe` per skill in `kingdom-wars-<force>.spec.ts` for its text, limits and every (call) point; both slots with max HP for a slot-only skill; other seats' whole redacted state at each step; a bot case per skill; and a whole-game case like `FORMATION_SEATS` in `projects/sim/src/kingdomWars.spec.ts`, until each skill has fired.
9. **Art:** Nothing to add. A General without a picture shows the placeholder, which the pull request lists.

## Texts

Approved with this plan on 2026-12-31. The Vietnamese still gets the usual native review.

| Where | EN | VI |
|---|---|---|
| Note: Ma Dai | Horsemanship is the same. Sneak Attack bars a colour of hand cards instead of lowering max HP. | Mã thuật giữ nguyên. Tiềm tập cấm một màu bài trên tay thay vì giảm Sinh lực tối đa. |
| Note: Sun Ce | Passion is optional and counts once per card. Eagle's Flight and Fallen Soul are new. | Kích ngang là tùy chọn và chỉ tính một lần cho mỗi lá. Ưng dương và Hồn thương là kỹ năng mới. |
| Note: Dong Zhuo | Maximum HP is 4, not 8, and his skills are different from Identity's. | Sinh lực tối đa là 4, không phải 8, và kỹ năng khác với Vương triều chiến. |
| Note: The other five | A new General for Kingdom Wars. Identity has no General like this. | Tướng mới của Quốc chiến. Vương triều chiến không có Tướng này. |
| Quiet Respect | Take 2 cards. The others go to the bottom of the draw pile. | Lấy 2 lá. Các lá còn lại xuống đáy chồng bài rút. |
| Quiet Respect, row | Take | Lấy |
| Sneak Attack | Choose a player at distance 1 | Chọn một người có khoảng cách 1 |
| Sneak Attack, mark | Cannot use or play red hand cards this turn (or: black) | Không thể dùng hoặc đánh bài đỏ trên tay trong lượt này (hoặc: đen) |
| Bar the River, history | {player}'s hand limit is lowered by 1 this turn | Giới hạn bài trên tay của {người} giảm 1 trong lượt này |
| Save the Heir | Choose who gains Bold Resolve | Chọn người nhận Dũng quyết |
| Bold Resolve | Take back {card}? | Lấy lại {lá bài}? |
| Bold Resolve, on the seat | Skills of the Player | Kỹ năng của người chơi |
| Eagle's Flight | Raise by 3 / Lower by 3 | Tăng 3 / Giảm 3 |
| Eagle's Flight, history | {player}'s Compete card counts as {number} | Lá đấu điểm của {người} được tính là {số} |
| Fight to the Death, Extortion | Choose a card of {player} | Chọn một lá bài của {người} |
| Pierce the Heart, options | Discard All Equipment and Lose 1 HP / Remove the Deputy General | Bỏ mọi trang bị và mất 1 Sinh lực / Loại bỏ Phó tướng |
| Arrowhead, target | Choose an Equipment card to discard | Chọn một lá Trang bị để bỏ |
| Arrowhead, history | {player} must discard an Equipment card because of Arrowhead | {người} phải bỏ một lá Trang bị do Phong thỉ |
| Wiki badge | Momentum | Thế |

`C` below is `projects/content/src/lib`, `E` is `projects/engine/src/lib`, `B` is `projects/bots/src/lib`, `A` is `projects/app/src/app/game-board`.

---

### Task 1: Li Dian

- [ ] **Partner:** Yue Jin.
- [ ] **Pack data, once for all 8:** `'Momentum'` in `PACK_ORDER`, the `expansion` types and `KINGDOM_WARS_PACKS` (`C/wiki.ts`, `C/wikiKingdomWarsGenerals.ts`), and in `app/wiki/wiki-labels.ts` with its key in both languages.
- [ ] **Shared, an arrangement that takes cards:** Optional `take?: number` on `PendingArrangement` and `taken?: string[]` on `ArrangeCardsAction` (`E/domain/types.ts`). The rest goes to the bottom in the chosen order; nothing stays on top.
  - Follow it through `validateArrangement`, the resolver, the offered and default actions, both bots, and the arrange dialog of `A`, which gets a "Take" row.
  - Default on a timeout: The first cards are taken, the rest keep their order.
  - The log says how many were taken and that they came from the draw pile, never which.
  - Astrology's state, actions and events are identical to today's.
- [ ] **Quiet Respect:** `atDrawPhase` as `raid` (`C/generals/wei.ts:282`), giving up the draw; `use` starts with a `skillStep` that opens the arrangement with the top 4.
- [ ] **Forget Grudges:** One trigger on `after:DamageDealtEvent` for him as source or target, one `ask` per point (as in `kingdom-wars-wei.ts:38`); not with himself, not without a source. A `before:AskUseEffect` guard, as in `C/shared/survivedDamage.ts:32`, drops the ask when the other player has died in the dying round. The step checks both again; both draw 1.
- [ ] **Bots:** As in the table.
- [ ] **Tests, besides the common ones:** 3 cards and none in the pile; a skill that adds to the draw adds nothing; another seat's view of the look and of what was taken; 2 damage with Don't then Use; the victim dies and nothing is asked; the victim is saved and it is; chain damage; Lightning.

### Task 2: Zang Ba

- [ ] **Partner:** Zhang Liao.
- [ ] **Shared, a hand limit lowered for the turn:** A key per seat beside `NO_TOOLS_FLAG` (`E/rules/cardFlags.ts`), raised by `IncrementEffect` with scope `turn`. `handLimit` (`E/rules/handLimit.ts:13`) subtracts it before `Math.max(0, …)`. Everything that shows or uses the limit reads that function already.
- [ ] **Bar the River, lowering:** One `ask` per point on `after:DamageDealtEvent`, for the seat whose turn it is.
- [ ] **Bar the River, drawing:** On `after:TurnAdvancedEvent`, which also comes when the player whose turn it was died. A query beside `killedInTurnBefore` (`C/shared/queries.ts:165`) reads the log of the turn just ended: He used the skill in it, and that player moved no card from hand to the discard pile in the Discard Phase (count `insteadOf ?? toZoneId`).
  - Bound it by the turn number: One card per turn, also when a face-down seat is passed.
  - Do not reuse `discardedInDiscardPhase` of `fire.ts` or `mountain.ts`: The first stops too early, the second may find an older turn.
  - The draw is part of the use, so it does not ask again.
- [ ] **Bots:** As in the table.
- [ ] **Tests, besides the common ones:** The limit at 0 with 5 damage; his own turn with Lightning; a skipped Discard Phase; the player whose turn it is dies; an extra turn; the limit is back in the next turn; damage in the Discard Phase itself; Zang Ba turned face down or removed before the turn ends draws nothing.

### Task 3: Chen Wu and Dong Xi

- [ ] **Shared, can be chained:** An optional ability modifier read by a shared `canBeChained(state, seatId, registry)`. Iron Armor's trigger (`C/cards/equipment/iron-armor.ts:28`) uses the same modifier. Other cards' targets stay as they are.
- [ ] **Shared, one card from each of several players:** Extract the loop of `tribute` (`C/generals/forest.ts:599`) into a helper with the queue in step data, an option to discard or take, the zones allowed, and whether the owner is one of them. Tribute keeps its log and hashes. Dong Zhuo uses it next.
- [ ] **Shared Shackles:** Once per Play Phase through `phaseUses`, as `nobleCandour` (`kingdom-wars-wu.ts:88`). Two `SetChainedEffect`s, the target's first.
- [ ] **Fight to the Death:** End Phase, if he is chained and anyone chained has a card. The list of chained players is fixed when he uses it, in `livingSeatOrderFrom` him; each is checked again at their turn. His own card from hand or worn, seeing his hand; others through `seatCardOptions` without the Judgment slot.
- [ ] **Bots:** As in the table; its own least useful card.
- [ ] **Tests, besides the common ones:** Already chained himself; a target in Iron Armor is not offered; his own Iron Armor; a chained player without cards; a player who dies on losing a card; an unseen hand card stays unseen; Don't.

### Task 4: Dong Zhuo

- [ ] **Extortion:** `atDrawPhase` with Task 3's helper: Take, hand, worn or Judgment slot, every other living player in turn order. Only at 1 HP or with no hand cards, and only if someone holds a card.
- [ ] **Brutality:** `slotOnly: 'main'`, compulsory, on `after:PhaseEndingEvent` for his own Play Phase, not when it was skipped (`playPhaseSkipped`). The condition tests that he is face up, so a hidden Dong Zhuo is never asked, and `hasDeputyGeneral`.
  - Effects in order, all direct: Used, `removeGeneral` of the Deputy, `GrantMaxHpEffect` 3, `GainSkillEffect` of Collapse in his own slot.
  - `GrantMaxHpEffect` raises max HP and HP together, so there is no separate recovery.
- [ ] **Collapse:** `kingdomWars:collapse`, a factory shared with Identity's (`C/generals/forest.ts:452`) that takes the condition: Here, somebody living has less HP than he has. Identity's log and hashes do not change.
  - No General prints it, so it goes in `registry.skills`, `MODE_SKILL_NAMES` and `MODE_SKILL_TEXTS`, with its Vietnamese in `prose.json` and its traits in `modeSkillDisplayData`. It is not in `skill-danger.json`.
- [ ] **Bots:** As in the table. `slotValues` in `B/general-values.ts`: He is worth more as Main General.
- [ ] **Tests, besides the common ones:** Both slots; a face-down Deputy whose reveal opens a question; Zhou Tai as Deputy at 0 HP; the Deputy already a Soldier; a Play Phase cut short; Collapse in the same turn, tied lowest, and at max HP 1; he is turned face down after gaining it; 7 max HP on the desktop and phone tiles.

### Task 5: Zhang Ren

- [ ] **Shared, his group on reveal:** `groupOnReveal(state, owner, registry)` in `C/shared/kingdom.ts`: As `ownGroup`, but an Ambitionist when the Kingdom is already full. `ownGroup` stays as it is.
- [ ] **Shared, a card he aimed at this player:** A query for the latest `CardPlayedEvent` of the damage's card: Used by him, with the damaged player among its targets, or the target a Sha was moved to. No new field on the damage, as that would change stored games.
- [ ] **Pierce the Heart:** `before:DamageEffect` with `beforeSkills: true`, modelled on Identity's `sneakAttack` (`C/generals/okf2012.ts:195`). Offered for a Sha or Duel in his own Play Phase, on damage that is not chained, to a target who shows a Kingdom other than `groupOnReveal` and has a Deputy General.
  - Use prevents the damage and opens a step that checks the target again. Don't lets the damage go on, marked as asked.
  - With no Equipment, `removeGeneral` at once. Else the target chooses: All worn cards discarded, then `LoseHpEffect` 1; or `removeGeneral` of the Deputy. The first is the default on a timeout.
- [ ] **Arrowhead:** `withFormationCall(…, 'siege')` with `atStep(['sha-targeted'])` and the moved-Sha step. If he and the user are both besiegers of the target (`besiegersOf`) and it wears something, it must pick one to discard, before the armor and the Shan. No ask.
  - It has its own outcome and history line, or it would read as a formation call (`A/action-history.ts:406`).
- [ ] **App:** The besieged mark also shows for him.
- [ ] **Bots:** As in the table, both sides of the choice.
- [ ] **Tests, besides the common ones:** Kong Rong and Xiao Qiao as targets; a target with no Kingdom shown, an Ambitionist, and his own Kingdom while he is hidden; a full Kingdom; Duel, fire and thunder Sha; a Duel he loses; damage passed along chains; damage moved to another player; a Deputy who is a Soldier; Silver Lion among the discarded cards; the target dies of the lost HP; other seats' view while the choice is open. For Arrowhead: The discarded armor no longer helps, either besieger, an outsider, 3 players alive, a face-down Zhang Ren, a Sha moved by Da Qiao.

### Task 6: Sun Ce

- [ ] **Partners:** Zhou Yu, Taishi Ci, Da Qiao.
- [ ] **Passion:** `kingdomWars:passion`, one optional trigger on `after:CardPlayedEvent` for a Duel or red Sha he used or is a target of, so once per card and before any answer. Also for a Sha moved to him, and for a Sha used as an answer (Coerce), whose event names no targets. Never ask from `before:ToolOnTargetEffect`: It cannot remember a Don't.
- [ ] **Shared, a changed Compete number:** An ability modifier `competeShift`, looked up through `skillsInPlay`, hidden Generals included. In `competeStep` (`C/shared/compete.ts:39`), with no holder on either side the effects are exactly today's.
  - With one: Both cards are shown, then he is asked, then the result is worked out from the changed number, between 1 and 13, kept in step data.
  - `compete-won` and `compete-lost` carry an optional `ranks`, only when a number changed. `A/compete-result.ts` and `A/action-history.ts` prefer it to the printed rank.
  - The question shows both cards.
- [ ] **Eagle's Flight:** That modifier; Use asks for higher or lower.
- [ ] **Fallen Soul:** `slotOnly: 'deputy'`, `halfHpCost: true`. In his Start Phase at 1 HP: `GrantTurnSkillEffect` for `brave-gesture` and `brave-spirit`, then `FireSkillTriggersEffect` for the second with the same phase event, as in `C/generals/mountain.ts:702`, as its moment has already passed. A skill his Main General has is not granted, whether that General is face up or not.
- [ ] **Bots:** As in the table. `slotValues`: Worth more as Deputy.
- [ ] **Tests, besides the common ones:** A Duel with him as target and as user; a red Sha at 2 targets draws once; a black, a converted red and a mixed-colour Sha; a moved Sha. The Compete with and without him gives the same log when he says Don't; K raised, 2 lowered; a tie broken and made; skills that read who won; the opponent's view while he decides. Both slots with max HP; Sun Jian and Zhou Yu as Main; the granted skills are gone next turn.

### Task 7: Ma Dai

- [ ] **Partner:** Ma Chao.
- [ ] **Horsemanship:** `CLEARED_WORDING` `'ma-dai': ['马术']`; no new code. A new variant id would clash with Ma Teng's.
- [ ] **Shared, a barred colour:** A public turn flag per seat and colour, in the style of `armor-off:<seat>`, and one engine predicate `handCardBarred(state, seatId, card, registry)`: The card is in that seat's own hand, and its colour, as that seat's skills read it, is barred.

| Path | Where |
|---|---|
| Playing, equipping, placing delayed Tools, answering | `cardBarredAsSelf` (`E/rules/legality.ts:36`) |
| Who is asked for a Wuxie | `usableHandCards` (`toolLifecycle.ts:132`) |
| Who is asked to rescue | `applyDying` (`effects.ts:775`) |
| Turning cards into others | `conversionCards` (`legality.ts:363`) |

  - **Two cards used as one:** Barred when both are of the barred colour, allowed when the colours differ. So `usableHandCards` itself does not filter. The pending selection carries an optional "not all of these" list, checked in `validateSelection`, and the bot's two-card pick respects it.
  - **Not barred:** Discards, costs, Compete, showing, a changed judgment, worn cards, cards stored on a General or under the Wooden Ox.
- [ ] **Sneak Attack:** `kingdomWars:sneak-attack`. Start Phase judgment as `goddessLuo` (`kingdom-wars-wei.ts:93`), with the result's colour from `colourFor`. Then, from the distances as they are after the judgment, he must choose a player at distance 1, if there is one. Its own entry in `C/judgmentOutcome.ts`.
- [ ] **App:** A mark on the barred player's tile, desktop and phone, with the colour, until the turn ends. The barred cards come out unplayable from the legal actions; no rule in the component.
- [ ] **Bots:** As in the table.
- [ ] **Tests, besides the common ones:** Each row of the table, and each "not barred" case; a pair of one colour and a mixed pair with Serpent Spear; Zhen Ji and others whose skill turns one card into another; a suit changed by a skill; nobody at distance 1; the judgment changed by another player; the bar ends with the turn, also when Ma Dai dies in it; two Ma generals' distances add up.

### Task 8: Lady Mi

- [ ] **Shared, a skill that acts after its own removal:** `SkillDefinition.afterRemoval?: true`. `gatherTriggeredSkills` (`E/skills/triggers.ts`) adds, at `after:GeneralRemovedEvent`, such skills of the removed General's slot; `askerRemoved` (`E/pipeline/resolve.ts:482`) lets their question open.
- [ ] **Gentlewoman, revealed:** `after:GeneralRevealedEvent` for her own seat and slot, not on death; draw 2. Model: `incarnation` (`C/generals/mountain.ts:722`).
- [ ] **Gentlewoman, removed:** With the flag; only when hurt. `ask(owner, [used, heal])` with direct effects, as a step of hers would be dropped.
- [ ] **Shared, a skill held by the player:** `ofPlayer?: true` on a `gainedSkills` entry and on `GainSkillEffect`, with one helper that every reader asks.
  - **Engine:** `skillsInPlay` and `skillOf` skip the checks for a hidden, silenced or removed General, and it never needs a reveal. Also `heldSkills`, `skillTokenKey`, gaining and losing.
  - **Redaction:** `skillIdsIn` (`E/domain/redact.ts:163`) must not hide it when the Generals are face down: It is public.
  - **Content and simulator:** `C/seatSkills.ts`, `C/shared/abilities.ts`, and `slotSkillIds` in `sim/src/leaks.ts`.
  - **App:** Its own line on the seat's details, under "Skills of the Player", never under a General; `describeAsk` names no General. Follow every reader of `gainedSkills` in `app`.
- [ ] **Save the Heir:** Play Phase, choose any living player.
  - From face up, the pick can be cancelled. From face down it cannot, and it opens after her reveal and Gentlewoman's draw. A normal cancellable pick would remove her before that draw.
  - Then, as direct effects: `removeGeneral` of her own slot, `GainSkillEffect` with `ofPlayer`, and 2 cards for another player.
- [ ] **Bold Resolve:** `kingdomWars:bold-resolve`, registered as Collapse. In content only, on the `sha-use` step:
  - In the user's own Play Phase, when the log since that phase began has no earlier card used, and the Sha has physical cards.
  - Once the Sha is resolved, and not before, the holder must be the user, or both show the same Kingdom (`exposedGroup`, not null). The user may reveal a General during the Sha. Never `isOfOwnersKingdom`: It would read a hidden General and give away the Kingdom.
  - A step behind all of the Sha's targets then asks the user, if the holder still lives and is of that Kingdom, and cards of the Sha are still in the discard pile. They take those.
  - Mark the Sha as handled by the skill, not by its owner, so two holders ask once.
- [ ] **Bots:** As in the table.
- [ ] **Tests, besides the common ones:** Her in both slots; the order reveal, 2 cards, removal, recover, gain, 2 cards; removed by Zhang Ren, face down and face up; turned face down and revealed again; at full HP; giving it to herself. For Bold Resolve: Both Generals face down, a holder as Ambitionist or with no Kingdom shown, no other seat learns a hidden Kingdom, a holder whose General is silenced, removed or turned down, a Wine or Equipment first, a Sha of two cards and one of none, Cao Cao takes it first, a Sha that kills or that Fire Fan changes, two targets, two holders, a second Play Phase, the holder dies during the Sha.

### Task 9: Whole games, docs and the final check

- [ ] **Sim:** `projects/sim/src/momentum.spec.ts` keeps its stand-ins and all counters above 0 with the real Generals in the deal. All 8 at one table; bot games where each is seated in turn; the pack alone, with Trận, with Strategic Advantage, and with both. Keep the project's added time under about a minute.
- [ ] **Nothing else moved:** The same seeded games without the pack, on part 1 and on this branch, give the same state after every action.
- [ ] **Docs:** `docs/deferrals.md` (drop what this part closes; list missing pictures, films, voices and the Vietnamese draft), the pack's section in `docs/architecture/content-and-extensibility.md`, `rules-engine.md` for skills held by the player, barred colours, changed Compete numbers and `afterRemoval`, and the pack in the `add-general` skill.
- [ ] **Checks:** Every Jest project, `npm run verify`, `npm run test:guardrails`, `npm run i18n:status`.
- [ ] **Look at it in the running app, both languages, desktop and phone:** The 8 in the Wiki, the taking window, a removal played out, the colour mark, a changed Compete, Bold Resolve on a seat, Dong Zhuo's 7 HP.
- [ ] **Stop.** Push and open the pull request only when the developer says so.
