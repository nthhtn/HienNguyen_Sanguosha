# Hulao Gate mode — design

Date: 2026-12-21. Branch: `claude/hulao-gate-mode-f05954`. Status: Implemented on branch `claude/hulao-gate-mode-f05954`.

## Intent

- **Why:** Landlord (PR 134) was the first Single General mode that pits one player against the rest. Hulao Gate is the second and was named as next in the Landlord design.
- **What:** A four-seat mode: A fixed Lü Bu (the Boss) against three Allies. Lü Bu starts as the Divine Lü Bu and flips to the Enraged God of War at 4 HP or less. Allies who die retreat and later regroup, so only Lü Bu's death or a full Retreat ends the game.
- **Reach:** Playable like Landlord: Offline Vs Bots and online rooms, so bots play every role.
- **Rules source:** The developer pasted the rules on 2026-12-21 and confirmed the points marked "confirmed" below.

## Terms

| English | Vietnamese (draft) | Id |
|---|---|---|
| Hulao Gate (mode) | Hổ Lao Quan | Mode `hulao-gate` |
| Lü Bu (role, the Boss) | Lã Bố | Role `lubu` |
| Vanguard | Tiên phong | Role `vanguard` |
| Center | Trung quân | Role `center` |
| Marshal | Đại tướng | Role `marshal` |
| Ally (the three together, and the lobby side) | Liên quân | Side `ally` |
| Retreat | Hưu chỉnh | Seat status `retreat` |
| Regroup | Trùng chỉnh | Effect `RegroupSeatEffect` |
| Matchless | Vô song | Skill `matchless` (existing) |
| Horsemanship | Mã thuật | Skill `horsemanship` (existing) |
| Asura | Tu la | Skill `asura` |
| Divine Wrath | Thần uy | Skill `divine-wrath` |
| Divine Halberd | Thần kích | Skill `divine-halberd` |

- **Casing:** English Title Case for names and labels; Vietnamese sentence case, as in `CLAUDE.md`. All Vietnamese text starts as draft.
- **Marshal is Claude's call:** The developer's text calls the third Ally "General", which `CLAUDE.md` reserves for the term General. The Vietnamese terms are drafts.

## Rules

### Table and setup (confirmed)

1. **Seats:** Exactly 4: Lü Bu and three Allies. Every role is public from the start.
2. **Seating and turn order:** Lü Bu takes the first turn. Play then goes Vanguard, Center, Marshal, counter-clockwise as in the other modes, so Lü Bu sits last in the seating Vanguard → Center → Marshal → Lü Bu.
3. **Lü Bu is fixed:** He is not chosen from candidates. First form: **Divine Lü Bu**, 8 max HP and 8 HP.
4. **Allies choose:** Each Ally picks a General from a random set of candidates. Banned: The real Lü Bu, Zuo Ci, Yu Ji and the God Generals. Allies start at their General's normal HP.
5. **Starting cards:** Lü Bu draws 8. Vanguard draws 4, Center 3, Marshal 5.
6. **Deck:** The Identity deck, with Lightning and Indulgence removed before dealing. Supply Shortage stays.

### Lü Bu (first form skills confirmed)

7. **Matchless (locked):** Targets of your Sha must use two Shan to cancel it, and an opponent in a Duel with you must play two Sha each round.
8. **Horsemanship (locked):** Your distance to all other players is reduced by 1.
9. **The flip (confirmed):** When Lü Bu's HP is 4 or less, he becomes the **Enraged God of War**:
   - Max HP becomes 4 and HP becomes 4 (full).
   - His hand, equipment and judgment area stay. His chain and face-down state are cleared.
   - He keeps Matchless and Horsemanship, and gains Asura, Divine Wrath and Divine Halberd.
   - The flip happens once.
10. **Extra turn after the flip (confirmed):** The turn in progress ends at once, even mid-phase. Lü Bu takes an extra turn as the Enraged God of War, then play goes on with the seat after the one that was cut short. If he flips in his own turn, that turn ends and the extra turn replaces it.
11. **Second-form skills:**
    - **Asura:** During your Prepare Phase, you may discard a hand card to discard a delayed Tool card of the same suit from your judgment area.
    - **Divine Wrath (locked):** In your Draw Phase you draw 2 extra cards (4 in all). Your hand limit is raised by 2.
    - **Divine Halberd:** While you have no weapon equipped, your Sha can target up to 3 players.

### Allies

