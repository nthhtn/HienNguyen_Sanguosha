# God Zhao Yun Rules

Rules for the Identity General God Zhao Yun (pack `mountain`). Written for the `add-general` gate on 2026-12-14; the developer confirms the block with "Correct" before any code.

## General

- **Name.** God Zhao Yun (神赵云), title "God with Dragon's Power" (神威如龙).
- **Force, HP, gender.** God, 2 HP, male (developer's answer, 2026-12-14).
- **Deck.** Identity, pack `mountain`. Id `god-zhao-yun`.
- **Sources.** Wording: English Sanguosha, `expansions/original/mountain/mountain-zhao-yun`, fetched 2026-12-14. Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait and the God cry fallback.
- **New Force.** God is a Force of its own, gold, with the label "God" (Vietnamese "Thần"). It is shared by all eight God Generals, so it is built once, in the first God General's commit.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Thần Triệu Vân |
| Title | Long lực chi thần (developer's answer) |
| Impasse | **Tuyệt cảnh:** Trong giai đoạn rút bài, Thần Triệu Vân rút thêm X lá bài, X là Sinh lực đã mất. Giới hạn bài của ông tăng thêm 2. |
| Soul of the Dragon | **Long hồn:** Thần Triệu Vân có thể dùng X lá bài cùng chất, X là Sinh lực còn lại của ông (ít nhất là 1), để dùng như sau: ♥ là Đào, ♦ là Hỏa Sát, ♣ là Thiểm, ♠ là Vô Giải Khả Kích (the glossary's terms for Shan and Wuxie; ♦ is Hỏa Sát). |

## Impasse (绝境)

- **Wording.** "During his drawing phase, Zhao Yun draws X extra cards, where X is the difference between his current and maximum health. Additionally, Zhao Yun's hand limit is increased by two."
- **Table.** Passive and compulsory. No cost, no target, no card moved but the draw. Two parts: a draw-phase trigger and a hand-limit modifier.
- **Draw part.**
  - **When.** At his own Draw Phase, as a compulsory `before:DrawPhaseEffect` trigger (developer's choice).
  - **X.** The HP he has lost: Max HP minus current HP, read when the Draw Phase begins. At full HP, X is 0 and nothing extra is drawn.
  - **Effect.** He draws X cards more than the normal draw, in the same draw. A different draw count from another skill adds to it.
- **Hand limit part.** `modifiers.handLimitBonus` of 2, always on. At the Discard Phase his limit is his current HP plus 2.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** not used.
  - **Frequency:** every Draw Phase, with no limit.
  - **Empty hand, no target, full slot:** not needed. With an empty draw pile the ordinary rules apply.
  - **Face down:** both parts are compulsory, so they work with no reveal.
- **Bots.** Nothing to decide. A compulsory skill.

## Soul of the Dragon (龙魂)

- **Wording.** "Zhao Yun can use X cards of the same suit, where X is equal to the number of health units he has remaining, for the following effects: Hearts: Peach. Diamonds: Fire Attack. Clubs: Escape. Spades: Negate. X is always at least one."
- **Table.** A conversion, optional, with no use limit. The cards are the cost, and the card they count as is used normally.
- **Cards.** Exactly X cards of one suit, X = his current HP, at least 1. At 2 HP he needs two cards of one suit, at 1 HP one card. X is read when he starts to use the cards, so it is the HP he has then (dying at 0 or below still uses 1).
- **Which suit counts as what, and when (developer's answer).**

| Suit | Counts as | When |
|---|---|---|
| ♥ Hearts | Peach (`peach`) | Play and respond, including a dying seat |
| ♦ Diamonds | Fire Attack (`fire-attack`, the Fire Sha) | Play and respond |
| ♣ Clubs | Shan (`shan`, "Escape") | Respond only |
| ♠ Spades | Wuxie (`wuxie`, "Negate") | Respond only |

- **Rules of the card it counts as.**
  - The converted card follows every rule of that card, so a Peach in the Play Phase needs a wounded target, and a Fire Attack counts as a Sha toward the Sha limit.
  - It is one use of one card, however many cards paid for it.
- **Card source.** The hand only, as Dragon Courage does (developer's answer, 2026-12-14). Equipment cards cannot be used.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** a Fire Attack made by this skill has Zhao Yun as source, as any Fire Sha has.
  - **Frequency:** as many times as he has cards.
  - **Empty hand or fewer than X cards of one suit:** he cannot use the skill.
  - **Suit modifiers:** the suit is read with `suitOf`, so a card whose suit another skill changes counts as the new suit. Each conversion accepts one suit only, so the picked cards are all of it.
  - **Mixed suits:** all X cards must be of one suit.
- **Bots.** `CONVERSION_SKILLS` gets the four conversions; a bot uses them to answer with Shan or Wuxie, or to heal with Peach, when it has X cards of the suit.

## Engine and content changes the rules need

- **God Force** across engine, protocol and app (gold, label "God").
- **`Conversion.cards`** accepts a function of (state, seatId), next to `sameSuit` (developer's choice).
- **Impasse** as a compulsory `before:DrawPhaseEffect` trigger.
- **Tables:** bots, `ABILITY_HINTS`, `SELECTION_TEXT`, Vietnamese files and the Mountain simulator spec. No `COMPETE_OUTCOMES` or `CLEARED_WORDING`.

## Preview films

- **Source.** `projects/content/preview-films/god/god-zhao-yun_impasse/` and `god-zhao-yun_soul-of-the-dragon/`, `en` and `vi`.
- **Look.** God palette: main `#c9a227`, ground `#2A2410`, second `#F4EDD0`, accent unchanged (developer's choice).
- **Storyboards.** Approved by the developer on 2026-12-14. Captions are draft for Vietnamese and use the glossary terms Hỏa Sát, Thiểm and Vô Giải Khả Kích.
- **Masters.** MP4s are rendered but kept out of `assets-src` until the General's own commit adds them and their index entries.
