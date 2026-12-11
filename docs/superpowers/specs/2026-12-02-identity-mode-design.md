# Identity Mode Design

A second game mode beside Guozhan: Lord, Loyalist, Rebel and Traitor, one General per seat. Approved in conversation on 2026-12-02.

## Intent

- **What.** A playable Identity mode: Hidden roles, one General per seat, role-based wins, kill rewards and penalties, role-aware bots and a UI to play it.
- **Why.** The Identity deck has waited for its rules since 2026-10-26 (`docs/deferrals.md`, "The Identity deck (`identity`) in Game Setup"). The developer now wants the classic Sanguosha game.
- **Source.** The English Sanguosha site's [Roles](https://sites.google.com/site/englishsanguosha/rules/roles) and [Set Up](https://sites.google.com/site/englishsanguosha/rules/set-up) pages. They are a fan translation, not Yoka's text, and they leave gaps that this doc fills.

## Goals, non-goals, anti-goals

- **Goals.**
  - A full game from General selection to a winner, at 4 to 8 seats.
  - Pass and Play and Play vs Bots, with role-aware bots.
  - Online rooms, local development only.
  - Guozhan keeps working exactly as it does.
- **Non-goals (later stages).**
  - Online rooms in production.
  - 2, 3, 9 and 10 seats.
  - Wiki pages, the Tutorial and the Vietnamese native review.
  - Role-option variants (the alternative 4, 8 and 10 seat sets).
  - Double General for Identity, and every later mode, pack and variant named under "Modes, content packs and variants".
- **Anti-goals.**
  - A seat's hidden role must never reach another viewer: Not in state, events, logs or bot views.
  - No copy of the card, damage or response code for Identity.
  - No role-specific `if` inside cards or skills.

## Constraints

- **Layering.** The engine stays free of Angular and browser code. The UI asks the engine for legal actions and never decides rules.
- **Extensibility.** Identity is a `GameModeDefinition` registered beside `guozhan`, not a branch inside it. See "Modes, content packs and variants" for what the rooms and setup must allow for.
- **Process.** Rule text is written here before code. Each stage is its own branch and pull request, and the agent never merges or pushes to `main`.
- **UI text.** English Title Case for labels and sentence case for sentences, and a Vietnamese draft for every new string.
- **Production gate.** Online Identity is switched off in production on the server as well as in the app.

## Approaches

- **A. One-General seat in the same engine (chosen).**
  - Add the `identity` mode and give seats an optional Deputy: A seat holds a main General and no Deputy.
  - Reuses turn, card, damage and response code; costs a "no Deputy" path in the code that reads Deputies (11 engine files, 9 bot files, 37 app files mention Deputy).
- **B. Guozhan with a hidden placeholder Deputy.** Rejected: Dead values leak into HP, reveal and skill ownership, and every later rule works around them.
- **C. A separate engine.** Rejected: It duplicates cards and the response pipeline, so every new card would be built twice.

## Modes, content packs and variants

The developer's roadmap needs three separate axes, so a room never says just "which deck".

- **Mode.** The rules and the win condition: Guozhan and Identity now; Hu Lao Gate, Couples, Boss, Reincarnation, 1 vs 1 and 3 vs 3 later.
- **Content pack.** Generals, cards and skills added to a mode's pool: The Identity and Kingdom Wars decks now; Kingdom Wars expansions (Quan Lam Thien Ha, The Bi Thien) later.
- **Variant.** A rule option inside one mode: Double General (a seat holds two Generals) for Identity.
- **A room carries all three:** `{ modeId, contentPackIds, rules }`. The server and protocol use the mode registry and the pack registry, not a fixed list of deck ids.
- **A mode owns its seat data.** Roles are Identity's, not the engine core's. A team mode (1 vs 1, 3 vs 3, Couples) or Boss will hold its own per-seat data and win check, so the core must not assume roles or Forces.
- **Variant rules are the optional Deputy.** Approach A's seat with a main General and an optional Deputy is exactly what Double General needs, so the "no Deputy" path in Stage 1 is a rule of the mode, not a removal of Deputy support.
- **Names.** The two Kingdom Wars expansions are named here as the developer gave them; their English names are confirmed when each is specified.
- **Out of scope now.** None of these later modes, packs or variants is built here. This design only keeps their seams open.

## Rules

Rules the pages state are marked "pages"; rules the developer's earlier decisions or this doc fill in are marked "call".

### Roles and seats

- **Roles.** Lord, Loyalist, Rebel, Traitor (the developer chose Traitor over Spy, Renegade and Ambitionist). The names live in one translation table so a rename is one file.
- **Role sets (pages).**

