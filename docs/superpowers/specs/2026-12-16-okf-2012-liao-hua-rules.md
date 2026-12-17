# OKF 2012 Liao Hua Rules

Rules for the Identity General Liao Hua (pack `okf`, year 2012). Written for the `add-general` gate on 2026-12-16; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Liao Hua (廖化), title "Experienced in Vicissitude" (历经沧桑).
- **Force, HP, gender.** Shu, 4 HP, male (developer's answer, 2026-12-16).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `liao-hua`. No counterpart in either deck.
- **Sources.** Wording and rulings: English Sanguosha, okf2012-liao-hua (the data file's English text follows the page with digits and the developer's decisions below). Chinese names: the same page and Baidu Baike.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Liêu Hóa |
| Title | Dạn dày sương gió |
| Vanguard | **Đương tiên:** Vào đầu lượt của mình, Liêu Hóa có thêm một giai đoạn ra bài, diễn ra trước giai đoạn phán xét và giai đoạn rút bài. |
| Aspiration | **Phục lịch:** Kỹ năng dùng một lần: Khi Liêu Hóa ở trạng thái Hấp hối, ông có thể lật mặt Tướng của mình và hồi Sinh lực về X điểm, X là số thế lực còn người chơi trong ván. |

English wording for the data file:

- **Vanguard.** "At the beginning of his turn, he has an additional Play Phase. It comes before his Judgment Phase and Draw Phase."
- **Aspiration.** "Single-use ability: When he is on the brink of death, he can flip his General face down and return with X HP, where X is the number of Forces still represented in the game."

New text, also a draft for approval:

| Item | English | Vietnamese |
|---|---|---|
| Aspiration hint | Flip face down and return with as much HP as there are Forces still in the game | Lật mặt Tướng và hồi Sinh lực bằng số thế lực còn lại trong ván |

## Vanguard (当先)

- **Wording.** "At the beginning of his turn, Liao Hua has an additional action phase." The page adds that it comes before the Judgment and Draw Phases, and that a Lightning played in it is judged in the Judgment Phase.
- **Table.** Compulsory passive. Developer's decision (gap, 2026-12-16): an engine marker for the extra phase.
  - **Order.** His turn runs Start, the extra Play Phase, Judgment, Draw, Play, Discard, End.
  - **Mechanism.** A turn flag set in his Start Phase makes the phase after Start a Play Phase; the phase after that Play Phase is Judgment. Nothing changes for a turn without the flag.
- **The extra Play Phase.** An ordinary Play Phase: he may play any card or skill, and ends it as he ends any Play Phase.
- **Counts (developer's decision).** Entering any Play Phase resets the Sha count, so he may play a Sha in each. The Wine count and the uses of active skills stay per turn, as they are now.
- **Capture and Starvation.** A Capture put on him is judged in the Judgment Phase, after the extra phase, so it only skips the normal Play Phase (the page's "partial defense").
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** every turn of his, extra turns included.
  - **Phase triggers.** Skills that fire as a Play Phase begins fire for both Play Phases.
  - **Bots.** They play the extra phase like any Play Phase.

## Aspiration (伏枥)

- **Wording.** "Single-Use Ability: When Liao Hua is on the brink of death, he can choose to flip his character card and return with X units of health, where X is the number of countries still represented in the game."
- **Table.** Optional trigger as his dying round starts (`before:DyingEffect` with `entering`, as Nirvana is), once per game by a seat mark.
- **When.** He is asked as his dying round starts, before any Peach is offered; he cannot wait to see whether others hold a Peach (page).
- **Effect.** If he uses it:
  1. He turns face down.
  2. His HP becomes X, and he does not enter the dying round.
- **X (developer's decision: capped).** The number of different Forces among the living seats when he uses it, not the number at the start; he returns with at most his maximum HP. His HP returns to X, not to X less the damage just dealt.
- **Face down.** As any face-down seat, he skips his next turn and turns face up as it would start.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per game, counted at use; declining does not spend it.
  - **Already face down.** He may still use it; he stays face down.
  - **Bots.** Always use it.

## Preview films

- **Source.** `projects/content/preview-films/shu/liao-hua_vanguard/` and `liao-hua_aspiration/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-16 for this session.
- **Made up.** The cards, seats, three Forces in play, HP 4.
- **Masters.** Rendered MP4s go into `assets-src/preview/shu/` with the index entries in the General's own commit.
