# Single General and Dual General setup — design

Date: 2026-12-15. Branch: `claude/god-generals-expansions-03239f`. Status: Implemented on branch `claude/single-dual-general-setup` (plan: `docs/superpowers/plans/2026-12-15-single-dual-general-setup.md`).

## Intent

- **Why:** Game Setup should speak the way players think about it. A game is either Single General (one General per player) or Dual General (a Main and a Deputy). More Single General modes are coming (1 vs 1, 3 vs 3, Hulao Gate), so the setup needs a place for them before they exist.
- **God Generals:** The eight God Generals (see the `2026-12-14-god-*-rules.md` specs) are in Identity's base pool today with no switch. They unbalance a game, so they become opt-in, and a rule decides who may be dealt one.
- **Both screens:** The offline Setup screen and the online mode picker (create-room, play-vs-bots and lobby dialogs) change together and share one source of truth.

## Terms

| English | Vietnamese | Maps to |
|---|---|---|
| Single General | Đơn tướng | Identity, and later 1 vs 1, 3 vs 3, Hulao Gate |
| Dual General | Song tướng | Kingdom Wars (mode `guozhan`) |
| OKF | Nhất Tướng Thành Danh | Add-on pack `okf` (English label stays "OKF") |
| God Generals | Thần tướng | New add-on pack `god` |

- **Vietnamese casing:** Given by the developer as written ("Nhất Tướng Thành Danh"); other new Vietnamese text follows the sentence-case rule in `CLAUDE.md` and starts as draft.
- **English casing:** Title Case for labels ("Single General", "Dual General", "God Generals").

## Goals

- **Style on every mode:** Each mode in the registry says whether it is Single General or Dual General.
- **One list of modes, each with a badge:** The radio list shows every mode or sub-mode with a badge (icon, color and words) naming its style, and a legend below the list explains the two badges.
- **God Generals as an add-on:** An opt-in checkbox for Single General modes only, off by default, development builds only (`production: false`, like OKF).
- **God deal rule:** In Identity, only the Traitor can be dealt God Generals.
- **Room for new modes:** Adding a Single General sub-mode later is one registry entry, and both screens pick it up.

## Non-goals

- **No new modes now:** 1 vs 1, 3 vs 3 and Hulao Gate are not built and not shown, not even disabled.
- **No God Generals in Dual General:** Kingdom Wars (and `guozhanPool`) stays as it is.
- **No God Generals in production:** The pack is development only until the developer says otherwise.
- **No change to Play vs Bots, Tutorial or the Game screen:** Only Setup and the mode picker change.

## Anti-goals

- **Hidden information leak:** The deal must not reveal who the Traitor is. Candidate lists stay private per seat, and a Traitor's list that sometimes holds a God General is no more revealing than a Lord's list.
- **Color-only meaning:** The two badges must be readable without color.
- **A second source of truth:** The UI must not hard-code which mode is Single General or Dual General.

## Constraints

- **Layering:** The deal rule lives in the engine content (`identity.ts`), the style in the content registry, the badge and legend in the Angular app. Components do not decide rules.
- **Protocol:** `ModeOffer` gains a style field, so the server and client stay in step. Old clients without it fall back to no badge.
- **Deploys:** Production servers still reject development-only packs through `checkRoomSetup`.

## Approaches considered

- **A. UI only:** Single and Dual as buttons mapped to `identity` and `guozhan`, sub-modes hard-coded in the UI.
  - **Trade-off:** Fewest files, but every new mode needs two UI edits and the server cannot tell which style a mode has.
- **B. A style on each registered mode (chosen):** `style: 'single' | 'dual'` on `ModeRegistration` and `ModeOffer`; the UI renders by that field.
  - **Trade-off:** Touches the protocol and the server, but a new mode is one registry line and both screens follow.
- **C. A two-step setup:** Choose Single or Dual first, then the mode.
  - **Trade-off:** Cleaner screen, one more click, and it still needs B's data. Not cheaper than B.
- **UI variant chosen by the developer:** A flat radio list (not grouped buttons) with a badge per mode and a legend, so a mixed list reads at a glance.

## Design

### Registry and protocol

- **`ModeRegistration.style`:** Required `'single' | 'dual'`. `identity` is `single`, `guozhan` is `dual`. The key is in `projects/content/src/lib/modes/registry.ts`.
- **`ModeOffer.style`:** Copied from the registration in `projects/protocol/src/rooms.ts` and filled by the server where it builds offers.
- **New pack `god`:** `{ id: 'god', deckId: 'identity', production: false, addOn: true }` in `PACKS`. `identity` mode's `packIds` becomes `['identity', 'okf', 'god']`. `guozhan` does not list it, so `checkRoomSetup` already rejects `god` there (`pack_not_accepted`).
- **God Generals carry `pack: 'god'`:** Their data records get it (the earlier removal of the field was for a wrong value, `mountain`). The wiki's `withAddOnGenerals` then hides them unless the pack is shown, and the Library follows `libraryAddOnPackIds`.

