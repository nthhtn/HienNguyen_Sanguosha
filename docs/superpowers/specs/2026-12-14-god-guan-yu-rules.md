# God Guan Yu Rules

Rules for the Identity General God Guan Yu (pack `wind`). Written for the `add-general` gate on 2026-12-14; the developer confirms the block with "Correct" before any code.

## General

- **Name.** God Guan Yu (神关羽), title "Return of the God's Spirit" (鬼神再临).
- **Force, HP, gender.** God, 5 HP, male (developer's answer, 2026-12-14).
- **Deck.** Identity, pack `wind`. Id `god-guan-yu`.
- **Sources.** Wording: English Sanguosha, `expansions/original/wind/wind-guan-yu`, fetched 2026-12-14.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait and the God cry fallback.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Thần Quan Vũ |
| Title | Quỷ thần tái lâm (draft) |
| War God | **Võ thần:** Mọi lá ♥ trên tay Thần Quan Vũ được coi là Sát. Mỗi khi ông dùng một Sát như vậy, ông không bị giới hạn tầm đánh. |
| Fighting Soul | **Võ hồn:** Với mỗi điểm sát thương Thần Quan Vũ phải chịu, nguồn gây sát thương nhận một dấu Ác mộng. Khi Thần Quan Vũ chết, người chơi có nhiều dấu Ác mộng nhất phải lật một phán xét. Nếu không phải Đào hoặc Đào Viên Kết Nghĩa, người đó chết ngay lập tức. |

## War God (武神)

- **Wording.** "Every heart card in Guan Yu's hand is treated as an Attack. Whenever Guan Yu uses one of these Attacks, there are no range restrictions."
- **Table.** Passive and compulsory: a conversion of 1 hand card, plus a rule on his hearts. No cost, no new card moves.
- **Which cards.** Every heart card in his hand (suit read with `suitOf`, so a card whose suit another skill changes counts as the new suit). Equipment and Judgment cards are not affected.
- **Hearts are always Sha (developer's answer).** A heart in his hand cannot be used as itself: not as Peach, Shan or Wuxie, in any window. It is a Sha, played in his Play Phase or used to answer a Sha-demanding window (Duel, Barbarians). Built as a conversion (`when: both`, 1 hand card) with a modifier that bars hearts from his own use.
- **Range (developer's answer).** A Sha made this way ignores the attack range: any other living seat may be its target. The one-Sha-per-turn limit stays: these Attacks count toward it. Other Sha restrictions (an untargetable seat, Empty City) still apply.
- **Edge cases.**
  - **Hidden seat, reveal timing:** not applicable in Identity.
  - **Damage source:** Guan Yu, as for any Sha. **Frequency:** every heart, no limit beyond the Sha limit.
  - **Empty hand or no hearts:** nothing to convert. **Full equipment slot:** not applicable.
  - **A heart Peach on a dying Guan Yu:** he cannot use it as Peach (it is a Sha).
- **Bots.** The conversion is in `CONVERSION_SKILLS`; a bot uses a heart as a Sha like any other Sha.

## Fighting Soul (武魂)

- **Wording.** "For every unit of damage Guan Yu takes, the source of the damage receives a Nightmare Token. When Guan Yu dies, the player with the most Nightmare Tokens must flip a judgment card. If it is not a Peach or Peach Garden, the target immediately dies."
- **Table.** Two compulsory triggers: one after damage, one at his death. The second is a judgment.
- **Tokens.** After damage to him, the damage's source seat gets 1 Nightmare Token for each unit. A damage with no source (or whose source is himself) gives none. Tokens are seat marks, public, and stay until the game ends.
- **At his death.**
  - The seat holding the most tokens, among living seats, judges. With a tie, Guan Yu chooses one of them (developer's answer). With no token anywhere, nothing happens.
  - The judged seat flips one judgment card. If it is a Peach or a Peach Garden, nothing happens.
  - If it is anything else, that seat dies at once: no dying round, no rescue, no chance for a Peach. It counts as killed by Guan Yu for no reward.
- **Edge cases.**
  - **Hidden seat, reveal timing:** not applicable in Identity.
  - **Damage source:** the seat that caused it, even by a skill or a card. **Frequency:** every unit of damage, and once at his death.
  - **Judgment display:** the judgment is shown to everyone, and judgment-changing skills may act on it (Devil and the like).
  - **The seat holding the tokens is dead already:** only living seats count.
  - **Lord or Loyalist as the target:** the usual win and loss rules apply when the seat dies.
- **Bots.** Compulsory: nothing to decide, except the tie choice (a bot picks the foe it likes least: the non-ally with the most tokens, else the first).

## Engine and content changes the rules need

- **Engine.**
  - `Conversion.ignoresRange`, read by the Sha targeting.
  - A modifier that bars his heart cards from being used as themselves.
  - An instant-death use of `EliminateSeatEffect` from a judgment result.
- **Content.** Two skills in the Wind pack file; the id in the Wind list.
- **Tables:** bots (`CONVERSION_SKILLS`, the tie choice), `ABILITY_HINTS`, `SELECTION_TEXT`, Vietnamese files, the Wind simulator spec, judgment `READERS` and the bot's `goodForJudged` for the Fighting Soul judgment.

## Preview films

- **Source.** `projects/content/preview-films/god/god-guan-yu_war-god/` and `god-guan-yu_fighting-soul/`, `en` and `vi`.
- **Storyboards.** Under the developer's standing approval of 2026-12-14. Vietnamese captions are draft.
