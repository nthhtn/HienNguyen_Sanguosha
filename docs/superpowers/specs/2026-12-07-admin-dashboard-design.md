# Admin dashboard design

A read-only page for the owner to see every user, registered and guest, with their game stats.

## Intent

- **Why:** The owner wants to see who is playing and how much, without querying Postgres by hand.
- **Who:** One admin, the owner. Players never see it.

## Goals

- **One list:** Registered users and guests together, filterable by kind and sortable by column.
- **Columns:** Name, Kind, Email (blank for guests), Joined, Last Seen, Games, Wins, Losses, No Result, Win Rate, Eliminated, Solo Games, Online Games, Current Streak, Best Streak.
- **Per-user detail:** Clicking a row opens a panel with that user's full Profile, plus a record per game mode and per General, and their game History.
- **Separate login:** The admin signs in with an admin username and password that are not a player account.

## Non-goals

- Editing, banning or deleting users.
- Charts, exports, and replaying a game from the dashboard.
- Stats across all users (for example, which General wins most overall): a later "Overview" view, if wanted.
- Multiple admins or roles.

## Anti-goals

- **No leak:** A player session, or no session, must never read the list.
- **No new door:** If the admin env vars are unset, the routes answer 404 and the page shows nothing.

## Constraints

- **Layering:** Stats come from the server, and the page only renders them. Rows never cross the wire: A mapper turns query rows into a protocol type.
- **Separate app (added 2026-12-08):** The dashboard is its own Angular app, not a route of the game app. See "Separate app" below. This replaces the earlier "lazy `/admin` route in the game app" and the web-version guard.
- **Same rules as Profile:** Win, game and eliminated counts follow the rules in `projects/server/src/profile/stats.ts`, so the dashboard never disagrees with a player's own Profile.
- **Existing guards:** The `Origin` check, the cookie plugin and the rate limiter in `auth/rateLimits.ts` apply.
- **Local screens:** Setup and Game are untouched.
- **Languages:** The dashboard is in English and Vietnamese, and Vietnamese is the default language. Text goes through the admin app's own i18n catalogs.
- **Text style:** English follows Title Case labels and Vietnamese follows sentence case, per `CLAUDE.md`. New Vietnamese text starts as a draft for a native speaker to review.

## Approaches

- **A. One secret token:** The simplest, but a single shared secret with no per-person audit. Not chosen.
- **B. Admin username and password with its own session (chosen):** A separate login, closer to a normal sign-in, and it stays apart from player accounts.
- **C. HTTP Basic auth:** Awkward with the Angular app and API served together. Not chosen.

## Design (approach B)

- **Credentials:** `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH` in the server environment. The hash uses the existing scrypt code in `auth/password.ts`, and a small script prints a hash for a password you type. Both unset: admin is off.
- **Session:** A random token held in memory (only its sha256), set as an HttpOnly `sgs_admin` cookie, `SameSite=Strict`, path `/api/admin`. It lasts 8 hours and is lost on a server restart, which just means signing in again.
- **Routes:**
  - `POST /api/admin/sign-in`
  - `POST /api/admin/sign-out`
  - `GET /api/admin/users`
- **Rate limit:** Sign-in is limited per IP and per username, in the same style as player sign-in.
- **Query:** One aggregate over `users`, `game_seat_results` and finished `games`, so it costs one query, not one per user.
- **Protocol:** An `AdminUserRow` schema and type in `projects/protocol`.
- **Page:** A lazy standalone route at `/admin`, not linked from any menu. It shows a sign-in form, then the table.

## Left to the builder

- Exact SQL and index needs.
- Default sort (suggested: Last Seen, newest first).
- Table layout on narrow screens.
- Tests for each piece, following the existing spec files.

## Per-user detail (added 2026-12-08)

The table has one row per user, and a click opens that user's detail panel. The panel is for guests too, who have no Profile page of their own.

