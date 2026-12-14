# God Sima Yi Rules

Rules for the Identity General God Sima Yi (pack `mountain`). Written for the `add-general` gate on 2026-12-14; the developer confirms the block with "Correct" before any code.

## General

- **Name.** God Sima Yi (神司马懿), title "Supreme Ancestor of Jin" (晋国之祖).
- **Force, HP, gender.** God, 4 HP, male (developer's answer, 2026-12-14).
- **Deck.** Identity, pack `mountain`. Id `god-sima-yi`.
- **Sources.** Wording: English Sanguosha, `expansions/original/mountain/mountain-sima-yi`, fetched 2026-12-14.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait and the God cry fallback.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Thần Tư Mã Ý |
| Title | Tấn quốc chi tổ (draft) |
| Command to Endure | **Nhẫn giới:** Thần Tư Mã Ý nhận một dấu Nhẫn cho mỗi điểm sát thương ông phải chịu và mỗi lá bài ông bỏ trong giai đoạn bỏ bài. |
| Promotion | **Bái ấn:** Kỹ năng thức tỉnh: Nếu vào đầu lượt, Thần Tư Mã Ý có nhiều hơn ba dấu Nhẫn, ông phải giảm một Sinh lực tối đa. Sau đó ông vĩnh viễn có thể bỏ một dấu Nhẫn để dùng một trong các kỹ năng: "Quỷ tài", "Phóng trục", "Hoàn sát", "Chế hành" và "Tập trí" khi phù hợp. |
| Breaking Links | **Liên phá:** Nếu Thần Tư Mã Ý giết một người chơi khác, ông có thể chơi một lượt ngay sau lượt hiện tại. |

## Command to Endure (忍诫)

- **Wording.** "Sima Yi gains an Endurance Token for each unit of damage he receives and each card he discards during his discard phase."
- **Table.** Compulsory, two triggers. Tokens are a public seat mark (`endurance`).
- **Damage.** After damage to him, 1 token for each unit, whatever the source (or none).
- **Discard Phase.** At the end of his own Discard Phase, 1 token for each hand card he discarded in it because of the hand limit (read from the log, as Qin Music does). Cards discarded for skills or card effects do not count.
- **Edge cases.** Hidden seat, reveal timing, lifted range: not applicable. Frequency: every unit and every card, no cap.
- **Bots.** Nothing to decide.

## Promotion (拜印)

- **Wording.** "Awakened Ability: If Sima Yi has more than three Endurance Tokens at the beginning of his turn, he must reduce his maximum health level by one. He then permanently acquires the ability to discard an Endurance Token to use any of these abilities when applicable: 'Devil,' 'Exile,' 'Complete Kill,' 'Reconsider,' and 'Gathering Wisdom.'"
- **Table.** An awakening skill (`awakeningAtTurnStart`): compulsory, once per game. Condition: 4 or more Endurance Tokens at the start of his own turn.
- **Awakening.** He reduces his Max HP by 1 (the awakening happens even if it would leave him at HP above the new maximum, which is then lowered too). The tokens are kept.
- **The five skills (developer's answer: existing skills, 1 token per use).**
  - **Devil, Exile, Reconsider, Gathering Wisdom** are the existing skills of Sima Yi, Cao Pi, Sun Quan and Huang Yueying, gained for good. Each time he would use one (choosing Use at its question, or using the active Reconsider), he also discards 1 Endurance Token as part of the use. With no token he is not asked and cannot use the skill.
  - **Complete Kill** is static, so a token pays for one turn: at the start of his own turn, he may discard 1 token to have Complete Kill until his turn ends (only he and the dying seat can use Peach in that turn).
  - Declining a question costs nothing.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** not used. **Frequency:** awakens once; each skill use costs a token.
  - **When applicable:** a skill is offered only when its own condition is met, as for its original General.
  - **Max HP already 1:** he reduces to 1 less only down to at least 1? A Max HP of 0 eliminates him as the standing rule for reducing Max HP does.
- **Bots.** A bot pays for Devil only when it saves its own judgment, for Gathering Wisdom and Reconsider when it holds 2 or more tokens; never uses Exile or Complete Kill below 3 tokens.

## Breaking Links (连破)

- **Wording.** "If Sima Yi kills another player, he can take a turn after the current one."
- **Table.** A trigger after an elimination, optional, with no cost. Effect: an extra turn.
- **Rule.** When a seat is eliminated and Sima Yi is its killer (the damage's source) and is alive and not that seat, he may take an extra turn right after the current turn. Declining costs nothing.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** he must be the killer. **Frequency:** every kill; several kills in one turn grant several extra turns.
  - **He kills on his own turn:** the extra turn follows it. **He kills on another seat's turn:** it follows that turn.
- **Bots.** A bot always takes the extra turn.

## Engine and content changes the rules need

- **Engine.**
  - `gainedSkills` entries may carry a token mark that pays for each use (`GainSkillEffect.payToken`). Trigger gathering skips such a skill when the mark is empty; an ask's Use and an active skill's start spend a token.
  - `peachOnlyOwnerAndDyingWhen`, a state-based form of Complete Kill's modifier.
- **Content.** Three skills in the Mountain pack file plus the internal skill that sells Complete Kill by the turn.
- **Tables:** bots, `ABILITY_HINTS`, Vietnamese files, the Mountain simulator spec.

## Preview films

- **Source.** `projects/content/preview-films/god/god-sima-yi_command-to-endure/`, `_promotion/` and `_breaking-links/`, `en` and `vi`.
- **Storyboards.** Under the developer's standing approval of 2026-12-14. Vietnamese captions are draft.
