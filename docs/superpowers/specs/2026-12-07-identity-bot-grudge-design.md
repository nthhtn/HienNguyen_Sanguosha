# Identity Bots: A Grudge Against Seats That Hit Them

- **Date:** 2026-12-07
- **Size:** A small change, so this is the short design. The developer approved the approach in the conversation ("Go with the full rule").

## Intent and why

- **What was seen.** In a 4-seat Identity game the developer, as the Traitor, dealt 2 to 3 damage to a Loyalist bot holding Xiahou Dun. Unyielding never offered to judge against them.
- **Cause.**
  - A bot decides who is an ally from a loyalty score read off the public log (`loyaltyScore`, `identityAlly` in `projects/bots/src/lib/identity.ts`).
  - Healing the Lord scores plus 1, and a hit on a seat counts against the hitter only when that seat already looks loyal.
  - A Traitor who guards the Lord therefore looks loyal to a Loyalist bot, and the hits on the bot itself were not counted at all.
  - Unyielding fires only at a non-ally (`wantsSkill`, `harmable`), so it stayed silent.
- **Goal.** A bot treats a seat that has hit it as a foe, as a person would.

## The rule

- **Grudge.** A seat that has dealt damage to me is not my ally from then on, whatever its loyalty score says.
- **What counts.** Damage with a living source other than me, read from the public log. Area cards do not count: Hail of Arrows and Barbarians hit everyone and say nothing about the hitter.
- **The Lord is exempt.** A Loyalist still sides with the Lord when the Lord hits them, and the Lord's own reading of a seat already turns on hits against him.
- **Where.** Inside `identityAlly`, so it changes every Identity decision that asks whether a seat is an ally: Unyielding and other skill asks, attack targets, who the bot protects and helps.
- **Cache.** The grudge set is computed once per log with the existing per-log reading (`readingOf`), not once per pair of seats.

## Goals, non-goals, anti-goals

- **Goals.** Unyielding and similar asks fire against a seat that hit the bot; bots hit back at those who hit them.
- **Non-goals.**
  - Other under-used skills (a report of how often each optional skill is asked and used comes later).
  - Forgiving a grudge, or weighing grudges by how much damage was dealt.
  - Guozhan: the rule is read only for Identity seats.
- **Anti-goals.** Two Rebels who hit each other once should not break up a winning side by accident: only direct hostile damage counts, and the balance sweep must still finish every game with each side at 15% or more.

## Approaches considered

- **Apply the grudge only to optional-skill asks** (inside `wantsSkill`). Safer, but the bot would still protect and help the seat that keeps hitting it. Not picked.
- **Raise the weight of hits on the bot in `loyaltyScore`.** Hits are read from the Lord's point of view, so a personal weight would mix two viewpoints. Not picked.
- **Picked: the grudge inside `identityAlly`.** One place, one rule, and every ally question follows it.

## Verification

- A test where a Loyalist bot, hit by a seat that looks loyal, treats it as a non-ally, and one where it still treats the Lord as an ally.
- A test that area damage and the Lord's hits create no grudge.
- A test that Unyielding is used against that seat.
- `npm run sim -- identity-balance 100 4-8 rule-based 1` before and after: every game finishes, and the two are compared in the PR.

## Left to the builder

- Naming and where the grudge cache lives in `LogReading`.
