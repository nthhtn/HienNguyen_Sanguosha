# OKF 2011 Xu Shu Rules

Rules for the Identity General Xu Shu (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-13; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Xu Shu (徐庶), title "Loyal Paladin" (忠孝的侠士).
- **Force, HP, gender.** Shu, 3 HP, male (developer's answer, 2026-12-13).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `xu-shu`.
- **Sources.** Wording: English Sanguosha, okf2011-xu-shu (the data file's English text follows the page with digits and the developer's decisions below, so the Vietnamese and English texts carry the same numbers). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Từ Thứ |
| Title | Hiệp sĩ trung hiếu |
| Speechless | **Vô ngôn:** Cẩm nang không trì hoãn do người chơi khác dùng không có hiệu lực với Từ Thứ. Cẩm nang không trì hoãn do Từ Thứ dùng không có hiệu lực với người chơi khác. |
| Recommendation | **Cử tiến:** Trong giai đoạn ra bài, mỗi lượt một lần, Từ Thứ có thể bỏ từ 1 đến 3 lá bài (bài trên tay hoặc đang trang bị) và chọn một người chơi khác. Người đó rút số lá bài bằng số lá ông đã bỏ. Nếu ông bỏ 3 lá bài cùng loại, ông hồi 1 Sinh lực. |

English wording for the data file:

- **Speechless.** "Non-delay Tools that other characters use have no effect on him. Non-delay Tools that he uses have no effect on other characters."
- **Recommendation.** "Once per turn, during his Play Phase, he can discard 1 to 3 cards (hand or equipped) and choose another character. That character draws as many cards as he discarded. If he discarded 3 cards of the same type, he recovers 1 health."

New prompts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Card pick | Choose 1 to 3 cards to discard | Chọn từ 1 đến 3 lá bài để bỏ |
| Seat pick | Choose a seat to draw the cards | Chọn một người chơi để rút bài |

## Speechless (无言)

- **Wording.** "When other characters use non-delay tools, they have no effect on Xu Shu. When Xu Shu plays non-delay tools, they have no effect on other characters."
- **Table.** Compulsory passive skill, two triggers on `before:ToolOnTargetEffect`, built like `cancelsCardsOnOwner` (Empty City, Humility): the card may target, is used and counts toward any limit, and is wasted for that target.
- **Other seats' Tools.** A non-delay Tool another seat aims at him has no effect on him.
  - **Group Tools.** Barbarians, Hail of Arrows, Harvest and Peach Garden each run per target, so he is skipped: no damage, no pick of a Harvest card, no heal.
  - **Single Tools.** Duel, Break and Steal aimed at him do nothing.
- **His own Tools.** A non-delay Tool he uses has no effect on any other seat, per target.
  - **Group Tools.** Peach Garden heals only him; Harvest gives picks only to him; Barbarians and Hail of Arrows do nothing.
  - **Himself.** A Tool that targets only himself (Draw Two) works, since the target is not "another character".
- **Not affected.**
  - **Negate** does not target anyone, so it works both ways (the developer confirmed with the page).
  - **Delayed Tools** (Capture, Starvation, Lightning) still work on him and still go on others.
  - **Other cards.** Sha and every Basic card are untouched.
- **Which cards.** A card counts as a Tool by its definition (`category: 'tool'`), non-delay when its definition is not `delayed`. A card that counts as another card (a conversion) counts as what it is used as.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** every time.
  - **Bots.** A bot with Speechless does not play non-delay Tools on other seats, and bots no longer aim non-delay Tools at him (the existing `stops` hook).

## Recommendation (举荐)

- **Wording.** "During his turn, Xu Shu can discard up to three cards and choose another character. This character then draws the same number of cards that Xu Shu discarded. If Xu Shu discards three cards of the same type, he recovers one unit of health."
- **Table.** Active skill, `usesPerTurn` 1, in his Play Phase, optional. The developer's decisions: Play Phase once per turn; at least 1 card, up to 3; "type" is the card type.
- **Cost.** 1 to 3 cards from his hand or his equipment, discarded (equipped cards are discarded from play). He must have at least 1 card and another living seat.
- **Target.** Another living seat, chosen after the cards (the use is spent when both are confirmed). He cannot choose himself.
- **Effect.** In order: the cards are discarded, then the chosen seat draws as many cards as he discarded, then, if he discarded 3 cards of one type and is hurt, he recovers 1 HP.
- **Type.** Basic, Tool or Equipment (developer's decision). All Tools count alike (delayed or not), and all Equipment alike (Weapon, Armor, Mount).
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per Play Phase, counted when he starts it.
  - **Full HP.** He still discards and the target still draws; nothing is healed.
  - **Short draw pile.** The target draws what is there after the usual reshuffle.
  - **Bots.** Use it when an ally exists and a spare card has the lowest keep rank, discarding up to 3 of the least useful cards, and favoring 3 of one type when it heals.

## Preview films

- **Source.** `projects/content/preview-films/shu/xu-shu_speechless/` and `xu-shu_recommendation/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-13.
- **Vietnamese terms.** After approval I changed the captions' "Công cụ" to the app's "Cẩm nang", as the Vietnamese skill text uses it.
- **Masters.** Rendered MP4s go into `assets-src/preview/shu/` with the index entries in the General's own commit.
