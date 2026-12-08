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
- **Same rules as Profile:** Win, game and eliminated counts follow the rules in `projects/server/src/profile/stats.ts`, so the dashboard never disagrees with a player's own Profile.
- **Existing guards:** The `Origin` check, the cookie plugin and the rate limiter in `auth/rateLimits.ts` apply.
- **Local screens:** Setup and Game are untouched.
- **Languages:** The page is in English and Vietnamese, and Vietnamese is the default language. Text goes through the app's i18n (`en.ts`, `vi.ts`).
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
