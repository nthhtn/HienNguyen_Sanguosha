# OKF 2012 Wang Yi Rules

Rules for the Identity General Wang Yi (pack `okf`, year 2012). Written for the `add-general` gate on 2026-12-15; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Wang Yi (王異), title "Commanding Heroine" (快意的巾帼).
- **Force, HP, gender.** Wei, 3 HP, female (developer's answer, 2026-12-15).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `wang-yi`. No counterpart in either deck.
- **Sources.** Wording and rulings: English Sanguosha, okf2012-wang-yi (the data file's English text follows the page with digits). Chinese names: the same page and Baidu Baike (王异).
- **Versions.** Baidu lists other versions of both skills, which this slice does not use: a Chastity that cancels a Sha or Tool aimed at her, and a Secret Plan that looks at the top X cards. This slice follows the English page (the 2012 wording).
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Vương Dị |
| Title | Nữ anh hùng quyết đoán |
| Chastity | **Trinh liệt:** Mỗi khi Vương Dị lật một lá phán xét, bà có thể lật thêm một lá phán xét thứ hai. Lá thứ hai là lá phán xét có hiệu lực. |
| Secret Plan | **Bí kế:** Vào đầu lượt và cuối lượt của mình, nếu chưa đầy Sinh lực, Vương Dị có thể lật một lá phán xét. Nếu là màu đen, bà rút X lá bài từ chồng bài, X bằng hiệu giữa Sinh lực tối đa và Sinh lực hiện tại của bà. Sau đó bà đưa toàn bộ các lá bài này cho một người chơi bất kỳ. |

English wording for the data file:

- **Chastity.** "Whenever she flips a judgment card, she can choose to flip a second judgment card. The second flipped card is the judgment that goes into effect."
- **Secret Plan.** "At the beginning and end of her turn, if she is not at full health, she can flip a judgment card. If it is black, she draws X cards from the deck, X being the difference between her current and maximum health. She then gives these cards to any character."

New prompts and texts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Chastity hint | Flip a second judgment card; it replaces the first | Lật lá phán xét thứ hai, lá này thay lá đầu |
| Secret Plan hint | Judge: on black, draw as many cards as HP lost and give them all to one seat | Phán xét: gặp lá đen thì rút số lá bài bằng Sinh lực đã mất rồi đưa hết cho một người chơi |
| Seat pick | Choose a seat to give the cards to | Chọn một người chơi để đưa các lá bài |
| Judgment rule | A black card draws as many cards as HP lost, then all go to one seat | Lá đen: rút số lá bài bằng Sinh lực đã mất, rồi đưa hết cho một người chơi |
| Outcome, black | {owner} draws cards and gives them to one seat | {owner} rút bài và đưa cho một người chơi |
| Outcome, red | No cards are drawn | Bà không rút thêm bài |

## Chastity (贞烈)

- **Wording.** "Whenever Wang Yi flips a judgment card, she can choose to flip a second judgment card. The second flipped card is the judgment that goes into effect."
- **Table.** Optional trigger before her own judgment takes effect (`before:JudgmentShownEffect`, as Devil is), once per judgment. Developer's decision (gap, 2026-12-15): content only, with a turn flag named for the replacing card so she is not asked again; no engine change.
- **Which judgments.** Every judgment on her own seat: a delayed Tool (Capture, Starvation, Lightning), Eight Trigrams, her own Secret Plan, and any other skill's judgment on her (page). Never a judgment on another seat.
- **Sequence.** She is asked as the card is shown and before other seats' changers (page: she acts first).
  1. If she uses it, the first card goes to the discard pile.
  2. The top card of the draw pile is flipped and becomes the judgment card.
  3. Devil or Dark Magic may still change that new card; she is not asked again for this judgment.
- **Draw pile.** With an empty draw pile it is not offered.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per judgment, every judgment.
  - **Bots.** Use it when the first card is bad for her (by the reader's rule) and the draw pile is not empty; keep it when the first card is good.

## Secret Plan (秘计)

- **Wording.** "At the beginning and end of her turn, if she is not at full health, Wang Yi can flip a judgment card. If it is black, she draws X cards from the deck, X being the difference between her current and maximum health. Wang Yi then gives these cards to any character."
- **Table.** Optional trigger at the start of her Start Phase and at the start of her End Phase (`after:PhaseChangedEvent`), each time if she is hurt at that moment. Built from existing patterns (Goddess Luo's judgment ask, Recommendation's seat pick).
- **Effect.**
  1. She judges (Chastity may change that judgment).
  2. Black (spade or club, as she counts suits): she draws X cards, X being her maximum HP minus her HP when the draw happens.
  3. She gives all of the cards drawn to one seat of her choice (page: not split among seats), herself included. Giving them to herself changes nothing.
  4. Red: nothing happens.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** at most once at the start and once at the end of each of her turns.
  - **Not hurt.** Not offered at full HP.
  - **Short draw pile.** She draws what is there after the usual reshuffle, and gives that many.
  - **Judgment display.** The judgment popup reads her black and red cards as above (the Wiki and popup need the reader entry).
  - **Bots.** Always use it; give the cards to an ally (the weakest hand), else keep them.

## Preview films

- **Source.** `projects/content/preview-films/wei/wang-yi_chastity/` and `wang-yi_secret-plan/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-15 for this session.
- **Made up.** The cards, seats, HP 3 (1 left in Secret Plan), a Capture judgment.
- **Masters.** Rendered MP4s go into `assets-src/preview/wei/` with the index entries in the General's own commit.
