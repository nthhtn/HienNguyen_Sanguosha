# God Lu Bu Rules

Rules for the Identity General God Lu Bu (pack `forest`). Written for the `add-general` gate on 2026-12-14; the developer confirms the block with "Correct" before any code.

## General

- **Name.** God Lu Bu (神吕布), title "Way of Asura" (修罗之道).
- **Force, HP, gender.** God, 5 HP, male (developer's answer, 2026-12-14).
- **Deck.** Identity, pack `forest`. Id `god-lu-bu`.
- **Sources.** Wording: English Sanguosha, `expansions/original/forest/forest-lu-bu`, fetched 2026-12-14.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait and the God cry fallback.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Thần Lữ Bố |
| Title | Tu la chi đạo (draft) |
| Violence | **Cuồng bạo:** Vào đầu ván, Thần Lữ Bố nhận hai dấu Bạo nộ. Với mỗi điểm sát thương ông gây ra hoặc phải chịu, ông nhận thêm một dấu Bạo nộ. |
| No Planning | **Vô mưu:** Khi Thần Lữ Bố dùng một Cẩm nang không trì hoãn, ông phải bỏ một dấu Bạo nộ hoặc mất một Sinh lực. |
| Unprecedented | **Vô tiền:** Trong lượt của mình, Thần Lữ Bố có thể dùng hai dấu Bạo nộ và chọn một người chơi. Cho đến hết lượt, giáp của người đó bị vô hiệu, và ông có Vô song cho đến hết lượt. |
| Divine Anger | **Thần phẫn:** Mỗi lượt một lần, Thần Lữ Bố có thể bỏ sáu dấu Bạo nộ để gây một sát thương cho mỗi người chơi khác, bỏ toàn bộ trang bị của họ và buộc họ bỏ bốn lá bài trên tay. Sau đó ông lật Tướng của mình. |

## Violence (狂暴)

- **Wording.** "At the beginning of the game, Lu Bu gains two Rage Tokens. For each unit of damage he causes or receives, he acquires another Rage Token."
- **Table.** Two compulsory parts: a game-start trigger and a trigger after damage. Tokens are a public seat mark (`rage`).
- **Game start.** At the first Start Phase of the game, before any seat acts, he gets 2 Rage Tokens (same moment as God Zhuge Liang's Stars; filing during General selection would block the other seats' choices).
- **Damage.** After damage that he deals or receives (source or target is his seat), he gets 1 Rage Token for each unit. Damage he deals to himself counts once as received and once as dealt only if it is dealt by him to himself: he gets the tokens for each side, that is 2 per unit.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** any seat, or none (only the received half then).
  - **Frequency:** every unit of damage, with no cap on tokens.
- **Bots.** Compulsory: nothing to decide.

## No Planning (无谋)

- **Wording.** "When Lu Bu uses a non-delay tool, he must discard one Rage Token or lose one health."
- **Table.** A compulsory trigger on each Tool he uses, and a choice for him.
- **Which Tools (developer's answer).** Every non-delayed Tool he uses, a Wuxie he plays to answer included. Delayed Tools (Capture, Starvation, Lightning) never cost anything. A Tool converted from other cards counts as a Tool use. A Chains Recast is not a use.
- **Cost.** He picks one: discard 1 Rage Token, or lose 1 HP. With no token he must lose the HP. The cost is paid before the Tool takes effect.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** HP loss has no source. If it brings him to 0 HP the dying round comes first.
  - **Frequency:** every such Tool use.
- **Bots.** A bot discards a token when it holds more than 2, else pays the HP while above 2 HP, else the token.

## Unprecedented (无前)

- **Wording.** "During his turn, Lu Bu can spend two Rage Tokens and select a player. For the rest of the turn, that player's armor is ignored, and Lu Bu gains 'Matchless' for the remainder of the turn."
- **Table.** Active, optional, in his Play Phase, any number of times a turn while he has 2 tokens. Cost: 2 tokens. Target: any other living seat.
- **Armor (developer's answer).** For the rest of the turn the chosen seat's Armor has no effect at all, against every seat: its abilities and its triggers are off (Wood Armor, Eight Trigrams, Silver Lion, Black Shield and the rest). The card stays worn.
- **Matchless.** For the rest of the turn, a Sha he uses needs two Shan from its target, and in a Duel with him the other seat plays two Sha each time. Using it again adds nothing.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** not used. **Frequency:** unlimited while he has 2 tokens.
  - **Target already chosen this turn:** he may choose the same seat again but gains nothing; the tokens are still spent.
  - **Target with no armor:** allowed; it only gives Matchless.
- **Bots.** A bot uses it before a Sha when it holds 2 tokens and has a Sha at a foe that wears armor.

## Divine Anger (神愤)

- **Wording.** "Once per turn, Lu Bu can discard six Rage Tokens to deal one unit of damage to each other player, discard all other players' equipment, and force them to discard four hand cards. Lu Bu then flips his character card."
- **Table.** Active, optional, once per turn, in his Play Phase (developer's answer). Cost: 6 tokens.
- **Order (developer's answer).** In seat order from him, for every other living seat:
  1. It takes 1 damage, with Lu Bu as the source.
  2. All its equipment is discarded.
  3. It discards 4 hand cards of its own choosing (all of them when it has fewer).
  A seat that dies from the damage discards nothing more. Then Lu Bu turns face down, or face up if he is face down.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** Lu Bu, so Violence gives him tokens for each unit. **Frequency:** once per turn.
  - **No other seat:** not offered. **Empty hand:** nothing to discard. **No equipment:** nothing to discard.
- **Bots.** A bot uses it with 6 tokens when it has more than 2 HP and at least 2 foes.

## Engine and content changes the rules need

- **Engine.**
  - `modifiers.doubleAnswersWhen`, a state-based form of Matchless's flag.
  - A turn flag that turns a seat's Armor off, read by `activeAbilities` and by the equipment trigger collection.
- **Content.** Four skills in the Forest pack file; the id in the Forest list.
- **Tables:** bots, `ABILITY_HINTS` and selection texts, Vietnamese files, the Forest simulator spec.

## Preview films

- **Source.** `projects/content/preview-films/god/god-lu-bu_violence/`, `_no-planning/`, `_unprecedented/` and `_divine-anger/`, `en` and `vi`.
- **Storyboards.** Under the developer's standing approval of 2026-12-14. Vietnamese captions are draft.
