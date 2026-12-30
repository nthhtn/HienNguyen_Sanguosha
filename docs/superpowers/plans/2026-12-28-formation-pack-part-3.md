# Trận (Formation) Part 3 (Lord) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lord Liu Bei, the Lord rules and Dragon Phoenix are playable by humans and bots, locally and online.

**Architecture:** A Lord is a General record that names the General it replaces; the seat's Main General carries a `lord` mark, and every Lord rule reads that mark, never an id. Three small general additions carry the skills: A trigger that resolves before other skills, a card that goes elsewhere when its keeper loses it, and losing one skill.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `server`, `app`), Angular.

**Spec:** `docs/superpowers/specs/2026-12-28-formation-pack-design.md`, "Lord rules", "Lord Liu Bei", "The weapon", "Game board", "Bots". This is pull request 3 of its four, stacked on pull request 2.

## Decisions of 2026-12-28 on top of the design

Answered by the developer:

- **Taking the weapon:** Reign of Zhangwu goes before any other skill that wants the same card (Comity, Evil Hero).
- **A moved Sha** (Da Qiao): Both effects of Dragon Phoenix count the new target, so it may be made to discard too.
- **Dying:** The weapon's holder takes the hand card before Stirring Edict is asked.
- **New texts:** Approved, listed below.

Settled in this plan:

- **Bots:** With the pack on, a bot's reveal window opens on its first turn whenever its Main General is face down, so the window tells nobody anything. A bot that can become the Lord always does; any other reveals nothing. A bot playing for an absent player follows the same rule. A timeout reveals nothing, as today.
- **First turn:** The seat has had no `PhaseChangedEvent` in the log. An extra turn before its first normal turn counts as its first.
- **Max HP:** The difference between the two pairs is added, so an earlier change of max HP stays.
- **Stacking his seat** ("Chồng Tướng") is allowed: It hides no General.
- **Dragon Heart's extra card** is compulsory and drawn before the card resolves.
- **The weapon given away** counts as given for Benevolence; the receiver gets nothing. As a delayed Tool it goes to the bottom and has no effect.
- **Drawing 2** happens right after the card moves.
- **Profiles:** Lord Liu Bei is a General of his own. A member who outlives the Lord counts as an Ambitionist.
- **Running games** that already have the pack ticked may not replay after this update; the pack is in development builds only.

## Global Constraints

