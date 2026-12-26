# OKF 2015 Cao Rui Rules

Rules for the Identity General Cao Rui (pack `okf`, year 2015). Written for the `add-general` gate and confirmed by the developer on 2026-12-24. The slice decisions are in the Zhu Zhi rules.

## General

- **Name.** Cao Rui (曹叡), title "A Wise Ruler with Natural Grace" (天姿的明君).
- **Force, HP, gender.** Wei, 3 HP, male.
- **Deck.** Identity, add-on pack `okf`, `year: 2015`. Id `cao-rui`. No counterpart in either deck.
- **Sources.** The Chinese card (YJ401), on English Sanguosha, okf2015-cao-rui (fetched 2026-12-24).
- **Synergistic Partners.** Not applicable (Identity only).

## Vietnamese (approved by the developer, 2026-12-24)

| Item | Vietnamese |
|---|---|
| Name | Tào Duệ |
| Title | Thiên tư minh quân |

- **Khôi thác:** "Sau khi Tào Duệ chịu sát thương, ông có thể chọn một người chơi bất kỳ làm phán xét. Nếu kết quả màu đỏ, người đó hồi 1 Sinh lực; nếu màu đen, người đó rút X lá bài (X là lượng sát thương lần này)."
- **Minh giám:** "Tào Duệ có thể bỏ qua giai đoạn ra bài và đưa toàn bộ bài trên tay cho một người chơi khác. Nếu làm vậy, lượt của ông kết thúc, sau đó người đó thực hiện thêm một giai đoạn ra bài."
- **Hưng suy:** "Kỹ năng Chủ công, chỉ một lần mỗi trận: Khi Tào Duệ hấp hối, những người thuộc Ngụy khác có thể lần lượt cho ông hồi 1 Sinh lực, sau đó những người này lần lượt chịu 1 sát thương."

## Expand and Recover (恢拓)

- **Table.** Triggered by damage to him, optional, once per damage instance.
- **Effect.** A living seat of his choice, himself included, performs a judgment. Red: it recovers 1; black: it draws as many cards as the damage.

## Clear Insight (明鉴)

- **Table.** Optional, as his Play Phase starts, with at least 1 hand card (the minimum is a developer call).
- **Effect.** All his hand cards go to another seat, his turn ends (no Discard or End Phase), and that seat takes a Play Phase alone. Turn order then goes on from him.
- **Engine.** `CutShortTurnEffect.playPhaseOnly`; the phase runs as a turn that has only a Play Phase, so per-turn limits are new, and a face-down seat stays face down.

## Rise and Decline (兴衰)

- **Table.** Lord skill, limited, optional, as he starts dying, with another Wei seat alive.
- **Effect.** Each other Wei seat, in turn order, may have him recover 1. Then each that did takes 1 damage with no source. His dying goes on if he is still at 0.