- **Panel tabs:** Stats and History.
- **Stats tab, as on the Profile:** The All, Solo and Online filter; Games, Wins, Losses, Win Rate and No Result; By Force; Most Played Generals; Recent Form; and the current and best streak.
- **Stats tab, added:**
  - **By Game Mode:** A record for each game mode, meaning the deck the game was played with (Kingdom Wars, Identity). It follows the filter.
  - **By General:** Every General the user has played, not only the top 10, with Games, Wins, Losses and Win Rate, sortable. A General counts for a game when it was the main or the deputy, as in Most Played Generals.
- **History tab:** The user's finished games, newest first, with the date, the result for them, their Generals and the players. It is a list only: No replay link, because a replay is for the people who played.
- **Same rules as the Profile:** The server builds the stats with `computeProfile` and the same win, loss and no-result rules, so the panel never disagrees with a player's own Profile. The new breakdowns use the same `WinLoss` shape.
- **Data:**
  - **Detail route:** `GET /api/admin/users/:id/profile?mode=all|solo|online` answers the stats, and `GET /api/admin/users/:id/games` answers the History. Both sit behind the admin cookie, answer 404 for an unknown user, and read the user's seat results and finished games.
  - **List columns:** The extra numbers (Losses, No Result, Solo Games, Online Games, streaks) come from the same one grouped query, or the list is computed in one pass over all seat results, never one query per user.
  - **Deck on a result row:** `ProfileGameRow` gains the game's deck. The builder confirms how a game with no deck stored (an older one) is read, and shows it as its real mode.
- **Layering:** New wire types in `projects/protocol`. The page only renders what the server sends, and the panel reuses the Profile's presentation pieces where they fit.
- **Languages:** Every new string is in English and Vietnamese, in the same casing rules. New Vietnamese is a draft.

## Separate app (added 2026-12-08)

The owner wants the dashboard completely apart from the game: Its own navigation, look and code, sharing nothing with the game app.

- **Shape:** A second Angular project, `projects/admin`, with its own entry page, bundle, shell, styles and i18n. The game app no longer has an `/admin` route, its `webOnly` guard or any `admin.*` text.
- **Where it runs:** The same Node server serves it at `/admin`, from its own build folder. One deploy and one origin, so the `sgs_admin` cookie, the Origin check and the rate limits work as before. The API stays at `/api/admin/*`.
- **Off by default:** The server serves the admin app only when the admin is configured (`ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH`) and `ADMIN_STATIC_DIR` points at the build. Otherwise `/admin` answers 404, like the API.
- **What it shares:** The server API and the `protocol` types, nothing else.
  - **Not imported:** `content`, `engine`, `bots`, Angular Material, or any file of the game app. A lint rule enforces it.
  - **General names:** The server supplies them: `GET /api/admin/general-names` answers every General's English and Vietnamese name. A General with no entry shows its id in Title Case.
  - **Words and styles:** The admin app has its own catalogs and its own plain CSS tokens (light and dark). Where it shows a word the game uses (a Force, a deck, a result), it carries its own copy.
- **Shell:** A plain title bar with the name, a language switch (Tiếng Việt, English) and Sign Out when signed in. Nothing from the game's toolbar, menu or sound and art controls. It has `noindex` and no install manifest.
- **Look and feel:** The sign-in, table and panel behave as designed above. The panel's Stats view is the admin app's own, with the same content as the Profile minus the General pictures.
- **Dev:** `npm run admin:web` serves it on port 4202 with the API proxied to 4201. Development already accepts any localhost origin.
- **Docker and CI:** The image also builds the admin app and sets `ADMIN_STATIC_DIR`. `npm run verify` builds it too.

## A page per user (added 2026-12-09)

A user's stats open on a page of their own in the admin app, not in a panel beside the table. This replaces the panel and its Stats and History tabs from "Per-user detail".

