# OKF 2014 Sun Luban Rules

Rules for the Identity General Sun Luban (pack `okf`, year 2014). Written for the `add-general` gate and confirmed by the developer on 2026-12-23.

## General

- **Name.** Sun Luban (孙鲁班), title "Aid a Wrongdoer in Evil" (为虎作伥).
- **Force, HP, gender.** Wu, 3 HP, female (developer's answer, 2026-12-23).
- **Deck.** Identity, add-on pack `okf`, `year: 2014`. Id `sun-luban`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2014-sun-luban (fetched 2026-12-23). Chinese wording: Baidu Baike. A later revision is skipped.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page, with a face crop. No death voice.

## Vietnamese (approved by the developer, 2026-12-23)

| Item | Vietnamese |
|---|---|
| Name | Tôn Lỗ Ban |
| Title | Vi hổ tác trành |

- **Trấm hủy:** "Một lần trong giai đoạn ra bài, khi Tôn Lỗ Ban dùng Sát hoặc lá Tool đen không trì hoãn chỉ có 1 mục tiêu, bà có thể chọn một người chơi khác cũng có thể là mục tiêu. Người đó chọn: trở thành mục tiêu bổ sung, hoặc giao cho bà 1 lá bài và trở thành người dùng lá bài đó."
- **Kiêu căng:** "Khi chịu sát thương từ một người chơi nam, Tôn Lỗ Ban có thể bỏ 1 lá trang bị để giảm 1 sát thương."

## Ruin with Slander (谮毁)

- **Table.** Optional trigger, once per Play Phase, after her Sha or black non-delay Tool with exactly 1 target.
- **Effect.** She picks another seat that could also be the target. That seat chooses: give her 1 card (hand or equipment) and become the card's user, or become an additional target.
- **Edge cases.**
  - **No card.** A seat with no card must be a target.
  - **New user.** The card resolves from them at the same target, at any distance; damage comes from them. They spend no Wine of hers and reveal nothing for it.
  - **Coerce.** Not covered, as it names two seats.
  - **Steal and Break.** Only a seat with something to take can be picked.
  - **Frequency.** Declining does not use it up.
  - **Bots.** She names the weakest foe. The seat named gives a card unless the target is its ally.
- **Engine.** `SetCardUserEffect` changes who a card resolves from, in the window where its targets may already be rewritten.

## Pride (骄矜)

- **Table.** Optional trigger before damage from a male seat.
- **Effect.** Discard an Equipment card (hand or worn) to take 1 less damage.
- **Edge cases.**
  - **Once per damage.** One ask for each instance of damage.
  - **Gender.** A hidden or unknown gender does not count.
  - **Reduced to 0.** No damage is dealt and nothing triggers from it.
  - **Bots.** Always use it, discarding the least useful Equipment card.
