# OKF 2012 Liu Biao Rules

Rules for the Identity General Liu Biao (pack `okf`, year 2012). Written for the `add-general` gate on 2026-12-17; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Liu Biao (刘表), title "Across from Jiang Nan" (跨蹈江南).
- **Force, HP, gender.** Qun, 4 HP, male (developer's answer, 2026-12-17).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `liu-biao`. No counterpart in either deck.
- **Sources.** Wording and rulings: English Sanguosha, okf2012-liu-biao (the data file's English text follows the page with digits, and takes "if he is hurt" from Baidu Baike). Chinese names: the same page and Baidu Baike. The page matches Baidu's original 2012 text; Baidu's other version (the OL rework) is not used.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Lưu Biểu |
| Title | Sải bước Giang Nam |
| Self Defense | **Tự thủ:** Trong giai đoạn rút bài, nếu Lưu Biểu đã mất Sinh lực, ông có thể rút thêm X lá bài, X là số Sinh lực ông đã mất, rồi bỏ qua giai đoạn ra bài. |
| Imperial Clan | **Tông thất:** Kỹ năng bắt buộc. Giới hạn bài trên tay của Lưu Biểu được cộng thêm số thế lực còn người chơi trong ván. |

English wording for the data file:

- **Self Defense.** "During his Draw Phase, if he is hurt, he can draw X additional cards, X being the difference between his current and maximum HP. He then skips his Play Phase."
- **Imperial Clan.** "Compulsory. His hand limit is increased by the number of Forces represented by the living characters."

New text, also a draft for approval:

| Item | English | Vietnamese |
|---|---|---|
| Self Defense hint | Draw as many extra cards as HP lost, then skip your Play Phase | Rút thêm số lá bằng Sinh lực đã mất, rồi bỏ qua giai đoạn ra bài |

## Self Defense (自守)

- **Wording.** "Liu Biao can draw X additional cards, where X is the difference between his current and maximum health. He then skips his action phase."
- **Table.** Optional trigger at his Draw Phase draw (`atDrawPhase`, once per Draw Phase), offered only when he is hurt (X above 0, per Baidu).
- **Effect.** If he uses it, the draw becomes the normal draw plus X cards, X being his maximum HP minus his HP when the draw starts; and his Play Phase is skipped this turn (the existing skip flag).
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per Draw Phase.
  - **Other draw changes.** Another skill that rewrites his draw count applies first; X is read from his HP.
  - **Bots.** Use it when X is 2 or more; with X of 1 keep the Play Phase.

## Imperial Clan (宗室)

- **Wording.** "Liu Biao's hand limit is increased by the number of countries represented by the living players."
- **Table.** Compulsory passive: a hand limit bonus (`handLimitBonus`, as Bloodline has it).
- **Effect.** His hand limit rises by the number of different Forces among the living seats, himself included. It follows the game: a Force dying out lowers it.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** always.
  - **Bots.** Nothing to decide.

## Preview films

- **Source.** `projects/content/preview-films/qun/liu-biao_self-defense/` and `liu-biao_imperial-clan/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-17 for this session.
- **Made up.** HP, the hand, the Forces in play.
- **Masters.** Rendered MP4s go into `assets-src/preview/qun/` with the index entries in the General's own commit.
