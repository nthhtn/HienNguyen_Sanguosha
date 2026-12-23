# OKF 2014 Chen Qun Rules

Rules for the Identity General Chen Qun (pack `okf`, year 2014). Written for the `add-general` gate and confirmed by the developer on 2026-12-23.

## General

- **Name.** Chen Qun (陈群), title "Minister of All Ages" (万世臣表).
- **Force, HP, gender.** Wei, 3 HP, male (developer's answer, 2026-12-23).
- **Deck.** Identity, add-on pack `okf`, `year: 2014`. Id `chen-qun`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2014-chen-qun (fetched 2026-12-23). Chinese wording: Baidu Baike.
- **Conflict settled.** Production follows the Chinese: Play Phase, a hand card, a different type.
- **Synergistic Partners.** Not applicable (Identity only).
- **Bot names.** Chen Qun left the bot name pool.
- **Art and voice.** Skin and card from the English Sanguosha page, with a face crop. No death voice.

## Vietnamese (approved by the developer, 2026-12-23)

| Item | Vietnamese |
|---|---|
| Name | Trần Quần |
| Title | Vạn thế thần biểu |
| Production | **Định phẩm:** Trong giai đoạn ra bài của mình, Trần Quần có thể bỏ 1 lá bài trên tay khác loại với mọi lá ông đã dùng hoặc bỏ trong lượt này, rồi chọn một người chơi bị thương để phán xét. Nếu kết quả đen, người đó rút X lá bài, X là số Sinh lực đã mất, và ông không thể dùng Định phẩm lên họ nữa trong lượt này. Nếu đỏ, ông lật tướng. |
| Justice and Mercy | **Pháp ân:** Khi một người chơi lật tướng hoặc bị xích, Trần Quần có thể cho người đó rút 1 lá bài. |

## Production (定品)

- **Table.** Active in his Play Phase, repeatable.
- **Effect.** He discards a card of a new type; a hurt seat judges. Black: it draws its lost HP and is barred this turn. Red: he turns over.
- **Edge cases.**
  - **Types.** Basic, Tool, Equipment, over every card he used or discarded this turn.
  - **Target.** Any hurt seat, himself included.
  - **Black.** Spade or club.
  - **Bots.** Only for a hurt ally or himself.

## Justice and Mercy (法恩)

- **Table.** Optional trigger.
- **Effect.** The seat draws 1 card.
- **Edge cases.**
  - **Triggers.** Turning over either way, and becoming chained; not unchained.
  - **Seat.** Any living seat, himself included.
  - **Bots.** Only for himself or an ally.
