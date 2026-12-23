# Landlord mode — design

Date: 2026-12-18. Branch: `claude/single-general-play-modes-357743`. Status: Implemented on branch `claude/single-general-play-modes-357743`. The online Landlord field was later replaced by lobby sides ([2026-12-18-lobby-sides-design.md](2026-12-18-lobby-sides-design.md)).

## Intent

- **Why:** Identity is the only Single General mode. The setup was built to take more of them (see `2026-12-15-single-dual-general-setup-design.md`), and Landlord is the first, with Hulao Gate next.
- **What:** A three-seat mode, one Landlord against two Peasants, with the classic rules.
- **Reach:** Playable like Identity: Offline Vs Bots and online rooms, so bots play every role.

## Terms

| English | Vietnamese (draft) | Id |
|---|---|---|
| Landlord (mode) | Đấu địa chủ | Mode `landlord` |
| Landlord (role) | Địa chủ | Role `landlord` |
| Peasant | Nông dân | Role `peasant` |
| Soar | Phi dương | Skill `soar` |
| Domineer | Bạt hỗ | Skill `domineer` |

- **Casing:** English Title Case for names and labels; Vietnamese sentence case, as in `CLAUDE.md`. All Vietnamese text starts as draft.

## Rules (confirmed by the developer)

1. **Seats:** Exactly 3: 1 Landlord and 2 Peasants. Every role is public from the start.
2. **Landlord bonus:** The Landlord gets +1 max HP and +1 HP when its General is chosen, and takes the first turn. Turns go counter-clockwise, as in the other modes.
3. **Landlord skills:** The Landlord gains 2 skills on top of its General's:
   - **Soar:** At the start of your Judgment Phase, you may discard 2 hand cards to discard 1 card from your judgment area.
   - **Domineer** (compulsory): At the start of your Prepare Phase, draw 1 card. In your Play Phase, you may use 1 extra Sha.
4. **Peasant reward:** When a Peasant is eliminated, the other Peasant, if alive, chooses: Draw 2 cards, or recover 1 HP.
5. **No other rewards:** No kill rewards or penalties (unlike Identity). Lord skills have no effect.
6. **Winning:** The Landlord wins when both Peasants are eliminated. The Peasants win together when the Landlord is eliminated, even if one of them is already out.

### Rule details (Claude's calls, for the developer to check)

- **Soar timing:** "At the start of your Judgment Phase" means before the first judgment resolves, and only when the judgment area holds a card and the hand holds at least 2 cards. Once per Judgment Phase. The Landlord picks which judgment card goes.
- **Domineer's extra Sha:** Raises the Landlord's Sha limit in its Play Phase by 1 (2 with no other effect), stacking with weapons and skills that change the limit the same way other limit changes stack.
- **Peasant reward when the game ends:** If the eliminated Peasant was the second one, the game is over and there is no reward.
- **Peasant reward at full HP:** "Recover 1 HP" is offered only when the surviving Peasant is wounded; otherwise the reward is "draw 2" with no prompt.
- **Starting hands:** 4 cards each, as in Identity. The Landlord gets no extra starting cards.
- **Deck:** The Identity deck. Add-on packs: OKF accepted; God Generals not accepted.

## Setup decisions (confirmed by the developer)

- **Landlord chosen in Setup:** Not by bidding and not dealt at random by the engine unless the setup says "Random".
- **Candidates:** The Landlord chooses from 5 Generals; each Peasant chooses from 3.

### Setup details (Claude's calls)

