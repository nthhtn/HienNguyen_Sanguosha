# Test Game Page Design

## Intent

A local-development page that starts a game against bots with the exact Generals and roles the developer names, so a skill or a matchup can be tested without waiting for a lucky deal.

## Goals

- **Every mode:** Guozhan, Identity, Landlord and Hulao Gate.
- **Generals per seat:** One for the single General modes, a Main and a Deputy for Guozhan.
- **Roles per seat:** Who is the Lord, a Loyalist, a Rebel, the Traitor, the Landlord or Lü Bu.
- **Legal line-ups only:** Nothing a real deal could not produce.
- **Development only:** Absent from production builds.

## Non-goals

- Choosing starting hands, showing the bots' hands, or controlling the bots' moves.
- Online rooms and the server.
- Any change to the Setup screen, the game rules or the bots.

## Approaches

- **A separate dev page (chosen by the developer):** Leaves the Setup screen alone. It costs a second small form.
- **A switch on the Setup screen:** One form, but it changes a screen that is to stay as it is.
- **A fifth game mode:** Not a different set of rules, yet it would touch the mode registry, the online rooms and the server.

## The page

- **Route:** `/preview/test-game`, listed in `dev-routes.ts` before `preview/:scenarioId`, with a tile at the top of `/preview`. Production builds replace that file, so the page is not in them.
- **Form:** Mode, add-on packs the mode accepts, seat count within the mode's range, then one row per seat ("You", then "Seat 1" and so on).
- **General pickers:** Searchable, showing the General's name in the current language and its Force. An empty picker means Random.
- **Playing:** Start Game shows the real board on the same page, under a bar with two buttons:
  - **Change Line-Up:** Back to the form, filled in as it was.
  - **Restart:** The same line-up with a new shuffle.
- **Remembered:** The last line-up is kept in the browser's local storage. A stored value that is no longer valid falls back to the defaults.
- **Text:** English and Vietnamese catalog keys, the Vietnamese as a draft.

## Line-up rules

- **No duplicates:** A General taken by one seat is not offered to another.
- **Guozhan:** Generals of the Kingdom Wars deck. The Main and the Deputy share a Force, so once one is chosen the other picker offers that Force only.
- **Identity roles:** The seats always hold the table's exact role set. Giving a seat a role swaps it with a seat that holds that role. Shuffle Roles deals them at random.
- **Identity Generals:** The Lord is not offered a General whose only Lord skills are not built. Only the Traitor is offered God Generals, and only with their pack ticked.
- **Landlord:** One seat is the Landlord, the others are Peasants.
- **Hulao Gate:** One seat is Lü Bu, with his fixed General. The Allies' roles follow from the turn order. The mode's banned Generals are not offered.
- **A choice made illegal by a later change** (a role, a pack, a mode or the seat count) goes back to Random.

## How a game starts

A pure function in the app's `dev/` folder, tested without Angular, turns a line-up into a `GameState`:

1. **Fill the blanks:** Random seats are drawn from what the rules above leave, seats with one General of a Guozhan pair first.
2. **Create the game:** `createGame` with the mode's normal rules. Landlord and Hulao Gate already take the seat as a rule. For Identity, it tries seeds until `dealRoles` gives the wanted roles, so no new rule is needed (at most 840 different role deals, and the check is one small shuffle).
3. **Seat the Generals:** For each seat in choosing order, its candidates become the named Generals and the engine resolves a normal `ChooseGeneralsAction`. The mode's own triggers (HP bonuses, for example) run as in any game.
4. **Keep the spares clean:** Named Generals are taken out of the spare pool, so Zuo Ci cannot be dealt a Form that is in play.

The page hands the state to `GameService.startFromState`. You play Seat 0 and every other seat is a bot. Roles and unrevealed Generals stay hidden on the board as in a real game.

## Constraints

- **Rules stay in `engine` and `content`:** The page asks them for pools, role sets and seat limits. `content` gains one exported helper, the Generals a Lord may be dealt; nothing else in it changes.

## Testing

- **The starter:** Each mode seats exactly the named Generals and roles, blanks are legal and unique, HP matches a normal game, and the spare pool holds no seated General.
- **The page:** Role swaps, illegal choices cleared, the line-up remembered, Restart and Change Line-Up.
- **Production:** The replaced routes stay empty.
- **By hand:** One game per mode started in the browser.

## Left to the builder

- The picker's exact component and layout, and the local storage key.
