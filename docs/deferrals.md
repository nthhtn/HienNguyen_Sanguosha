# Deferrals

Work that was decided, on purpose, to leave for later.

Each entry has the same parts:

- **What is missing.** The gap, and where it lives.
- **Why it waits.** The reason it was left.
- **Revisit when.** What would bring it back.

When an item is done, delete its entry and say where it went in the commit.

## Contents

- [Game engine](#game-engine)
- [Bots](#bots)
- [Game setup](#game-setup)
- [Deployment](#deployment)
- [Backend](#backend)
- [Presentation](#presentation)

## Game engine

### Banish (Cao Pi) and Entrenched (Cao Ren) draw after they turn over, not before

- **What is missing.**
  - The deck says "draw X cards, then stack/unstack" his/her character cards.
  - The engine (`exile` and `entrench` in `projects/content/src/lib/generals/forest.ts`) turns the seat over first and draws second.
  - The log line `history.exiled` reads "turns over and draws cards".
  - The end state is the same; the order is not.
- **Why it waits.**
  - The preview films follow the deck (decided 2026-11-09).
  - No game depends on the order.
- **Revisit when.**
  - Banish is next touched.
  - Then draw first and turn over second, in the engine, its spec and the two log lines (English and Vietnamese).
  - The Banish and Entrenched films need no change then.

### The game can end while a seat is still dying

- **What is missing.**
  - On seed 138 (11 seats, `rule-based`), Zhou Tai reveals his Deputy to use Refusing Death during his own rescue round.
  - The reveal ends the game, and he is left living at 0 HP before `stays-alive` is logged.
  - Noted on 2026-11-11.
- **Why it waits.**
  - Whether the win check should wait until a rescue round finishes is a rules question for the developer.
  - The property invariant (`checkInvariants`) skips a seat whose rescue round the game's end cut short.
- **Revisit when.**
  - The rule is decided.
  - Then either hold the win check until no rescue round is open (engine) or keep the invariant as it is.

### Identity Lord skills are inert

- **What is missing.**
  - The 9 skills marked `lord: true` do nothing in Identity yet, even for the Lord.
  - `IMPLEMENTED_LORD_SKILL_IDS` in `projects/content/src/lib/modes/identity.ts` is empty, so no General with a Lord skill is dealt to the Lord.
  - Recorded on 2026-12-02.
- **Why it waits.**
  - Each Lord skill needs its rule text before it is built (`docs/superpowers/specs/2026-12-02-identity-mode-design.md`, "Lord skills").
- **Revisit when.**
  - A Lord skill's rule text is written.
  - Then build it with the add-general skill flow and add its id to `IMPLEMENTED_LORD_SKILL_IDS`.

### Identity HP lives in the combined HP fields

- **What is missing.**
  - The spec says Identity uses plain HP: The General's printed HP.
  - A one-General seat keeps it in `combinedHp` and `maxCombinedHp`, the fields Guozhan uses for its shared pool.
- **Why it waits.**
  - The values are right, and renaming the fields touches the engine, content, bots, app and server for no change in play.
- **Revisit when.**
  - The seat HP fields are next reworked, or a mode needs both kinds of HP.

### Role reveals and the Lord's HP bonus log no event

- **What is missing.**
  - A role turning public (`roleRevealed`, at setup for the Lord and on death for the rest) is not logged as an event.
  - `GrantMaxHpEffect` (Identity's Lord bonus) is not logged either.
  - The Action History and playback cannot show either.
- **Why it waits.**
  - The seat's `roleRevealed` and its HP carry the facts, and Stage 1 has no UI that would show them.
- **Revisit when.**
  - The Identity UI (a later stage) wants a log line or an animation for a role reveal or the HP bonus.

### Zuo Ci is left out of Identity

- **What is missing.**
  - Zuo Ci (`zuo-ci`) is in `IDENTITY_EXCLUDED_GENERAL_IDS` (`projects/content/src/lib/modes/identity.ts`), so Identity never deals him; the pool is 56 Generals and tables still seat up to 8.
  - Incarnation's Forms come from Guozhan's spare-General pool and are first chosen on a reveal; Identity deals no spare pool and seats Generals face up.
  - Found by the Stage 1 audit on 2026-12-02.
- **Why it waits.**
  - Giving Identity its own Form deal (the classic rule picks Forms at the start of the game) is a rule of its own that needs its text first.
- **Revisit when.**
  - Identity's Zuo Ci rules are written.
  - Then deal his Forms in Identity setup and remove him from the exclusion list.

## Bots

### Part 4's all-bot balance gate failed on one run and shipped anyway

- **What is missing.**
  - At 8 seats on seed 2600000 the all-bot force gap was 44.2 against 32.3 before Part 4 (limit +5), because 14 Ambitionist seats won nothing.
  - Without Ambitionists the gap was 32.7 against 31.1.
  - In all-bot games Qun wins 44 to 49% (before: About 10%), while the leading force wins 7 to 14 pp less.
  - Recorded on 2026-11-12.
- **Why it waits.**
  - The developer chose to ship for the head-to-head gain (+6.6 to +7.2 pp).
  - The gate metric is fragile to tiny groups.
- **Revisit when.**
  - Force balance or General picks are tuned again.
  - Then use a minimum group size or the four Kingdoms only, and look at why Qun dominates all-bot games.

### Identity bots infer roles only from the public log

- **What is missing.**
  - A bot reads roles from the log's damage and card events, one pass each decision, with no memory beyond the log.
  - It does not use seating or turn order. Of what was played in a response, it uses only the Peach on a dying Lord and the Wuxie aimed at the Lord.
  - Recorded on 2026-12-02.
- **Why it waits.**
  - The simple evidence rule finishes every game and keeps both sides above 15% at 5 to 8 seats.
  - Memory and seating would need a measured design.
- **Revisit when.**
  - Identity bot play is judged too passive or too easy to fool.

### Identity bot balance: Rebels dominate at even seat counts

- **What is missing.**
  - Sweep `identity-balance 200 5-8 rule-based 1` on 2026-12-02 gave Lord side, Rebel and Traitor win shares of 58.0, 25.0 and 17.0% at 5 seats; 25.0, 66.5 and 8.5% at 6; 46.0, 43.5 and 10.5% at 7; 19.0, 76.0 and 5.0% at 8.
  - Rebels dominate at 6 and 8 seats, and the Traitor wins under 10% there.
  - Games average 231 to 280 actions.
- **Why it waits.**
  - The acceptance criterion (no unfinished game, Lord side and Rebel each at least 15% at every seat count) is met with the untuned weights, so nothing was tuned.
  - Human play has no data yet.
- **Revisit when.**
  - The developer decides the even-seat balance matters: Tune `IDENTITY_WEIGHTS` in `identity-rank.ts` and re-run the sweep.

### Identity bots are not tuned for Lord skills

- **What is missing.**
  - No Lord skill is implemented (see "Identity Lord skills are inert"), so the bots have no rules for them.
- **Why it waits.**
  - There is nothing to play yet.
- **Revisit when.**
  - Lord skills are implemented: Add bot rules and re-run the sweep.

### The role leak check misses some shapes

- **What is missing.**
  - `findRoleLeaks` (`projects/sim/src/leaks.ts`) catches a role on a seat object or under a seat id key only.
  - A copy shaped like a record with a seat id value and a role field would pass unseen.
- **Why it waits.**
  - No view has such a shape today, and a general scan would flag public roles.
- **Revisit when.**
  - A new view or log event carries seats in another shape.

## Game setup

### The Identity deck (`identity`) in Game Setup

- **What is missing.**
  - Identity is playable in development builds only: In the local Pass and Play and Play vs Bots screens (Stage 3) and in online rooms (Stage 4), behind `FEATURE_FLAGS.identity` (`DEV_FEATURES`) and, on the server, behind `NODE_ENV` not being `production`.
  - Production builds and the production server never offer or host it. Production games are always dealt from Kingdom Wars, the default pack.
  - The local Setup screen still picks Identity through the deck picker (the deck `identity` plays Identity mode there), while online it is a mode chosen beside a content pack.
- **Why it waits.**
  - The design keeps Identity off in production until a later stage (the developer's decision of 2026-12-02), and the Lord skills, the screens not seen in a browser and the other entries here are still open.
- **Revisit when.**
  - Identity is turned on in production: Register the mode and its pack as production modes in `modes/registry.ts` and turn the app flag on.
  - The local Setup screen is next reworked: Move it to the mode picker, so the deck no longer decides the mode.

### Identity games write no seat results

- **What is missing.**
  - A finished Identity game stores no `game_seat_results` rows, so it is outside the profile stats, and `backfillSeatResults` skips it.
  - The backfill still lists every finished Identity game again at each server start (it is never replayed), so that list grows without bound.
- **Why it waits.**
  - How roles count in the profile (a win as Rebel, as Traitor) is a rule of its own, and production blocks Identity.
  - The cure for the re-listing is one SQL predicate, `(g.mode_id IS NULL OR g.mode_id = 'guozhan')`, in `listUnrecordedFinishedGames` and its memory twin.
- **Revisit when.**
  - Identity is turned on in production, or the profile counts Identity games.

### Guozhan's seat limits ignore the content pack

- **What is missing.**
  - A Guozhan room's seat limits are the ones computed for the default deck (`guozhanMaxSeats` depends on the deck), also when the room uses the Identity pack.
  - It behaved the same way before modes existed.
- **Why it waits.**
  - The two packs give the same maximum today.
- **Revisit when.**
  - A pack changes how many seats Guozhan can deal.

### The online mode picker has rough edges

- **What is missing.**
  - A mode with one accepted pack hides the pack choice, so Identity shows no pack row.
  - In production, a restored lobby whose pack or mode the server no longer offers shows the host the picker's fallback selection (Guozhan, Kingdom Wars), not what the room is. Nothing is saved, and non-hosts see the right summary.
  - In Vietnamese the room list row for Guozhan with Kingdom Wars reads "Quốc chiến" alone, because both names are that word, where English reads "Guozhan · Kingdom Wars".
  - The other seats have no countdown of their own while the Lord chooses.
- **Why it waits.**
  - Each is cosmetic, and Identity reaches only development builds.
- **Revisit when.**
  - Identity is turned on in production, or the picker is next touched.

## Deployment

### The phone app as an APK or a store listing

- **What is missing.** The phone app ships only as an installable web app (Chrome on Android, Install). There is no APK and no Play Store listing.
- **Why it waits.** The developer deferred it (2026-11-22). The installed web app reaches friends with no store, updates with each deploy and needs no second sign-in path (`docs/superpowers/specs/2026-11-13-phone-app-design.md`, Approaches).
- **Revisit when.** A store listing is wanted, or a phone cannot install the web app. The app can be wrapped (Capacitor over the live site, or a bundled build) without redoing the phone board.

### Linking Google to a password account

- **What is missing.**
  - A Google sign-in whose email already belongs to a password account is refused (`google_email_in_use`).
  - There is no way to link Google from Settings, or to unlink it.
- **Why it waits.**
  - Nobody verifies email yet, so linking by email would let someone who registered a victim's address first keep their password (`docs/superpowers/specs/2026-11-27-google-signin-design.md`).
  - The developer chose to refuse instead (2026-11-27).
- **Revisit when.**
  - Players with password accounts ask to use Google.
  - Linking from a signed-in Settings page (start the Google flow while signed in, link on return) is the safe way.

### A real Mailer

- **What is missing.**
  - Password reset emails only print to the server log (`[mail] Password reset for …`).
  - On a hosted server nobody can reset a password.
- **Why it waits.**
  - The first live deployment is for a few friends.
  - Sign-up, sign-in and guests work without email.
  - A forgotten password is handled by hand for now.
- **Revisit when.**
  - Players beyond the first friends sign up, or someone is locked out.
  - Needs a provider-backed `Mailer` in `projects/server/src/mail/`.

### Keeping the free host awake

- **Status.** Mostly done: The developer set up an external pinger on `/health` (2026-11-23), as described in [deployment.md](deployment.md), "Keeping it awake". The service no longer sleeps between visits, so the installed phone app opens without a cold start.
- **What is still missing.**
  - **Restarts:** A deploy or a crash still gives one slow start and drops the sockets. Games survive it: The server rebuilds each running game by replaying its action log.
  - **Hours:** Render's free tier has 750 instance-hours a month, and one always-awake service uses about 744, so no second free service can stay awake in the workspace.
  - **Supabase:** `/health` does not touch the database, so a free Supabase project can still pause after a week without use; a paused project needs a visit to the dashboard.
- **Why it waits.** The pinger covers the friends-only game. A different host would remove the limits.
- **Revisit when.**
  - The Render hours or the Supabase pause get in the way.
  - An always-on host such as an Oracle Always Free VM would remove both.

### A verified database certificate

- **What is missing.**
  - `DATABASE_SSL=require` encrypts the Supabase connection but does not check the certificate chain.
  - The pooler's chain is not in Node's trust store.
- **Why it waits.**
  - Friends-only game; the traffic is still encrypted.
- **Revisit when.**
  - The game goes public.
  - Then pass Supabase's CA certificate to `pg` and turn verification on.

### A dedicated database role

- **What is missing.**
  - The server connects as the default `postgres` user.
- **Why it waits.**
  - Decided on 2026-10-26 to keep setup simple.
- **Revisit when.**
  - Before a wider launch.
  - Needs grants for the migrations and the app.

### Smaller deployment items

Left on purpose, from the review of this deployment:

- Dotfiles and symlinks inside the static directory are served (the build has none).
- The container runs as root (`USER node` is a one-line fix).
- The image is about 1 GB with all dev dependencies, and starts through `npx` and `tsx`, which adds to the cold start. Pruning dev dependencies or bundling the server would shrink it.
- `.dockerignore` only matches at the repository root, so nested `.env` and `node_modules` are not excluded from a local build (Render builds from a clean clone).
- No security headers (`X-Content-Type-Options`, frame protection, CSP).
- `/api` without a trailing slash serves the app, and a few extensions (`.gif`, `.map`) have no content type.

## Backend

From [Backend](architecture/backend.md#not-done), which holds the detail:

- Spectators, room codes and passwords, share links, matchmaking, ratings and friends lists.
- A replay viewer. The data and the debug endpoint exist.
  - Far future (the developer, 2026-11-27): The Profile History tab lists games and has no replay button.
  - Needs a viewer UI that steps through `GET /api/games/:id/replay` (`docs/superpowers/specs/2026-11-27-profile-design.md`).
- More than one server process. Live games live in the memory of one process.
- Merging a guest's games into a new account, and a recovery code for a guest's seat.
- Email verification.
- Profile extras (`docs/superpowers/specs/2026-11-27-profile-design.md`, Non-goals):
  - Public profiles and head-to-head records, which need a privacy decision.
  - Kills, damage and card stats, which would be derived from the game log.
- Google sign-in. Needs a Google Cloud client, an `identities` table and an optional `password_hash`.

## Presentation

From the Resolution Notice, picker and Judgment work (PR #62, 2026-11-09). The design is in `docs/superpowers/specs/2026-11-09-resolution-notice-and-pickers-design.md`.

### Phone board leftovers

- **What is missing.** Small things on the phone app (`projects/app/src/app/game-board/phone/` and the windows), found in the Part 2b to Part 3 reviews and the real-phone tests:
  - **Toolbar timing:** `PhoneBoard` hides the toolbar during change detection (`setBoardOpen` in its constructor); `afterNextRender` would be cleaner.
  - **Spectator at 12 seats:** With no viewer seat all 12 seats are opponents, so the top row holds 8 and the tiles are narrower than the 12-seat estimate.
  - **Short screens:** At the 340 px floor a played card fills the centre band edge to edge.
  - **Seat Details stays open:** After the board goes away (rotation, game end) the window stays open, frozen.
  - **Masked cards under a General:** They are tappable in Seat Details but show nothing.
  - **Own hidden Generals:** Seat Details does not say they are still hidden from others.
  - **Action column:** The 24 px icons on Play and Info take width from their labels, and those two have no tooltip; they are 36 px like the rest, where the spec said "full size" (reworded to "full width").
  - **Decision windows on rotation:** They stay open when the phone rotates.
  - **Small cards in windows:** A long Vietnamese card name can wrap to 3 lines and cover most of a 44 px card, and the elemental badge stays 9 px (Guozhan has no elements).
  - **Setup toggles:** The 44 px button rule also makes the Create Room and Play With Bots toggle groups 44 px tall on a phone.
  - **Response window when dying:** With a Peach it still scrolls by about 4 px at 800 × 366 (the buttons stay fixed).
  - **Windows not re-measured:** The Judgment popup (outcome box tightened later) and the Start popup scrolled in the PR 88 audit and were not audited again; side-by-side layouts were built only for Response and Discard.
- **Install and manifest:**
  - **Tab colour:** `theme-color` tints the address bar of a plain Chrome tab.
  - **Manifest check:** The manifest spec checks the source assets, not `dist`.
  - **Pixel ratio:** The device info page refreshes it only on a resize.
  - **Display-mode stub:** The test helper ignores the event name.
- **Why it waits.** The developer chose to leave them for later (2026-11-22 and 2026-11-23). None stops a game.
- **Revisit when.** The real-phone check, or a later pass on the phone board.

### Sharp General pictures on phone tiles

- **What is missing.** A phone seat tile draws each General's face crop (101 to 126 px square) enlarged to about 85 CSS px, which is about 300 device pixels at a pixel ratio of 3.5: about 2.5 times past the picture's real resolution, so it looks soft.
- **The idea.** Draw each face at its natural resolution (picture pixels divided by the phone's pixel ratio, about 30 to 36 px on the Honor 400 Pro), keep the tile its size, and fill the room with the General's name and its skill names (names only on slim tiles).
- **Other ways.** A wider crop (about 70% of the portrait, 66 crops to re-cut), or the full 250 × 292 portrait in the slot (nearly natural, smaller faces, no new assets).
- **Why it waits.** The developer deferred it (2026-11-23). The tile is readable as it is.
- **Revisit when.** The phone board gets a polish pass, or higher-resolution General art exists.

### Notices for skills and equipment abilities

- **What is missing.**
  - Blaze, Coerce, Harvest and Meng Huo's Resurgence have a notice (`RESOLUTION_NOTICES` in `projects/content/src/lib/resolutionNotice.ts`).
  - Every other card, skill and equipment ability gets none.
  - The registry makes each a data-only change: An entry in `RESOLUTION_NOTICES`, its `notice.*` keys and a spec.
- **Why it waits.**
  - Decided to add them case by case.
  - Which outcomes deserve a popup, and their wording, is the product owner's call.
- **Revisit when.**
  - A skill's outcome is hard to follow from the log alone.
  - Follow "A Resolution Notice for a card or skill" in [Content and extensibility](architecture/content-and-extensibility.md).

### Online, a notice does not hold playback

- **What is missing.**
  - Locally the Resolution Notice blocks (the director holds playback).
  - Online nothing waits for it, as for the Compete popup: The server paces bots and clocks with the shared durations in `playbackTiming.ts`, which cover beats only.
  - A bot may move while a notice shows, and the notice is dropped when the viewer owes a decision.
- **Why it waits.**
  - The server knows nothing of the popup.
  - The engine cannot know which batches end in one (that lives in `content`).
- **Revisit when.**
  - Players miss notices online.
  - Then have the content registry say which batches end in a notice and add its length (`ResolutionNoticeContent.seconds`) to the server's pacing.

### The Judgment popup still shows that someone holds a changing skill

- **What is missing.**
  - The popup and the table-centre line no longer name the seat or skill asked to change a judgment.
  - But the popup staying unsettled shows that some seat is deciding.
  - A local game's "thinking" indicator highlights a deciding bot.
- **Why it waits.**
  - Hiding it fully means the engine asks every seat in the same way and for the same time, which is an engine change.
- **Revisit when.**
  - Hidden skills matter more than the speed of a judgment.
  - Then ask all seats uniformly, or hold the unsettled phase for a fixed time, and stop the thinking indicator naming a judgment decider.

### The Choose Targets seat card is used in one popup

- **What is missing.**
  - The Choice dialog and the Selection panel keep their smaller portraits.
  - The game-start General selection is unchanged.
- **Why it waits.**
  - The redesign was approved for the target picker only.
- **Revisit when.**
  - The seat options in those popups look dated next to it.
  - Then reuse the card (portrait, name, revealed Generals, HP, hand size) there.

### No browser check of the new popups

- **What is missing.**
  - The Resolution Notice, the picker cards, the target labels and the preview scenarios have not been looked at in a browser.
  - Visuals, fade timing, phone landscape and Pass and Play are untested by eye.
- **Why it waits.**
  - Built and tested headlessly.
- **Revisit when.**
  - Before merging, or the next time `/preview` is opened.

### Animation-lab entries for notices

- **What is missing.**
  - The lab requires every event it appends to plan a visible beat.
  - Notices rest on events with none (a card shown, a secret pick), so no lab entry exists.
  - The `/preview` scenarios cover them instead.
- **Why it waits.**
  - The lab's own rule would have to change.
- **Revisit when.**
  - The lab can fire an event list without beats.

### The Playback Director reads state through an effect

- **What is missing.**
  - When several updates arrive in one tick (online bursts), it sees only the latest state.
  - Beats and notices are built from the log, so no event is lost, but a resolution's short "unsettled" states may be skipped.
- **Why it waits.**
  - Raised on 2026-11-09 and left as it is.
- **Revisit when.**
  - A notice shows late, early or not at all.
  - Then give the director every state as an explicit stream from `GameService` and `RemoteGameService`.

### Small notice logic left as it is

- **What is missing.**
  - `id in registry` also matches prototype keys such as `constructor` (use `Object.hasOwn`).
  - Resurgence reads the latest `CardsTurnedUpEvent` before its span, not strictly the adjacent one.
  - Harvest counts any card-showing `ChoiceMadeEvent` in its span.
  - `settled` in the director relies on the server sending per-action states and needs a comment saying so.
- **Why it waits.**
  - Found in the final review; none changes what a player sees today.
- **Revisit when.**
  - Next time `resolution-spans.ts`, `playback-director.ts` or those notices are touched.

### The Vietnamese text is draft

- **What is missing.**
  - Every new `notice.*`, `targets.*` and `preview.notice-*` message needs a native review.
- **Why it waits.**
  - The repo's rule for new Vietnamese text (`npm run i18n:status`).
- **Revisit when.**
  - A native speaker reviews the catalogs.

### Art sets: Follow-ups

From the art sets work (spec `docs/superpowers/specs/2026-11-25-art-sets-design.md`).

- **What is missing.**
  - **First real set:** Only `classic` ships, so the picker is hidden. The artwork and its provenance are still to be made.
  - **Account sync:** The choice lives in the browser only. It is not shared across devices.
  - **Wiki card art:** The Rules Wiki's card pictures (`cardArtUrl`) stay outside art sets.
  - **Bigger previews:** The Art Sets page and popup show tiles at the game's portrait size, with no zoom.
- **Why it waits.**
  - The developer scoped the first version to portraits and faces, with the choice stored per browser.
- **Revisit when.**
  - A second set is added, or accounts need to carry the choice.

### Tutorial: free play with hints

- **What is missing.**
  - The first Tutorial is a guided rail: The board is locked so only the highlighted control works.
  - The alternative is free play: The beginner can click anywhere, the Tutorial shows hints, and it nudges them back when they wander.
- **Why it waits.**
  - The rail is predictable, and easier to build and test (decided 2026-11-25).
  - Free play can reach situations a lesson never planned for.
- **Revisit when.**
  - The rail Tutorial is in use and beginners find it too restrictive.

### Tutorial: not looked at by eye

- **What is missing.**
  - The Tutorial was checked in a browser by reading the DOM, not by looking at screenshots.
  - The ring, the instruction card and the phone layouts (800 by 366) were measured, not seen.
  - Mobile and tablet portrait sizes were not tried.
  - On the phone, the History panel opens while the Discard Pile and Action History steps ring its button, and it has not been seen over the spotlight.
  - Lessons 2 to 5 were walked only to their first action step; the full lessons are covered by the headless `playLesson` specs.
- **Why it waits.**
  - The browser pane available while building could not paint (screenshots timed out and animation frames ran about once a second).
- **Revisit when.**
  - Before the Tutorial is announced, or the next time `/tutorial` is opened in a visible browser.

### Experiment flags are code constants, not feature toggles

- **What is missing.**
  - The beginner-friendly experiments (skip windows with no answer, show the Blaze card in the picker) sit behind entries in `FEATURE_FLAGS` (`projects/app/src/app/feature-flags.ts`).
  - Those entries are build-time constants; both ship on.
  - There is no toggle a player or an operator can flip at run time, per user or per room.
- **Why it waits.**
  - The experiments are not yet judged worth turning on.
  - A real toggle system (settings menu, server-side flags, per-room rules) is a design of its own.
- **Revisit when.**
  - Feature toggles are designed.
  - Then move the experiment flags onto them, and either turn the experiments on or delete their code.

### Beginner-friendly changes: only the Lightning Judgment was looked at

- **What is missing.**
  - In the browser, only the Lightning Judgment preview (`/preview/choice-judgment`) was opened: It renders, with the new 5 s clock.
  - Not looked at by eye: The Iron Cavalry and Unyielding verdict stamps (affected seat), the tight outcome box for "no effect" outcomes, the new Vietnamese outcome lines, the Harvest notice length, Goddess Luo's 8 s asks, and both experiment flags switched on (skipped windows, the Blaze card in the picker).
- **Why it waits.**
  - Reaching those windows needs staged scenarios that do not exist yet (no preview for Iron Cavalry, Capture "spared" or the Blaze picker).
- **Revisit when.**
  - Before the experiment flags are turned on, or the next time those windows are opened in a visible browser.

### One-General seats are only partly checked in a browser

- **What is missing.**
  - **Seen and fine** (2026-12-02, development server, Vietnamese UI):
    - Setup in Play vs Bots and Pass and Play: The Identity radio, the seat range of 4 to 8, the Guozhan-only rows hidden, and the Identity how-to bullets and hint.
    - A 5-seat Play vs Bots game on the large board: The single-pick bar, the Lord's public pick line, the waiting card, your own role chip while choosing, and the board with your own role badge and the Lord's badge (no other role shown), the Lord at 5 of 5 HP, one portrait per seat and the Lord taking turn 1.
    - A 4-seat Pass and Play game: The hand-off gate shows no role, and the Lord (3 candidates) and Player 0 (5 candidates) see only their own.
    - The phone layout (`?display=standalone`, 844x390): Setup, the selection with the role chip and the Lord's pick line, the waiting card, and the phone board with your own badge and the Lord's crown badge.
    - The Identity result screen (2026-12-02, dev preview fixtures at `/preview/game-over`, large layout, Vietnamese UI only): For "Game Over: Lord Side Wins", "Game Over: Rebels Win" and "Game Over: Traitor Wins", the headline, the subline, the winning column's tag, the role badge on every member and the "you" tag on a non-Lord seat all rendered correctly.
  - **Seen online** (2026-12-04, development server and in-memory store, English UI, 1366x850):
    - Create Room with the Mode choice (Guozhan, Identity) and, under Guozhan, the Content Pack choice; choosing Identity moved the seats to 4 to 8, hid the pack choice and the Guozhan-only rows.
    - An Identity lobby with four bots, the room list row ("Identity", "In Progress", Rejoin), and Start Game.
    - The single pick as a Rebel (your own role chip, "The Lord chose Zhao Yun."), then the board: your own Rebel badge, the Lord's badge and no other role, one portrait per seat, bot turns, a Compete dialog.
    - A reload mid-game resumed the same game with the same badges.
    - The start hold showed "Dying…" and "HP 0/0" on seats with a hidden pick; fixed in `seat-tile.ts` (a seat with no maximum HP is not dying).
  - **Not seen in a browser:**
    - The Identity result screen on the phone layout and in English.
    - The Identity result screen reached at the end of a real game, locally or online (the preview uses fixtures; the online game was not played to its end).
    - The Pass and Play board after the gate, and the history panel.
    - The online lobby on the phone layout, a second person's view while the Lord chooses, and the Play vs Bots dialog with Identity.
    - A production server: the gate was proven by the specs (`createServer` with `production: true`, the room routes and `RoomService`), not by a live production run.
    - The large board with a one-General seat details dialog, and the targets dialogs.
  - Stage 3 built them (single pick in `general-selection.ts`, one portrait in `seat-avatar.ts` and `seat-portrait.ts`, `app-role-badge`), tested with unit and component specs.
  - The `deputyId ?? ''` fallback in `projects/app/src/app/labels.ts` (the choose-Generals label) still names an empty Deputy for a one-General action; the selection screen does not show that label, but other places that print an action may.
- **Why it waits.**
  - Identity reaches only development builds, so no player sees these screens yet.
- **Revisit when.**
  - Before Identity is turned on in production builds: Give the one-General action its own label and look at the screens that were not seen in a browser.

### The phone seat badge truncates role names

- **What is missing.**
  - On the phone board, the seat role badge cuts a role name short with an ellipsis ("Ph…" for Rebel, "Ch…" for Lord) in the Vietnamese UI; the Lord also has the crown.
  - Seen in the 2026-12-02 browser check (844x390).
- **Why it waits.**
  - The badge is still readable by its colour and the crown, and Identity reaches only development builds.
- **Revisit when.**
  - The phone seat tile is next touched, or before Identity is turned on in production builds: Give the badge room for the whole name, or show an icon instead.

### The "needs a larger screen" notice names Guozhan for Identity

- **What is missing.**
  - On phones, the notice for a game that needs a larger screen (`board.small.hint`, in `projects/app/src/app/i18n/en.ts`) says "Guozhan needs a tablet or computer screen", also when the blocked game is Identity, locally and in an online room.
  - Seen in the 2026-12-02 browser check.
- **Why it waits.**
  - The text is one fixed string for the mode that was first blocked, and Identity reaches only development builds.
- **Revisit when.**
  - Identity is turned on in production builds: Name the game that is blocked, or use wording that fits every mode (the Vietnamese text in `vi.ts` needs the same change).

### The single-pick screen shows a General's printed HP

- **What is missing.**
  - The one-General selection shows the General's printed HP, while the Lord gets +1 HP at 5 or more seats once seated.
  - A Lord who picks at such a table sees one HP less than the seat will have.
- **Why it waits.**
  - The screen has no rule for the bonus, and the bonus is the engine's (`GrantMaxHpEffect`).
- **Revisit when.**
  - Players are confused by it: Show the seated HP for the Lord, from the engine, not from a rule in the UI.

### The Vietnamese role names and Identity strings are drafts

- **What is missing.**
  - The role names (Chủ công, Trung thần, Phản tặc, Nội gián) and every other new Identity string in `projects/app/src/app/i18n/vi.ts` await a native speaker.
- **Why it waits.**
  - New Vietnamese text starts as a draft; `npm run i18n:status` reports it.
- **Revisit when.**
  - The Vietnamese review happens.

### The Identity hint says roles are dealt in secret

- **What is missing.**
  - The Identity hint (`setup.identity.hint`) says roles are dealt in secret, although the Lord's role is public.
- **Why it waits.**
  - The wording is a draft and not wrong enough to block.
- **Revisit when.**
  - The Vietnamese review happens: Rephrase the English and Vietnamese hint together.

### The dev scenarios have no Identity case

- **What is missing.**
  - The dev scenarios (`/preview`) have no in-game Identity scenario.
  - Nothing there shows the role badge on the board or the one-General selection.
  - The Game Over previews now cover the Identity results (`identity-lord`, `identity-rebels`, `identity-traitor` in `projects/app/src/app/dev/game-over-fixtures.ts`).
- **Why it waits.**
  - The Identity screens were built and tested through component specs.
- **Revisit when.**
  - Identity screens are changed again, or one needs a look in a browser without playing a game: Add a scenario for the selection and the board with roles.

### SeatPortrait with no Generals shows two card backs

- **What is missing.**
  - `SeatPortrait` (`projects/app/src/app/game-board/seat-portrait.ts`) draws two card backs when its `generals` is null (a seat with no General known), which is right for Guozhan.
  - An Identity seat with no General known would show two backs instead of one.
- **Why it waits.**
  - No Identity picker reaches it with `generals` null today.
- **Revisit when.**
  - A view passes an Identity seat with `generals` null: Draw one back for a one-General table.

### A seat with an unknown role is dropped from the Identity result columns

- **What is missing.**
  - `victoryColumns` leaves out a seat whose role is null or not one of lord, loyalist, rebel and traitor.
  - Stale data falls back to `GameResult.seatRoles` first, so only a seat with no role in either is dropped, without a message.
- **Why it waits.**
  - Every Identity seat has a role, and the result always carries `seatRoles`.
- **Revisit when.**
  - A result without roles reaches the screen (an old saved game, a new mode): Show such a seat in a column of its own.

### Identity River Goddess keeps a 20 s "judge again" ask

- **What is missing.**
  - Kingdom Wars Goddess Luo's "judge again" asks run on the 8 s `judgeAgain` clock.
  - Identity River Goddess (`river-goddess` in `projects/content/src/lib/generals/wei.ts`) does not chain its judgments (no `chainsJudgment`), so each ask is an ordinary 20 s `ask`.
- **Why it waits.**
  - Identity reaches only development builds (local screens), so no player sees it yet.
  - Fixing it means either chaining its judgments like Goddess Luo or keying the clock on the ability id, which is a rules-presentation change of its own.
- **Revisit when.**
  - The Identity deck is turned on.

### Skipped windows still leave a timing tell online

- **What is missing.**
  - The server sends every seat the clock kind `noAnswer` (5 s) for a window the seat cannot answer, so an online opponent can already tell that a seat holds no Shan.
  - This predates the skip experiment and goes against the `announcePass` intent.
- **Why it waits.**
  - Hiding it needs a uniform clock for every seat, a design change on the server and the protocol.
- **Revisit when.**
  - Online play is judged on fairness, or the skip experiment is turned on.

### Identity bots re-read the whole log for every seat pair

- **What is missing.**
  - `loyaltyScore` and `hostileActs` in `identity.ts` read the whole log for every pair of seats, so the cost grows with the square of the log.
  - It is fine at about 240 actions in the simulator, and the server's Identity room tests (`identityRoom.spec.ts`) play full games with bots in a few seconds in total.
  - Not seen in a live server game with people yet.
  - There is no per-view cache of the scores.
- **Why it waits.**
  - No game is long enough yet to notice.
- **Revisit when.**
  - A live server Identity game feels slow, or games get much longer: Cache the scores per view, for example in a `WeakMap` keyed on `view.log`.

### Identity bots read an area attack on the Lord as hostile

- **What is missing.**
  - An area attack (Barbarians, Hail of Arrows) that damages the Lord counts as a hostile act against the Lord.
  - A Loyalist or Traitor who plays one therefore reads as a likely rebel after one landed hit.
  - `massAttackWorthIt` also ignores a 1-HP Lord ally.
- **Why it waits.**
  - The measured effect is none beyond noise in 100 games.
- **Revisit when.**
  - Identity bot play is judged to mistake area attacks for rebellion, or the sweep shows the effect.

### The bot view uses seed 0 as its placeholder

- **What is missing.**
  - `botViewOf` seeds the view with `createRng(0)`, which equals the real starting RNG of a game created with seed 0.
  - No bot reads it, so the risk is only theoretical.
- **Why it waits.**
  - Nothing depends on it today.
- **Revisit when.**
  - A bot ever reads `view.rng`: Use a sentinel that is not a valid seed.

### Bots detect an Identity game by the seat role

- **What is missing.**
  - The bots treat a game as Identity when `me.role !== undefined`.
  - `Seat.role` is a plain string and `GameState` carries no mode id, so a future mode that also sets it would switch the Identity logic on.
- **Why it waits.**
  - Identity is the only mode with roles.
- **Revisit when.**
  - Another mode sets `Seat.role`: Check that the role is in the Identity role set, or let the mode register its own ally and ranker.
