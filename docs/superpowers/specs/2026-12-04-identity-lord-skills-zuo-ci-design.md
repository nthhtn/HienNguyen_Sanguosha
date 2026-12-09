# Identity Lord Skills and Zuo Ci Design

Switches on the nine Lord skills in Identity and gives Zuo Ci an Identity deal rule. Discussed in conversation on 2026-12-04; the rule text below is the draft the developer confirms skill by skill.

## Intent

- **What.** The 9 Lord skills work for the Lord seat in Identity, and Zuo Ci returns to the Identity pool.
- **Why.** Both are open entries in `docs/deferrals.md` ("Identity Lord skills are inert", "Zuo Ci is left out of Identity"). Until they are done, no Lord skill General is dealt to the Lord and Zuo Ci is never dealt at all.
- **Source.** The skill text in `projects/content/data/generals/*`, from the English Sanguosha site. Their wording says "King Ability" and names Forces, which Identity has to translate.

## Goals, non-goals, anti-goals

- **Goals.**
  - Each Lord skill works as its text says, for the Lord seat only (`lordSkillInert` already gates this).
  - Generals with an implemented Lord skill join the Lord's candidates, and `IMPLEMENTED_LORD_SKILL_IDS` lists the nine.
  - Zuo Ci is dealt in Identity, with Forms, and leaves `IDENTITY_EXCLUDED_GENERAL_IDS`.
  - Guozhan plays exactly as before.
- **Non-goals.**
  - Bot tuning for Lord skills (the deferral stays). Bots only answer the new windows legally.
  - Lord skills in Guozhan, which stay inert.
  - A parallel multi-responder window (approach B) or out-of-turn "play for the Lord" actions (approach C).
- **Anti-goals.**
  - No role-specific `if` inside cards or skills: A Force-based Lord skill reads printed Forces, never roles.
  - No hidden role or hidden Form reaches another viewer.

## Rules

### Members of a Force

