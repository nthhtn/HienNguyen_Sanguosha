# Lobby Sides Design

Status: Approved 2026-12-18. Implemented on branch `claude/single-general-play-modes-357743`.

Players choose their side in the online lobby, in place of the Landlord setting. Landlord uses it first, and Hulao Gate will reuse it.

## Intent

- **Why:** In an online Landlord game, the players decide among themselves who is Landlord, instead of the host's "Host or Random" setting deciding it.
- **Reuse:** Hulao Gate also pits one player against the rest, so the lobby piece is generic: A mode lists its sides, and the lobby, server and Start rule work from that list.

## Goals

- **Two columns:** For a mode with sides, the lobby shows one column per side ("Landlord", "Peasants") in place of the flat participant list.
- **Free moves:** Participants switch columns in the lobby. A column may hold more than its side needs; Start is disabled until every side has exactly its count.
- **Bots games too:** A Landlord game against bots opens the same lobby first. The human arranges the sides, then presses Start.
- **Random option:** The host can redeal everyone into the columns at random ("Shuffle Sides").

## Non-goals

- **Offline Setup:** Unchanged. It keeps its "You or Random" Landlord field (local screens stay as they are).
- **Other modes:** Guozhan and Identity lobbies stay as they are: no columns.
- **Seat order:** Seats are still drawn at random at game start. Sides only decide who has which role.
- **Hulao Gate itself:** Only the reusable piece is built now.

## User decisions (2026-12-18)

- **Bots games:** "Lobby first". A Landlord game vs bots opens the two-column lobby; the human arranges it, then presses Start.
- **Who moves whom:** "Self; host moves bots". Each person moves only themselves. The host also moves bots. In a bots game the one human counts as the host.
- **New arrivals:** "Side still short". A joining player or an added bot goes to the first side, in the mode's order, that has fewer members than it needs; when every side is full or over, the last side.
- **Random draw:** "Shuffle Sides button", for the host only, before Start.
- **Approach:** "A. Generic sides", declared by the mode.

## Approaches

- **A. Generic sides (chosen):**
  - The mode's registration lists its sides and the count each needs.
  - Every room member carries a side, saved with the room.
  - New commands set a side and shuffle the sides. Start checks the counts.
  - At start the mode turns sides into its own game rules.
  - **Trade-off:** More pieces now, but Hulao Gate only adds its own list.
- **B. Landlord player only:**
  - The room stores one Landlord player, and the columns are drawn from it.
  - **Trade-off:** Smaller, but it cannot show two people in the Landlord column, so "Start disabled until the counts match" has nothing to check. Hulao Gate would need its own copy.

## Design

### Content: Sides on the mode registration

- **Declaration:** `ModeRegistration` gains an optional `sides`:
  - `sides.list`: The sides in column order, each `{ id: string; count: number }`.
  - `sides.rules(seatsBySide: Record<string, readonly string[]>): Partial<GameRules>`: Turns the seats of each side into the mode's game rules.
- **Landlord:** `list` is `[{ id: 'landlord', count: 1 }, { id: 'peasant', count: 2 }]`. `rules` returns `{ landlordSeatId: seatsBySide.landlord[0] }`.
- **Engine:** Unchanged. `GameRules.landlordSeatId` keeps its meaning.
- **Check:** A registry unit test checks that the counts add up to the mode's fixed seat count (Landlord: min and max 3). Seat counts of modes with sides do not change, so there is no runtime check.

### Server and protocol

- **Member side:**
  - `RoomMember` and `RoomPlayerRecord` gain `side: string | null`. It is null in a mode without sides.
  - A migration adds `room_players.side text`.
  - `RoomMemberView` gains `side: string | null`.
- **Arrival:** `create`, `join`, `addBot` and `createSolo` give the new member a side by the arrival rule, in join order.
- **`lobby.setSide { playerId, side }`:**
  - The actor may move themselves, and the host may also move a bot.
  - Errors: `not_member`, `not_found`, `in_progress`, `not_host` (moving someone the actor may not move), `invalid_side` (the mode has no such side, or no sides).
- **`lobby.shuffleSides`:**
  - Host only (in a bots game, the human).
  - Shuffles the members into a random order, then gives each a side by the arrival rule. A full room therefore always ends with every side at its count. (My call.)
- **Mode change** (`lobby.setRules`):
  - To a mode with sides: Every member is redealt by the arrival rule in join order.
  - To a mode without sides: Every side is cleared.
- **Leaving:** When a member leaves or is removed, nobody else moves. Start becomes disabled until the sides are complete again.
- **Start:**
  - Besides `not_full`, a mode with sides refuses Start with `sides_unbalanced` until every side has exactly its count.
  - After `drawSeats`, the server groups the drawn seat ids (`seat-<i>`) by their members' sides and merges `sides.rules(...)` into the game rules. So the Landlord member's own seat becomes `landlordSeatId`.
- **After a game:** When the room returns to the lobby, every member keeps their side. (My call.)
- **Bots games** (`createSolo`):
  - For a mode with sides, the room is created with its bots and stays in the lobby instead of starting.
  - A bots game is the existing solo room (`visibility: 'solo'`, `hostPlayerId` null), which is always server-backed. The human counts as the host for `setSide` and `shuffleSides` by that visibility, the same way they can already start it. No new field is needed.
- **Removed:**
  - The room rule `landlord: 'host' | 'random'`: `LandlordChoice`, the `RoomRulesSchema.landlord` field, `rulesForSetup`'s Landlord default, and `landlordSeatFor`.
  - Its tests.
  - Nothing is stored anywhere yet, because PR 134 is not merged.
  - Offline Setup and the simulator never read this rule. They pass `landlordSeatId` directly and stay as they are.

### App: The lobby

- **Columns:**
  - For a mode with sides, the participant list becomes one column per side.
  - The header shows the side's name and its filled count, for example "Landlord 1/1" and "Peasants 1/2".
  - Each row keeps its icon, name, badges, Make Host and Remove buttons.
- **Move button:**
  - A row the viewer may move shows a button naming the target side: "Move to Peasants" or "Move to Landlord".
  - With more than two sides (later), it becomes a small menu of the other sides.
- **Shuffle Sides:** The host (in a bots game, the human) sees a "Shuffle Sides" button beside Add Bot.
- **Start:**
  - Disabled while the sides do not match.
  - Under it, a hint reads "The Landlord side needs 1 player and the Peasants 2". The hint is built from the side list.
- **Removed from the app:**
  - The Landlord Host/Random radios in the mode picker.
  - The Landlord fields of the Play vs Bots and Create Room dialogs.
  - The lobby's `setLandlord` and the guest summary's "Landlord: …" part.
- **Bots game:**
  - After Play vs Bots with Landlord, the app opens the room's lobby (the existing room page) instead of a running game.
  - That lobby shows the columns, the Move buttons, Shuffle Sides, Start and Leave. Add Bot does not show, because the room is already full. (My call.)
- **Text:**
  - English labels are in Title Case. Side names: "Landlord", "Peasants". The hint is sentence case.
  - Vietnamese is draft and sentence case: "Địa chủ", "Nông dân", "Chuyển sang Địa chủ" and "Chuyển sang Nông dân" (the Move labels), "Xáo phe".

## Left to the builder

- **Mode switch:** Whether the redeal on a mode change lives in `setRules` or in a helper shared with arrival.
- **Layout:** The columns' layout on a phone-width screen; they may stack.
- **Command shapes:** Exact protocol schema names, following the existing `lobby.*` commands.

## Open items

- **Hulao Gate:** Its sides and counts are decided in its own design.
