# OKF 2012 Cheng Pu Rules

Rules for the Identity General Cheng Pu (pack `okf`, year 2012). Written for the `add-general` gate on 2026-12-16; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Cheng Pu (程普), title "Loyal to Three Dynasties" (三朝之臣).
- **Force, HP, gender.** Wu, 4 HP, male (developer's answer, 2026-12-16).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `cheng-pu`. No counterpart in either deck.
- **Sources.** Wording and rulings: English Sanguosha, okf2012-cheng-pu (the data file's English text follows the page with digits and the developer's decisions below). Chinese names: the same page and Baidu Baike.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Trình Phổ |
| Title | Bề tôi ba triều |
| Fierce Fire | **Lệ hỏa:** Trình Phổ có thể dùng bất kỳ lá Sát nào của mình làm Sát lửa. Nếu ông gây sát thương bằng cách đó, ông mất 1 Sinh lực. Khi dùng Sát lửa, ông có thể chọn thêm 1 mục tiêu. |
| Strong Wine | **Thuần lao:** Vào cuối lượt của mình, nếu ông không có Rượu, ông có thể đặt bao nhiêu lá Sát tùy ý lên thẻ Tướng làm Rượu. Khi bất kỳ người chơi nào Hấp hối, ông có thể bỏ 1 Rượu để người đó hồi Sinh lực như khi dùng Tửu. |

English wording for the data file:

- **Fierce Fire.** "He can use any of his Sha as a Fire Attack. If he causes damage with it, he loses 1 HP. He can target 1 additional character with a Fire Attack."
- **Strong Wine.** "At the end of his turn, if he has no Alcohol Tokens, he can put any number of Sha on his General card as Alcohol Tokens. When anyone is on the brink of death, he can discard 1 Alcohol Token to make that character heal as if using Wine."

New prompts and texts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Fierce Fire hint | A normal Sha as a Fire Attack: it takes 1 more target, but you lose 1 HP if it deals damage | Sát thường làm Sát lửa: được thêm 1 mục tiêu, nhưng nếu gây sát thương thì bạn mất 1 Sinh lực |
| Strong Wine hint | Set Sha aside as Alcohol Tokens | Đặt các lá Sát làm Rượu |
| Strong Wine rescue hint | Discard 1 Alcohol Token: the dying seat recovers 1 HP | Bỏ 1 Rượu: người đang Hấp hối hồi 1 Sinh lực |
| Token pick | Choose Sha to set aside as Alcohol Tokens | Chọn các lá Sát để đặt làm Rượu |
| Token pick button | Set Aside | Đặt làm Rượu |
| Token name | Alcohol Tokens | Rượu |

## Fierce Fire (疠火)

- **Wording.** "Cheng Pu can use any of his attacks as a Fire Attack. If he causes damage, Cheng Pu loses one health. Cheng Pu can target an additional player with a Fire Attack." The page adds that he loses HP only when the Sha he converted was a normal one.
- **Table.** A conversion (`conversions`, as Fire Strategy and Fighting Saint are built) plus a trigger for the HP loss. Developer's decisions (2026-12-16): only a normal Sha converts, and the extra target is a small new modifier.
- **Which cards.** One plain Sha (not a Fire or Thunder Attack) from his hand, played as a Fire Attack; used proactively in his Play Phase and counted as a Sha play.
- **Extra target.** A Fire Attack he uses, converted or printed, may take 1 more target than the usual. The modifier `extraFireShaTargets` is read only by the Fire Attack card's own target rule. Each target resolves on its own.
- **HP loss.** If the converted Sha causes damage, he loses 1 HP, once per Sha, right after the first damage it causes (the loss is not repeated for later targets). A printed Fire Attack costs him nothing. He can die from it.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** every time he converts.
  - **Dodged.** A Sha that does no damage costs no HP.
  - **Bots.** Convert a spare plain Sha against 2 foes when HP is above 1; never at 1 HP.

## Strong Wine (醇醪)

- **Wording.** "At the end of Cheng Pu's turn, if he has no Alcohol Tokens, he can play any number of Attacks as Alcohol Tokens. When anyone is on the brink of death, Cheng Pu can discard an Alcohol Token and heal from Wine."
- **Table.** Two optional triggers: his End Phase (`after:PhaseChangedEvent`) and a seat entering the dying round (`before:DyingEffect`, as Nirvana is). The tokens lie in his stash pile, which never counts for dying; a stashed card is lost with his other cards when he dies.
- **Setting tokens aside.** As his End Phase begins (so after his Discard Phase: a card discarded there cannot become a token), if his stash holds no token, he may pick any number of Sha in his hand, at least 1, and put them there as Alcohol Tokens, face up. This is not using the cards.
- **Rescue.** When any living seat, himself included, enters the dying round and he holds a token, he is asked before any Peach is offered:
  1. He discards 1 token.
  2. The dying seat recovers 1 HP, as by Wine (not a Peach, so Jia Xu's Complete Kill does not stop it).
  3. If the seat is still dying and he holds more tokens, he is asked again; he may stop at any time.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once each End Phase (only with no token), and each dying round.
  - **Tokens.** He cannot add tokens while he holds one.
  - **Bots.** Token every spare Sha at the end of a turn when hurt allies or he himself might fall; use a token for an ally or himself, not for a foe.

## Preview films

- **Source.** `projects/content/preview-films/wu/cheng-pu_fierce-fire/` and `cheng-pu_strong-wine/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-16 for this session.
- **Made up.** The seats, HP, the cards.
- **Masters.** Rendered MP4s go into `assets-src/preview/wu/` with the index entries in the General's own commit.