- **Texts:** Names, titles, skill names and wording are copied exactly from the design, EN into the record and VI into `data/locales/vi/`. Drop the "(call)" notes. Everything else visible comes from "Approved texts". Any other new player-visible text is listed in the report as a draft.
- **Without the pack nothing moves:** The server hashes the state after every action and replays running games after an update. A game without `formation` must store byte-identical states and logs: no new required field, no key set to `false` or `[]`, no extra log event, no changed trigger order.
- **Layering:** No skill, card or General id in the engine or in shared content code; no rule in a component.
- **Secrets:** No other seat may learn, from state, log, events, legal actions or the clock, that a hidden General could become the Lord.
- **The `lord` flag on a skill** means an Identity Lord skill and switches it off. Never set it here.
- **Not in this part:** Films, the Rules page, pictures, other Lords.
- **Commits:** `feat(engine|content|app): …`, trailer `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never push, never merge.

## Review Focus

1. **The Lord's Deputy was shown first** and made him an Ambitionist of a full Kingdom: Becoming the Lord brings him back too. (Task 1)
2. **The Lord dies while another player of his Kingdom is dying,** or in the middle of a Tool that is still to reach his former allies. (Task 1)
3. **The weapon leaves as part of several cards at once,** or as the only card of a Sha: The rest still resolves, and he draws 2 once. (Tasks 3, 4)
4. **The draw pile is empty** when the weapon goes to its bottom and he draws 2: He may draw the weapon back; nothing loops. (Task 4)
5. **A player reconnects** after Kingdoms have changed: Colours, badge and history match what the others see. (Task 5)

## Approved texts

| Where | EN | VI |
|---|---|---|
| Window tile | Reveal as Lord | Lật làm Quân chủ |
| Window hint | He becomes {general}. You can do this only on your first turn. | Tướng này trở thành {general}. Chỉ làm được trong lượt đầu tiên của bạn. |
| Selection hint | He may become the Lord on your first turn. | Tướng này có thể trở thành Quân chủ trong lượt đầu tiên của bạn. |
| Badge | Lord | Quân chủ |
| Skill tag | Lord Skill | Kỹ năng Quân chủ |
| Strengthened tag | Five Tigers Banner | Ngũ hổ tướng đại kỳ |
| Used tag, lost tag | Used / Lost | Đã dùng / Đã mất |
| Edict question | Refill your hand and recover to 2 HP? | Bổ sung bài trên tay và hồi đến 2 Sinh lực? |
| Weapon question | Make {target} discard a card? | Bắt {target} bỏ một lá bài? |
| History | {seat} became the Lord of {kingdom} | {seat} trở thành Quân chủ của {kingdom} |
| History | {seat} rejoined {kingdom} | {seat} trở lại {kingdom} |
| History | {seat} became an Ambitionist | {seat} trở thành Dã tâm gia |
| History | {seat} lost {skill} | {seat} mất {skill} |
| Partners | Every Shu General | Mọi Tướng Thục |
| General | Lord Liu Bei | Quân chủ Lưu Bị |
| Difference note | A new General for Kingdom Wars. Identity has no General like this. | Tướng mới của Quốc chiến. Vương triều chiến không có Tướng này. |

`C` below is `projects/content/src/lib`, `E` is `projects/engine/src/lib`, `B` is `projects/bots/src/lib`, `S` is `projects/sim/src`.

---

### Task 1: Lord rules

Tested with a stand-in Lord in the specs' own registries, as part 1 did for formations.

**Interfaces, produced:**

- `GeneralDefinition.lordOf?: string` (`E/registry/types.ts`): The id of the General it replaces.
- `GeneralInstance.lord?: true` (`E/domain/types.ts`), set only as he is revealed; it stays after death.
- `lordVersionOf(generalId, registry, addOnPackIds): string | null`, exported by the engine or content, whichever the window needs.
- `canBecomeLord(state, seatId, registry): boolean`: First turn, own turn, Main General face down, reveals not blocked, a Lord version in a ticked pack.
- `ConfirmRevealsAction.asLord?: true`.
- `GeneralRevealedEvent.lord?: true`; `SetAllegianceEffect { seatId, allegiance }`; `AllegianceChangedEvent { kind, seatId, allegiance }`.
- `livingLordOf(state, kingdom)` and `lordFallen(state, kingdom)` in `C/shared/kingdom.ts`.

- [ ] **Pool:** `generalPool` (`C/modes/guozhan.ts`) leaves out every `lordOf` General, so he is never dealt, spare or counted for the seat limit.
- [ ] **Window:** `startWindowOpens` takes the registry. For a human it opens as today; for a bot on its first turn with a face-down Main General, when a ticked pack has any Lord version. `legality.ts` offers the plain template first, and `{ slots: ['main'], asLord: true }` second when `canBecomeLord`. `asLord` is not a free key. The resolver refuses it without `main` or when `canBecomeLord` is false.
- [ ] **Replacing:** One `RevealGeneralEffect` reveals and replaces: The id, the `lord` mark, and the `pairMaxHp` difference on max and current HP. One reveal event, so the first-reveal and rounding draws are unchanged.
- [ ] **Kingdom size:** `kingdomHasRoom` is true while the Kingdom's Lord lives and false once he is dead. `isAlly` (`B/helpers.ts`) uses the same answer instead of its own copy of the cap.
- [ ] **Rejoining:** A mode trigger on the reveal of a Lord, before the reveal bonuses, sets every living Ambitionist whose Kingdom is his to `kingdom`, himself included, in seat order.
- [ ] **Death:** A mode trigger on `after:SeatEliminatedEvent`, right after the kill reward, sets every living member with allegiance `kingdom` to `ambitionist`. Hidden players follow from `kingdomHasRoom`.
- [ ] **Face down:** `HideGeneralEffect` does nothing to a Lord, and Zou Shi's choice no longer offers his Main General. A Lord with no other face-up General cannot be picked by her.
- [ ] **Partner:** A Main General with the `lord` mark partners any Deputy, once, under the same rule as listed pairs.
- [ ] **Bots:** Rule-based and random bots take the `asLord` action whenever offered.
- [ ] **Simulator** (`S/invariants.ts`): The cap check skips a Kingdom whose Lord was revealed. New checks: No face-down Lord; no living Ambitionist of a living Lord's Kingdom; no living member after his death. `S/fitGenerals.ts` counts him as the General he replaces.
- [ ] **Tests:** Each line above, and: Revealed before the first turn (no chance); turned over on the first turn (chance kept); damage kept; a full Kingdom; instant win on rejoining; the kill reward uses the old Kingdoms for a killer of the same and of another Kingdom; a hidden member revealing, and dying, after the Lord's death; death with another player dying; what other seats see of the window is the same with and without a Lord version; a stored game without the pack.
- [ ] **Commit:** `feat(engine): Lord Generals of Kingdom Wars`.

### Task 2: Dragon Phoenix

- [ ] **Data:** `data/packs/formation/cards.json` and `deck.json`, wired as Strategic Advantage is (`C/packs.ts`, `CARD_PACKS` in `C/wiki.ts`, the registry, Vietnamese card text). One printing, spade 2, weapon, range 2. The new definition goes last in the registry, so the order of the others stays.
- [ ] **When a target is chosen:** Like Gender Swords (`C/cards/equipment/gender-swords.ts`), optional, once per target that holds a hand or worn card; the target picks the card. It also fires for the new target of a moved Sha, by the step Decoy Walls uses.
- [ ] **When the Sha brings its target to dying:** Compulsory, `before:DyingEffect`, a random hand card of the dying player, only for the Sha's own damage to its (last) target, never along a chain. Nothing with an empty hand. It resolves before the dying player's own skills.
- [ ] **Shared, "before other skills":** `SkillTrigger.beforeSkills?: true`, the mirror of `afterSkills`, for this and for Task 4. Absent, the order is unchanged.
- [ ] **Bots:** Always asks a foe to discard, never an ally. The target gives up its least useful card. The weapon is valued 3. The coverage spec reads this pack too.
- [ ] **Tests:** Each line, plus: Two targets; a target with only worn cards; a dodged Sha; the pack unticked leaves the deck as it was.
- [ ] **Commit:** `feat(content): Dragon Phoenix`.

### Task 3: What the Lord's skills need

Tested with stand-in skills.

- [ ] **A kept card:** `SkillDefinition.lostCard?: { definitionId: string; to: 'drawPileBottom' }`. When a card of that definition leaves its keeper's hand or equipment for any zone other than those two, it goes to the bottom of the draw pile instead, and the move event says so. One hook in the pipeline, not one per effect: After an effect is applied, compare the keeper's cards before and after, as `withAllegiance` and `unequipFollowUps` do. If that cannot be made right, redirect inside the move itself, and say why in the report.
- [ ] **It must hold for:** Discard, forced discard of a whole hand or zone, a random and a chosen card taken, a gift, a swap of hands, a replaced weapon, the Wooden Ox, a card used or played as another, a cost, Compete, a replaced judgment, and Resurrection. In each the effect that moved it still happens, and nothing throws because the card is no longer where a later step expects it.
- [ ] **Not a loss:** Hand to equipment and back. A dead or silenced keeper keeps nothing.
- [ ] **Losing one skill:** `LoseSkillEffect { seatId, slot, skillId }`, `SkillLostEvent`, optional `Seat.lostSkills`. A lost skill is gone from `skillsInPlay`, `heldSkills` and `skillOf`. Redaction masks it for a hidden General.
- [ ] **Leaks:** The redirected card's face is public as it is shown; the ids drawn are not named to others beyond today's.
- [ ] **Commits:** One each, `feat(engine): …`.

### Task 4: Lord Liu Bei

- [ ] **Record:** `lord-liu-bei`, force `shu`, 4 HP, male, `hpFrom: manual`, `pack: 'formation'`, `lordOf: 'liu-bei'`, both record copies, `source` the QSanguosha `FormationPackage.lua` of part 2. The partners text is "Every Shu General"; no entry in `synergistic-pairs.json`. No picture yet (placeholder), and `NO_DEATH_VOICE`.
- [ ] **Reign of Zhangwu:** Takes the weapon, `beforeSkills`, when it enters the discard pile from anywhere or another player's equipment by any means; then `lostCard`, `ShowCardEffect` and 2 cards. The design's "(call)" points each have a test. A weapon that reaches the pile by an unlogged sweep must be noticed too.
- [ ] **Bestowed Command:** A modifier on his skill, read by one helper `isStrengthened(state, seatId, registry)`: A living player showing Shu, not an Ambitionist, while a living player with the modifier is of the same Kingdom. The five skills read the helper themselves: `fighting-saint`, `roar`, `dragon-courage`, `strong-bow`, `iron-cavalry`. Skills of the same rules gained by others count too. The judgment popup of Iron Calvary, its texts and the bots read the same answer.
- [ ] **`strengthenedSkillIds(state, seatId, registry): string[]`** and the EN and VI texts of the design's Banner table, for Task 5.
- [ ] **Stirring Edict:** Optional, once per game, as he enters dying, after the weapon's take and before anyone is asked for a Peach. Draw up to max HP, recover to 2 (or max HP if lower), lose Bestowed Command, gain `kingdomWars:benevolence`.
- [ ] **Tags:** Compulsory, Limited and a new trait for "Lord Skill"; the Wiki lists him under Shu.
- [ ] **Bots:** Stirring Edict when his own Peaches and Wine cannot save him; bots use the strengthened skills; `skill-danger.json`; `coverage.spec.ts`. Liu Bei as Main is worth more only with the pack ticked.
- [ ] **Tests:** A `describe` per skill in both rule and limit; the Banner on, then off by death and by the Edict; Identity's five skills unchanged; whole games in `S/kingdomWars.spec.ts` style with Liu Bei as Main until the Lord has appeared and each skill has fired.
- [ ] **Commit:** `feat(content): Kingdom Wars Lord Liu Bei`.

### Task 5: The Lord on the board

- [ ] **Window:** A "Reveal as Lord" tile beside Liu Bei, exclusive with his plain tile, with its hint, on desktop and phone. The component receives the offered action and the Lord's id; it works out nothing.
- [ ] **General Selection:** The hint, to the owner only, when Liu Bei is picked as Main and the pack is ticked.
- [ ] **Badge** on his tile, desktop and phone, unlike the big Kingdom's crown and Identity's Lord. Do not set `seat.role`.
- [ ] **Seat Details and General cards:** Strengthened skills show the stronger text with the "Five Tigers Banner" tag; Stirring Edict shows "Used" once used; a lost skill stays, greyed, with "Lost". `gainedSkillDisplayData` finds `kingdomWars:benevolence`.
- [ ] **Playback** (`displayed-state.ts`, `playbackTiming.ts`, `beats.ts`): The reveal of a Lord, `AllegianceChangedEvent` and `SkillLostEvent` change the board in their own beat, colours included, and the server's pace agrees.
- [ ] **Action History:** The four lines, EN and VI.
- [ ] **Protocol:** Raise `PROTOCOL_VERSION`, as its comment asks.
- [ ] **Tests:** Component specs for each, and a victory-window fixture with members who outlived the Lord.
- [ ] **Commit:** `feat(app): The Lord on the game board`.

### Task 6: Whole games, stored games, docs

- [ ] **Bot games:** Every table size, the pack alone and with Strategic Advantage, Liu Bei as Main at one seat. No error, stall or leak. Report how often he became the Lord and each skill fired.
- [ ] **Stored games:** Hash after every action, without the pack, against `75761736`: Identical.
- [ ] **Leak checker:** The window and the clock of a possible Lord.
- [ ] **Docs:** `docs/architecture/` where it says a Kingdom is decided once, how to add a Lord General, and `docs/deferrals.md`.
- [ ] **All suites, `npm run verify`, `npm run i18n:status`, guardrails.**
- [ ] **Commit:** `docs: …` and `test: …`.
