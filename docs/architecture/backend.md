# Backend

The game runs two ways today:

- **Local**: Play vs Bots from the Game Setup screen runs
  in one browser tab. `GameService` holds the state and runs the engine and
  bots in-process. Nothing is saved across a reload.
- **Server-authoritative**: Online rooms and Play vs Bots from the Rooms
  screen run on the Node server in `projects/server`. The server holds every
  game's full state, the browser only ever sees a redacted view, and a game
  survives a reload, a disconnect and a server restart.

This doc describes the second one: What each part is, how a move travels, and
what is deliberately not done yet. How it is hosted is in [Deployment](../deployment.md). The original design and its reasoning are in
`docs/superpowers/specs/2026-10-13-backend-multiplayer-design.md`; the server's
own how-to-run notes are in [projects/server/README.md](../../projects/server/README.md).

## Projects

```
 engine  <-  content  <-  bots
   ^           ^            ^
   +-----------+------------+--- server (Node) --+
                                                 +-- protocol (wire types and schemas)
   app (Angular) ---------------------------------+
```

| Project | Role | Framework |
|---|---|---|
| `projects/protocol` | • Every HTTP body and socket message as a TypeBox schema plus a TypeScript type, `PROTOCOL_VERSION`, and the shared limits and error codes.<br>• May import engine *types* (`Action`, `GameState`, `EngineEvent`, `GameRules`, `GameResult`); never server or database types.<br>• Its `public-api` is browser-safe, with the schemas behind `protocol/schemas`. | None |
| `projects/admin` | • The admin dashboard: A separate app that talks to `/api/admin/*`.<br>• Imports only the browser-safe `protocol` types; a lint rule enforces it. | Angular (plain CSS, no Material) |
| `projects/server` | The application layer, authoritative side: Accounts, rooms, the game runner, persistence, the socket. Imports `engine`, `content`, `bots` and `protocol`; nothing imports it. | Fastify, `ws`, Kysely on Postgres |

Database rows never cross the wire. `server/persistence` maps rows to domain
records, and `server/views` maps records and engine state to wire shapes.

## What runs where

| Concern | Browser | Server |
|---|---|---|
| Game state | Only the latest `SeatView` it was sent | The full `GameState` per running game |
| Rules | None | `resolve`, `getLegalActions`, the mode and content |
| Randomness | None | The seeded RNG; the seed never leaves the server |
| Seats | Shows "you are Seat 2" | Draws seats from the seed at start and binds each member to one |
| Bots | None | `ruleBasedPolicy` for bot seats, after the animation before them plus a 1.5 s thinking gap |
| Decision clocks | Displays the remaining time | Owns the clock; at zero it submits the engine's default |
| Dialogs, sounds, popups, history lines | Derived from the event log | Sends the log; nothing else |

The browser's `RemoteGameService` exposes the same surface the board reads from
`GameService` (the `BoardGame` type), so the board is the same component in
both cases. See [Frontend](frontend.md).

## Server modules

```
projects/server/src/
  http/          Fastify app: request guard (Origin check), session cookie, auth, room and game routes, GET /health (liveness, no auth)
                 and the static files (`staticFiles.ts`): Brotli or gzip for text, `ETag`/`Last-Modified` with `304`, `Range`, `Content-Length`,
                 and the cache policy (index.html `no-cache`, hashed build files immutable, images and audio one day); design in
                 `docs/superpowers/specs/2026-11-06-static-delivery-design.md`
  socket/        the WebSocket on /api/ws: upgrade and auth, hello, message routing, heartbeat
  auth/          AccountService, scrypt password hashing, tokens, rate limits
  rooms/         Room (lobby rules), RoomService (live rooms, host rules, restore), ChatService, serial queue
  game/          GameRunner, engine calls and replay hashing (engineGame), history
  admin/         AdminService (the admin login and its in-memory sessions) and the user rows for the dashboard
  profile/       ProfileService, `computeProfile` (the stats rules), seat results and their backfill
  views/         records and engine state to wire shapes
  persistence/   repository interfaces, in-memory and Postgres stores, migrations
  mail/          the Mailer interface (console implementation only)
  config.ts      PORT, HOST, DATABASE_URL, DATABASE_SSL, PUBLIC_ORIGIN, BUILD_ID, TRUST_PROXY, STATIC_DIR
```