| Seats | Lord | Loyalist | Rebel | Traitor |
|---|---|---|---|---|
| 4 | 1 | 0 | 2 | 1 |
| 5 | 1 | 1 | 2 | 1 |
| 6 | 1 | 1 | 3 | 1 |
| 7 | 1 | 2 | 3 | 1 |
| 8 | 1 | 2 | 4 | 1 |

- **4 seats (call).** The pages list two sets, 1 Lord, 1 Loyalist, 1 Rebel, 1 Traitor and 1 Lord, 2 Rebels, 1 Traitor. The table uses the second; the first is a later variant.
- **Dealing (pages).** Roles are dealt at random from the seed.
- **Reveal (pages).** The Lord's role is public from the start. Every other role is hidden until that seat dies, and a dead seat's role is then public (call: This is the standard rule; the pages do not state it).
- **Turn order (call).** Counter-clockwise from the Lord, as in the Rules Wiki.

### General selection

- **Lord first (pages).** The Lord chooses before anyone else. The Lord sees three candidates: Lord-skill Generals available, plus two random others (pages: "the King chooses from all the King-ability characters available, and also receives two random non-King characters").
- **Others (pages).** Each other seat is dealt 5 candidates and keeps 1; with too few Generals, 3 each.
- **Order of the others (call).** They choose at the same time, after the Lord has chosen. The Lord's choice stays hidden until the game starts (changed 2026-12-11: every pick, the Lord's included, is revealed only when selection ends).
- **Dealing in three steps (2026-12-10).**
  - **1. Roles** are dealt.
  - **2. The Lord picks first** from every General with an available Lord skill plus 2 random Generals without one.
  - **3. Then the others pick.** Every General the Lord did not choose, the Lord's other candidates included, is shuffled and dealt 5 to each other seat (3 when too few). The deal happens when the Lord chooses, not at setup.
  - **Spare Generals** (for Forms) are what is left after that deal.
  - **Secrecy.** The shuffled pool stays in the full state only; redaction drops it.
- **No Deputy.** A seat has one General, so Kingdom is only a label and affects nothing.
- **HP (pages).** A seat's max HP is its General's printed HP; the Lord gets +1 at 5 or more seats. This replaces Guozhan's combined HP.
- **Starting hand (pages).** 4 cards each.

### Lord skills

- **Active for the Lord seat only (call).** A Lord skill works only while its holder is the Lord. The skill data (`lord: true`, 9 skills today) already exists. Lord skills of a Loyalist's, Rebel's or Traitor's General are not used.
- **Status (2026-12-07).** All nine Lord skills are built and listed in `IMPLEMENTED_LORD_SKILL_IDS`; their rules are in `docs/superpowers/specs/2026-12-04-identity-lord-skills-zuo-ci-design.md`.
- **Each Lord skill needs its rule text** before it is implemented, one at a time, using the existing add-general skill flow. Stage 1 ships the mode with Lord skills as the content marks them today, and each one is switched on as its rules are written.

### Winning

- **Lord and Loyalists (pages).** Win when every Rebel and Traitor is dead.
- **Rebels (pages, call).** Win when the Lord is dead and the Traitor is not the last seat alive.
- **Traitor (pages).** Wins only if the Traitor is the last living seat after killing the Lord one-on-one: Every Rebel and Loyalist is dead first, the Lord is then killed by the Traitor.
- **Several at once (call).** The Lord's death is checked first. If the Lord dies while any seat other than the Traitor lives, the Rebels win. If the Lord and the Traitor die together and nobody else lives, the Rebels win.
- **Result.** `GameResult` gets the winning role side and the roles of all seats, which become public when the game ends.

### Role and HP events (2026-12-09)

- **Role reveals.** A role turning public is logged, like a General's reveal: The Lord's when the Lord's General is chosen, every other role at its seat's death, before the elimination. The event carries no role, so nothing in the log names a hidden role; clients read the role from the seat.
- **The Lord's bonus.** The +1 max HP and HP is logged as an HP grant. The selection announces it (`hpBonus`), so the Lord's choosing screen shows the seated HP (printed HP plus 1 at 5 or more seats).
- **History and playback.** Action History lines: "Seat 2 is the Lord", "Seat 3 was a Rebel" and "Seat 2 gets +1 max HP and HP". Playback gives the role reveal a 700 ms beat, with the role badge flipping as a General's portrait does.

### Kills

