# OKF 2011 Chen Gong Rules

Rules for the Identity General Chen Gong (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-13; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Chen Gong (陈宫), title "Upright and Heroic" (刚直壮烈).
- **Force, HP, gender.** Qun, 3 HP, male (developer's answer, 2026-12-13).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `chen-gong`.
- **Sources.** Wording: English Sanguosha, okf2011-chen-gong (the data file's English text follows the page and the developer's decisions below). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Trần Cung |
| Title | Cương trực tráng liệt |
| Brilliant Scheme | **Minh sách:** Trong giai đoạn ra bài, mỗi lượt một lần, Trần Cung có thể đưa cho một người chơi khác một lá Sát hoặc một lá trang bị (trên tay hoặc đang mặc). Sau đó ông chọn một người chơi trong tầm tấn công của người nhận, và người nhận chọn: dùng Sát tấn công người chơi đó mà không tốn lá bài (vẫn giữ lá bài được đưa), hoặc rút 1 lá bài. Nếu không có ai trong tầm, người nhận rút 1 lá bài. |
| Delayed Wisdom | **Trí trì:** Khi Trần Cung chịu sát thương ngoài lượt của mình, cho đến hết lượt đó, Sát và Cẩm nang không trì hoãn không có hiệu lực với ông. |

English wording for the data file:

- **Brilliant Scheme.** "Once per turn, during his Play Phase, he can give another character a Sha or an equipment card (from his hand or equipment). He then names a character in that character's attack range, and the receiver chooses: attack that character with a Sha without using a card (and keep the given card), or draw 1 card. With no character in range, the receiver draws 1 card."
- **Delayed Wisdom.** "When he is damaged outside his turn, until the end of that turn Sha and non-delay Tools have no effect on him."

New texts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Card pick | Choose a Sha or equipment card to give | Chọn một lá Sát hoặc trang bị để đưa |
| Card pick, button | Give | Đưa |
| Receiver pick | Choose a seat to give the card to | Chọn một người chơi để đưa lá bài |
| Target pick | Choose the seat for the receiver to attack | Chọn người chơi để người nhận tấn công |
| Receiver's choice | Attack the named seat, or draw 1 card | Tấn công người chơi đã chọn, hoặc rút 1 lá bài |
| Receiver's draw option | Draw 1 Card | Rút 1 lá bài |

## Brilliant Scheme (明策)

- **Wording.** "Once per turn, Chen Gong can give another player an Attack or equipment card. The player can then choose to either draw one card or allow Chen Gong to choose one character in their attack range, who will then be attacked by the player receiving the card."
- **Table.** Active skill, `usesPerTurn` 1, in his Play Phase, optional. Developer's decisions: Play Phase once per turn; the card may be a Sha or an equipment card, from his hand or worn; he names the target first, then the receiver chooses.
- **Condition.** He has a Sha or equipment card and another living seat exists.
- **Give.** One Sha or equipment card goes to the receiver's hand; a worn card leaves his equipment (so Armed Consorts and Whirlwind see it).
- **Target.** He names a living seat other than the receiver that is within the receiver's attack range and that a Sha can target; he may name himself.
  - **No target.** The receiver draws 1 card without a choice.
- **Receiver's choice.** Knowing the named seat, the receiver picks one:
  - **Attack.** The receiver uses a Sha at the named seat. It uses no card (the receiver keeps the given card), counts neither toward the receiver's one Sha a turn nor as played, is colourless and has no element. The target may answer with a Shan, and weapon and character abilities that trigger on a Sha apply.
  - **Draw.** The receiver draws 1 card.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per turn, counted when he starts it.
  - **Bots.** Give a spare Sha or weak equipment to an ally; the receiver bot attacks a foe, else draws.

## Delayed Wisdom (智迟)

- **Wording.** "When Chen Gong is damaged outside of his turn, he becomes immune to all attacks and non-delayed tool cards for the rest of that turn."
- **Table.** Compulsory (enforced) trigger after damage, plus a standing effect to the end of that turn, built on `cancelsCardsOnOwner` as Empty City and Speechless are.
- **Trigger.** Any damage to him while the turn belongs to another seat; later damage in the same turn changes nothing. Damage from any source and any card counts.
- **Immunity.** Until the end of that turn, a Sha or a non-delay Tool another seat uses on him has no effect (developer's decision: it may target him; the card is used and wasted).
  - **Group Tools.** Barbarians, Hail of Arrows, Harvest and Peach Garden skip him, so he draws nothing from Harvest.
  - **Not covered.** Delayed Tools, Negate (it targets no one), and damage from skills or equipment effects other than a Sha or Tool.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** every time, lasting only to the end of that turn.
  - **Bots.** They stop aiming Sha and non-delay Tools at him while it holds (the existing `stops` hook).

## Preview films

- **Source.** `projects/content/preview-films/qun/chen-gong_brilliant-scheme/` and `chen-gong_delayed-wisdom/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-13.
- **Seat names.** The Vietnamese captions say "Người chơi n" as the app does.
- **Masters.** Rendered MP4s go into `assets-src/preview/qun/` with the index entries in the General's own commit.