- **Routes:** The admin app gets a small router, under the `/admin/` base. The user list is `/admin/`, and a user is `/admin/users/<id>`. An unknown path goes back to the list. The server needs no change: It already serves the admin `index.html` for any path under `/admin`.
- **Opening a user:** A click on a row, or Enter or Space on a focused row, opens the page. The name in the row is also a real link, so it can be opened in a new browser tab.
- **The page:**
  - **Top:** A "Back to users" link, then the user's name, kind and email.
  - **Stats section:** The All, Solo and Online filter, then the Profile numbers, By Force, Most Played Generals, By Game Mode and By General.
  - **History section:** Below the stats, with no tab. It always lists every game, so the filter applies to the stats only.
  - **Errors:** The Stats and History sections each show their own error and their own loading text.
- **Back:** The Back link and the browser's Back button both return to the list. The users stay in memory, so the list shows at once. The table's sort and filter reset.
- **Direct links:** Opening a user's URL while signed out shows the sign-in form, then the page. A user not in the list (an id that is unknown, malformed, or a guest the server purged) shows "User not found" and a Back link, and makes no stats requests.
- **Landmark:** Every screen of the admin app sits inside one `<main>`.
- **Removed:** The side panel, its Close button and Escape key, the Stats and History tabs, and the narrow-screen overlay.

## Generals and Modes pages (added 2026-12-09)

Two more pages in the admin app show stats across all users, one for Generals and one for game modes. This builds the "Overview" that the first design left for later.

- **Navigation:** A small nav in the title bar, shown when signed in: Users, Generals, Modes. The routes are `/admin/generals` and `/admin/modes`. The Users link also counts as current on a user's page.
- **Generals page:** Every General a human played at least once, and nothing else.
  - **Row:** A picture and the name, the Mode (Kingdom Wars or Identity, from the id's `kingdomWars:` prefix), Players (distinct users), Games, Wins, Losses and Win Rate.
  - **Counting:** Games are the human seat results that used the General as main or deputy, the same rule as the user stats. A General that was never shown is not counted.
  - **Table:** Sortable, newest rule first: Games, most first. A count line says how many Generals are listed.
- **Modes page:** One row per mode (the deck) that has at least one finished game.
  - **Row:** The mode's name, Games (distinct finished games), Players (distinct users), Wins, Losses and Win Rate.
  - **Counting:** Wins, Losses and Win Rate count human seat results, so a game with several humans adds several. A note under the table says so.
  - **Table:** Sortable, most games first.
- **Filter:** Both pages have the All, Solo and Online filter, which recounts everything.
- **Pictures:** The admin dashboard shows a General only with its classic art. There is no art set choice and no skin picking.
  - **Source:** The server sends each General's picture URL with its names (`GET /api/admin/general-names`), made with the game's own default-art function, so the admin app imports no game code. The picture files are the game's, served from the same origin.
  - **Where:** A small portrait beside the name on the Generals page, and in the user page's Most Played Generals, By General and History.
  - **No picture:** A General with no picture, or one that fails to load, shows its name alone, with no broken-image icon.
- **Data:** `GET /api/admin/generals?mode=` and `GET /api/admin/modes?mode=`, behind the admin cookie, built from the same seat results and the same win and loss rules as everything else.
- **Dev:** The admin dev server forwards `/images` to the game's dev server.
- **Non-goals:** Opening a General for details, listing Generals nobody played, and a per-user split of these pages.

## User list layout (added 2026-12-09)

- **Pages:** The user list shows 20 users per page. Sort and the kind filter apply to the whole list, then it is cut into pages, and changing the filter or the sort returns to page 1.
- **Pager:** Under the table: Previous and Next, the page numbers (the first, the last and the ones near the current page, with gaps as an ellipsis), and a "1–20 of 45" range. With one page there are no buttons, only the range.
- **Height:** The table card is as tall as 20 rows, with the pager at its bottom edge, so the page does not jump between pages.
- **Width:** The table fits a normal desktop window without sideways scrolling: Tighter cells and font, headers that wrap onto two lines, the short date format, and a centred container with a maximum width.
- **Header (brand bar):** A dark bar that stays at the top while scrolling, with a soft shadow. The name is the brand, the nav items are pills with a clear active state, and the language switch and Sign Out match the bar.
- **Scope:** The user list and the title bar. The other pages keep their layout.
