# Frontend

How the Angular app in `projects/app` shows the game and sends the player's
choices to the engine. The guiding rule (CLAUDE.md): The UI renders state,
collects input and dispatches actions. It never decides what the rules allow.

## Shape of the app

A standalone-component Angular app (no NgModules), with Angular Material for
widgets and signals for reactive state.

```
projects/app/src/app/
  app.ts, app.routes.ts      shell: toolbar nav, Wiki menu, Art Sets link, Settings menu, music, lazy routes
  library/                   the Wiki's mode service, mode switch and the frame with pack tabs
  game.service.ts            the local application layer: one in-process game (see below)
  decision-timer.service.ts  per-decision countdowns for local games
  music.service.ts           background music and sound effects
  labels.ts                  names and formatting shared by every screen
  auth/                      Sign-in, sign-up, guest, forgot and reset password, the Continue with Google button, AuthService, requireSignIn
  online/                    Rooms, Lobby, the My Games list, chat, SocketService, RemoteGameService, OnlineGame
  profile/                   The Profile page: stats, History (My Games) and settings
  setup/                     the local Game Setup screen
  game-board/                the board, its dialogs and its view-model helpers
  tutorial/                  the Tutorial: lessons as data, the spotlight overlay, anchors, progress
  wiki/                      per-deck Generals and card pages, and the Rules pages, built from content data
  i18n/                      the message catalogs, the I18n service, the t pipe, Vietnamese review status
```

Routes ([app.routes.ts](../../projects/app/src/app/app.routes.ts)) are lazy so
the first bundle holds only the shell:

| Route | Screen |
|---|---|
| `/setup`, `/game` | Local Play vs Bots |
| `/play` | A guard that never renders; it redirects to `/game` when a local game is in progress, otherwise to `/setup` |
| `/rooms`, `/rooms/:id` | Open rooms, and a room's lobby and online game; behind `requireSignIn` |
| `/profile` | Stats, History (finished games) and settings; behind `requireSignIn`, with `?tab=history` or `?tab=settings`. `/my-games` redirects to the History tab |
| `/sign-in`, `/sign-up`, `/guest`, `/forgot-password`, `/reset-password` | Accounts. Sign In and Sign Up show Continue with Google when `/api/auth/providers` says it is on, and Sign In shows `?error=<code>` from a failed Google trip |
| `/wiki/...` | See "Wiki" below |
| `/tutorial` | Ten guided lessons in three tabs on the real board; offline only (see "Tutorial") |

The guard and the online pages import the engine and content code lazily, so
those stay out of the initial bundle.

## Dev scenarios

`/preview` lists named scenarios that open the real board (or a screen) in a prepared
situation, so a window can be checked without playing bot games. They live in
`projects/app/src/app/dev/` and exist only in dev builds: The production build
replaces `dev/dev-routes.ts` with `dev/dev-routes.prod.ts` (an empty list), so
the pages are not in the bundle.

- A board scenario (`scenario.ts`) has a `build(registry)` recipe that returns a
  real `GameState`, and `reaches(state)` saying whether that state is in the
  situation the title promises. The page loads it with
  `GameService.startFromState` and renders the real `GameBoard`; Reset builds it
  again from the same seed.
- A screen scenario renders a standalone component with fixture inputs (the Game
  Over cases).
- Recipes (`recipe.ts`) start a seeded game and edit its state directly (hands,
  HP, Equipment, phase), then let the engine run. They never decide rules.
- Every title, description and control label is a catalog key (`preview.<id>.title`, `.description`, `preview.param.*`), so the pages follow the language choice in the Settings menu. Option lists (seats, phases, cards) are named by the app's own helpers.
- To add one, add an entry to a group file in `dev/scenarios/` and list it in the
  group's test. `scenarios.spec.ts` builds every board scenario and fails, naming
  its id, if the window is no longer reached.

### Test game

`/preview/test-game` (`dev/test-game/`) starts a game against bots with the Generals and roles
named in its form, for any mode.

- **What is allowed:** `line-up.ts` asks `content` for each seat's pool and the table's roles, so only a line-up a real deal could produce is offered. A change that makes a pick illegal puts it back to Random.
- **How it starts:** `start-line-up.ts` creates a normal game, offers each seat its named Generals and resolves the engine's own `ChooseGeneralsAction`, so the mode's setup rules run. Identity's roles come from trying seeds until the deal matches.
- **The game:** `GameService.startFromState` on the real `GameBoard`, with Restart (same line-up, new shuffle) and Change Line-Up. The last line-up is kept in local storage (`dev.testLineUp`).

### Animation lab

`/preview/animations` plays every animation on the real board, one button each
(`dev/lab/`).

- A `LabAnimation` returns the clean table with real engine events
  appended (and the facts they record: HP, a revealed General, `chained`);
  `GameService.showState` shows it, so the playback director plays what is new.
- A **Play** first shows the clean table (so nothing carries over between plays), lets the
  board take it in, then shows the table with the events.
- It covers every `BEATS`
  kind and every sprite sheet (a test and a `Record<SpriteId, …>` fail when a new
  one has no entry), the Victory reveal (Game Over fixtures, with Replay), and links
  the Judgment popup and Compete result to their `/preview` scenarios, which are
  driven by real pending decisions.
- `GameService.stop()` stops bots and the decision
  clock, so a parked table does not move on.
- To add an animation, add an entry
  in `dev/lab/beat-animations.ts` or `sprite-animations.ts`.

## GameService: The local application layer

[game.service.ts](../../projects/app/src/app/game.service.ts) is the only place in
the app that calls `resolve`. It is a root-provided service that holds one
local game:

| Signal | Meaning |
|---|---|
| `state` | The **full**, unredacted `GameState`. Components render from `visibleState`, log included (it is redacted: Another seat's hidden skills read `'hidden'`), and must not bypass it; they read `state` only for public facts such as player names |
| `visibleState` | `redactStateForSeat(state, 'seat-0')`: What the player may see |
| `legalActions` | `getLegalActions` for the active seat, empty while a bot is to move |
| `activeSeatId` | `getActiveSeatId(state)`: Who must decide |
| `humanSeatId` | Always `seat-0` (`HUMAN_SEAT_ID`): The player's own seat, which the board is seen from |
| `botSeatIds`, `botThinkingSeatId` | Which seats are bots, and whose move is scheduled |
| `lastError`, `gameNumber` | Engine errors, and a counter that stops one game's bookkeeping leaking into the next |
| `offersNewGame` | `true` locally: The error banner offers New Game; `false` online |

Its methods are the whole write API: `startGame(seatCount, seed, names,
rules)`, `submit(action)`, `submitAll(actions)` (one move made of several
actions, such as a whole Discard Phase) and `clearError()`.
`startFromState(state)` (the Tutorial and the dev scenarios) plays on from a
prepared state.

What happens on a submit:

1. `resolve(state, action, ctx)` runs inside a `try`. A thrown error becomes
   `lastError`; the state is unchanged.
2. On success the new state replaces the old.
3. `scheduleBotIfDue()` looks at the next decider. If it is a bot, a timer
   asks the rule-based policy for an action from that seat's **redacted**
   state and the engine's legal actions, then submits it by the same path as a
   human move. The timer starts only once the board's playback has caught up
   (`PlaybackGate`), and waits `botDelayMs` (1500 ms, `BOT_THINK_MS` in `protocol`, shared with the server) after that, or
   `instantBotDelayMs` (1500 ms) at Instant speed, where playback takes no time
   and the bots set the pace.

Humans can never submit for a bot seat: `submit` ignores the call while a bot is
the active seat.

One member serves battle playback (see "Battle playback"):

- **`clockWaitsForPlayback`** is `true` for a local game (bots and clocks wait for the
  board, so playback never has to catch up) and `false` in `RemoteGameService`
  (the server clock never waits).

### Play vs Bots

The local game has one way to play: The human is always `seat-0`, every other
seat is a bot, and the board is always seen from seat 0. After the last move the
board keeps that view while playback shows the move, then Game Over.

A new local game starts with `judgmentNotice` on, so the judgment popup pauses
the game (see "Events become presentation"). Setup also offers the deck and,
from five seats, the first-reveal draw; both are stored in `state.rules`.

### Online: RemoteGameService

The server is authoritative for online rooms and for Play vs Bots from the
Rooms screen ([Backend](backend.md)).

- [remote-game.service.ts](../../projects/app/src/app/online/remote-game.service.ts)
  presents the same surface to the board, typed as `BoardGame`, a `Pick` of
  `GameService`.
- It keeps the latest `GameUpdate` from the room socket and turns
  it into the same signals (`visibleState`, `legalActions`, `activeSeatId`,
  `botSeatIds`, `judgmentSettled`), and `submit` sends `game.submit` instead of
  calling `resolve`.
- Previews still run on the received view with the local
  engine, since an effect preview needs no secret.

`OnlineGame` ([online-game.ts](../../projects/app/src/app/online/online-game.ts))
wraps the unchanged `GameBoard`.

- It provides `RemoteGameService` and
  `RemoteDecisionClock` in place of `GameService` and `DecisionTimer` for
  everything beneath it, so the board and its dialogs are shared, not copied.
- **`SocketService`** owns the connection: A `hello` with the protocol version,
  reconnection with growing delays, and a resync when the log it holds does not
  line up.
- The server never sends the RNG seed, so the client's copy of it is a
  placeholder that nothing draws from.

## Rendering the board

[game-board.ts](../../projects/app/src/app/game-board/game-board.ts) is the
board component. It renders from `visibleState` and nothing else. The pieces:

| Piece | Role |
|---|---|
| `round-table`, `table-layout` | Seat positions around the table |
| `seat-tile`, `seat-avatar`, `avatar-skills` | A seat: General art, HP, hand count, equipment, skill buttons |
| `hand-view`, `playing-card`, `card-art` | The viewer's cards |
| `action-list` | The buttons for what the engine says is legal (end phase, use skill) |
| `action-history-panel`, `discard-pile` | What has happened, and what has been discarded |
| `phase-indicator`, `game-over`, `victory-board` | Turn and result display (see "The Game Over window") |
| `general-selection` | The pre-game pick |
| `selection-roster`, `game-start-countdown` | Online only: Who has chosen their Generals (Choosing or Ready, from the redacted candidates' keys), and "Game starts in 3" while the server holds the first decision (`gameStartsAt`) |
| `decision-dock`, `decision-banner`, `minimize-button` | Hide a decision dialog to look at the board, with a banner to bring it back |
| `board-chat`, `chat-panel` (online) | Room chat beside the board |
| `rotate-prompt`, `small-screen-prompt`, `small-screen-notice` | Cover or annotate the board in a window too small to play (see "Responsive layout") |

### A Lord on the board

Only Kingdom Wars games with a Lord General show any of this. The board works out none of it.

- **Badge.** `app-lord-badge` ([lord-badge.ts](../../projects/app/src/app/game-board/lord-badge.ts)) marks a seat whose Main General carries `lord`: A pennant with the word on `seat-tile`, the pennant alone on `phone-seat-tile`, and the word in Seat Details. It is not Identity's role badge and never reads `seat.role`.
- **Selection hint.** General Selection tells the choosing seat alone that its Main pick may become the Lord.
- **Skill notes.** `skillNotes` and `notedSkillLines` ([seatSkills.ts](../../projects/content/src/lib/seatSkills.ts), in content) say what the game did to a seat's skills, from the viewer's own view. The General window and Seat Details show them as tags (`app-skill-states`):
  - **Strengthened:** The Five Tigers Banner reaches the skill, and its stronger text is shown. A text that only adds to the printed one stands beside it.
  - **Used:** Its one use of the game is spent. Only a skill that declares a `usedMark` has this tag.
  - **Lost:** The skill is greyed.
- **The strengthened skills** are listed under the skill that strengthens them (`app-strengthened-skills`), here and in the Wiki.
- **Playback.** `AllegianceChangedEvent` changes a seat's colours and icon in a beat of its own, and `SkillLostEvent` has one too. A Lord's reveal shows his Kingdom and new HP in the reveal's beat. A gained skill shows only once playback has caught up.
- **Action History.** Becoming the Lord, rejoining, becoming an Ambitionist, losing a skill, and a kept card that went to the bottom of the draw pile each have a line.
- **Game Over.** Columns read the final allegiance, so a member who outlived the Lord is in an Ambitionist column.

### Treasures

Only games whose deck holds a Treasure show any of this:

- **Fifth slot:** `shownSlots` ([equip-slots.ts](../../projects/app/src/app/game-board/equip-slots.ts)) adds the Treasure slot to the seat tiles and Seat Details when the seat has `underTreasure`. Other games keep four slots.
- **Hand row:** The viewer's cards under a Treasure follow the hand after a labelled divider, and play like hand cards. The hand count and the Discard window read the real hand.
- **The number on the Treasure:** Everyone sees how many cards lie under it. The wearer opens the list (`TreasureCardsDialog`) from that number, or from their own Seat Details on the phone board.
- **Worn abilities:** `action-list` has a button for each one ("Use Wooden Ox"); a General's skills stay on the avatar.
- **Action History:** A card put under a Treasure is named only for its owner. Other seats read that a card was put there.

### Responsive layout

[layout.service.ts](../../projects/app/src/app/layout.service.ts) (`Layout`) is the one place that decides the layout from the window size, never from the device. It sets `data-layout` on `<html>` for styles and exposes signals for code:

| Kind | Window | What changes |
|---|---|---|
| `large` | 1280 px wide and up, 600 px tall and up | The board's history tiles stay, seats at full size |
| `medium` | 900 to 1279 px wide, 600 px tall and up | The history folds into a slide-over panel (`panelAsOverlay`), seats scale with the seat count (`seatScale`) |
| `compact` | The installed app, landscape, under 900 x 600 but at least 760 x 340 px | The phone board (Part 2b of the phone app). Keeps the menu drawer and the slide-over panel. Only while the `phoneBoard` feature flag is on |
| `phone` | Anything smaller | Means "too small to play" (`canPlay` is false) |

- A game (local or online, General selection included) can be played at 900 x 600 px or more, or on the phone board (`compact`). Otherwise `small-screen-prompt` covers the board; a window that would be playable if turned (`fitsIfTurned`: A tablet held upright, or the installed app on an upright phone) gets `rotate-prompt` instead. The game keeps running underneath: Local games wait for the player, online games are server-paced.
- `small-screen-notice` sits beside Start Game, Create Room, Play With Bots, Join, Rejoin and the room Start, which are disabled when `canPlay` is false. Other pages (wiki, sign-in, Rooms list, My Games) stay usable on a phone.
- The viewport size and which overlay is open (navigation drawer or History panel, never both) are UI state only; the engine knows nothing of them.

Designs: [mobile landscape](../superpowers/specs/2026-11-03-mobile-landscape-design.md) (medium and large layouts stand) and [block play on phones](../superpowers/specs/2026-11-04-block-play-on-phones-design.md) (supersedes its phone parts).

### Installed app

The live site can be installed from Chrome on Android as a full-screen, landscape app (a web app manifest; no service worker, no APK).

- **Manifest:** [manifest.webmanifest](../../projects/app/public/manifest.webmanifest), linked from `index.html` with the theme colour. Its icons are masters in `projects/content/assets-src/ui/brand/` (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`), shipped at `/images/ui/brand/`. The server sends it as `application/manifest+json`.
- **Display mode:** `Layout.displayMode` is `fullscreen`, `standalone` (installed, status bar kept) or `browser`, read from `(display-mode: …)` media queries and followed while the page is open. `Layout.installed` is true for the first two.
- **Toolbar:** Play Offline (development builds), Play Online, the Wiki menu, Art Sets and Tutorial on the left; Preview (development builds), the art set button (`ArtSetButton`), the Settings menu (`SettingsMenu`: Battlefield, music, sound effects, playback speed, language) and the account on the right. On a phone the toolbar keeps the menu button, the title, Art Set and Settings, and the drawer lists the links and the account.
- **Device Info:** [device-info.ts](../../projects/app/src/app/device-info.ts) at `/device-info` shows the window size, display mode, orientation, layout and pixel ratio. It needs no sign-in and is the last link in the navigation drawer (not in the wide toolbar), since the installed app has no address bar.
- **Phone board flag:** `FeatureFlags.phoneBoard` is on in every build (`featureFlagsFor`); it stays as a switch. While it is off, `Layout` ignores the display mode for `kind` (`phoneBoardAllowed` is false) and no install hint shows.
- **Forcing a mode in dev:** `?display=fullscreen`, `?display=standalone` or `?display=browser` on any URL makes the tab act as that mode, kept in `sessionStorage` (`sgs.display`) until `?display=auto`. [display-mode-override.ts](../../projects/app/src/app/display-mode-override.ts) reads it through the `DISPLAY_MODE_OVERRIDE` token; a production build ignores it.
- **Install hint:** `app-install-hint` follows the "too small" sentence in `small-screen-notice` and `small-screen-prompt` when `Layout.installWouldHelp` is true (a browser tab on a touch screen, `Layout.coarsePointer`, whose screen the installed app could play on, held either way). It judges the screen's size, not the tab's, since a tab loses height to the address bar. [InstallPrompt](../../projects/app/src/app/install-prompt.service.ts) keeps Chrome's `beforeinstallprompt` event, which `App` starts listening for at once; while it has one, an Install App button opens Chrome's dialog, once.
- **Staying connected:** `SocketService` retries at once, from the first backoff delay, when the page becomes visible while it waits to reconnect. [ScreenWakeLock](../../projects/app/src/app/screen-wake-lock.service.ts) keeps the screen on while a game board is open and the game is not over, and asks again when the page comes back; `GameBoard` holds and releases it.

Design: [phone app](../superpowers/specs/2026-11-13-phone-app-design.md).

### Phone board

On the `compact` layout (the installed app on a landscape phone), `GameBoard` renders [PhoneBoard](../../projects/app/src/app/game-board/phone/phone-board.ts) instead of the round table. New components beside the web board, so the medium and large layouts cannot change:

- **Placement:** [phone-seat-layout.ts](../../projects/app/src/app/game-board/phone/phone-seat-layout.ts) puts opponents along the top, then down the sides from 9 seats (1, 2 or 2 per side), turn order running up the right, along the top and down the left. `phoneSizes` gives the bottom row (30% of the height, 104 to 124 px), tile heights and widths; a tile under 110 px is slim, never under 76 px.
- **Seat tile:** `PhoneSeatTile`: Name with up to 3 Judgment boxes, both Generals, HP and hand count with the chained mark, 4 Equipment boxes (5 in a game with Treasures). A slim tile drops the bot icon, shows only filled Judgment boxes and HP as numbers.
  - **Faces:** Each General is its face crop (`generalFaceUrl` in `content`), cut square by the asset pipeline from the portrait with the boxes in `projects/content/asset-crops-faces.json` (recipe `generals/faces`, which names its own box file; keys are `<art set>/<force>/<pinyin>` and a box is optional for any art set). A General with no crop, or a crop that fails to load, shows its portrait.
  - **HP:** One HP ramp icon per point of maximum HP (up to 8), lost points dark; a slim tile shows "♥ 3/4".
  - **Badges:** No Skills for one General and Form lie on that General; Face Down, No Skills for the seat and Dying (red) lie across both.
  - **Seat Details:** Every tile is one button; [SeatDetailsDialog](../../projects/app/src/app/game-board/phone/seat-details-dialog.ts) shows the seat from the visible state (a signal, so it follows the game): Generals with their skills, states, Equipment, Judgment and the cards under a General, each opening its existing info window. A hidden General shows only "Hidden".
- **Centre band:** `PhoneCentreBand` reuses `app-phase-indicator` and shows the newest Action History line, the turned-up cards, and Menu, History and (in an online game with chat) Chat buttons. The chat's open state and unread count live in `BoardChatState`, which `LobbyPage` provides; on the phone board `BoardChat` drops its floating button and its panel runs full height.
- **Bottom row:** The viewer's tile, `HandView` with `fit="overlap"` (`handStep`: cards overlap, never less than 44 px showing, then the row scrolls), and the action column with the viewer's usable skills above the board actions.
  - **Picking a card:** On the phone board a tap on a hand card only picks it (`HandView.picked` / `pickedId`); the card lifts with a gold outline and nothing is played. Its Play and Info ([HandCardActions](../../projects/app/src/app/game-board/hand-card-actions.ts), the same buttons tablets show on the card) appear at the top of the action column. Playing, choosing another action, or the card leaving the hand clears the pick.
  - **Action buttons:** 36 px tall, 13 px, one line; a cut label shows in full on a long press (`ActionList`'s `compact` input turns on its tooltips). The developer chose this over the 44 px tap rule (spec 3c).
- **Toolbar:** `PhoneBoard` calls `Layout.setBoardOpen`; while `Layout.toolbarHidden`, `App` drops the toolbar and `<html data-board="open">` sets the toolbar height to 0.
- **Sizes:** No text under 12 px, 14 px for names, numbers, card names and buttons, 44 px tap targets, nothing scaled (`seatScale` and `centreScale` are not used).
- **General picker:** On `compact`, `general-selection` sizes each card to the card area's height (a size container), so the art shows (about 85 px wide at 800 x 366); further cards scroll inside the area and Confirm stays on screen.
- **Windows:** Every game window is a Material dialog, and the short-screen dialog rule keeps each one on screen with its content scrolling. On `compact`, one block in `styles.scss` (`html[data-layout='compact'] .cdk-overlay-container`) makes every button at least 44 px (Material's button tokens and `min-height`), card names on cards in a window 14 px (12 px on small cards), and the selection panel keeps its buttons at the foot while its cards scroll. Trait chips are 12 px.
- **Game Over:** On `compact`, Game Over and the online result are one screen tall: a 28 px headline, the standings scrolling, New Game (or Play Again, Back to Lobby) fixed below them.
- **No thinking line:** The phone board does not show which bot is thinking.
- **Preview:** The `phone-4`, `phone-8` and `phone-12` scenarios at `/preview`, opened at a phone size with `?display=fullscreen`.

### Decisions become dialogs

A decision is state (`pendingResponse`, `pendingChoice`, `pendingSelection`,
`pendingArrangement`, or a Discard Phase owed). The board turns each into a
Material dialog with the same pattern:

```
computed  responseDue / choiceDue / selectionDue / arrangementDue / discardsDue
            └─ "the id of the pending decision the viewer owes", or null
effect    when the id changes: close the old dialog, open one for the new id
dialog    shows the question and the engine's own options;
          on close it returns the Action the engine offered
board     submit(action)
```

Each dialog opens **once per pending id**, and is closed if the decision is
settled some other way (a timeout, a bot). The dialogs are:

- `response-dialog` (answer a Sha with a Shan, pass).
- `choice-dialog` (take a card).
- `ask-dialog` (use a skill? Use or Don't).
- `selection-dialog` (pick cards or seats).
- `arrange-dialog`.
- `discard-dialog`.
- `targets-dialog`.
- `start-reveal-dialog` (the Start window: Tick hidden Generals to reveal, then Confirm).
  - **Reveal as Lord** is a tile of its own beside the Main General's, there only when the engine offers the `asLord` action. The two exclude each other.

Any decision dialog can be minimized. `DecisionDock` keeps the hidden dialog
open (so what the player picked survives) and shows a banner that brings it
back; it is presentation state only.

A dialog never constructs an action from its own logic. It is handed the
`Action` objects the engine listed (`getLegalActions`) and returns one of them.

### Events become presentation

The log is public and append-only, so the board derives presentation from it
without engine changes. Each of these is a pure function over `state.log` plus
a small effect that remembers how much of the log it has already shown, so
joining mid-game or starting a new game shows nothing old:

| Derived view | Function | Used for |
|---|---|---|
| Action History lines | `actionHistory(log, zones, players, seats)` | The history panel |
| Discard history | `discardHistory(log, pileId)` | The discard pile |
| Sounds | `soundsFor(events)` | Injure (injure-element for fire and thunder, else injure-hard for 2+ damage), heal, weapon, armor, mount |
| Seat animations | `damageEffectsFor(events)`, `chainEffectsFor(events)` | One sprite per damage event on the seat, and the chain when a seat turns chained; each plays once from a sheet (`SpriteEffect`, timing in `sprite-plan.ts`, sheets built by `scripts/build-assets.py`), never blocking playback |
| Compete popup | `competeResults(log, from, seats, players)` | The Compete result dialog |
| Judgment popup | `judgmentDescription` over `state.judgmentView` | The judgment dialog |

**The Stars in the Action History.** A card put among God Zhuge Liang's Stars is named only for its owner. Other seats read that a card was put there.

**Worked example, the Compete popup.** When a Compete resolves, the engine
logs two `CardShownEvent`s and an `AbilityUsedEvent` with outcome
`compete-won` or `compete-lost`.

- **`competeResults`** turns those into a
  `CompeteResult` (source General and skill, both players and cards, the number
  a card counts as when a skill changed it, winner, outcome text).
- A board effect queues each result and opens
  [compete-dialog.ts](../../projects/app/src/app/game-board/compete-dialog.ts)
  for it, one at a time, themed by the source seat's Force.
- The outcome wording
  ("Seat 0 can play one more Sha this turn…") comes from content's
  `competeOutcomeText`, so the UI holds no skill-specific text.
- The popup is a
  fixed sequence of beats ([beat-player.ts](../../projects/app/src/app/game-board/beat-player.ts)
  runs them, and shows each beat's end state at once under reduced motion):
  - The two players slide in each in their own Force with a VS badge (0 ms).
  - The cards are laid face down (800).
  - Both turn together (1500).
  - The winner is lit
    and the loser dimmed with a line such as "K beats 8" (2500).
  - The outcome
    appears (3400).
  - The sequence ends (4200).
- A 5 s countdown then closes it (5 s at the end of a Goddess Luo chain);
- A Goddess Luo chain keeps this one popup across its judgments:
  - Each judgment plays its sequence afresh (one `app-judgment-stage` per `description.key`).
  - A **Set Aside** row shows her cards, the card just judged joining it once its verdict has played.
  - Her "Judge again?" ask opens under the consequence, in the decision area, once the verdict has played;
    others see "{name} may judge again".
  there is no button to skip it.
- On a tie the challenged player is lit and the line says a tie
  counts as a loss for the challenger.
- It is a modal on each client, not an
  engine pause.

**The judgment popup** is the one presentation that is also a pause.

- When the
  `judgmentNotice` rule is on, the engine holds a settled judgment in
  `state.judgmentView` and offers `AcknowledgeJudgmentAction` to the first living
  human seat.
- `judgment-dialog.ts` hosts [judgment-stage.ts](../../projects/app/src/app/game-board/judgment-stage.ts),
  a fixed sequence:
  - The source (0 ms).
  - The rule line (500).
  - The card turning up (1000).
  - The decision area (from 2100, when a skill may change the card).
  - A check
    or cross for the judged seat (a good or bad verdict from content's
    `judgmentOutcome`, none when neutral).
  - The consequence (HP hearts popping, a
    phase struck through, or Lightning moving on, always with its sentence).
  - Then
    a 5 s countdown closes it, with no button to skip it; its timeout submits the
    acknowledgement.
- A skill that may change the card is asked **inside the popup**: The Ask and
  Selection dialogs are built from `AskPanel` and `SelectionPanel`, which the
  decision area reuses, and the board does not open those dialogs for a pending
  decision marked `judgmentChange` while the popup is open.
- Everyone else sees a
  waiting line.
- Each replacement closes the area, fans the old card out
  struck through (the last three stay in view), and opens it again for the next
  asker; the verdict waits for the last round.
- The pause lives in the engine, so
  it holds for every client and for replays; the dialog only shows it.

### Battle playback

The board does not jump to each new state. [playback/](../../projects/app/src/app/game-board/playback/)
replays the log's new events as paced beats, so a played card shows at the centre
with arrows to its targets, and HP changes when the damage lands. It replays recorded
facts only; the engine has already resolved everything, and the board never
decides a rule.

| Piece | Role |
|---|---|
| `PlaybackDirector` ([playback-director.ts](../../projects/app/src/app/game-board/playback/playback-director.ts)) | • Provided by the board; watches `visibleState`, queues the events past a cursor, plays one beat at a time on timers.<br>• Signals: `displayedState`, `current`, `idle`, `playedLogLength`, `centreStack`; `hold()` pauses it until the returned release is called |
| Beats ([beats.ts](../../projects/app/src/app/game-board/playback/beats.ts)) | • `BEATS`, a registry keyed by event kind: A `BeatVisual` (turn, phase, draw, play, pass, move, damage, heal, dying, saved, reveal, eliminated, ability, allegiance, skill lost).<br>• A beat's duration at Normal speed is not here: It is `BEAT_DURATION_MS` in the engine (`playbackTiming.ts`), shared with the server, which waits for the same animation (see [backend.md](backend.md)).<br>• A kind with no entry is a 0 ms beat.<br>• A new event gets a beat by adding an entry to both, not by editing the director.<br>• A pause of `BATCH_GAP_MS` follows the last beat of each update |
| Displayed state ([displayed-state.ts](../../projects/app/src/app/game-board/playback/displayed-state.ts)) | • `FOLDS`, also keyed by kind: Applies one event's recorded facts (HP, a card moving, a seat eliminated, a General revealed, an allegiance changed, a skill lost, turn, phase) to the state on show.<br>• Card faces and identities come from the latest visible state, faces only where the viewer may see them.<br>• No rules |
| Seat cues ([seat-cues.ts](../../projects/app/src/app/game-board/playback/seat-cues.ts)) | Pure: The beat on show becomes per-seat cues (impact, callout, spotlight) and the resolution centre (who is targeted) |
| Layer ([playback-layer.ts](../../projects/app/src/app/game-board/playback/playback-layer.ts)) | The overlay, for the beat on show only: A played card at the centre and white arrows to its targets, both faded out by the end of the beat; the caption and the turn banner. Nothing flies |
| `PlaybackGate` ([playback-gate.service.ts](../../projects/app/src/app/playback-gate.service.ts)) | A root signal, `idle`, written by the director. Local bots and `DecisionTimer` wait on it; it is idle when no board is on screen, so tests and the simulator never wait |

While beats play, the board renders `displayedState`, not `visibleState`.

- When
  the queue empties, `displayedState` is the real state again, so nothing the folds
  do not cover (a judgment, the pending decision) can drift.
- The first look at a
  game, a new game, or a reveal with nothing to replay plays nothing old.
- A new game is a log shorter than the cursor, or one whose event at the cursor
  is not the one queued there (a copy re-masked for other hidden skills still
  counts as the same).

**The centre outlives idle.** A response always comes in a later update, after
the director has gone idle, so `centreStack` (and with it the seat cues'
resolution centre, which says who a response involves) is not cleared on idle.

- Seats outside it are dimmed only during a play's own beat.
- The next
  non-response play replaces it, and a `TurnAdvancedEvent` or `PhaseChangedEvent`
  clears it.
- A new game clears it too.
- The layer does
  not follow it: The card and arrows it shows last only for their own beat.

**Faces.** A fold gives a landing card its face only where the viewer may see
it: A face-up zone (the engine's `isFaceUpZoneKind`), or a hidden zone the
latest visible state shows it face up in (the viewer's own hand). A card that is
public by the end of the queue is never shown in a hand the viewer could not see
into.

**What waits for playback.** The board's `legalActions` are empty until the
director is idle, so nothing can be played while the board is still catching up.

- Decision
  dialogs, Game Over and the judgment popup open once it is idle; the judgment
  popup then stays open through further playback until the judgment ends.
- **Locally**,
  a Compete popup holds the director while it is open.
- **Online** it does not hold:
  nothing the client does can pause the server's clock, so the popup closes early
  when the viewer owes a real decision, and none opens over one.
- `DecisionTimer`
  returns no decision until the gate is idle, so a local countdown starts only
  once the board has caught up.

**Catching up online.** Online the server paces bots and clocks by the animation
length of each batch, so a client normally plays everything at the chosen speed.
A client can still fall behind (a late joiner, a reconnect). [pace.ts](../../projects/app/src/app/game-board/playback/pace.ts) turns
the queue's total (at Normal) and the chosen speed into one divisor,
recomputed at every beat:

| Case | Rule |
|---|---|
| Local game | The speed factor alone; no catching up |
| Online | A backlog over `CAP_MS` (30 s, real time) is sped up until what is left fits; a batch the server paced is never that long |
| Instant | `Infinity`: Every duration is 0 |

Owing a decision no longer speeds the queue up: The clock starts after the animation, and a person may act at once without it.

**Speed.** `PlaybackSpeed` ([playback-speed.service.ts](../../projects/app/src/app/playback-speed.service.ts))
holds Slow, Normal, Fast or Instant (a factor of 0.5, 1, 2 or infinity).

- Animations and local bots both read it.
- The speed is a submenu of the toolbar's Settings menu (`SettingsMenu`),
  shown only with `FEATURE_FLAGS.playbackSettings` (development builds). Otherwise every game plays at Slow: No
  choice is stored, and reduced motion does not change it.
- The Compete and
  judgment popups keep their own timing and honour reduced motion separately.

**Passes.** A pass beat needs the engine's `ResponsePassedEvent`. The engine logs
it only under the `logPasses` rule and only for windows that set `announcePass`
(see [event-chain.md](event-chain.md)); without it the board plays nothing for a
pass.

### Resolution notices

A card or skill with a visible outcome gets a **Resolution Notice**: A centred, force-themed dialog laid
out like the Compete and Judgment popups (source, the seats involved, steps, cards, outcome), with a
countdown (5 seconds by default; a notice can ask for more: Harvest 1.5 seconds per participant, rounded up, from 3 to 7) at its foot.

- It closes itself: No button, no skip.
- Like the Compete popup, **locally**
  it blocks (the director holds playback from the beat that publishes it until it is dismissed, so no later
  beat, bot move or decision clock runs under it).
- **Online** the board does not hold: It is dropped when the viewer owes a decision. The server paces
  for it instead: `GameRunner` finds each finished resolution with the same `resolutionSpans` (in content) and adds the notice's
  time on screen (`noticeDurationMs`: entry plus countdown) to `playbackUntil`, so no bot moves and no new clock starts under it.

The `PlaybackDirector` finds each finished resolution while it plays the log
([`resolutionSpans.ts`](../../projects/content/src/lib/resolutionSpans.ts)):

- A span
  opens at a card's play, or a skill's announcement, whose id is in the content registry.
- It ends at the
  next play, phase or turn change, or when nothing is waiting on a decision.
- When the beat of the span's
  last event plays, the director asks `describeResolution` (content) for the notice's content and queues
  it in `notices` (and, locally, holds playback).
- The board opens the first as a `ResolutionNoticeDialog`
  and dismisses it when it has closed, which releases the hold when none is left.
- A first
  look, a reconnect or a late join publishes nothing for what already happened.

The content is built from the viewer's own redacted state, so a card the viewer may not see is a card
back. A resolution a Wuxie cancelled, or a card whose own response or popup already says what happened
(Sha, Wuxie, Duel, Peach Garden, Chains, Barbarians, Hail of Arrows, a judgment), has no notice.

### The Game Over window

`game-over` (local) and `OnlineResult` (online) both show
[victory-board.ts](../../projects/app/src/app/game-board/victory-board.ts)
(`app-victory-board`), a row of up to six columns: Wei, Shu, Wu, Qun, Winning
Ambitionist, Losing Ambitionist.

- A column exists only if a seat belongs to
  it.
- The pure `victoryColumns(seats, result, youSeatId)` in
  `victory-columns.ts` builds the view.
- Kingdom columns are filled from each
  seat's allegiance and printed Kingdom; `result.winningSeatIds` is read only to
  decide who won (the sole survivor, or a draw when it is empty) and to split
  the Ambitionists:
  - A seat's group is its Kingdom, unless its allegiance is `ambitionist`;
    a seat with no decided allegiance sits under its printed Kingdom;
  - Ambitionists form two groups, Winning Ambitionist (the seat is a winner and
    the Ambitionist side won) and Losing Ambitionist (every other Ambitionist);
  - The winning group is the winning Kingdom if one is set; otherwise, for a
    sole survivor, Winning Ambitionist if it is an Ambitionist, else its
    Kingdom; a draw has none;
  - The headline is one of four kinds: Kingdom wins, "{name} wins as the
    Ambitionist!", a lone survivor with no decided allegiance ("{name} wins!"),
    or a draw.

Each member row shows the avatar, name, a "You" tag (not for a viewer without a
seat), the Main and Deputy General names and Survived or Fallen.

- **The reveal** is timed, not blocking: Headline first, the columns one
  after another, then the winning column lights in its Force colour while the others
  dim (a draw lights none); reduced motion shows the end state at once.

The columns sit on two rows of equal-width cards:

- `cardsPerRow` puts
  `ceil(n / 2)` on the top row (3 is 2 + 1, 4 is 2 + 2, 5 is 3 + 2, 6 is 3 + 3),
  the shorter bottom row is centred, and one or two columns stay on one row.
- A
  card is capped at 354 px, or 320 px when three share the top row, so the board
  is at most 1080 px wide.
- By container query, at 700 px or narrower two per row,
  the winning column first, and at 460 px or narrower one per row.

How the window gets its seats:

- Locally the seats come from the full `state` (the game is over, so nothing is
  secret).
- Online they come from `lastGame.finalSeats`, which
  `RemoteGameService.ending` fills from the live final state; the finished
  online card is 1112 px wide (the 1080 px board plus padding), has no title of its own and lets the board supply
  the "Game Over" eyebrow.
- A stopped game (`broken` or `outdated`) has no
  result, so the card shows its stopped message and no columns.
- The server only sends the Generals because
  `redactStateForSeat` lifts them once a result exists.

### Identity mode in the local screens

The local Play vs Bots screens can play Identity. Online rooms are in the next section.

- **Mode follows the deck:** `modeForDeck(deck)` (content, `modes/index.ts`) maps the deck `identity` to `identityMode` and every other deck to `guozhanMode`. `GameService` keeps one engine context per game: It is set when a game starts (`modeForDeck(rules.deck)`) and restored from the state when one is loaded (a state with roles is Identity; see `identity-state.ts`).
- **Rules and seats:** `rulesFor` in `game.service.ts` leaves `firstRevealDraw` and `partnerReward` out of an Identity game. `maxSeatsFor(deck)` and `minSeatsFor(deck)` give the seat range of the deck's mode (Identity: 4 up to what its pool can deal), and Setup follows them.
- **Identity flag:** `FEATURE_FLAGS.identity` is on in every build since 2026-12-11, kept as a switch to turn Identity off in one line. Setup passes it to `DeckPicker` as `includeIdentity` (default false). The online dialogs do not use `DeckPicker`: They use `ModePicker` (see the "Identity mode online" section).
- **Hidden picks:** `redactStateForSeat` masks every other seat's General (id `hidden`), Kingdom (`hidden`) and HP (0) while a one-General selection runs; the Lord's pick is masked too until the game starts (see [rules engine](rules-engine.md)).
- **One-General selection:** [general-selection.ts](../../projects/app/src/app/game-board/general-selection.ts) turns the same cards into a single pick when no offered action has a Deputy.
  - It shows one slot and the General's printed HP, with no Kingdom and no swap.
  - The board shows a waiting line (`select.waitingFor`) for the other seats; nobody is shown the Lord's pick until the game starts.
  - The Action History says "chose their General" (`history.generalChosen`) for a seat that holds no Deputy.
- **Role badge:** `app-role-badge` ([role-badge.ts](../../projects/app/src/app/game-board/role-badge.ts)) sits on `seat-tile`, `phone-seat-tile`, `seat-details-dialog` and each member row of `victory-board`. It shows only the role the redacted view carries (the viewer's own, the Lord's and a dead seat's), named by `roleDisplayName` (keys `role.*`). A one-General seat renders one portrait.
- **Result columns:** An Identity result (one with `winningSide`) gets one column per side from `victoryColumns`: Lord side (Lord and Loyalists), Rebels and Traitor.
  - The whole winning side wins, its fallen members included.
  - Each seat's role comes from `FinalSeatView.role` (protocol), else from `GameResult.seatRoles`.
  - A seat with no known role is left out of the columns.
- **Role privacy:** The board shows only seat 0's own role and the Lord's. No other living seat's role is in the DOM, its attributes or the Action History (tests in `game-board.identity.spec.ts`).

### Identity mode online

Online rooms pick a mode and a content pack instead of a deck ([Backend](backend.md#modes-content-packs-and-the-production-gate)).

- **Offers:** `RoomsService.modes` is the `modes` of the last room list: What the server will host, with each mode's packs, default pack and seat limits. It is empty until a list arrives, so the lobby refreshes the list when it opens by link.
- **Mode picker:** `app-mode-picker` ([mode-picker.ts](../../projects/app/src/app/online/mode-picker.ts)) lists the offered modes and, under them, the packs the mode accepts. The pack group is hidden when only one pack is left.
  - A development-only mode or pack shows only with `FEATURE_FLAGS.identity`, the same flag as the local screens (the server gate is the other half). Since 2026-12-11 the server marks none, Identity included.
  - The models `modeId` and `packId` are two-way. `picked` fires one `{ modeId, packId }` for a click only, never for the fallback to a valid choice, so the lobby saves one change per pick.
  - `DeckPicker` stays for the local Setup.
- **Dialogs and lobby:** Create Room, Play vs Bots and the lobby use the picker. The seat range follows the chosen mode's limits and a mode change clamps the seat count. The Guozhan-only rows (Generals dealt, First Reveal Bonus) show for Guozhan alone.
  - **Requests:** A request for Guozhan with Kingdom Wars carries no mode fields, as before. Anything else sends `modeId` and `contentPackIds: [packId]`, with no `deck`.
  - **Lobby changes:** Every `lobby.setRules` carries the room's mode and packs, because leaving them out would reset the room to Guozhan with its default pack.
  - **Summary:** The lobby summary and the room list row name the mode and the pack (`lobby.setupSummary`, `roomSetupLabel`).
- **Playing under the room's mode:** `RemoteGameService` builds its engine context from the room's `modeId` (Guozhan before a room arrives or for an unknown mode), so previews run under it.
- **Selection online:** While the Lord chooses alone, the board shows the waiting line naming the Lord (`lordChoosing`); once the others choose together it shows the roster card. The board applies an update through its playback director, so a spec that sends an update sees the old state until playback runs: open the fixture on the state instead.
- **Result:** `OnlineResult` shows the Identity columns from `LastGame.finalSeats` (with `role`) like the local Game Over window.
### Describing decisions without knowing the rules

The engine's pending decisions are data, so the app has pure "describe"
modules that turn them into words and button labels:

- `response-description` (`describeResponse`).
- `choice-description`
  (`describeChoice`).
- `ability-description` (`describeAsk`,
  `describeSelection`, `describeArrangement`).

They read the state and content's display
helpers and return a view-model; components render it. These modules are where
UI wording lives, and they are unit-tested without Angular.

`GameService.previewEffect` lets the UI say what a pending effect *would*
really do once before-triggers apply (a Sha's damage capped by Silver Lion),
so the description matches the result. The engine computes it; the UI only
displays it.

### Theming by Force

`openForceDialog` opens any dialog with panel classes `force-dialog` and
`force-dialog-<Wei|Shu|Wu|Qun|none>`. `styles.scss` turns those into CSS
custom properties (`--force`, `--force-text`) and recolors the Material tokens,
so a dialog needs no per-Force code. A decision dialog is themed by the
deciding seat's Force; the Compete popup by the source General's.

### Art sets

A viewer chooses which art set the General portraits come from. Nothing about it reaches the engine, the server or other players.

- **Service:** `ArtSets` (`art-sets.service.ts`) holds the global set and per-General overrides as signals and stores them in `localStorage` (`art-set`, `art-set-overrides`). Stored values the catalog no longer supports are dropped on read, and blocked storage only means the choice is not remembered.
- **Choice:** `ArtSets.choice()` is an `ArtChoice`. Every portrait call site passes it to `generalSkinUrl` or `generalFaceUrl`: `SeatAvatar`, `SeatPortrait`, `CardArt` (with `skin`), `PhoneSeatTile`, `SeatDetailsDialog` and the Rules Wiki's `SceneSeat`.
- **Hulao Gate Lü Bu:** His two forms have portrait ids that are skin keys, not Generals (`hulao-lu-bu`, `hulao-lu-bu-enraged`, classic set only). `seatPortraitGeneralId` (`lubu-form.ts`) maps a seat to the id; `SeatAvatar`, `SeatPortrait`, `PhoneSeatTile`, `SeatDetailsDialog`, `GeneralInfoDialog` and `VictoryBoard` use it.
- **Fallback:** A set that lacks a General falls back to `classic`. A face comes only from the set that supplied the portrait, so a set with no face crop shows its portrait on the phone tile.
- **Picker:** `ArtSetsDialog`, a small popup with a global radio per set, its coverage as a fraction of Generals such as 63/66 Generals, four preview portraits, and a Browse All Art Sets link to the Art Sets page. It has no per General list, since one General's art is changed from its Wiki entry.
  - **Button:** `ArtSetButton` (`art-set-button.ts`), a palette button in the toolbar left of Settings, on wide screens and phones, opens it. The button is hidden while only one set ships. The button's check and the popup load after start-up, since they need the content package.
- **Page:** `WikiArtSets` (`/wiki/art-sets`), one tab per art set (the set's id in `?tab=`, an unknown value gives the first set). It exists even while only `classic` ships.
  - **Gallery:** `ArtSetGallery` shows one set: its coverage, description, a Use This Set button and the Generals it covers grouped by Force (a General's Force is the force folder of its skin, `generalSkinForce`). It only shows, so one General's art is changed from its Wiki entry.
  - **Entry points:** A top-level toolbar link, a drawer link, and the popup's Browse All Art Sets link. Art Sets has no mode switch: The sets are the same for every mode.
  - **Names:** `artGeneralName` gives a General's name by its base id, falling back to its Kingdom Wars name for the nine Generals that exist only there.
- **Tiles:** `GeneralArtChoices` draws all of one General's artwork: a tile per covering set, marked In Use and Pinned, a press pins the General to that set, and Follow Global Set clears the pin. It lives in the popup below.
- **Wiki entries:** `GeneralArtButton` ("Art Sets (n)") sits under the portrait of each Identity and Kingdom Wars General entry, only for a General with alternates, and opens `GeneralArtDialog` (a lazy import) with the same tiles at a larger size.
- **Tests:** `ART_SET_CATALOG_TOKEN` replaces the catalog, and `provideFakeArtSets()` (`art-sets.testing.ts`) supplies a second, partial set.

## Tutorial

`/tutorial` teaches a beginner ten short lessons, grouped into three tabs, on the real board, with a spotlight over the one control that matters. It lives in `projects/app/src/app/tutorial/`, is a lazy route behind its own `tutorial` feature flag (on in production, unlike offline play), and imports no dev code.

- **Lessons are data.** A `Lesson` (`tutorial-types.ts`) has an id, a `group`, title and summary keys, a seat count, a `build(registry)` that returns the starting `GameState` (made with the scenario kit's recipe), and a list of `Step`s.
  - The lessons are registered in `lessons/index.ts` and offered to the service through the `TUTORIAL_LESSONS` token, in list order.
  - **Basics:** `generals`, `allegiance`, `turn`, `sha-shan` and `damage`.
  - **Cards:** `equipment`, `tools` and `wuxie`.
  - **Special Effects:** `judgment` (Delayed Tools and Judgment) and `chains`.
  - A `Step` has a text key, an optional spotlight `target`, an optional `phone` variant (its own target and wording), a completion rule and optional scripted bot moves.
- **Completion rules.** Each step ends in one of three ways (`step-rules.ts`):
  - **next:** The beginner presses Next.
  - **action:** The beginner's own seat does one of the allowed `ActionPattern`s.
  - **state:** The game reaches a state.
- **Bots are scripted.** A `BotMove` picks from the legal actions the engine offers and never invents one. Each step has its own queue, and `nudgeBots()` asks the next bot to move.
- **Two layers keep the rail tight.**
  - **Rules layer:** `TutorialService` installs `TutorialHooks` on `GameService` (`allows`, `botMove`, `applied`), so the engine only ever receives actions the current step allows. Only seat 0's actions complete a step.
  - **Overlay layer:** `TutorialOverlay` draws four blocker boxes and a ring, so a click outside the hole does nothing.
  - **Above dialogs:** Dialogs open as popovers in the browser's top layer, where z-index ranks nothing. The overlay is a popover too (`TutorialTopLayer`) and goes to the top again whenever something is added to the CDK overlay container.
- **Staying out of the way.** The beginner can always see the board.
  - **Waiting:** While a step has nothing to do (a `state` step, the Judgment popup closing by itself, or the board playing an animation), the dim goes and the card shrinks to a small note (the ring stays on what to watch, such as the `judgment-result` part of the Judgment popup) (`isWaiting` in `step-rules.ts`).
  - **Minimize:** The card has a Minimize button. It drops the dim and the ring too and leaves a small Show Instructions button (with Exit, and Next on a Next step) in the bottom-left corner. It stays minimized through the lesson's next steps and opens again only on Show Instructions or when another lesson starts.
- **Settling.** A short settle (`SETTLE_MS`) plus the playback gate (`PlaybackGate.idle`) hold the next step until the board has finished animating.
- **Refusals reopen windows.** `GameService.refusals` counts actions the hooks refused. A board effect (`reopenOwedDialogs`) opens the Start, Discard or Response window again when the Tutorial refused what it closed on, so a wrong Confirm cannot leave a lesson stuck.
- **Anchors.** The directive `[appTutorialAnchor]` sets `data-tutorial`. Ids come from the `anchor.*` builders in `anchors.ts` (seat, hp, generals, hand, hand card, play button, end phase, phase indicator, discard pile, action history, target seat, a seat's equipment area, judgment area and chain badge, and the Start, Discard, Response, Judgment, pick (`choice-dialog`) and several-seats (`targets-dialog`) windows). `isAnchorId` validates them.
  - **Lists:** A `target` may list several ids (a card, then its Play button, then a seat in the menu); the ring goes to the first one on the page.
  - **Missing anchors:** A step with no anchor on screen shows as a centred card. The medium layout has no Discard Pile or Action History anchor.
  - **Zoom:** The viewer's own seat is shrunk with CSS `zoom`, and current browsers report such a rect in the element's own units. `anchor-rect.ts` probes the browser once and scales the rect back to screen units, so the ring sits on the seat.
  - **Dialogs:** A dialog carries one whole-window anchor on its host element. The host is a block (`style: 'display: block'`), since an inline host has no box and the spotlight would cover the whole screen.
  - **Menus:** A menu item can carry an anchor too (`pick-targets` is the Play menu's item that opens the Choose Targets window, beside Recast), since the dim blocks every click outside the ring.
- **Phone.** When `Layout.kind()` is `compact` the card and spotlight use each step's `phone` variant. The phone board has no Generals panel, so the Generals lesson uses phone wording. Its Discard Pile and Action History steps ring the History button (`anchor.historyButton()`), since both sit in the panel it opens.
- **Progress.** `progress.ts` keeps the finished lesson ids in `localStorage` (`tutorial.completed`). The list marks them done, and the finished panel offers the next lesson.
  - **Known ids:** Only ids in its `LESSON_IDS` list are read back, so a new lesson id is added there too.
- **Groups.** `lesson-groups.ts` holds `LESSON_GROUPS` (Basics, Cards, Special Effects) and the helpers `groupedLessons`, `doneCount` and `defaultGroupIndex`.
  - **Tabs:** The page shows one Material tab per group, labelled with the finished count ("Basics (3 of 5)").
  - **Default tab:** The first tab with an unfinished lesson, or the first when all are done.
  - **Back to Lessons:** Reopens the tab of the lesson just played (`TutorialService.lastGroup`).
  - **Next Lesson:** Follows list order across tabs.
  - **Narrow screens:** The tab row pages sideways, so every tab stays reachable.
- **Judgment popup.** The popup has no button, and a lesson runs no decision timers, so `DecisionTimer` still clocks a settled judgment during a lesson. Its timeout is the acknowledgement, which the step must allow (`AcknowledgeJudgmentAction`).
- **Staged hands.** `giveCopies` in the recipe moves a real card from the draw or discard pile and makes a copy when the deck has too few (the Wuxie lesson needs three of a card the deck holds once).
- **Page.** `TutorialPage` shows the lesson tabs, then the board and overlay while a lesson runs. Starting a lesson over a game in progress asks first (`TutorialReplaceDialog`), and leaving the page exits the Tutorial and discards its game.
- **Text.** Every visible string is a `tutorial.*` or `nav.*` key in both catalogs. The Vietnamese is draft.

### Adding a lesson

1. Write the rules of what it teaches, then the lesson file in `lessons/` (a `Lesson` constant).
2. Add the id to `LessonId` and `LESSON_IDS` (`progress.ts`), give it a `group`, and add the constant to `LESSONS`.
3. Add the `tutorial.*` keys to `i18n/en.ts` and `i18n/vi.ts`.
4. Add a spec that runs the lesson with `playLesson` (`lessons/play-lesson.testing.ts`). It fails with the step id when a scripted move or an allowed action is wrong.
5. Register the id in the `REGISTERED` list of `lessons.spec.ts`.

## State: What the UI may keep

| Kept by the UI | Kept only by the engine |
|---|---|
| Selected card, open dialogs, hover | Whether a play is legal |
| Which log index sounds and popups have reached | HP, hands, phase, turn, who is dying |
| Countdown seconds, music on/off (`localStorage`), playback speed | Who won |
| What playback has reached: The displayed state, current beat, queue | What the real state is |

`DecisionTimer` is UI state too, for local games:

- **The clock lives in the engine.** It says which clock a decision runs on and how long it has (`DECISION_SECONDS`):
  - A Wuxie: 15 s.
  - A dying Peach or other response: 20 s.
  - A skill's ask: 15 s.
  - A pick: 30 s.
  - An arrangement: 60 s.
  - The Start reveal: 20 s.
  - A discard: 30 s.
  - The General Selection: 300 s.
  - A whole Play Phase: 300 s.
  - A skill's decision to change a judgment: 15 s.
  - A settled judgment notice: 5 s.
  - The end of a judgment chain: 5 s.
- **A lead-in follows an animation.** A decision that follows an animation has a lead-in (`leadInMs`): Its countdown holds its full length and starts only when the animation has played (`startsInMs`).
- **Pausing and zero.** The timer pauses when the decision is not on screen. At zero it submits the UI's current pick or an engine-legal default (`defaultActionsFor`: No Response, the first option, End Phase).
- **Bots are never timed.**
- **Online,** the server owns the clock and `RemoteDecisionClock` only displays it, moved onto this device's time.

## Wiki

The Wiki holds Rules, Basic Cards, Equipment, Tools and Generals (in that order in the menu), reached from the toolbar's Wiki menu. Each page shows a mode switch, and the Generals and card pages a tab per pack of the mode: its own deck, then its expansion packs. The code calls it the Library (`library/`). Design: `docs/superpowers/specs/2026-12-11-navigation-bar-restructure-design.md`.

- **Packs and modes.** Which packs a mode accepts comes from `MODE_REGISTRATIONS` and `PACKS` in `content`. `LIBRARY_PACKS` in `library/library-mode.ts` adds only what the UI needs: each pack's address segment. `LIBRARY_REGISTRY` bundles both, so a test can add a pack.
- **A mode's packs.** Its own deck's pack (`defaultPackId`), then each expansion pack it accepts. A pack that is another mode's own deck is left out, even when the mode can be played with it: Guozhan shows no Identity tab. `LIBRARY_RULES_ROOT` gives each mode's Rules address.
- **Production rule.** A production build (`FEATURE_FLAGS.productionContent`) offers only the modes and packs whose registration is `production`; a development build offers all. The Wiki never reads `FEATURE_FLAGS.identity`.
- **Remembered mode.** `LibraryMode` keeps the mode in `localStorage` (`library-mode`, default `guozhan`). A stored mode the build does not offer reads as `guozhan` and is kept for a build that does. The Wiki menu links, and `/wiki` itself, open the remembered mode's pages.
- **Mode switch.** `LibraryModeSwitch` lists the offered modes (hidden with one) and remembers the one chosen. The Rules shell and `LibraryFrame` both use it.
- **Pack pages.** Each pack has its own pages, `/wiki/<pack>/...` (`/wiki/identity/...` and `/wiki/kingdom-wars/...`), each with `generals`, `basic`, `equipment` and `tools`, inside `LibraryFrame`.
  - **Frame.** The mode switch, then a tab per pack of the mode (hidden with one), then the page. A pack tab opens the same page in that pack and drops `?tab=`. A mode that accepts the current pack keeps the page; another opens the same page of its default pack.
  - **Mode of a pack page.** The remembered mode when it has the pack, else the first offered mode that does. A pack only one mode has makes that the remembered mode: `/wiki/identity/...` opens in Identity.
- The card pages share one component.
- The Identity
  Generals page and the Kingdom Wars Generals page are separate components, since
  a Kingdom Wars General is shown beside the Identity version it differs from.
- The
  older `/wiki/generals`-style addresses redirect to the Identity pages, and the
  former `/wiki/default/*`, `/wiki/dynasty-wars/*` and `/wiki/alternate/*` addresses to their renamed
  decks.
- `/wiki/rules/*` holds short hand-written Rules pages.
- **Rules of an add-on pack:**
  - Strategic Advantage and Formation each have a page: `/wiki/rules/strategic-advantage` and `/wiki/rules/formation`.
  - An entry in `RULES_PAGES` with a `pack` is listed only where the build offers that pack, and `packRulesOffered(<pack id>)` sends its address to the Overview elsewhere.
  - `GUOZHAN_OWN_PAGES` (in `wiki/rules/rules-mode.ts`) lists them too, so the mode switch sends Identity to its Overview.
  - The Allegiance section adds the exception a Lord makes only where the Formation pack is offered.
- **Identity rules:**
  - `/wiki/rules/identity/*` holds Identity's own Overview, Setup and Roles, Winning and Kills, and Lord Skills pages, beside the shared Turn, Attack, Judgment and Glossary. The Lord Skills page lists the nine skills with the deck's text, what each does in Identity and its film; the Identity General entry also offers a Play Preview on a Lord skill only.
  - The Rules shell shows the Wiki's mode switch while the build offers more than one mode, and opening a mode's Rules page makes it the remembered mode. The `identityRulesOffered` guard (in `library/library-mode.ts`) sends an Identity address to the Guozhan Overview when the Wiki does not offer Identity, by the same production rule as the switch.
  - `RulesMode` reads the address. On an Identity page, `RichText` shows a sentence's `<key>.identity` sibling when the catalog has one, and keeps a link to a shared page inside Identity. A shared page therefore has one copy of its components.
  - The role table is counted from `roleSet` in `content`, and a spec compares it with the mode.
- **Other Modes rules:**
  - The Rules switch has a third tab, Other Modes, while the build offers a custom mode (Identity must be offered too). Its index has one entry per mode, at `/wiki/rules/other/<slug>`; the bare `/wiki/rules/other` opens the first offered one.
  - An entry is one page that says how the mode differs from Identity, the basic mode, in sections with an On this page bar. Landlord's has Setup Differences, Rule Changes, Winning and Skills. Hulao Gate's has Setup, The Flip, The Allies, Winning and Skills. Turn, Attack, Judgment and Glossary stay in the Identity tab.
  - `CUSTOM_RULES_MODES` (in `wiki/rules/rules-pages.ts`) lists each mode's id, slug and label. The Library switch does not list these modes, because they reuse Identity's Generals and cards. The old `/wiki/rules/identity/landlord` address redirects to the Landlord entry.
  - **Adding a mode:** Add one `CUSTOM_RULES_MODES` entry, a page component under `wiki/rules/other/`, and a child route guarded by `customRulesOffered(id)`.
- The pages are generated
  from content (`wiki.ts` and `wikiKingdomWarsGenerals.ts` build entries from the
  data files and mark which skills are coded); rules text changes when a rule
  changes, so add the line to the matching page in `wiki/rules/`.

## Languages

English and Vietnamese. Every visible string is a catalog key:

- `i18n/en.ts` is the source (and ships in the main bundle) and `i18n/vi.ts` is a
  lazy chunk.
- The `I18n` service holds the current locale (remembered in
  `localStorage`) and exposes a `Translator`; templates use the `t` pipe, and
  services that cannot translate yet hand screens a `Msg` (a key and its
  parameters), resolved by the `tm` pipe so a language switch re-renders it.
- Card and General names, rules text and skill prose come from content's locale
  data (`projects/content/data/locales/vi`), not from the app's catalog.
- New
  Vietnamese text starts as a draft that displays like any other; a native
  speaker marks entries reviewed in `review.json`, and `npm run i18n:status`
  reports what is left.
- The casing rules for both languages are in CLAUDE.md.

## Conventions

- **Standalone components**, `inject()` for services, signals for state.
- **Visible text** goes through the catalogs and follows CLAUDE.md's casing rules: Title Case for names and
  short labels ("Start Game", "Discard Pile"), sentence case for anything that
  reads as a sentence ("Seat 1 used Sha (7 ♠) on Hing"), keywords keep their
  capitals (Forces, card names, General names, phases, HP). Vietnamese uses
  sentence case throughout. Ids are never shown
  raw: `labels.ts` turns `seat-0` into "Seat 0".
- **No rules in components.** If a component needs to know whether something
  is allowed, add a query to the engine or content and ask it.
- **Tests** run under Jest with `jest-preset-angular` in a jsdom environment
  (`jest.setup.app.ts`); the pure view-model modules are tested without
  TestBed, dialogs with a stubbed `MAT_DIALOG_DATA`.