## Accounts and sessions

Email and password sign-up, sign-in, sign-out and password reset
(`/api/auth/*`), plus **guests** (`/api/auth/guest`) who play without
registering. The session is an HttpOnly cookie holding a random token; only its
sha256 is stored. Registered sessions slide for 30 days, guest sessions for 7.
Only registered users can host an open room, see their **Profile** (stats, **My Games**, settings) and read a replay.

The HTTP API and the socket both require the request's `Origin` to equal
`PUBLIC_ORIGIN`, so the app must be opened at that origin (`localhost`, not
`127.0.0.1`, in development). Sign-up, guest, forgot-password and
reset-password are rate limited per IP, which needs `TRUST_PROXY` set correctly
behind a reverse proxy (the README explains the accepted values).

### Admin dashboard

A read-only dashboard for the owner: Every user, registered and guest, with their game stats. It is its own Angular app, `projects/admin`, completely apart from the game app, and the Node server serves it at `/admin`. The design is in `docs/superpowers/specs/2026-12-07-admin-dashboard-design.md`.

- **Switch:** `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH` (a scrypt hash from `npm run admin:hash`), both or neither. Without them the API routes are not registered and `/admin` answers 404.
- **Login:** `POST /api/admin/sign-in` checks the pair with `AdminService`. It is not a player account, and a player session never opens the admin routes.
- **Session:** A random token held in memory as its sha256, in an HttpOnly `sgs_admin` cookie (`SameSite=Strict`, path `/api/admin`). It lasts eight hours and is lost on a restart.
- **Routes:**
  - `POST /api/admin/sign-in` and `POST /api/admin/sign-out`.
  - `GET /api/admin/users`: Every user with their numbers.
  - `GET /api/admin/users/:id/profile?mode=all|solo|online`: One user's Profile stats, plus `byMode` and `allGenerals`.
  - `GET /api/admin/users/:id/games`: One user's finished games (History).
  - `GET /api/admin/general-names`: Every General's English and Vietnamese name and its classic portrait URL (`image`), by the id a seat result stores (`admin/generalNames.ts`). The admin app has no game content, so the server supplies them.
  - `GET /api/admin/generals?mode=all|solo|online`: Every General a human played, across all users: Players (distinct users), Games, Wins, Losses and Win Rate.
  - `GET /api/admin/modes?mode=all|solo|online`: Every game mode (the deck), across all users: Games (distinct finished games), Players, Wins, Losses and Win Rate.
  - **Ids:** An unknown or malformed `:id` answers 404 `not_found`. A bad `mode` answers 400.
- **Rate limits:** `adminSignInPerIp` and `adminSignInPerUsername` in `auth/rateLimits.ts`.
- **Users list:** Two reads, grouped in code, never a query per user.
  - **Counts:** `UserRepository.listWithStats` gives every user's games, wins, losses and eliminations in one grouped query.
  - **Extras:** `GameRepository.listAllSeatResults` gives the rows for Solo Games, Online Games and the streaks, which use the Profile's `computeStreak`.
  - **Mapper:** `toAdminUserRow` builds the wire's `AdminUserRow` and never carries the password hash.
- **Totals:** `computeGeneralTotals` and `computeModeTotals` (`profile/stats.ts`) aggregate every human seat result with the Profile's win and loss rules and the same Solo and Online filter. `AdminService.generalTotals` and `modeTotals` read the rows with `listAllSeatResults`.
- **Detail stats:** `computeAdminProfile` is `computeProfile` plus `computeBreakdowns` (`profile/stats.ts`), so the user page never disagrees with a player's own Profile.
  - **By Game Mode:** A record per deck. `ProfileGameRow.deck` is the stored `rules.deck`, or null, and a null reads as the default deck through `deckIdOf`.
  - **By General:** Every General played, main or deputy, not capped at 10.
  - **History:** `toAdminGames` joins a user's finished games with their seat results. It carries no email and no other player's id, and no replay link.