- **Order of choosing:** The Landlord chooses first, publicly, as Identity's Lord does. The Peasants then choose at the same time, from the pool less the Landlord's pick. This reuses Identity's `firstSeatId` and `laterDeal`.
- **Offline Setup:** A "Landlord" choice with two values: "You" (the human's seat) or "Random". Default: "You".
- **Online:** Players choose their side in the lobby, not through a room setting. See [2026-12-18-lobby-sides-design.md](2026-12-18-lobby-sides-design.md).
- **Stored games:** The server turns the Landlord member's side (its drawn seat) into `GameRules.landlordSeatId` at game start and stores it in the game's `rules`, so replays stay deterministic.
- **Lord Generals:** Dealt like any other General; their Lord skills show as inactive, as on any non-Lord seat.
- **Production:** Development builds only at first (`production: false`), like OKF. Turning it on is the developer's call.

## Goals

- **Playable mode:** `landlord` plays start to finish, offline and online, with any mix of humans and bots.
- **One registry entry:** Both setup screens list it with the Single General badge because of its registry entry, as the 2026-12-15 design intended.
- **Bots play all roles:** A Landlord bot and Peasant bots that use the right friend and foe, answer the reward prompt and decide Soar.
- **Readable table:** Role badges for Landlord and Peasant, the Landlord's two skills shown like any skill, and the victory window naming the winning side.

## Non-goals

- **No bidding:** The Landlord is chosen in Setup.
- **No God Generals:** The `god` pack is not in the mode's `packIds`.
- **No Hulao Gate yet:** It gets its own design next. Shared pieces are pulled out only when Hulao Gate shows what they are.
- **No change to Identity or Kingdom Wars behaviour.**

## Anti-goals

- **Rule logic in components:** The UI must ask the engine who may act and what the Landlord's skills do.
- **A central `if landlord` in shared code:** The mode's rules live in its own module; shared code only gains generic hooks if one is truly missing.
- **Breaking stored games:** New `GameRules` fields are optional, and an absent value keeps today's behaviour.

## Constraints

- **Layering:** Rules in `projects/content` (mode module and skills), the setup option in `GameRules` and the protocol, the server checks the room setup, the app renders. See `docs/architecture/`.
- **Engine roles are opaque:** `Seat.role` is a string the engine doesn't read, except that Lord skills are inert unless the role is `lord` (`seatGenerals.ts`). `landlord` and `peasant` therefore work with no engine change, and Lord skills are off as rule 5 wants.
- **Process:** The Soar and Domineer skill texts above are the rules spec. The builder uses the `add-general-skill` skill to classify their mechanics before writing them.

## Approaches considered

- **A. A `landlord` mode module of its own (chosen):** A new `modes/landlord.ts` beside `identity.ts`, reusing the common triggers, deck building and Identity's first-chooser deal.
  - **Trade-off:** A few new files, but Identity stays untouched and Hulao Gate can follow the same pattern.
- **B. A variant of Identity:** A flag inside `identity.ts`.
  - **Trade-off:** Fewer files, but Identity's deal, result and bots fill with `if landlord` branches, which `CLAUDE.md` rules out.
- **C. A team-mode framework first:** One framework for Landlord, Hulao Gate, 1 vs 1 and 3 vs 3.
  - **Trade-off:** Designed before a second example exists, so likely to guess wrong.

## Design

### Content: The mode

- **`projects/content/src/lib/modes/landlord.ts`:** `landlordMode: GameModeDefinition` with `id: 'landlord'`, `maxSeats` 3.
  - **Setup:** Refuses any seat count but 3 and any deck but `identity`. Picks the Landlord seat from `rules.landlordSeatId`, or with the seeded RNG when absent. Sets `role` on every seat and `roleRevealed: true` on all three.
  - **Deal:** The pool is Identity's (`identityPool`, which already leaves out God Generals and takes OKF when ticked). The Landlord is dealt 5 at random; the Peasants 3 each from the rest after the Landlord's pick, through `laterDeal`.
  - **Turn:** The Landlord's turn is first.
  - **Win:** `landlordResult(state)` returns `winningSide: 'landlord' | 'peasant'`, with the whole side in `winningSeatIds`.
- **Triggers:** The common ones Identity uses (judgment, discard on elimination, draw phase, spare deal, HP drop), plus:
  - **Landlord bonus:** On the Landlord's `GeneralsChosenEvent`: +1 max HP and HP, and the two Landlord skills added to the seat (`Seat.gainedSkills`, or the mode's own way if `gainedSkills` doesn't fit a seat-level grant).
  - **Peasant reward:** On a Peasant's `SeatEliminatedEvent` while the game goes on, the other Peasant gets the draw-2-or-recover-1 choice. Guozhan's Synergistic Partners reward asks the same question, so its prompt is reused if it fits. That prompt greys out "Recover 1 HP" at full HP, whereas Landlord skips the prompt, so reuse needs a small option or a sibling prompt.
- **Registry:** `MODE_REGISTRATIONS.landlord` with `style: 'single'`, `packIds: ['identity', 'okf']`, `defaultPackId: 'identity'`, `production: false`, `minSeats: 3`, `maxSeats: 3`.

### Content: Skills

- **`soar` and `domineer`:** Skill definitions in the content skill registry like any General's, flagged so they are never dealt as part of a General. Their texts are rule 3.

### Engine and protocol

- **`GameRules.landlordSeatId?: string`:** The seat that plays the Landlord. Absent means random. Only the Landlord mode reads it.
- **Online side choice:** The room has no Landlord setting. Members carry a side, and the server turns it into `landlordSeatId` at game start. See [2026-12-18-lobby-sides-design.md](2026-12-18-lobby-sides-design.md).

### Bots

- **Friend and foe:** Every role is public, so the bot's view treats the Landlord and the Peasants as two known sides. `isIdentityView` accepts only the four Identity roles, so the builder adds a Landlord view beside it, without changing Identity's policy.
- **Reward prompt:** Recover 1 HP at 1 or 2 HP, otherwise draw 2.
- **Soar:** Used when the judgment area holds Lightning or Indulgence (or another harmful delayed Tool) and the bot can spare 2 hand cards it values least.
- **General choice:** Bots rank candidates with the existing General values.

### App

- **Setup and mode picker:** The new mode appears from the registry. When it's chosen, a "Landlord" field ("You"/"Random") shows under the mode list in offline Setup. Online, the lobby sides replace it (see [2026-12-18-lobby-sides-design.md](2026-12-18-lobby-sides-design.md)).
- **Role badges:** "Landlord" and "Peasant" badges where Identity shows its role badges.
- **Victory window:** Names the winning side ("Landlord wins", "Peasants win").
- **Catalog:** English and Vietnamese (draft) entries for the mode name, roles, skills, the setup field and the result lines.
- **Rules page:** A short Landlord page in the rules wiki with rules 1 to 6, beside the Identity pages.

## Left to the builder

- **Granting the two skills:** Whether `gainedSkills` or a mode-level grant is the cleaner fit.
- **Reusing the reward prompt:** Whether Guozhan's partner reward prompt can be shared or needs a sibling.
- **Bot view hook:** How the bots learn the two sides without touching Identity's policy.
- **Tests:** Engine specs for setup (seat count, Landlord seat from rules and at random, candidate counts, HP bonus), both skills, the Peasant reward, both win conditions and `checkRoomSetup`; a simulator run of bot-only games; component specs for the new setup field.

## Open items

- **Hulao Gate:** Its own design next.
- **Production:** Turning the mode on for production is a separate decision.

## Changes during the build

- **Soar timing:** Soar asks at the end of the Prepare Phase, because the judgments are queued on entering the Judgment Phase.
- **Headlines:** The victory headlines are Title Case, to match Identity.
- **Rules page:** The Landlord rules pages is one entry at `/wiki/rules/other/landlord` in the Other Modes tab (moved out of Identity on 2026-12-21; see `2026-12-21-wiki-custom-modes-structure-design.md`).
- **Vietnamese:** The Vietnamese rules page uses "Chủ công".
- **Lobby guests:** Superseded: The online Landlord setting is gone, so the rules summary line no longer shows it. See [2026-12-18-lobby-sides-design.md](2026-12-18-lobby-sides-design.md).
- **Online Landlord setting:** Replaced by lobby sides. See [2026-12-18-lobby-sides-design.md](2026-12-18-lobby-sides-design.md).