- **Printed Force (developer's decision).** A "member of Wei, Shu or Wu" is any seat whose General is printed with that Force, whatever its role. A Rebel from Wei can answer Escort.
- **Zuo Ci (developer's decision).** From the moment he picks a Form, that Form's Force is his Force for every Force-based Lord skill, and it can change when he picks another Form. Before he picks one, he belongs to no Force.
- **Other seats.** A seat's Force is its General's printed Force for the whole game.

### The nine Lord skills

All work only while their holder is the Lord. "Other" means a seat that is not the Lord.

- **Escort (Cao Cao).** When Cao Cao needs to use a Shan, each other Wei seat may use a Shan for him, in turn order from him.
- **Fierce General (Liu Bei).** When Liu Bei needs to use a Sha, each other Shu seat may provide one, in turn order from him.
- **Rescued (Sun Quan).** A Peach from another Wu seat that saves Sun Quan from the brink of death heals him 2 HP.
- **Takeover (Sun Ce).** Other Wu seats may Compete with Sun Ce. If he wins, he keeps both cards. After Soul Position, he may refuse to Compete.
- **Exaltation (Cao Pi).** When another Wei seat flips a black Judgment card, that seat may let Cao Pi draw a card.
- **Violent Tyrant (Dong Zhuo).** When another seat deals damage to a player, that seat may let Dong Zhuo flip a Judgment card. On a spade, Dong Zhuo heals 1 HP.
- **Amber Sky (Zhang Jiao).** During their own turn, other seats may give Zhang Jiao a Shan or a Lightning.
- **Bloodline (Yuan Shao).** His maximum hand limit rises by 2 for every other living seat.
- **Seem Foolish (Liu Shan).** At the start of his turn, if his HP is the lowest or tied for the lowest, he gains 1 max HP, heals 1 HP and keeps Fierce General for good.

### Confirmed mechanics (add-general-skill)

- **Bloodline (confirmed).**
  - **Pattern:** A passive, compulsory rule that adds `modifiers.handLimitBonus?(state, seatId): number`, modelled on `distanceToOthersFrom`. It returns 2 for every other living seat.
  - **Build:** `handLimit` sums it over the seat's skills in play, so it takes a registry and every caller passes one.
  - **Tables:** No bot, hint or selection table is needed. Only the `handLimit` call at `rule-based.ts:116` changes.
- **Seem Foolish (confirmed).**
  - **Pattern:** A compulsory trigger on `after:PhaseChangedEvent` at his own Start Phase, checked every turn.
  - **Frequency (developer's correction):** It takes effect once per game, so a seat mark (`IncrementEffect { scope: 'seat', key }`) is checked in `condition`. The skill is also marked `limited: true`, which shows the "Hạn định kỹ" badge in the Wiki.
  - **Effect:** `GrantMaxHpEffect` +1 (it raises max HP and HP together, so there is no separate heal) and `GainSkillEffect` for `fierce-general`. A skill that reacts to healing does not fire.
  - **Tables:** `ABILITY_HINTS` needs a line in English and Vietnamese. No bot table is needed.
  - **Storyboard (confirmed):** Five beats: Start Phase with the least HP; Seem Foolish lights; max HP and HP +1; Fierce General is gained; the next turn shows nothing happens. Films are in `projects/content/preview-films/shu/liu-shan_seem-foolish/`.

- **Exaltation (confirmed).**
  - **Moment (developer's decision):** It fires on the final card, once the Judgment takes effect (`before:JudgmentDoneEffect`, with an `acted` mark so it asks once per Judgment, as Heaven's Envy does), not on the raw flip.
  - **Pattern:** Optional and decided by the flipping seat, so the skill opens `choiceOf(state, owner, { seatId: flipper, … })` with an `ability` reason. Cao Pi then draws 1.
  - **Scope:** Another Wei seat's Judgment of any kind, read by `colourFor`. Cao Pi's own Judgments do not count.
  - **Tables:** `ABILITY_HINTS` needs a line in English and Vietnamese. No bot table is needed, so bots decline.
  - **Storyboard (confirmed):** Four beats: a Wei seat's black Judgment; Exaltation lights; Cao Pi draws; a Shu seat's black Judgment does nothing. Films are in `projects/content/preview-films/wei/cao-pi_exaltation/`.

- **Violent Tyrant (confirmed).**
  - **Pattern:** A trigger on `after:DamageDealtEvent` for damage dealt by a living seat other than Dong Zhuo, to any player. The dealing seat is asked through `choiceOf(state, owner, { seatId: dealer, … })` with an `ability` reason, and a yes opens a `JudgeEffect` on Dong Zhuo whose result is read in `onJudged` (the final card).
  - **Effect:** A spade heals Dong Zhuo 1 HP.
  - **Edge cases (my call, confirmed):** Chain damage and self-inflicted damage count. A dealer who has died is not asked. Damage with no source never triggers it.
  - **Tables:** `READERS` in `judgmentOutcome.ts`, bot `goodForJudged` (a spade is good for Dong Zhuo) and `ABILITY_HINTS` in English and Vietnamese. A bot dealer declines.
  - **Storyboard (confirmed):** Four beats: a seat deals damage; the dealer may let Dong Zhuo flip; Dong Zhuo flips a Judgment; a spade heals 1 HP. Films are in `projects/content/preview-films/qun/dong-zhuo_violent-tyrant/`.

- **Rescued (confirmed).**
  - **Pattern (developer chose option A):** A `before:HealEffect` trigger on Sun Quan rewrites the heal from 1 to 2 when the latest `CardPlayedEvent` is a Peach played in his dying round (`inResponseTo.dyingSeatId`). The dying window's `onAnswer` hard-codes `amount: 1`, so `previewEffect` still shows 1 (cosmetic).
  - **Edge cases (my call, confirmed):** Only a dying-round rescue counts. A Peach from Sun Quan himself or from a non-Wu seat heals 1. A card played as a Peach counts (`card.as`). A Zuo Ci holding a Wu Form counts as Wu (`seatForce`). The heal is capped at max HP.
  - **Tables:** `ABILITY_HINTS` needs a line in English and Vietnamese. No bot table is needed.
  - **Storyboard (confirmed):** Three beats: Sun Quan at the brink of death; another Wu seat plays a Peach; Rescued lights and the Peach heals 2 HP, not 1. Films are in `projects/content/preview-films/wu/sun-quan_rescued/`.

- **Escort (confirmed).**
  - **Pattern (approach A):** A `before:OpenResponseEffect` trigger chains Cao Cao's Shan window to the next eligible Wei seat, as `WuxieCheckEffect.order` chains Wuxie Kingdom windows. Cao Cao is asked first, and the other Wei seats are asked in turn order from him only if he passes. No protocol change.
  - **Scope (my call, confirmed):** Living Wei seats other than Cao Cao, by printed Force (`seatForce`). A seat with no Shan is skipped without being asked. A card played as a Shan counts. The helper's own Shan leaves the helper's hand and counts as Cao Cao's dodge. The Eight Trigrams judgment is Cao Cao's and runs first.
  - **Tables:** `ABILITY_HINTS` in English and Vietnamese. No bot table is needed.
  - **Storyboard (confirmed):** Four beats: a Sha is used on Cao Cao; he needs a Shan and has none; Escort lights and a Wei seat may help; that seat uses a Shan and the Sha is dodged. Films are in `projects/content/preview-films/wei/cao-cao_escort/`.

- **Fierce General (confirmed).**
  - **Pattern (approach A):** The same `before:OpenResponseEffect` chain as Escort, for a Sha window. Liu Bei is asked first, and the other Shu seats are asked in turn order from him only if he passes.
  - **Scope (my call, confirmed):** Living Shu seats other than Liu Bei, by printed Force (`seatForce`). A seat with no Sha is skipped without being asked. It applies whenever a Sha is required of him (a Duel, for example), not when he chooses to play one. A card played as a Sha counts.
  - **Ruling (developer):** The helper's Sha answers the demand only. It is the helper's own card and does not count as Liu Bei's use for his Sha limits or Sha-use effects.
  - **Tables:** `ABILITY_HINTS` in English and Vietnamese. No bot table is needed.
  - **Storyboard (confirmed):** Four beats: a Duel is used on Liu Bei; he must use a Sha and has none; Fierce General lights and a Shu seat may provide one; that seat provides a Sha. Films are in `projects/content/preview-films/shu/liu-bei_fierce-general/`.

- **Amber Sky (confirmed).**
  - **Pattern:** A Play Phase button for another seat, started with `UseSkillAction` whose `owner` names the Lord's skill (`owner.seatId !== seatId`). Needs a `forOthers` flag on the skill, a per-user use counter, resolution from `owner.seatId`, no reveal, and UI in `avatar-skills.ts`.
  - **Frequency (developer confirmed):** Once per turn per seat, so a seat holding two Shans gives one.
  - **Scope (my call, confirmed):** Living seats other than Zhang Jiao, of any Force. The button is hidden when the seat holds neither a Shan nor a Lightning, and for Zhang Jiao himself. A card that only counts as a Shan does not count. Inert unless Zhang Jiao is the Lord. The card goes into his hand and nothing is revealed.
  - **Tables:** `ABILITY_HINTS` in English and Vietnamese, and `SELECTION_TEXT` if the giver picks the card. A bot never gives.
  - **Storyboard (confirmed):** Three beats, with no Force tag on Seat 2: it is Seat 2's Play Phase; Seat 2 uses Amber Sky; Seat 2 gives Zhang Jiao a Shan. Films are in `projects/content/preview-films/qun/zhang-jiao_amber-sky/`.

- **Takeover (confirmed).**
  - **Pattern:** The same foreign-owner Play Phase button as Amber Sky (`UseSkillAction` with the Lord's skill as `owner`). It starts one `competeStart` between Sun Ce and the volunteer, and `competeStep` resolves it. If Sun Ce wins, both Compete cards go to his hand.
  - **Frequency (developer confirmed):** Once per turn per seat.
  - **Scope (my call, confirmed):** Living Wu seats other than Sun Ce, by printed Force (`seatForce`); a Zuo Ci holding a Wu Form counts. The button is hidden when either side has no hand card. If the volunteer wins or ties, nothing moves beyond the Compete. Inert unless Sun Ce is the Lord.
  - **Refusal:** Once Soul Position has awakened, Sun Ce is asked and may refuse when the Compete is offered. A refusal costs the volunteer nothing and does not use their button.
  - **Tables:** `ABILITY_HINTS`, `COMPETE_OUTCOMES` and `SELECTION_TEXT`. A bot never uses it, and a bot Sun Ce never refuses.
  - **Storyboard (confirmed):** Four beats: it is Seat 2's Play Phase; a Wu seat uses Takeover to Compete; Sun Ce's K beats the 6; Sun Ce keeps both cards. The refusal is not shown. Films are in `projects/content/preview-films/wu/sun-ce_takeover/`.

### Clocks (2026-12-07)

- **Escort and Fierce General:** The Lord's window and each helper's window run 10 s (`quick`). A Lord who holds no matching card is not asked: The chain starts with the first helper who holds one, and a pass by the last helper lets the hit land.
- **Exaltation and Violent Tyrant:** The other seat's ask runs 10 s (`quick`).
- **Amber Sky:** The card pick runs 20 s (`giveCard`).
- **Takeover:** The Compete picks keep the standard `pick` clock (30 s), and the Soul Position refusal ask keeps `ask` (20 s).
- **Leak:** A Lord who holds nothing is skipped without a window, so seats can tell. This matches Wuxie windows and the helpers, which are asked only when they hold a card.

### Zuo Ci in Identity

- **Dealing.** The spare pool is every General nobody was dealt (and not a spare-dealing General), as in Guozhan. Zuo Ci's two Forms are drawn from it when his General is chosen, which is the start of the game.
- **Visibility.** The Forms stay secret to the other seats. The Form he picks is public, as in Guozhan.
- **Incarnation and New Life.** Their rule text is unchanged. New Life adds a Form per unit of damage while the spare pool lasts.
- **Lord extra.** Zuo Ci has no Lord skill, so he can be one of the Lord's two extra candidates (my call). He cannot use a Lord skill as a Form.

## Approaches

- **A. Ask the seats in turn (chosen).** For Escort and Fierce General, when the Lord needs a Shan or Sha, the engine asks each eligible other seat in turn order, one at a time, and one answer settles the demand. One shared helper serves both. It reuses the one-seat response windows and the auto-pass for seats with no answer, so the protocol, server clocks and UI do not change.
- **B. One window with several responders.** Everyone is asked at once and the first answer wins. It is faster but changes `PendingResponse`, the protocol version, the server clocks and every client, and it needs a race rule.
- **C. Out-of-turn "play for the Lord" actions.** Others offer a card on their own initiative. It needs new action kinds, a new UI path and a way for bots to find them.
- **Why A.** Asking in turn is how Wuxie already works, and it is the only approach with no protocol change.

## Calls made after the builder check

- **Asking in turn needs no protocol change.** Wuxie already carries its asking order inside an effect (`WuxieCheckEffect.order`), one `PendingResponse` per seat, so the helper does the same.
- **When "needs" fires (my call).** Whenever the engine opens a response window that asks the Lord for a Shan (Escort) or a Sha (Fierce General): Sha, Duel, Barbarians, Hail of Arrows and skills that demand one. It does not fire when the Lord merely wants to play a card on his own turn.
- **Order and skipping (my call).**
  - The Lord is asked first. Only when he passes do the other seats of the Force get asked, in turn order from him.
  - Dead seats, seats outside the Force and seats holding no matching card are skipped (the existing no-answer auto-pass).
  - The first answer settles the window, and a seat that answers plays the card from its own hand.
  - The answer counts as the Lord's answer for the window. It adds nothing to the Lord's own Sha count, and it does not make the Lord "use" a card.
- **Compete is pairwise (answered by the code).** `competeStart` takes one user and one target. Takeover is one Compete between Sun Ce and one volunteer.
- **Soul Position (answered by the code).** It is Sun Ce's awakening skill (`soul-position`). "After Soul Position" means once it has awakened, and from then on Sun Ce may refuse a Takeover Compete when it is offered.
- **Triggers (my call).**
  - **Exaltation:** Any black Judgment card flipped by another Wei seat, for any Judgment, and the flipping seat is asked.
  - **Violent Tyrant:** Any damage dealt by a living seat other than Dong Zhuo to any player, chain damage included, and the dealing seat is asked. The skill text names no Force, so any seat qualifies.
  - **Rescued:** The Peach heals Sun Quan 2 HP instead of 1, in any of his dying rounds.
- **Seem Foolish (my call).** Only the Lord has the skill, so the Fierce General he gains is always the Lord's. It is gained as an ordinary skill through `GainSkillEffect`. "Lowest HP" counts living seats only.
- **Bloodline (my call).** The limit is read live: Every time the hand limit is checked, it counts the other living seats.
- **Zuo Ci pool order (my call).**
  - The deal runs in this order: roles, candidates for every seat (the Lord's included), then the spare pool from what is left, less any General that deals spare Generals.
  - A Form may be any General in the spare pool, Lord-skill Generals too (their Lord skill is unusable as a Form).
  - At 8 seats the pool is 56 Generals plus Zuo Ci, the Lord gets 11 candidates (9 Lord Generals plus 2), the others 5 each, and 10 Generals are left for Forms.
  - If the pool runs short, Zuo Ci holds fewer Forms, as New Life already allows.

## Amber Sky and Takeover (developer's decision)

- **A Play Phase button.** Another seat, not the Lord, acts. Each is a button in that seat's own Play Phase, once per turn per seat, started with the existing `UseSkillAction` and its `owner` naming the Lord's skill.
- **Amber Sky.** Any other seat may give Zhang Jiao a Shan or a Lightning from its hand. The card goes into Zhang Jiao's hand. The button is hidden when the seat holds neither.
- **Takeover.** Any other Wu seat may Compete with Sun Ce. The button is hidden when either has no hand card. If Sun Ce has awakened Soul Position, he may refuse when the Compete is offered.
- **Left to the builder.** Letting a seat use a skill owned by another seat, and a "give card" effect if none fits. If either needs a protocol change, stop and ask.

## Build order (my call)

1. **Passive and self rules.** Bloodline, Seem Foolish and Zuo Ci in Identity.
2. **Event triggers.** Exaltation, Violent Tyrant and Rescued.
3. **Answers for the Lord.** Escort and Fierce General (the shared helper), then Amber Sky and Takeover.
4. **Switch on.** Add the nine ids to `IMPLEMENTED_LORD_SKILL_IDS`, remove `zuo-ci` from the exclusion list, and update the pool counts and tests.
5. **Docs.** Remove the two deferrals, and update the Identity design and architecture docs.

## Rulings of 2026-12-09

The developer's calls on four of the rough edges recorded in `docs/deferrals.md`.

- **Helper passes are not logged (Escort, Fierce General).**
  - A helper's window is asked only of a seat that holds a matching card, so announcing its pass would tell everyone the seat holds one. The copies of the window leave `announcePass` out.
  - The Lord's own window keeps it. A Lord who holds nothing is still skipped silently, so a public Lord pass still tells that he holds a card; that stays a known tell.
- **A refused or cancelled use is not a use (Takeover, Amber Sky).**
  - A refused Takeover or a cancelled Amber Sky pick logs no use and leaves the turn's one use available.
  - The engine counts and logs a use only once the first selection is confirmed or the first ask is accepted.
- **The attacker is never a helper.** The seat whose Sha, Duel or area attack the window answers is not asked to answer for the Lord against its own attack, even when it is of his Force.
- **Violent Tyrant follows the other after-damage skills.** When the damage takes Dong Zhuo to 0 HP it asks before the dying round, as Unyielding and the rest do, and a spade heals him before anyone has to rescue him.
- **Also fixed:** A helper's answer to a Duel is logged as an answer to the attacker, as the Lord's own is.

## Left to the builder

- Exact event, effect and helper names, and the test structure.
- How the turn-order asking helper is stored in `PendingResponse` data.
- Vietnamese text for the new windows (draft until reviewed).
- Whether the Lord's candidate counts change (`identityMaxSeats` is recomputed from the pool).