- **Killing a Rebel (pages, changed 2026-12-11).** The killer draws 3 cards, unless the killer is a Rebel too (the developer's kill matrix: a Rebel killing a Rebel gets nothing).
- **Killing a Loyalist (pages).** No bonus.
- **The Lord kills a Loyalist (pages).** The Lord discards every hand and equipped card.
- **Killing a Traitor (pages).** No bonus.
- **Dying by other means (call).** Death by Lightning or a skill with no killer gives no bonus and no penalty.
- **Not covered (call).** No penalty for other roles killing teammates, since the pages give none.

## Design

### Engine

- **Seat** gets `role` (full state only; redacted to the Lord's role and dead seats' roles for other viewers). The Deputy slot and `allegiance` are absent in Identity.
- **`identityMode`** (`modes/identity.ts`): `setup` (roles, selection, HP, hands), `checkWinCondition`, kill hooks as triggers, and `maxSeats`.
- **General selection** gets a staged mode: Lord alone first, then the rest. Guozhan's simultaneous selection stays as it is.
- **Redaction.** `redactStateForSeat` and `redactEventsForSeat` mask roles. A role-reveal event is emitted on death.
- **Deputy-aware code** gets a one-General path: Combined HP becomes plain HP, reveal and Kingdom logic are skipped.

### Content

- **Mode and pack are separate (call).**
  - The Identity pack is the pool Identity mode draws from today, and the Kingdom Wars pack is Guozhan's.
  - A mode lists the packs it accepts. Guozhan with the Identity pack stays possible in engine tests and the simulator, and setup offers only accepted pairs.
- **Lord skill gating** reads the seat's role.

### Bots

- **Role-aware policies.** Rebels attack the Lord, Loyalists protect the Lord, the Traitor balances.
- **Guessing roles.** A bot treats an unrevealed seat's role as unknown and infers it from that seat's actions toward the Lord. Bots never read the hidden role of another seat.
- **Simulation.** The headless simulator plays Identity games, so balance and crashes show up in runs.

### Server and protocol

- **Protocol** carries `modeId`, `contentPackIds` and `rules` in place of the fixed deck list (`DECK_IDS`), plus the role fields, with the mapping layer kept.
- **Registries.** Modes and packs are registered, and each registration says whether it may run in production. Identity registers as development-only.
- **Server gate.** Creating a room for a development-only mode is refused when `NODE_ENV` is production, with a clear error. A later mode uses the same gate with no new code.

### App

- **Setup.** The deck picker becomes a mode picker with a pack choice under it, filtered to the pairs the mode accepts. Variants appear as options of the chosen mode. Online setup lists a development-only mode only with the dev flag.
- **Flags.** A new entry in `FEATURE_FLAGS` follows `DEV_FEATURES`, like `playOffline`, so production builds leave it off.
- **Board.** Shows the viewer's own role, the Lord's role, a role badge on dead seats, and a result screen listing every role.
- **Text.** Role names, win text and kill-reward lines in English and a Vietnamese draft.

## Stages

1. **Engine and rules.** The mode, roles, selection, wins, kills, redaction, tests and a simulation run.
2. **Bots.** Role-aware bots and balance runs in the simulator.
3. **App.** Pass and Play and Play vs Bots, the mode picker, the board and the result screen.
4. **Online, local only.** The room contract (`modeId`, `contentPackIds`, `rules`), the registries with the production gate, and the dev flag.

## Calls made after the builder check

- **Deck content.**
  - The Identity pack is dealt as it is today, and Kingdom Wars cards (Wuxie Kingdom, Ally Far Attack Near, Amass, Ascertain) stay in the Kingdom Wars deck only.
  - Stage 1 starts with an audit: Every General in the Identity deck is checked for skills that need a Deputy, a Force or a reveal, and each hit is fixed or the General is left out of Identity candidates.
  - If the audited pool cannot deal 3 candidates to each seat, `maxSeats` lowers the table size and setup refuses larger tables.
- **Lord candidates.** The Lord's pool is Generals whose Lord skill is implemented, plus two random others. A Lord never holds an inert Lord skill.
- **Saved data.** The changes are additive: Old Guozhan games, results and profile stats load unchanged, and a seat without a `role` is a Guozhan seat. Identity results are outside the profile's stats until a later stage, which is safe because production blocks Identity.
- **Pass and Play.** Redaction stays per seat, and the existing "Pass the device to" screen is the hand-off. A role-peek step is a Stage 3 decision.
- **Killer.**
  - The killer is the source of the damage that took the victim to 0 HP, also through Duel, Barbarians and chain damage.
  - A seat that kills itself, or dies with no source, gives no reward and no penalty.
- **Order on a killing blow.** The win check runs first. If the kill ends the game, no reward or penalty applies.
- **Traitor fallback.** If the Lord dies by a cause other than the Traitor while the Traitor is the only seat left, the Traitor wins (last seat standing). If anyone else lives, the Rebels win.
- **Seats and first turn.**
  - Seats keep their positions and roles are dealt at random, so the Lord can sit anywhere.
  - The Lord takes the first turn, then play goes counter-clockwise.
  - The host chooses the seat count and bots fill empty seats, as in Guozhan.

## Left to the builder

- Exact file layout, event names and test structure.
- How the staged selection is stored in `GeneralSelectionState`.
- The bot heuristics' numbers.
- Which Lord skills are switched on in which stage, given each one's rule text.