12. **Retreat (confirmed):** When an Ally dies, the Ally does not leave the game. The Ally enters Retreat and discards all hand, equipment and judgment cards.
13. **Regroup (confirmed):** A retreating Ally's turn counter starts at 2. Each time that Ally's turn comes round, the counter drops by 1 and the turn is skipped. On the third turn, when the counter is 0, the Ally regroups: Revives at full HP, draws 4 cards and takes that turn at once.
14. **Death penalty (confirmed):** Whenever an Ally dies, each other Ally who is alive (not in Retreat) chooses: Draw 1 card, or recover 1 HP.
15. **Reforge (confirmed):** In their Play Phase, Allies (not Lü Bu) may reforge any Weapon card in hand: Put it in the discard pile and draw 1 card. This is the existing Recast.

### Winning

16. **Allies win:** Lü Bu is eliminated.
17. **Lü Bu wins:** All three Allies are in Retreat at the same time.
18. **No other rewards:** No kill rewards or penalties. Lord skills have no effect.

### Rule details (Claude's calls, for the developer to check)

- **Candidates:** Each Ally is dealt 4 candidates, the middle of "typically 3–5". They are disjoint, dealt from one shuffled pool as Landlord does for its Peasants, and the Allies choose at the same time.
- **Ally roles by seat:** Allies take Vanguard, Center and Marshal in turn order after Lü Bu. The lobby side is only `ally`; the position follows the seating.
- **Banned Generals:** The pool is Identity's less the four bans. The OKF add-on is accepted, as in Landlord, with the same bans applied; the `god` pack is not in the mode's `packIds`.
- **Death while retreating:** A retreating Ally can't be targeted or damaged, holds no cards, takes no part in distance or "other players" counts, and can't be chosen for the death penalty.
- **Regroup details:** The Ally returns with the same General and the same role. The 4 drawn cards are the only cards held. HP is the General's max HP.
  - **Cleared:** Retreat clears only chain and face-down.
  - **Kept:** Marks, gained skills (`ally-reforge` included), awakening, silence and forms stay. A spent Limited skill stays spent.
- **Retreat counter edge:** An extra turn granted to a retreating Ally is skipped without changing the counter.
- **Both die together:** If the last living Ally and Lü Bu die from the same effect, the Allies win (Lü Bu's death is checked first, as Landlord checks the Landlord's).
- **Retreat and Lü Bu's win:** Lü Bu wins the moment the third Ally enters Retreat, even in the middle of a turn.
- **Flip timing:** The flip checks after damage or HP loss has resolved, including an iron chain link, at the same point Landlord's `hpDropTriggers` use. If Lü Bu is alive with 1 to 4 HP, he flips at once. If the damage takes him to 0 or less, he enters dying first; if he is saved, he flips as soon as he is back above 0 HP. A dying Lü Bu who is not saved is eliminated and never flips.
- **Flip raises no HP events:** Setting max HP and HP raises no HP-changed or Recover events. The flip logs one `SeatTransformedEvent` that nothing listens to, so the board can show the new form at its own beat (see "Changes during the build").
- **Asura timing:** It asks at the end of the Prepare Phase, as Soar does, because the judgments are queued on entering the Judgment Phase. The text shown to players says "during your Prepare Phase". The Soar decision of 2026-12-18 (build an engine hook only if Hulao Gate needs that timing) is not triggered.
- **Asura and the deck:** Lightning and Indulgence are out of the deck, so in practice Asura answers Supply Shortage; it still works on any delayed Tool.
- **Divine Wrath hand limit:** The usual limit (equal to HP) plus 2.
- **Divine Halberd and Matchless:** "No weapon equipped" is checked when the Sha is declared. Up to 3 targets means 1 to 3, each within Sha range. Each target resolves on its own and needs two Shan.
- **Reforge limit:** Any number of times in a Play Phase, as Recast is.
- **Lord skills:** No seat has the `lord` role, so Lord skills are already inert; Generals that have them stay in the Allies' pool.
- **Retreat is a death:** An Ally at 0 HP goes through dying and rescue as usual. If not saved, the death events fire, so on-death skills and the death penalty trigger run, then the Ally retreats instead of being eliminated. No role reveal and no kill rewards (there are none in this mode). The builder adds a guard only where an existing death skill assumes the seat is gone.
- **Regroup turn:** The regrouping Ally draws 4, then plays a full turn with every phase, including a normal Draw Phase. Its judgment area is empty.
- **Skipped turns are silent:** A retreating Ally's skipped turn fires no turn-start or turn-end triggers and runs no phases; only the counter drops.
- **Cut-short turn:** The effect or card resolution in progress finishes first. Then the rest of the turn is skipped. The flip happens once, so it can't nest. If it cuts short an extra or regroup turn, play still resumes after the seat whose normal turn it belonged to.
- **Retreat is skipped everywhere:** Targeting, Matchless, Duel, area cards, "all other players" and seat counts all ignore retreating seats.
- **Offline Random:** The seeded RNG picks Lü Bu's seat among the four. The human's table position never changes, so the seat order shown stays fixed; the human's role follows from where Lü Bu sits (the Ally roles run in turn order after Lü Bu).