- **Stats:** Win rate is `wins / (wins + losses)`, as on the Profile. Guests the server has purged for being idle are not listed.
- **Admin app:** `projects/admin`, a separate Angular project with its own entry page, shell, plain CSS and English and Vietnamese catalogs (Vietnamese by default).
  - **Shares only:** The API and the browser-safe `protocol` types. A lint rule (`eslint.config.js`) blocks imports of `content`, `engine`, `bots`, Angular Material and any file of the game app.
  - **Screens:** The user list at `/admin/`, a page per user at `/admin/users/<id>`, and the Generals and Modes pages at `/admin/generals` and `/admin/modes`, routed by a small Angular router under the `/admin/` base. A nav in the title bar (Users, Generals, Modes) shows when signed in.
  - **Title bar:** A dark brand bar that stays at the top while scrolling: The name with a small mark, the nav as pills, and the language switch and Sign Out in the same style (the `--bar-*` tokens in `styles.css`).
  - **Generals page:** A picture and name, Mode (from the id's `kingdomWars:` prefix), Players, Games, Wins, Losses and Win Rate, sortable, with the All, Solo and Online filter. Only Generals a human played are listed, and `kingdomWars:x` and `x` are separate rows.
  - **Modes page:** One row per mode, sortable, with the same filter. Wins and losses count human seat results, so a game with several humans adds several; a note on the page says so.
  - **Pictures:** The admin dashboard shows a General only with its classic art, whichever art set a player chose in the game. The server makes the URL with the game's own `generalSkinUrl` and sends it in the names. The files are the game's, served from the same origin as `/admin`, and the admin dev server forwards `/images` to the game's dev server. A General with no picture, or one that fails to load, shows its name alone.
  - **List:** A sortable table (15 columns) with a kind filter, 20 users per page with a pager (Previous, Next, page numbers and a range). The card is as tall as 20 rows, so the pager stays at its bottom edge. A new sort or filter returns to page 1. A click on a row, or Enter or Space on it, opens the user's page, and the name is a real link that opens in a new browser tab.
  - **User page:** A Back link, the user's name, kind and email, then a Stats section (with the All, Solo and Online filter) and a History section on the same page. The filter applies to the stats only.
  - **Shared state:** A root `Directory` service holds the users and the General names, so Back shows the list at once. A user not in the list shows "User not found" and makes no requests.
  - **Expired session:** An API call that answers `not_signed_in` (the session ended after eight hours, or the server restarted and forgot it) sends the app back to the sign-in form, empties the `Directory` and keeps the URL, so signing in again shows the same page.
  - **Direct links:** The server already serves the admin `index.html` for any path under `/admin`, so a user's URL can be opened or reloaded. Signed out, it shows the sign-in form first, then the page.
  - **Build:** `npm run build:admin` writes `dist/admin/browser`. `npm run admin:web` serves it on port 4202 in development, with `/api` proxied to the API server.
- **Served at `/admin`:** `ADMIN_STATIC_DIR` is the build folder.
  - **On:** The server serves it, with `index.html` for a deep link, only when the admin is configured and the folder is set (`http/app.ts`, `createStaticHandler` with a `/admin` prefix).
  - **Off:** Otherwise `/admin` and everything under it answers 404 `not_found`, never the game app. `/administrator` and `/admin.html` are not under `/admin`.
  - **Same origin:** The cookie, the Origin check and the rate limits work as for the game.

### Google sign-in

Continue with Google, a server-side authorization code flow with PKCE. The design is in
`docs/superpowers/specs/2026-11-27-google-signin-design.md`.

- **Switch:** `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, both or neither. Without them `GET /api/auth/providers` answers `{ google: false }` and the two Google routes answer 404.
- **Start:** `GET /api/auth/google/start` keeps a state, a nonce and a PKCE verifier in a short-lived HttpOnly cookie (`sgs_oauth`) and redirects to Google.
- **Callback:** `GET /api/auth/google/callback` checks the state, exchanges the code server to server (`auth/google.ts`), checks the ID token's issuer, audience, expiry, nonce and verified email, and signs the player in.
- **Failures:** Every failure redirects to `/sign-in?error=<code>` (`google_failed`, `google_cancelled`, `google_unverified`, `google_email_in_use`), keeping the original return URL.
- **Rules** (`AccountService.signInWithGoogle`):
  - **Known Google id:** Signs in as its user.
  - **Email of a password account:** Refused. Nothing is linked, and nothing about that account changes.
  - **Otherwise:** A registered user is created with a verified email, no password and the Google name, plus an `identities` row.
- **No password:** A Google-created account has a null `password_hash`. Password sign-in never matches it. `Me.hasPassword` tells the page, and `POST /api/me/password` then sets a first password without a current one.

## Rooms and the socket

- An **open** room is listed, and anyone signed in can join while it has space.
- A **solo** room is unlisted and holds one person against bots; it backs Play vs Bots.
- Names are unique within a room.
  - A bot's stored name is `[Bot] <English name>` with a `botNameId` (see content's bot names).
  - A person's name may not start with `[Bot]`.
- The lobby holds the members, the seat count and the rules (`GameRules`).
  - A room carries `{ modeId, contentPackIds, rules }`: The host chooses the mode and its content pack, and the engine rules (`GameRules`) come from them. See [Modes, content packs and the production gate](#modes-content-packs-and-the-production-gate).
  - First Reveal Bonus is not a choice: `rulesForSetup` (`rooms/setup.ts`) turns `firstRevealDraw` on from `FIRST_REVEAL_MIN_SEATS` (5) seats for Guozhan and leaves it off below, whatever the client asked. Identity never gets it.
  - When the game starts the server adds `judgmentNotice`, `logPasses` and `partnerReward`, which a stored game keeps so it replays the same.
- **Seats are drawn at random from the game seed when the host starts** (`drawSeats`), so join order gives no position.

`RoomService` keeps live rooms in memory and writes every change through to
Postgres. Each room runs its inputs one at a time through a serial queue
(`rooms/serialQueue.ts`), so a room never handles two messages at once. A room
that sees no activity for 30 minutes closes.

A browser opens one socket per room screen, and its first message must be
`hello { protocolVersion, roomId }`; a mismatched `PROTOCOL_VERSION` is refused
and the client asks the player to reload. A second connection for the same
member replaces the first.

| Direction | Messages |
|---|---|
| Client to server | `lobby.addBot`, `lobby.removePlayer`, `lobby.setRules`, `lobby.makeHost`, `lobby.start`, `room.leave`, `game.submit`, `game.resync`, `chat.send` |
| Server to client | `welcome` (the room, the running game with its full log, recent chat), `room.updated`, `game.update`, `chat.message`, `room.left`, `replaced`, `ack`, `error` |

Every client message carries a `reqId` that the server echoes in its `ack` or
`error`.

## One online move

```
 click ("Play Sha on Seat 1")
   |
   v
 component -- takes the Action from legalActions --> RemoteGameService.submit
   |  socket: game.submit { actions }
   v
 Room (serial queue) --> GameRunner.submit(seat, actions)
   1. the seat is the active seat (getActiveSeatId) and the action is one the engine offered (isOfferedAction)
   2. next = resolve(state, action, ctx)         throws on an illegal action
   3. persist the action with the sha256 of the new state
   4. publish a GameUpdate to every member, each through its own seat's view
   5. reschedule the clock, or the bot's move, for the next decider
```

A `GameUpdate` carries the seat's `SeatView`, its legal actions (empty unless
it must act now), the new events, the running clock and a `paused` flag. The
client keeps its own log: If `logFrom` does not line up with what it holds it
sends `game.resync`, and the server answers with the whole log.

### Visibility

`SeatView` is `redactStateForSeat` minus two fields:

- **`rng`:** It holds the seed.
- **`log`:** It travels separately as `events`, each slice masked by
  `redactEventsForSeat`.

Card ids are opaque, so neither a masked card nor the draw-pile order can be
read from ids:

- **After the shuffle:** `card-<position>`.
- **After a reshuffle:** `r<counter>-<position>`.

`projects/sim/src/leaks.ts` checks views, the log and reshuffles over simulated
games.

## The game runner

`GameRunner` ([gameRunner.ts](../../projects/server/src/game/gameRunner.ts)) is
the only code that changes a running game's state. It owns:

- **The decision clock.** It asks the engine what each human must decide
  (`describeDecision`) and keeps the budgets (`switchClock`, `expireClock`).
  At zero it submits `defaultActionsFor`, the same default the local timer uses.
- **Bots.** A bot seat moves after the animation of what just happened plus
  `BOT_DELAY_MS` (`BOT_THINK_MS`, 1.5 s of thinking), using the rule-based
  policy over that seat's redacted view.
- **Playback pacing.** The server cannot see a client's screen, so it works out
  how long each commit's events take to play from the engine's shared beat
  durations (`batchPlaybackMs`, `playbackTiming.ts`) at Slow speed, and keeps
  `playbackUntil`. A batch that arrives while one is playing queues behind it.
  A bot's move, and a person's *new* decision clock (as its `leadInMs`), wait
  until `playbackUntil`; a person may still act at once. It overlaps the start
  hold and the judgment lead-in (the larger wins, never the sum). A runner
  restored mid-game starts with nothing to wait for. `pacePlayback: false`
  (runner options, `RoomService` deps) turns it off for tests.
- **General Selection.** Every seat that still has candidates may choose, in any order, so people choose at the same time.
  - **Staleness:** A General choice is judged against the current state, never refused as stale because another seat's choice landed first (one that arrives after the game began is stale).
  - **Shared clock:** Every human runs on one shared 300 s clock (`selection:all`), sent to each seat as its own, which a bot's instant pick does not pause.
  - **Identity Lord stage:** The Lord chooses alone first, on its own clock (`selection:first`, while the selection has a `firstSeatId`).
    - The other seats then get a full `selection:all` clock, and a Lord who timed out does not leave them without time.
    - A seat that is not the Lord's cannot submit during the Lord's stage (`not_your_turn`).
  - **Bots:** A bot-played seat chooses at once, with no move delay.
  - **Defaults at zero:** Each seat still choosing is defaulted (source `timeout`, not counted towards takeover).
  - **Start hold:** After the last choice the first decision is held `GAME_START_LEAD_IN_MS` (3 s).
    - No actions are offered or accepted, no bot moves, the first clock's `startsAt` is the end of the hold, and a wake-up republishes when it ends.
    - `startHoldMs` (runner options, `RoomService` deps) overrides the length; tests pass 0.
    - The hold is not persisted.
  - **Retry:** A move that cannot be stored is retried after at least `max(botDelayMs, 1 s)`.
- **Away seats.** A human who disconnects keeps their clock running. After 60 s
  away, or two timeouts in a row while away, an open room's seat is **taken
  over** by a bot, and the player takes it back on return. A player who leaves
  the room is replaced by a bot to the end. A solo game instead **pauses**
  while its player is away.
- **The judgment notice.** While a judgment waits to be closed, a bot never
  closes it as long as a person controls any seat. Only a person's Continue or the
  5 s notice clock (5 s `chainEnd` at the end of a Goddess Luo chain) moves it on, and that timeout does not count towards the
  away rule. Both this clock and a judgment-change decision's 20 s clock start
  after a lead-in (below), and a bot that may change a judgment waits for the
  same lead-in while a person is at the table; with none, every lead-in is 0.
- **Clock lead-in.** `GameClockView` carries `startsAt` beside `endsAt`: The
  moment the countdown starts, after the judgment animation the decision follows
  (the card turning up, a replacement's swap, the verdict). Until then the clock
  shows its full length. The lead-ins are fixed constants the app and the server
  share (`JUDGMENT_LEAD_IN_MS` in the engine). Adding `startsAt` moved
  `PROTOCOL_VERSION` to 3.

Guests reclaim a seat only through their session cookie; if the cookie is lost,
the seat stays with the bot.

## Persistence and restore

Games are **event-sourced**. A game is stored as its seed, its setup and the
ordered `game_actions`, each tagged with who made it (`human`, `bot`,
`timeout`, `takeover`) and the sha256 of the state after it (computed over
JSON with sorted keys, so Postgres `jsonb` key order cannot change it).
`games.build_id` records which build the game started on.

On start the server rebuilds each running game by replaying its log:

- The **same build** replays it as stored;
- **another build** checks every hash, and a game whose hash differs stops with
  outcome `outdated` ("This game can't continue after an update").

An engine error during play stops the game with outcome `broken`. Registered
users can read a finished game's actions at `/api/games/:id/replay` for
debugging; there is no replay viewer in the app.

Postgres tables (migrations in `persistence/migrations`): `users`, `sessions`,
`password_reset_tokens`, `rooms`, `room_players`, `games`, `game_actions`,
`chat_messages` and `game_seat_results`.

- **Without `DATABASE_URL`:** The server uses an in-memory store and forgets
  everything on restart. That is for local runs only.
- **In production:** It requires `DATABASE_URL` and an `https` `PUBLIC_ORIGIN`.
- **Lost connections:** `createDb` handles the errors of connections in use as
  well as idle ones, and closes a connection whose query gets no answer in 30 s.
  At start, `retryWhileUnreachable` waits for the database for up to 5 minutes.
- **Lost answers:** A move can be stored although its answer was lost. The next
  append is then stale, so the `GameRunner` reads the stored moves back and goes
  on from them.
- **Tests:** One repository contract suite runs against both stores
  (`npm run test:db`).

### The finished game and `LastGame.finalSeats`

When a game ends, the room keeps `lastGame` (game id, outcome, `result`, the
seats' names) for the lobby that follows. `LastGame.finalSeats` is:

- **Shape:** A required list of `FinalSeatView` (seat, both Generals, printed
  Kingdom, allegiance, eliminated, `role`). `role` is the seat's Identity role,
  public once the game is over, and `null` in Guozhan.
- **Source:** Built by the protocol's `finalSeatViews(state)` from the **full**
  final state on the server, so every member can show who was on which side
  whatever their own seat could see.
- **Storage:** Held in memory with the room. What each human seat came to is
  also written to Postgres as seat results (see [Profile](#profile)). It is
  `[]` for a `broken` or `outdated` game, which has no seat results.
- **Versioning:** Adding it moved `PROTOCOL_VERSION` to 2; an older tab is asked
  to reload.
- **Identity:** An Identity game writes no seat results, so it stays outside the
  profile stats (a later stage decides how roles count). `backfillSeatResults`
  skips Identity games.

## Modes, content packs and the production gate

A room is set up along three separate axes (the Identity design spec, "Modes, content packs and variants"):

- **Mode:** The rules and the win condition (`guozhan`, `identity`).
- **Content pack:** The cards and Generals dealt (`kingdomWars`, `identity`). A pack names its engine deck.
- **Variant:** A rule option inside a mode (`rules`). None is built yet.

How they are registered and checked:

- **Registries:** `MODE_REGISTRATIONS` and `PACKS` in `content` (`modes/registry.ts`). A mode lists the packs it accepts, its default pack, its seat limits and whether it may run in production. Guozhan accepts both packs. Every mode is production since 2026-12-30, when Landlord, Hulao Gate and the add-ons `okf` and `strategicAdvantage` were switched on. The add-ons `god` and `formation` are still development-only, so the gate below refuses them.
- **Setup check:** `checkRoomSetup` answers `unknown_mode`, `unknown_pack`, `pack_not_accepted` or `development_only`. `validateSetup` (`rooms/setup.ts`) turns those into `RoomError` codes `unknown_mode`, `invalid_content_pack` and `mode_not_available`. Absent fields mean Guozhan with its default pack.
- **The gate:** With `NODE_ENV=production` (`config.production`, passed to `RoomService` as the required `production` dependency), the server refuses a development-only mode or pack with `mode_not_available` (HTTP 403).
  - **Where it runs:** `POST /api/rooms`, `POST /api/rooms/solo`, `lobby.setRules` and `lobby.start` (so a room restored from a development database is not started in production).
  - **Not gated:** A game already running restores and replays as stored.
  - **The app's half:** The room list answers `modes` (`ModeOffer`), which leaves development-only entries out in production. `FEATURE_FLAGS.identity` is on in every build.
- **Stale clients:** The HTTP room routes refuse an unknown key inside `rules` (for example a leftover `deck`) with 400 `invalid_body`; the socket refuses it by schema.
- **Seat limits:** A room's seat limits are its mode's (`seatLimitsFor`): Guozhan 2 up to what its pool deals, Identity 4 up to `identityMaxSeats`. `lobby.setRules` checks the seat count against the new mode and refuses a change that fits neither.

How a game follows its room:

- **Mode per game:** `engineContext(registry, modeId)` builds the context from `modeById`; `RoomService.ctxFor` caches one per mode. A game stores `modeId` and `contentPackIds` when it starts, and `GameRunner`, restore and the backfill use them.
- **Nullable columns:** Migration `0009_room_mode` adds `mode_id` and `content_pack_ids` to `rooms` and `games`, both nullable with no backfill. A row without them is a Guozhan row: `roomSetupOf` reads its mode as `guozhan` and its pack from `rules.deck`. Stored games replay with the same hashes.
- **The engine deck:** `rules.deck` is still what the engine reads. The server derives it from the pack (`deckForPacks`) and omits it for the default Kingdom Wars pack, as before.
- **Legacy Identity pack:** A room stored before modes with `deck: 'identity'` is Guozhan with the Identity pack. It lists, replays and starts like any other room.

## Profile

A registered user's stats, name and password. The design is in
`docs/superpowers/specs/2026-11-27-profile-design.md`.

- **Seat results:** Table `game_seat_results`, one row per human seat of a finished game.
  - **Columns:** Game, seat, user, main and deputy General (null when never shown), printed Kingdom, allegiance, eliminated and `won` (null when the game gave the seat neither a win nor a loss).
  - **Written:** In the transaction that stores the game's end (`RoomService.closeGame`), from `finalSeatViews`. Broken and outdated games write none.
  - **Removed:** With their game, and with their user (a guest's rows go when the idle guest is purged).
- **Backfill:** Games that finished before seat results existed are filled in by replaying them.
  - **At start:** The server runs it in the background after migrations.
  - **By hand:** `npm run backfill:seat-results`.
  - **Safe to repeat:** It only touches finished games with no rows, and logs a game that no longer replays.
- **Stats:** `computeProfile` (pure) turns a user's rows into the response, so the rules exist once for both stores. The rules are in the spec, "Rules for the numbers".
- **Routes** (registered users only):
  - `GET /api/me/profile?mode=all|solo|online` answers the stats.
  - `PATCH /api/me/profile` renames. It applies to rooms joined afterwards.
  - `POST /api/me/password` changes the password, keeps the current session, revokes the others and voids reset links. It is rate limited per user.

## Chat

Room chat (lobby and game) is stored with the room and tied to the game and
the action count it followed. A message is 1 to 300 characters, a member may
send 5 per 10 seconds, and a welcome carries the last 100. Solo rooms have no
chat.

## Local play compared

| | Play vs Bots (Setup) | Online room, Play vs Bots (Rooms) |
|---|---|---|
| Engine runs | In the tab | On the server |
| Saved across reload | No | Yes |
| Hidden hands | Viewer fixed on seat 0 | Redacted view per seat |
| Needs an account | No | Yes (guest is enough) |

## Not done

- **Spectators**, room codes and passwords, share links, matchmaking, ratings
  and friends lists.
- **A replay viewer.** The data and the debug endpoint exist.
- **Public profiles, head-to-head records and kill or damage stats.** See `docs/deferrals.md`.
- **More than one server process.** Live games live in the memory of one
  process; there is no cross-process coordination.
- **A real Mailer.** Password reset emails go to the server log.
- **Linking Google to a password account**, and unlinking it. Until then, a player with a password account cannot use Google.
- **Merging a guest's games into a new account**, and a recovery code for a
  guest's seat.
- **Email verification.**
