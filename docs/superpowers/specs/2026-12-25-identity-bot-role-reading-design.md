# Identity Bots: Weighing Role Deals and Protecting the Lord

- **Date:** 2026-12-25
- **Size:** A project. The developer picked the approach ("Weigh role deals", option B); approved and built on 2026-12-25; see [Results](#results).
- **Builds on:** `docs/architecture/how-bots-decide.md` (section 10) and `2026-12-07-identity-bot-grudge-design.md`.

## Intent and why

- **Intent.** An Identity bot works out who is on its side from public behaviour and the public role counts, as a careful person would, and spends its Wuxie on the Lord when the Lord's life matters to it.
- **Why.** Role reading is the biggest weakness measured on 2026-12-25 (150 bot-only games per seat count, seeds 1 to 150, each share good to about 8 points):

| Seats | Lord side wins | Lord side wins if it knew every role |
|---|---|---|
| 4 | 11% | 12% |
| 5 | 54% | 83% |
| 6 | 29% | 42% |
| 7 | 44% | 72% |
| 8 | 27% | 37% |

- **What goes wrong today.**
  - Only acts towards the Lord, or against a seat already read as loyal, are evidence. Attacking a likely Rebel earns nothing.
  - The Lord aims 7 to 13% of his attacks at Loyalists (5 to 8 seats). Rebels aim almost none at Loyalists.
  - The role counts are never used: At 5 seats a Loyalist does not know that every hidden seat is a foe.
  - No bot spends a Wuxie for the Lord.

## Goals, non-goals, anti-goals

- **Goals.**
  - Each role reads the others better, and acts on it when it attacks, helps and answers.
  - Loyalists, and the Traitor while he needs the Lord, protect the Lord with Wuxie.
  - Every reading can be explained: A developer can print why a bot suspects a seat.
- **Non-goals.**
  - Balancing win rates or changing the role mix.
  - A Traitor who weakens the stronger side (the next project; this one gives him the numbers for it).
  - General picks, Lord skills, passive Rebels who cannot reach the Lord.
  - Guozhan, Landlord and Hulao Gate.
- **Anti-goals.**
  - Cheating: Nothing may come from a hidden role, a hidden hand or the seed.
  - A bot that turns certain after one card, or that can never change its mind.
  - Breaking the grudge rule the developer approved on 2026-12-07.

## Approaches

- **A. Patch the loyalty score.** Add trust for hitting a likely Rebel, drop area attacks, stop the double count. Smallest change, but it cannot use role counts or tell a Traitor from a Loyalist.
- **B. Weigh every role deal. Picked by the developer.** List every deal the public counts allow and make each more or less likely as seats act. More code and a table to tune, but it uses counts, death reveals and chains of evidence.
- **C. A trained model.** Ruled out: Its choices cannot be explained and it needs retraining as Generals are added.

## How reading works

### Deals

- **Counts.** The role mix for the seat count comes from the mode's own rules in `content` (`identityRules.ts`), never from a second copy in `bots`.
- **Fixed roles.** The bot's own role, the Lord, every revealed (dead) seat, and any seat showing a God General.
  - Only the Traitor is dealt God Generals (`modes/identity.ts`), so a face-up one names him, as any player at the table can see. The bot reads this from the `content` rule.
- **Deals.** Every way to give the remaining roles to the remaining seats, all equally likely at the start. There are at most 105 (the Lord's view at 8 seats).
- **Result.** For each other seat: The chance that it is a Loyalist, a Rebel or the Traitor. The chances add up to 1.

### Evidence

Each piece of evidence multiplies a deal's weight by a factor that depends on the actor's and the target's role in that deal. Above 1 means "fits", below 1 means "does not fit".

**Hostile act** (starting values):

| Actor | At the Lord | At a Loyalist | At a Rebel | At the Traitor |
|---|---|---|---|---|
| Lord | - | 0.6 | 1.5 | 1.2 |
| Loyalist | 0.1 | 0.4 | 2 | 1.5 |
| Rebel | 3 | 1.5 | 0.4 | 1 |
| Traitor | 0.4 | 1 | 1.5 | - |

**Help** (starting values):

| Actor | For the Lord | For a Loyalist | For a Rebel | For the Traitor |
|---|---|---|---|---|
| Lord | - | 2 | 0.4 | 0.8 |
| Loyalist | 3 | 2 | 0.3 | 0.8 |
| Rebel | 0.1 | 0.3 | 3 | 0.8 |
| Traitor | 2 | 0.8 | 0.5 | - |

- **Hostile act.**
  - Playing Sha, Duel, Blaze, Steal, Break, Capture or Starvation at a chosen seat, outside a response.
  - A Steal or Break that takes a delayed Tool out of its target's judgment area is help instead, because it frees that seat.
  - Playing Coerce, which counts against the seat the Sha is demanded on, not the weapon's holder.
  - Damage a seat deals with no card behind it (a skill).
- **Help.**
  - A Peach played on another seat or to save it when dying.
  - A Wuxie that cancels a harmful Tool on that seat. A Wuxie that cancels a helpful Tool on it is a hostile act instead.
- **Never evidence.**
  - The bot's own acts: It learned nothing from its own choice, and counting them would make it surer of its own guess. Acts by others at the bot do count.
  - Barbarians, Hail of Arrows and Lightning, which choose nobody.
  - The Sha a Coerce forces and the Duel Sow Discord forces, because their player did not choose the target.
  - Damage from a card, because the play already counted. This also leaves out the damage a Duel deals back.
  - A Wuxie that counters a Wuxie, a Wuxie whose Tool cannot be found in the log, and anything done to oneself.
  - A pass: The bot cannot know whether the seat held an answer.
- **Limits.**
  - The same actor, target and kind counts at most 3 times.
  - No factor is 0, so only a fixed role is certain, or one the counts leave no choice about.

### Example

At 5 seats (a Lord, a Loyalist, two Rebels, a Traitor), Seat 1 is the Loyalist:

- **At the start:** Seats 2, 3 and 4 are each 67% Rebel, 33% Traitor and 0% Loyalist. None is an ally, so Seat 1 need not hold fire.
- **Seat 2 plays Sha at the Lord:** Seat 2 goes to about 94% Rebel. Seats 3 and 4 each drop to about 53% Rebel.

## How the reading is used

### Allies (`identityAlly`)

- **Threshold.** A seat is an ally when the chance that it is on the bot's side is at least 0.7: A Loyalist for the Lord and Loyalists, a Rebel for Rebels.
- **The Lord.** Always an ally of a Loyalist, never of a Rebel, and an ally of the Traitor until the final duel, as today.
- **Traitor.** Has no other ally, as today.
- **Grudge.** A seat that has dealt the bot damage is no ally, as today. The one new exception is a seat whose role is certain and on the bot's side.

### Whom to attack (`identityRankFor`)

- **Lord and Loyalist.**
  - Score 300 times the chance of Rebel plus 150 times the chance of Traitor.
  - Hold fire on a seat whose chance of Loyalist is 0.18 or more, unless it made a hostile act at the Lord or the bot and that chance is below 0.5.
  - At 0.18 the Lord waits for evidence at 5 to 8 seats, where that chance starts between 0.2 and 0.33. At 4 seats there is no Loyalist, so he attacks at once.
  - A Loyalist attacks at once at 5, 6 and 8 seats (0, 0 and 0.17) and waits at 7 (0.2).
- **Rebel.**
  - The Lord first (1000), then 300 times the chance of Loyalist.
  - Hold fire on every other seat whose chance of Loyalist is below 0.5.
- **Traitor.** 300 times the chance of Rebel. He still holds fire on the Lord until the final duel.
- **Final duel.** The last other living seat is never held, as today.
- **Usual terms.** HP, kill, danger and threat stay on top, as today.

### Protecting the Lord

- **Who.** A Loyalist, and the Traitor while the Lord counts as his ally.
- **Wuxie.**
  - Cancel Duel, Blaze, Capture, Starvation, Lightning, Barbarians or Hail of Arrows on the Lord.
  - Cancel Steal or Break on the Lord only with a second Wuxie in hand.
  - Never cancel a Tool an ally used, except Barbarians or Hail of Arrows when the Lord is at 1 HP.
  - A delayed Tool on the Lord is always cancelled, a Lightning he placed himself included: The engine names the judged seat as its user, whoever placed it.
- **Own mass attacks.** Neither plays Barbarians or Hail of Arrows while the Lord is at 1 HP.
- **Not covered.** Other allies get no Wuxie, and a Rebel's Wuxie stays for himself.

## Constraints

- **Pure and framework-free.** The reading is a function of the bot's view. It keeps no memory of its own, so a reconnect or replay gives the same answer.
- **One source of facts.** Every reader of roles (`stanceOf`, `identityAlly`, the ranker) uses the new reading, with no mix of old and new in one bot.
- **Frozen bots stay frozen.**
  - Today's Identity behaviour is kept as a new frozen policy, `rule-based-v7`, to compare against.
  - The older frozen policies also keep the old reading.
  - `rule-based`, which the app and server use, gets the new one.
- **All numbers in one place.** The two tables, the cap and the thresholds sit in one constants file with a comment on each.
- **Speed.** An Identity sweep takes at most 25% longer than today.

## How it is judged

- **Side-by-side runs.** A new simulator command plays the same seeds twice: Once all with `rule-based-v7`, once with the new bot on one side only (Lord side, Rebels or Traitor).
- **Seeds.** Numbers are tuned on one range of seeds and judged once on a fresh range, with at least 500 games per seat count.
- **Gates.**
  1. The new Lord side wins clearly more, pooled over 5 to 8 seats: The 95% interval of the difference is above 0.
  2. The new Rebels and the new Traitor do not win clearly less.
  3. The Lord aims a smaller share of his chosen-seat attacks at Loyalists than today, pooled over 5 to 8 seats.
  4. When a bot reads a seat as an ally, it is right at least 80% of the time, pooled over 5 to 8 seats.
     - Counted once per bot and living seat at the start of each of the bot's turns.
     - The Lord and seats of certain role are left out, so easy answers cannot carry the gate.
  5. Every game finishes, and `findRoleLeaks` stays clean.
- **Reported, not a gate.** Win shares with every seat on the new bot, at 4 to 8 seats.
  - Better reading may push the Rebels under the old 15% line at 5 seats: With perfect reading on every side they won 9%.
  - This design ships anyway and records it in `docs/deferrals.md`, because the goal is smarter play and balance is its own project.
- **Tests.** The deal list and counts, each kind of evidence and each exclusion, the example above, the God General case, the thresholds, the grudge exception, every Wuxie rule, and a check that frozen policies decide as before.

## Left to the builder

- File and function names, and how a policy selects the old or the new reading.
- Caching.
- Tuning the tables and thresholds within the shape above. Final values are recorded here under Results.
- Updating `how-bots-decide.md`, `bots-and-simulation.md` and the Identity bot entries in `docs/deferrals.md`.

## Results

Judged on 2026-12-25, `rule-based` against `rule-based-v7`, twice, each time on 500 unseen games at each of 5 to 8 seats:

- **First round** (seeds 10001 to 10500): All gates met: Lord side +7.3, Rebels +5.6, Traitor +1.4.
- **Then the final review** found three faults, fixed without retuning: Delayed Tools on the Lord were never cancelled, Sow Discord's forced Duel blamed the seat that was forced, and breaking a delayed Tool off the Lord read as an attack on him.
- **Second round** (seeds 20001 to 20500), on the fixed code. Every number below is from it.

**Final values.** These replace the starting values above:

- **Ally threshold:** 0.8 (was 0.7).
- **A Rebel's hostile act:** 4 at the Lord (was 3) and 2 at a Loyalist (was 1.5).
- **The example** now reads 95% Rebel for Seat 2 and 52% for Seats 3 and 4.
- **Consequence:** At 5 seats the Lord does not trust a seat for its Peaches alone, because the Traitor plays them too. He does once that seat also attacks his attacker.

**Gates.** All met, with 0 unfinished games:

| Side with the new bot | Wins | With `rule-based-v7` | Difference (95% interval) |
|---|---|---|---|
| Lord side | 50.0% | 41.0% | +8.9 (+6.5 to +11.3) |
| Rebels | 52.3% | 48.3% | +4.0 (+1.7 to +6.3) |
| Traitor | 11.7% | 10.7% | +1.1 (-0.0 to +2.1) |

- **The Lord's attacks at Loyalists:** 2.8% (was 9.1%).
- **Ally reads:** 95% right over all sides: 99% for Rebels, 86% for the Lord side. The Lord side is weakest at 5 and 6 seats (69% and 71%), where the Traitor looks loyal.
- **Rebels at 5 seats** may be slightly worse: -4.6 (-8.2 to -1.0) in this round, +0.4 in the first. The gate is pooled, so it passes.
- **Speed:** About 7% more time per action at 8 seats.

**Lord side by seat count:**

| Seats | New | Old | Difference (95% interval) |
|---|---|---|---|
| 5 | 63.2% | 55.8% | +7.4 (+2.5 to +12.3) |
| 6 | 35.6% | 28.6% | +7.0 (+2.3 to +11.7) |
| 7 | 66.2% | 52.8% | +13.4 (+8.8 to +18.0) |
| 8 | 34.8% | 27.0% | +7.8 (+3.1 to +12.5) |

**Balance.** Every seat on the new bot, `identity-balance 500 4-8 rule-based 20001`:

| Seats | Lord side | Rebel | Traitor |
|---|---|---|---|
| 4 | 15.0% | 59.2% | 25.8% |
| 5 | 62.6% | 21.6% | 15.8% |
| 6 | 32.8% | 60.0% | 7.2% |
| 7 | 57.0% | 34.2% | 8.8% |
| 8 | 31.0% | 65.0% | 4.0% |

Rebels at 5 seats stay above the old 15% line.

**Tuning trials.** 300 games at each of 5 to 8 seats (seeds 1 to 300), pooled difference in points. The Traitor's stayed at +0.2 or +0.3 throughout.

| Trial | Lord side | Rebels | Kept |
|---|---|---|---|
| Starting values | +9.9 | +1.8 | - |
| `holdLoyal` 0.15 | +9.6 | +1.8 | No |
| `holdLoyal` 0.24 | +7.8 | +1.8 | No |
| `holdLoyal` 0.3 | +4.0 | +1.8 | No |
| `ally` 0.6 | +9.8 | +1.8 | No |
| `ally` 0.8 | +10.2 | +1.7 | Yes, and on for every trial below |
| `rebelTargetsLoyal` 0.35 | +10.2 | -1.8 | No |
| `rebelTargetsLoyal` 0.65 | +10.2 | +1.8 | No |
| Loyalist at Rebel 3, Rebel at Rebel 0.25 | +7.2 | +2.1 | No |
| Weaker evidence from the Lord's attacks | +10.2 | +1.8 | No |
| Rebel at the Lord 4, at a Loyalist 2 | +10.9 | +2.2 | Yes |
| Loyalist helps the Lord 4, Traitor 1.5 | +10.4 | +1.7 | No |