## Setup decisions

- **Offline Setup:** A "Lü Bu" choice with two values: "You" (the human's seat) or "Random". Default: "You". Confirmed: No separate "Ally" value; "Random" may put the human on the Ally side.
- **Online:** Players choose their side in the lobby: `lubu` seats 1, `ally` seats 3. This is the generic lobby sides piece built for Landlord.
- **Stored games:** The server turns the `lubu` member's seat into `GameRules.lubuSeatId` at game start and stores it in the game's `rules`, so replays stay deterministic.
- **Production:** Development builds only at first (`production: false`), as Landlord was. Turning it on is the developer's call.

## Goals

- **Playable mode:** `hulao-gate` plays start to finish, offline and online, with any mix of humans and bots.
- **One registry entry:** Both setup screens list it with the Single General badge because of its registry entry.
- **Retreat as an engine concept:** A generic seat status other modes could reuse, not a Hulao Gate special case in shared code.
- **Bots play both sides:** Lü Bu and Ally bots that know the Allies come back, play Asura sensibly, reforge weapons and exploit Divine Halberd.
- **Readable table:** Role badges, the two forms, a flip notice, and a visible Retreat state with turns left.

## Non-goals

- **No bidding or candidate choice for Lü Bu.**
- **No God Generals:** The `god` pack is not in the mode's `packIds`.
- **No new Generals for the art:** Each form has its own portrait (see "Changes during the build"), but they are skin ids, not Generals; the flip also shows as a notice and a changed form label.
- **No change to Identity, Landlord or Kingdom Wars behaviour.**

## Anti-goals

- **Rule logic in components:** The UI asks the engine who may act and what the skills do.
- **A central `if hulao-gate` in shared code:** The mode's rules live in its own module; shared code only gains the generic hooks listed under Engine.
- **Breaking stored games:** New `GameRules` and `Seat` fields are optional; absence keeps today's behaviour.

## Constraints

- **Layering:** Rules in `projects/content` (mode module and skills), generic hooks in the engine, the setup option in `GameRules` and the protocol, the server checks the room setup, the app renders. See `docs/architecture/`.
- **Engine roles are opaque:** `Seat.role` is a string the engine does not read, except that Lord skills are inert unless the role is `lord`. The four new roles need no engine change by themselves.
- **Process:** The skill texts above are the rules spec. The builder uses the `add-general-skill` skill to classify the mechanics of Asura, Divine Wrath and Divine Halberd before writing them.

## Approaches considered

- **Lü Bu's flip. A. Granted skills (chosen):** One fixed Lü Bu seat. A mode trigger at HP 4 or less reduces max HP, heals to full, clears chain and face-down, grants the three new skills with the existing `GainSkillEffect` and calls the extra-turn hook.
  - **Trade-off:** No new effect for the skills and the pattern matches Landlord, but the portrait and General name do not change.
- **B. Swap the General:** Two General definitions; the flip swaps the seat's General through a new engine effect.
  - **Trade-off:** The portrait and name change, but it adds an engine effect and needs a second piece of art.
- **C. A form skill on Lü Bu:** The flip rule lives inside a locked skill on Lü Bu himself.
  - **Trade-off:** Same effects as A, but the rule is hidden in the General's skill list instead of the mode.
- **Retreat. A. Retreat status in the engine (chosen):** A new optional `Seat.retreat` field with a turns-left counter, plus Retreat and Regroup effects. Turn order, targeting, distance and win checks treat a retreating seat as out of play.
  - **Trade-off:** Clean and reusable, but it touches the engine and every place that skips dead seats.
- **B. Reuse `eliminated`, then revive:** Mark the seat eliminated and un-eliminate it on its third turn.
  - **Trade-off:** Much smaller, but a returning seat is a new case for every eliminated rule, the history, the bots and the screens.

## Design

### Groundwork (from `docs/deferrals.md`, "Lobby sides before Hulao Gate")

- **Generic `lobby.sidesNeeded` hint:** Name each mode's sides from its list in place of the hard-coded Landlord and Peasants params.
- **Key spec:** Every side id of every registered mode has `lobby.side.<id>` and `lobby.moveTo.<id>` keys, so the `as MessageKey` casts in `lobby-sides.ts` stop hiding gaps.
- **Library flag:** Replace the hard-coded `landlord` exclusion in `LIBRARY_MODES` (`library-mode.ts`) with a registry flag that both modes set.

### Engine

- **Retreat status:** `Seat.retreat?: { turnsLeft: number }`. A retreating seat:
  - Is out of play for targeting, damage, distance, seat counts such as "all other players" and the friend and foe views.
  - Is not `eliminated`, so no elimination triggers fire for it unless the mode asks.
- **Effects:** `RetreatSeatEffect` (discards every card, clears chain and face-down, sets `turnsLeft` to the given count) and `RegroupSeatEffect` (restores max HP, clears `retreat`, draws the given count).
- **Dying:** A mode may say what an unsaved death does. Hulao Gate's Allies retreat instead of being eliminated. The hook is generic: The mode names the effect, and the default stays elimination.
- **Turn advance:** `advanceTurn` (`phaseSequence.ts`) lets a retreating seat's turn come up: With `turnsLeft > 0` it drops the counter and moves on; at 0 the mode's Regroup trigger fires and the turn plays. The builder decides whether the counter drop lives in the engine or in a mode trigger on the turn start.
- **Cut-short turn:** A generic way to end the current turn at once and start an extra turn that resumes after the cut-short seat, building on `GrantExtraTurnEffect` and its `resumeAfterSeatId`.
- **Generic hooks, only if missing:** A hand-limit modifier for Divine Wrath, an extra-target count for Divine Halberd's Sha, a silent set of max HP and HP for the flip, and a deck-filter option so a mode can drop cards (Lightning, Indulgence) before dealing. The builder checks the existing skills and deck code first.
- **`GameRules.lubuSeatId?: string`:** The seat that plays Lü Bu. Absent means random. Only this mode reads it.

### Content: The mode

- **`projects/content/src/lib/modes/hulaoGate.ts`:** `hulaoGateMode: GameModeDefinition` with `id: 'hulao-gate'`, 4 seats.
  - **Setup:** Refuses any seat count but 4 and any deck but `identity`. Picks the Lü Bu seat from `rules.lubuSeatId`, or with the seeded RNG when absent. Sets `role` on every seat (`lubu`, then `vanguard`, `center`, `marshal` in turn order) and `roleRevealed: true`.
  - **Deal:** Allies get 4 disjoint candidates each from `identityPool` less the bans. Lü Bu's seat gets his fixed General with 8 max HP. Starting hands: 8, 4, 3, 5.
  - **Turn:** Lü Bu's turn is first.
  - **Win:** `hulaoGateResult(state)` returns `winningSide: 'lubu' | 'ally'`, with the whole side in `winningSeatIds`.
- **`hulaoGateRules.ts`:** Role type, `HULAO_GATE_SEATS = 4`, `HULAO_GATE_SIDES`, the Retreat counter value, the starting hands, the result function, beside `landlordRules.ts`.
- **Triggers:** The common ones Landlord uses, plus the flip trigger (damage, HP loss and a saved dying seat), the Ally Retreat on death, the Regroup on the retreating seat's third turn, and the death penalty prompt.
- **Registry:** `MODE_REGISTRATIONS['hulao-gate']` with `style: 'single'`, `packIds: ['identity', 'okf']`, `defaultPackId: 'identity'`, `production: false`, `minSeats: 4`, `maxSeats: 4`, and `sides`.

### Content: Skills

- **Reused:** `matchless`, `horsemanship`, and the Recast that reforging uses.
- **New:** `asura`, `divine-wrath`, `divine-halberd`, and the Ally reforge skill (a Play Phase skill that Recast Weapons in hand), in the content skill registry flagged so they are never dealt as part of a General. The Allies gain the reforge skill at their General choice.

### Bots

- **Friend and foe:** Every role is public, so the bots see two known sides. The Landlord bot view is generalized or a sibling is added, without changing Identity's policy.
- **Retreat:** Bots skip retreating seats as targets, count them as out when judging a win, and know a regrouping Ally returns with 4 cards.
- **Asura, Divine Halberd and reforge:** As for Soar and Halberd today: Use Asura when a harmful delayed Tool sits in the judgment area, count 3 targets when unarmed, reforge Weapons they won't equip.
- **Death penalty:** Recover 1 HP when hurt, otherwise draw 1.

### App

- **Setup and mode picker:** The mode appears from the registry; an offline "Lü Bu" field ("You" or "Random") shows when it is chosen.
- **Role badges:** "Lü Bu", "Vanguard", "Center" and "Marshal".
- **Retreat display:** A retreating seat shows its state and turns left in place of the normal tile.
- **Form label and flip notice:** The seat shows "Divine Lü Bu" or "Enraged God of War", and a notice announces the flip.
- **Victory window:** Names the winning side ("Lü Bu Wins", "Allies Win").
- **Catalog:** English and Vietnamese (draft) entries.
- **Rules page:** A Hulao Gate entry in the rules wiki's Other Modes tab, beside Landlord, at `/wiki/rules/other/hulao-gate`.

## Left to the builder

- **Lü Bu's General entry:** Whether the fixed seat reuses the existing Lü Bu entry with overrides or a mode-only entry.
- **Where the counter drops:** Engine or mode trigger, as above.
- **Clearing face-down:** Which existing effect turns a seat face-up.
- **Dying and the flip:** How to run the flip after a rescue.
- **Retreat in every consumer:** Finding each place that treats a seat as alive or dead (targeting, distance, win checks, bots, screens) and making it respect Retreat.
- **Tests:**
  - **Engine:** Specs for the Retreat status and the cut-short turn.
  - **Mode:** Specs for setup (seat roles, hands, deck filter, bans), both forms, the flip (each damage path, the dying case, once only, extra turn), each new skill, Retreat, Regroup, the death penalty, reforge, both win conditions and `checkRoomSetup`.
  - **Simulator:** A run of bot-only games.
  - **Components:** Specs for the setup field, badges and the Retreat tile.

## Open items

- **Production:** Turning the mode on for production is a separate decision.

## Changes during the build

- **Horsemanship:** Lü Bu's Horsemanship comes from gained skills, because the `lu-bu` entry prints only Matchless. His skill ids are `matchless` and `horsemanship`.
- **Indulgence:** Its card id is `capture`.
- **Choosing:** Allies choose at the same time, with no first chooser and no `laterDeal`.
- **Death event:** `SeatDiedEvent` is logged only when a mode defines `onUnsavedDeath`.
- **After death:** Death-time skills run on `after:SeatDiedEvent` for a seat the mode keeps in the game.
- **Selection:** Lü Bu is public during selection through `publicSeatIds`.
- **Flip:** The app derives the flip from the mark `hulao-gate:enraged`.
  - **Flip event:** The flip uses `TransformSeatEffect`, which logs one public `SeatTransformedEvent` right after the hit and before the extra turn. The board's displayed state copies the HP, the mark and the gained skills at that beat, so the portrait and the notice no longer wait for playback to settle.
- **Reset:** `ResetHpEffect` is silent. No trigger listens to `SeatTransformedEvent`.
- **Retreat turn:** The retreating turn skip lives in `enterNextPhase`, with the decision in `retreatTurnOf`.
- **Victory board:** It shows Retreat through `FinalSeatView.retreating`.
- **What Regroup keeps:** Retreat clears only chain and face-down. Marks, gained skills (`ally-reforge` included), awakening, silence and forms persist, and a spent Limited skill stays spent. The "Regroup details" rule says so now; `retreat.spec.ts` pins that gained skills and marks survive Retreat and Regroup.
- **Other seats' death listeners (known limitation):** `applyRetreat` discards inline and never eliminates, so skills of other seats that listen for an elimination do not fire on a Retreat.
  - **Unnatural Death (Cao Pi):** It listens on `before:DiscardZoneEffect` for an eliminated seat, so a Cao Pi Ally does not take a retreating Ally's cards.
  - **Breaking Links:** It listens on elimination too, but it is in the `god` pack, which the mode does not deal.
  - **Ruling:** Recorded, with no engine change. See `docs/deferrals.md`, "Hulao Gate: Death listeners on other seats miss a Retreat".
- **A chain wave and the third Retreat:** Damage resolves one seat at a time, a chain link included. If Lü Bu's chained fire damage retreats the last free Ally, Lü Bu wins at once and the rest of the wave is dropped, so a chained Lü Bu next in the wave takes no damage. `hulaoGate.spec.ts` pins it, and the rules page says so.
- **Two portraits:** The Divine Lü Bu and the Enraged God of War have their own pictures, the skin ids `hulao-lu-bu` and `hulao-lu-bu-enraged` (classic art set, Qun folder, with face crops). `seatPortraitGeneralId` (`lubu-form.ts`) picks the id from the seat's role and flip mark, and every seat portrait in a game uses it. `FinalSeatView.marks` carries the flip to the victory board. The rules entry shows the two full cards (`cardArtUrl('hulao-lu-bu')` and `cardArtUrl('hulao-lu-bu-enraged')`, in `generals/cards/qun/`), not the portraits. Other modes keep the normal Lü Bu art. Panels that know no seat keep it too (see `docs/deferrals.md`).
- **Vietnamese spelling:** Lü Bu is "Lã Bố" in all new text, as in the existing General data.