### Engine: dealing

- **Pool without God:** `identityPool` leaves out `god` Generals unless the pack is ticked; with it ticked the pool for Lord and other seats still excludes them.
- **Lord:** The Lord's candidates come from the pool without God, as today.
- **Traitor:** After the Lord has chosen, the Traitor is dealt first, 5 candidates drawn at random (seeded) from the pool without the Lord's pick, plus the God Generals. The number of God Generals among the 5 is random (0, 1 or more).
- **Everyone else:** Loyalists and Rebels are dealt next from the pool without God and without what the Traitor was dealt, 5 each (or 3 when the pool is short, as today).
- **`laterDeal`:** The structure that holds one pool for all later seats must carry an ordered list of deals (the Traitor's, then the rest) with a pool each. Roles are known when the deal is built, so the engine can pick the Traitor's seat.
- **Seat limits:** `identityMaxSeats` and `identityCandidateCounts` size the table from the pool without God, since only one seat can use them. With the pack ticked the limits equal the limits without it.
- **Redaction:** Candidate lists stay private as now; nothing new is published.

### Content and Library

- **Wiki and Library:** The God tab and the God Generals appear only where the pack is shown (development builds), as OKF does.
- **Guozhan:** `guozhanPool` already excludes `God`; no change.

### Offline Setup (`setup.ts`)

- **Mode list:** The deck radios become the mode list with badges (Identity: Single General, Kingdom Wars: Dual General) and the legend beneath.
- **Add-ons:** The checkboxes under the list belong to the chosen mode: "OKF" (Identity), "God Generals" (any mode whose style is `single`). A mode change drops ticks that no longer apply, as it does today.
- **Existing flag:** `FEATURE_FLAGS.identity` keeps working; the development-only gate on the add-ons is the pack's own `production` flag, not a new flag.

### Online (`mode-picker.ts`)

- **Same list:** The same badge and legend component is used by the create-room, play-vs-bots and lobby dialogs; it reads `ModeOffer.style`.
- **Add-ons:** Shown from `ModeOffer.packs` for the chosen mode, development-only ones only when the server offers them.

### Shared UI

- **Badge component:** A small standalone component showing an icon (one person, two persons), a color and the words. Single General is teal, Dual General is purple. These avoid the four Force colors and the God gold, and the colors are the builder's call if they clash with the theme.
- **Legend component:** A line under the list naming both badges and what they mean ("One General per player", "Two Generals per player, a Main and a Deputy"), always showing both even when only one style has a mode.
- **Catalog keys:** English and Vietnamese entries for the two style names, the two legend lines, the "God Generals" label and the changed OKF Vietnamese label. All Vietnamese text is draft.

## Left to the builder

- **Style field default:** Whether `ModeOffer.style` is optional on the wire for old clients, as long as the server always sends it.
- **Exact colors and icons:** Within the teal and purple direction.
- **Tests:** Update the counts and fixtures that assume God Generals in the base Identity pool; add engine specs for the three deals (Lord, Traitor, others) and for `checkRoomSetup` with `god`; add component specs for the badge, the legend and the add-on checkboxes in both screens.

## Open items after this change

- **Sub-modes:** Each of 1 vs 1, 3 vs 3 and Hulao Gate needs its own rules spec before it is registered.
- **God Generals in other Single General modes:** The pack is offered in all `single` modes, but its deal rule is only defined for Identity. A new Single General mode must state its own God rule or not accept the `god` pack.
- **Production:** Turning the pack on for production is a separate decision.

## Changes after review

- **No legend:** The developer judged the badges self-explanatory, so the legend component and its four messages were removed.
- **No deck hint:** The line "Which card distribution the game is dealt from." was removed from the offline Setup.
- **Label:** The offline Setup's "Deck" label is now "Mode" ("Chế độ").
- **Layout:** The mode radios sit one per line on both screens.
- **Expansion group:** The add-on checkboxes sit under an "Expansion" ("Mở rộng") label on both screens, shown only when the mode has any.
- **No Identity hint:** The line "Only the Lord's role is public, and the Lord chooses a General first." was removed from the offline Setup.
- **No explanatory lines:** The developer will not use them again, so these lines and their messages are gone from the offline Setup, the create-room and play-vs-bots dialogs and the lobby: the three "how it works" bullets, the subtitle ("Guozhan · you against computer opponents"), "You take the first seat…", "Each seat chooses from {n} Generals." and "The first seat to reveal a General draws 2 cards."
