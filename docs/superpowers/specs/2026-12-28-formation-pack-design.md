# Trận (Formation) pack — design

Date: 2026-12-28. Status: Approved by the developer on 2026-12-28, the **(call)** points included. Part of `2026-12-26-formation-momentum-transformation-power-roadmap-design.md`.

## Intent

- **Why:** Trận (君临天下·阵) is the first of the four General packs for Kingdom Wars. It rewards sitting next to players of your own Kingdom, and it brings the Lord rules the next three packs reuse.
- **What:** 8 ordinary Generals, Lord Liu Bei and his weapon, plus Main-only and Deputy-only skills, formations, sieges and the formation call.

## How to read this

- **VI** is the Vietnamese text players would see, **EN** the English one. Both are confirmed; the Vietnamese still gets the usual native review in Finishing.
- **(call)** marks my reading where the source is silent or unclear. All are confirmed.
- The skill names in English are my own proposals. The pack has no official English names.

## Three choices

Proposed by Claude and confirmed by the developer on 2026-12-28.

1. **Lord Liu Bei's weapon** has the revised second effect: You take a hand card from a player your Sha brings to dying. The original lets a dead player return to life, which needs a revive system. This is an exception to "original wording".
2. **Yu Ji and Empress He** use the first printing of the pack, as "original wording" asks. The newer texts (the 2019 reissue and the online game) are not used.
3. **A Lord General** is called "Quân chủ" in Vietnamese, so it is not confused with "Chủ công" in Identity.

## Goals

- All 8 Generals, Lord Liu Bei and the weapon are playable by humans and bots, locally and online.
- The rules for slots, sieges and Lords carry no General id, so Thế, Biến and Quyền can use them.
- A game without the pack plays exactly as today, and stored games still load and replay.

## Non-goals

- Lords of the other three packs, removing a General, or changing a Deputy.
- The revive effect of the original weapon.
- Changing the Identity versions of Deng Ai, Jiang Wei, Xu Sheng and Yu Ji.

## Anti-goals

- Telling other players that someone could become the Lord, or why a player refused a formation call.
- The UI working out sieges, formations or the Lord's Kingdom for itself.

## Terms

| English | Vietnamese (draft) | Chinese |
|---|---|---|
| Formation pack | Trận | 阵 |
| Main-only skill | Kỹ năng Chủ tướng | 主将技 |
| Deputy-only skill | Kỹ năng Phó tướng | 副将技 |
| Formation skill | Kỹ năng trận pháp | 阵法技 |
| Formation (row) | Đội hình | 队列 |
| Siege, besieger, besieged | Vây công, người vây, người bị vây | 围攻 |
| Formation call | Kêu gọi lập trận | 阵法召唤 |
| Lord General | Tướng Quân chủ | 君主 |
| Lord skill | Kỹ năng Quân chủ | 君主技 |
| Limited skill | Kỹ năng giới hạn | 限定技 |

## Shared rules

Checked on 2026-12-28 against the rules wiki and an open-source version of the game. What still carries **(call)** is mine.

### Same Kingdom

- **VI:** "Người cùng thế lực" gồm cả bạn, trừ khi ghi là "người khác".
- **EN:** "A player of your Kingdom" includes you, unless the text says "another".
- **Ambitionists** share a Kingdom with nobody, so these skills reach only their owner.
- **A player with no Kingdom shown** is of nobody's Kingdom.

### Main-only and Deputy-only skills

- **VI:** Kỹ năng Chủ tướng chỉ có tác dụng khi Tướng này là Chủ tướng. Kỹ năng Phó tướng chỉ có tác dụng khi Tướng này là Phó tướng.
- **EN:** A Main-only skill works only while its General is the Main General. A Deputy-only skill works only while its General is the Deputy General.
- **In the wrong slot** the skill does not exist: It is not offered, and cannot be used to reveal the General.

### Half-HP cost

- **VI:** Tướng này được tính giảm nửa điểm Sinh lực khi ở vị trí ghi trên kỹ năng.
- **EN:** This General counts half an HP less in the slot its skill names.
- **How:** The General's printed HP is 1 lower in that slot before the two are added and halved. Deng Ai (4) as Main with a 4-HP Deputy gives 3 + 4 = 7, so 3 max HP.
- **The rounding draw:** It uses the lowered sum. The pair above is odd, so revealing both draws 1 card. With a 3-HP Deputy the sum is even, so there is no draw.

### Formation

- **VI:** Những người cùng thế lực ngồi liền nhau tạo thành một đội hình.
- **EN:** Players of one Kingdom sitting next to each other form one formation.
- **It takes at least 2 players.** A row of one is no formation for these skills.
- **Skipped:** The eliminated and those under Lure Tiger, as in Strategic Advantage.

### Siege

- **VI:** Khi hai người ngồi cạnh một người cùng thuộc một thế lực khác với người đó, người đó bị vây. Hai người kia là người vây.
- **EN:** When both neighbours of a player are of one Kingdom, and the player is not, that player is besieged. The two neighbours are the besiegers.
- **A player with no Kingdom shown** cannot be besieged.
- **An Ambitionist** can be besieged, but never besieges.
- **Lure Tiger:** Lured players are skipped, so those on either side count as neighbours. The same goes for the formation call.

### Formation skills

- **VI:** Kỹ năng trận pháp luôn có tác dụng khi đủ điều kiện, và mất tác dụng khi còn ít hơn 4 người sống.
- **EN:** A formation skill always applies while its condition holds, and does nothing while fewer than 4 players are alive.
- **Lured players** still count toward the 4, as they are alive.
- **It needs its General face up.** It never asks to reveal a face-down General. **(call)**

### Formation call

- **VI:** Trong giai đoạn ra bài, nếu bạn có Tướng ngửa mang kỹ năng trận pháp, bạn có thể kêu gọi những người chưa có thế lực lật Tướng để lập trận cùng bạn.
- **EN:** In your Play Phase, if you show a General with a formation skill, you may call on players with no Kingdom shown to reveal and join your formation.
- **When you may call:**
  - You show a Kingdom and are not an Ambitionist.
  - At least 4 players are alive.
  - Your Kingdom still has room, or its Lord is alive.
  - Someone with no Kingdom shown sits where they could complete it.
- **Who is asked, for a formation (Cao Hong, Jiang Wei):** Going out from your row in each direction, the first player past it, if they show no Kingdom. If they join, the next one is asked. A refusal, or a player of another Kingdom, stops that direction. The printed rule lets every player with no Kingdom answer in turn; this order asks only those who can still complete the row. **(call)**
- **Who is asked, for a siege (Jiang Qin):** On each side, the player two seats away, if the one between you shows a different Kingdom or is an Ambitionist.
- **Answering:** The player may reveal one General of your Kingdom, or refuse. A player of another Kingdom can only refuse, and the others cannot tell the difference. **(call)**
- **It stops** once your Kingdom is full. Nobody is asked to become an Ambitionist. **(call)**
- **Limit:** Once per Play Phase. **(call)**
- **A reveal by a call** is a normal one, with its usual bonuses.

## Lord rules

Checked on 2026-12-28 against the same two sources.

### Becoming the Lord

- **VI:** Khi lượt đầu tiên của bạn bắt đầu, nếu bạn lật Chủ tướng có bản Quân chủ, bạn có thể thay Tướng đó bằng Quân chủ.
- **EN:** As your first turn starts, if you reveal a Main General who has a Lord version, you may replace it with the Lord.
- **Where:** In the reveal window at the start of your turn, as a choice beside Liu Bei: "Reveal as Lord".
- **Only a face-down Main General.** If Liu Bei was already revealed before your first turn, the chance is gone.
- **Only your first turn.** Revealing him later gives the ordinary Liu Bei. A turn lost because you were face down does not use up the chance.
- **Bots** normally get no reveal window. With the pack on, one opens for every bot on its first turn while its Main General is face down, so the window itself does not give a future Lord away. A bot without a Lord version reveals nothing in it.
- **What changes:** The General and his skills. Damage already taken stays, and max HP is worked out again from the Lord's printed HP. For Liu Bei nothing moves, as both are 4 HP.
- **Secret until it happens:** Only the owner sees that the choice exists.

### While the Lord lives

- **VI:** Quân chủ không thể bị úp. Khi Quân chủ còn sống, thế lực của người đó không giới hạn số người, và các Dã tâm gia vốn thuộc thế lực đó trở lại.
- **EN:** A Lord cannot be turned face down. While the Lord lives, that Kingdom has no size limit, and Ambitionists who came from it rejoin it.
- **Rejoining** happens at the moment the Lord is revealed, for living players only. The dead stay as they were. **(call)**
- **A win on the spot:** If everyone alive is then revealed and of that Kingdom, it wins at once.
- **Hidden players:** As today, nobody wins while a living player shows no Kingdom.
- **Even if the Kingdom is full,** the Lord is never an Ambitionist.
- **Partners:** The Lord is a Synergistic Partner of every General of the Kingdom.
- **Skills that turn a General face down** (Zou Shi) can still pick that player, but only their Deputy General. **(call)**

### When the Lord dies

- **VI:** Khi Quân chủ trận vong, mọi người còn sống của thế lực đó trở thành Dã tâm gia.
- **EN:** When the Lord dies, every other living player of that Kingdom becomes an Ambitionist.
- **Order:** The kill reward or penalty comes first, using the Kingdoms as they were. Then the change.
- **Players still hidden:** One who later reveals that Kingdom becomes an Ambitionist too.
- **Winning:** From then on that Kingdom cannot win. Its former members play on, each alone.
- **No special win check is needed:** If only revealed members of the Lord's Kingdom were alive, that Kingdom had already won before he could die.
- **Losing the Lord skill** (Lord Liu Bei's Stirring Edict) does not end any of this: He is still the Lord. **(call)**

## The 8 Generals

Confirmed by the developer on 2026-12-28, the **(call)** points, names and titles in this section included.

HP is the printed value. "In game" means an Identity General of that name exists.

| General | Vietnamese | Kingdom | HP | Gender | Title (EN) | Title (VI) | In game |
|---|---|---|---|---|---|---|---|
| Deng Ai 邓艾 | Đặng Ngải | Wei | 4 | Male | Warrior Gaining Strength | Kiểu nhiên tráng sĩ | Yes |
| Cao Hong 曹洪 | Tào Hồng | Wei | 4 | Male | Wei's Lucky General | Phúc tướng nước Ngụy | No |
| Jiang Wei 姜维 | Khương Duy | Shu | 4 | Male | The Dragon's Mantle | Long chi y bát | Yes |
| Jiang Wan & Fei Yi 蒋琬&费祎 | Tưởng Uyển & Phí Y | Shu | 3 | Male | Pillars of the State | Trụ cột xã tắc | No |
| Jiang Qin 蒋钦 | Tưởng Khâm | Wu | 4 | Male | As Fair as Qi Xi | Độ lượng như Kỳ Hề | No |
| Xu Sheng 徐盛 | Từ Thịnh | Wu | 4 | Male | Iron Arm of Jiang Dong | Cánh tay sắt Giang Đông | Yes |
| Yu Ji 于吉 | Vu Cát | Qun | 3 | Male | The Haunting Spirit | Hồn quanh quẩn bên người | Yes |
| Empress He 何太后 | Hà Thái Hậu | Qun | 3 | Female | The Viper of the Court | Rắn độc lộng quyền | No |

**Synergistic Partners:**

- Cao Hong and Cao Ren.
- Jiang Qin and Zhou Tai.
- Xu Sheng and Ding Feng.
- Yu Ji and Zuo Ci, who arrives with Biến.
- Jiang Wan & Fei Yi with Wang Ping, who arrives with Quyền.
- Deng Ai, Jiang Wei and Empress He have none in the source.

### Deng Ai (Đặng Ngải)

**Military Farm (Đồn điền, 屯田)**

- **VI:** Sau khi bạn mất bài ngoài lượt của mình, bạn có thể phán xét. Nếu kết quả không phải cơ, đặt lá đó lên Tướng này làm Điền. Mỗi Điền giảm 1 khoảng cách từ bạn đến người khác.
- **EN:** After you lose cards outside your turn, you may judge. If the result is not a heart, put that card on this General as a Farm. Each Farm makes your distance to other players 1 less.
- **Same rules** as the Identity skill.

**Swift Raid (Cấp tập, 急袭)** — Main-only

- **VI:** Kỹ năng Chủ tướng. Tướng này được tính giảm nửa điểm Sinh lực. Bạn có thể dùng một Điền làm Thuận Thủ Khiên Dương.
- **EN:** Main-only. This General counts half an HP less. You may use a Farm as Steal.
- **Distance:** Read before the Farm leaves, and the same for Strategic Pass in Identity, which read it after until this part. **(call)** Confirmed for both decks on 2026-12-28.

**Grain Supply (Tư lương, 资粮)** — Deputy-only

- **VI:** Kỹ năng Phó tướng. Sau khi một người cùng thế lực chịu sát thương, bạn có thể đưa một Điền cho người đó.
- **EN:** Deputy-only. After a player of your Kingdom takes damage, you may give them a Farm.
- **Once per damage**, whatever its amount. You may give one to yourself. The card goes to their hand.

### Cao Hong (Tào Hồng)

**Guardian Aid (Hộ viện, 护援)**

- **VI:** Vào giai đoạn kết thúc, bạn có thể đặt một lá trang bị vào khu trang bị của một người chơi. Sau đó bạn có thể bỏ một lá bài của một người có khoảng cách 1 tính từ người đó.
- **EN:** In your End Phase, you may put an Equipment card into a player's equipment area. Then you may discard a card of a player at distance 1 from them.
- **The Equipment** comes from your hand or your own equipment. **(call)**
- **The receiver** may be you, and must have that slot free.
- **The discard** takes a hand card, unseen, or a worn one. Not a card in the Judgment slot. **(call)**
- **Distance** is counted from the receiver to that player, after the Equipment is in place. You can be that player. The receiver cannot, as their distance to themselves is 0. **(call)**

**Crane Wing (Hạc dực, 鹤翼)** — formation skill

- **VI:** Kỹ năng trận pháp. Những người khác cùng đội hình với bạn có Phi ảnh: khoảng cách từ người khác đến họ tăng 1.
- **EN:** Formation skill. The others in your formation have Flying Shadow: Other players' distance to them is 1 more.
- **Cao Hong himself** does not get it.

### Jiang Wei (Khương Duy)

**Instigate (Khiêu hấn, 挑衅)**

- **VI:** Mỗi giai đoạn ra bài một lần, chọn một người chơi khác có bạn trong tầm tấn công. Trừ khi người đó dùng Sát với bạn, bạn bỏ một lá bài của họ.
- **EN:** Once per Play Phase, choose another player who has you in attack range. Unless they use a Sha on you, you discard one of their cards.
- **Same rules** as the Identity skill.
- **Name:** The Vietnamese text today reads "Khiêu hiêu" and the Chinese 挑嚣, which look like a crawl mistake for 挑衅. I would correct both decks. **(call)**

**Heaven's Cover (Thiên phúc, 天覆)** — Main-only, formation skill

- **VI:** Kỹ năng Chủ tướng, kỹ năng trận pháp. Trong lượt của một người cùng đội hình với bạn, bạn có Khán phá: có thể dùng một lá đen trên tay làm Vô Giải Khả Kích.
- **EN:** Main-only, formation skill. During the turn of a player in your formation, you have See Through: You may use a black hand card as Wuxie.
- **Your own turn counts**, if you are in a formation of 2 or more. **(call)**

**Inherited Will (Di chí, 遗志)** — Deputy-only

- **VI:** Kỹ năng Phó tướng. Tướng này được tính giảm nửa điểm Sinh lực. Bạn có Quan tinh; nếu Chủ tướng của bạn đã có Quan tinh, bạn luôn xem 5 lá khi dùng kỹ năng đó.
- **EN:** Deputy-only. This General counts half an HP less. You have Star Gazing; if your Main General already has it, that one always looks at 5 cards.
- **Star Gazing:** At the start of your turn, look at the top X cards of the draw pile (X is the number of living players, at most 5). Put any of them on top and the rest at the bottom, in any order.
- **With Zhuge Liang as Main:** The 5 cards need both Generals face up. You get one Star Gazing, not two. **(call)**

### Jiang Wan & Fei Yi (Tưởng Uyển & Phí Y)

**Quiet Growth (Sinh tức, 生息)**

- **VI:** Khi giai đoạn ra bài của bạn kết thúc, nếu bạn không gây sát thương trong giai đoạn đó, bạn có thể rút hai lá.
- **EN:** When your Play Phase ends, if you dealt no damage during it, you may draw 2 cards.
- **Any damage counts**, also what passes along chains. HP loss does not.
- **A skipped Play Phase** gives nothing. One cut short (Threaten Emperor) still ends, so it does. **(call)**

**Keep the Realm (Thủ thành, 守成)**

- **VI:** Sau khi một người cùng thế lực mất hết bài trên tay ngoài lượt của họ, bạn có thể cho người đó rút một lá.
- **EN:** After a player of your Kingdom loses their last hand card outside their own turn, you may have them draw 1 card.
- **You** count too. How the card was lost does not matter.

### Jiang Qin (Tưởng Khâm)

**Noble Candour (Thượng nghĩa, 尚义)**

- **VI:** Mỗi giai đoạn ra bài một lần, bạn có thể cho một người chơi khác xem toàn bộ bài trên tay của bạn. Sau đó chọn: xem bài trên tay của họ và có thể bỏ một lá đen trong đó; hoặc xem các Tướng đang úp của họ.
- **EN:** Once per Play Phase, you may show another player your whole hand. Then choose: Look at their hand and you may discard a black card from it; or look at their face-down Generals.
- **You need** at least one hand card. The other player needs a hand card or a face-down General. **(call)**
- **A choice with nothing to see** is not offered.
- **What the rest see:** Which choice was made and any discarded card, but not the cards or Generals looked at.

**Soaring Birds (Điểu tường, 鸟翔)** — formation skill

- **VI:** Kỹ năng trận pháp. Khi bạn là người vây, nếu bạn hoặc người vây còn lại dùng Sát lên người bị vây, người đó phải dùng hai lá Thiểm để né.
- **EN:** Formation skill. While you are a besieger, a Sha that you or the other besieger uses on the besieged player needs two Shan to dodge.
- **It does not add up** with Lü Bu's skill: The most is two Shan. **(call)**

### Xu Sheng (Từ Thịnh)

**Decoy Walls (Nghi thành, 疑城)**

- **VI:** Khi một người cùng thế lực trở thành mục tiêu của Sát, bạn có thể cho người đó rút một lá, rồi họ bỏ một lá.
- **EN:** When a player of your Kingdom becomes the target of a Sha, you may have them draw 1 card, then discard 1 card.
- **The discard** is their choice, from hand or equipment, and must be made.
- **Timing:** Before they are asked for a Shan. Each target of the same Sha is asked about on its own.
- **A Sha moved to another player** (Da Qiao): The new target becomes its target, so it is asked about too. Confirmed on 2026-12-28.

### Yu Ji (Vu Cát)

**Thousand Illusions (Thiên huyễn, 千幻)**

- **VI:** Sau khi một người cùng thế lực chịu sát thương và còn sống, bạn có thể đặt lá trên cùng của chồng bài rút lên Tướng này làm Huyễn. Nếu lá đó trùng chất với một lá Huyễn đã có, bỏ lá đó. Khi một người cùng thế lực là mục tiêu duy nhất của một lá bài Cơ bản hoặc Cẩm nang, bạn có thể bỏ một lá Huyễn để hủy mục tiêu đó.
- **EN:** After a player of your Kingdom takes damage and survives, you may put the top card of the draw pile on this General as an Illusion. If it has the suit of an Illusion already there, discard it. When a player of your Kingdom is the only target of a Basic or Tool card, you may discard an Illusion to cancel that target.
- **At most 4**, one of each suit, and face up for all to see.
- **Once per damage**, whatever its amount.
- **Cancelling:** The card has been used and has no effect. A Sha still counts toward the turn's limit. A delayed Tool goes to the discard pile. **(call)**
- **Any user's card** can be cancelled, a friendly Peach or your own card included.
- **Only target:** It is counted when the card is used. A card aimed at several players never has an only target, even if the others drop out. **(call)**
- **A Sha moved to another player:** If it had one target, the new one is its only target. Confirmed on 2026-12-28.
- **Cards with no chosen target:** Peach, Wine, Draw Two and Lightning used on yourself target you. A Peach that rescues targets the dying player. Shan and Wuxie have no target. **(call)**
- **Before Wuxie:** The question comes first. **(call)**

### Empress He (Hà Thái Hậu)

**Poisoned Wine (Trấm độc, 鸩毒)**

- **VI:** Khi giai đoạn ra bài của một người chơi khác bắt đầu, bạn có thể bỏ một lá bài trên tay. Coi như người đó dùng Tửu, rồi bạn gây 1 sát thương cho họ.
- **EN:** When another player's Play Phase starts, you may discard a hand card. They count as using Wine, then you deal them 1 damage.
- **The Wine** strengthens their next Sha this turn and is their one Wine of the turn. **(call)**
- **A player barred from using Basic cards** still counts as using the Wine, and takes the damage. **(call)**
- **A dying player** may still use a Wine to save themselves, as usual.
- **A skipped Play Phase** never starts, so you are not asked.

**Palace Revolt (Thích loạn, 戚乱)**

- **VI:** Sau khi lượt của bất kỳ người chơi nào kết thúc, nếu bạn đã hạ gục ai trong lượt đó, bạn có thể rút ba lá.
- **EN:** After any player's turn ends, if you killed anyone that turn, you may draw 3 cards.
- **Always 3**, however many you killed.

## Lord Liu Bei (Quân chủ Lưu Bị)

Confirmed by the developer on 2026-12-28, the **(call)** points in this section included.

| Kingdom | HP | Gender | Title (EN) | Title (VI) |
|---|---|---|---|---|
| Shu | 4 | Male | Dragon over Shu Han | Rồng ngự Thục Hán |

**Reign of Zhangwu (Chương Võ, 章武)** — compulsory

- **VI:** Kỹ năng khóa. Khi Phi Long Đoạt Phượng vào chồng bài bỏ hoặc khu trang bị của người khác, bạn lấy lá đó. Khi bạn mất lá đó, cho mọi người xem và đặt nó xuống đáy chồng bài rút, rồi bạn rút hai lá.
- **EN:** Compulsory. When Dragon Phoenix enters the discard pile or another player's equipment, you take it. When you lose it, show it and put it at the bottom of the draw pile instead, then draw 2 cards.
- **Taking it** puts it in your hand. A weapon already in the discard pile or worn by someone when you become the Lord stays there until it moves again. **(call)**
- **Losing it** means it leaves your hand and equipment, whoever causes it. Wearing it from your hand is not a loss. Putting it under the Wooden Ox is. **(call)**
- **Spent as another card or as a cost:** That effect still happens, and the weapon goes to the bottom. **(call)**
- **Once you are dead** neither part applies.
- **Another skill wants the same card** (Comity, Evil Hero): Zhangwu takes it first. Confirmed on 2026-12-28.

**Bestowed Command (Thụ việt, 授钺)** — Lord skill, compulsory

- **VI:** Kỹ năng Quân chủ, kỹ năng khóa. Bạn có Ngũ hổ tướng đại kỳ: những người Thục còn sống có các kỹ năng sau được tăng sức mạnh.
- **EN:** Lord skill, compulsory. You hold the Five Tigers Banner: Living Shu players who have these skills use the stronger version.

| Skill | Vietnamese text with the Banner | English text with the Banner |
|---|---|---|
| Warrior Saint (Võ thánh) | Bạn có thể dùng hoặc đánh một lá bài bất kỳ trên tay làm Sát. | You may use or play any hand card as a Sha. |
| Berserk (Bào hao) | Bạn có thể dùng số Sát tùy ý. Sát của bạn bỏ qua giáp của mục tiêu. | You may use any number of Sha. Your Sha ignores the target's armor. |
| Dragon Heart (Long đảm) | Bạn có thể dùng hoặc đánh Sát làm Thiểm và ngược lại. Mỗi lần làm vậy, bạn rút một lá. | You may use or play a Sha as a Shan and the reverse. Each time you do, draw 1 card. |
| Fearsome Archer (Liệt cung) | Như cũ, và tầm tấn công của bạn tăng 1. | As before, and your attack range is 1 more. |
| Iron Calvary (Thiết kỵ) | Khi Sát của bạn chọn một mục tiêu, bạn có thể phán xét. Nếu kết quả không phải bích, người đó không thể dùng Thiểm để né Sát này. | When your Sha targets a player, you may judge. If the result is not a spade, they cannot use Shan against this Sha. |

- **Who:** Players showing Shu, Lord Liu Bei included. Ambitionists get nothing.
- **When:** Only while Lord Liu Bei is alive and has this skill.
- **Warrior Saint:** The Banner turns "red" into "any" and changes nothing else. Guan Yu's skill takes hand cards only in this game, so the Banner's does too. **(call)**
- **Iron Calvary** uses the first printing: "Red" becomes "not a spade". Our source page has a later version, which switches off the target's skills for the turn. It belongs to a later Ma Chao than the one in this game.

**Stirring Edict (Kích chiếu, 激诏)** — limited

- **VI:** Kỹ năng giới hạn. Một lần mỗi ván, khi bạn hấp hối, bạn có thể bổ sung bài trên tay cho bằng Sinh lực tối đa và hồi đến 2 Sinh lực. Sau đó bạn mất Thụ việt và có Nhân đức.
- **EN:** Limited. Once per game, when you are dying, you may refill your hand to your max HP and recover to 2 HP. Then you lose Bestowed Command and gain Benevolence.
- **When:** You are asked before anyone is asked for a Peach. **(call)**
- **With more cards than that** you draw none.
- **With a max HP of 1** you recover to 1.
- **Benevolence** is the Kingdom Wars version: Give hand cards in your Play Phase, and recover 1 HP at the third card.

## The weapon

Confirmed by the developer on 2026-12-28, the **(call)** points in this section included.

**Dragon Phoenix (Phi Long Đoạt Phượng, 飞龙夺凤)** — Weapon, range 2, ♠2

- **VI:** Khi Sát của bạn chọn một mục tiêu, bạn có thể bắt người đó bỏ một lá bài. Khi Sát của bạn khiến mục tiêu hấp hối, bạn lấy một lá bài trên tay của họ.
- **EN:** When your Sha targets a player, you may make them discard a card. When your Sha brings its target to dying, you take one of their hand cards.
- **The discard** is their choice, from hand or equipment. It comes before the Shan.
- **The card you take** is picked unseen, before anyone is asked for a Peach. With an empty hand there is nothing to take. **(call)**
- **Against Lord Liu Bei:** You take the card before he is asked about Stirring Edict. Confirmed on 2026-12-28.
- **A Sha moved to another player** (Da Qiao): Both effects count the new target. Confirmed on 2026-12-28.
- **In the deck** whenever the pack is ticked, even with no Lord. Anyone may wear it.

## How it is built

### Pull requests

1. **Rules:**
   - The pack entry `formation` (add-on of `kingdomWars`, `production: false`), its checkbox and its name in rooms and past games.
   - Dealing a ticked pack's Generals in Guozhan, and counting them for the seat limit.
   - Slot-only skills, the half-HP cost, sieges, formation skills and the formation call, tested with stand-in Generals.
   - The `add-general` skill learns Kingdom Wars packs, including how a record is made without the old crawl.
2. **Generals:** The 8, one commit each, with bots and Vietnamese. Pictures and voices may be missing.
3. **Lord:** The Lord rules, Lord Liu Bei and Dragon Phoenix. If it grows too large, the Lord rules go first in a pull request of their own.
4. **Finishing:** Rules page, preview films (moved here on 2026-12-28), missing art and voices, bot-only runs, a look in the running app, native Vietnamese review.

### Engine and content

| Need | Today |
|---|---|
| A skill tied to one slot, and a half-HP cost by slot | `combinedMaxHp` reads two printed values in the engine, the app and the scenario kit. The rounding draw (`guozhan.ts`) and the bots (`general-values.ts`, `rule-based.ts`) add printed HP themselves. All must agree |
| Siege helper beside `formationOf` in `shared/kingdom.ts` | Formations exist, sieges do not |
| Modifiers a skill gives to other seats (Crane Wing, Soaring Birds) | Some exist (`attackRangeBonusTo`, `putsInRange`), none for distance or the number of Shan |
| A skill held only while a condition lasts (Heaven's Cover, Star Gazing) | `gainedSkills` is permanent and `grantedSkills` lasts a whole turn; neither ends when a formation breaks |
| Losing one skill (Stirring Edict) | No effect removes a single skill |
| Illusions on Yu Ji | The seat's `stash` pile. Deng Ai's Farms use it too, but a Wei and a Qun General never share a seat |
| Cancelling a card's only target, for any card type | `cancelsCardsOnOwner` protects its owner only, from other players' Sha and Tools |
| Deaths and killers of the current turn | In the log (`SeatEliminatedEvent`) |
| Reveal as Lord | The start-of-turn reveal takes slots only, and `startWindowOpens` never opens it for a bot |
| Allegiance that changes | Set once by `decideAllegiance`; a change needs its own event, so the board can play it back |
| Partner of a whole Kingdom | The pair table lists two Generals at a time |
| Replacing where a lost card goes (Zhangwu) | Nothing general |

- **Lord versions are data:** A Lord General names the ordinary General it replaces. It is never in the pool that is dealt.
- **Lord skills need their own marker.** The `lord` flag means an Identity Lord skill and keeps it switched off.
- **Partner lists are mutual.** Cao Ren, Ding Feng and Zhou Tai must list their new partners too, or `synergisticPartners.spec.ts` fails.
- **Everything that reads allegiance** must cope with it changing: The win check, the kill reward, `sameKingdom` helpers, Wuxie Kingdom (`toolLifecycle.ts`), what other seats may see (`redact.ts`), playback (`displayed-state.ts`), bots (`helpers.ts`, `table.ts`), seat colours, the Victory window, profile results (`seatResults.ts`), the balance tools and the simulator's cap check in `invariants.ts`.

### Game board

- **Position tags:** Main-only and Deputy-only skills carry a tag, in General Selection too. The max HP shown there includes the half-HP cost.
- **Liu Bei as Main** shows a hint in General Selection, to his owner only: He may become the Lord on the first turn.
- **Lord:** His seat has a Lord badge, and players whose skills the Banner strengthens see the stronger text.
- **Siege:** A besieged player's tile has a small mark while a face-up General at the table has a siege skill.
- **Formation call:** A button in the Play Phase when the game offers it.
- **Illusions** lie face up on Yu Ji's tile, like Farms.
- **Colours change** when Ambitionists rejoin or a Lord dies, each with a line in the Action History.

### Bots

| Skill | What the bot does |
|---|---|
| Choosing Generals | Counts a slot-only skill only in its slot |
| Reveal as Lord | Always, when it reveals Liu Bei on its first turn |
| Formation call | Calls whenever it can; joins if it is of that Kingdom |
| Military Farm, Quiet Growth, Palace Revolt | Always |
| Swift Raid | As it plays Steal |
| Grain Supply, Keep the Realm, Decoy Walls | For itself and its allies |
| Guardian Aid | Equips an ally's free slot, then discards from a foe only |
| Instigate | On a foe, when it holds a Shan or has 3 HP or more |
| Heaven's Cover | As it plays Wuxie |
| Noble Candour | On a foe: The hand if they hold cards, else the Generals |
| Thousand Illusions | Always stores; cancels harmful cards on allies, never a Peach |
| Poisoned Wine | On a foe at 1 or 2 HP, never on an ally |
| Stirring Edict | When no Peach or Wine of its own can save it |
| Dragon Phoenix | Always asks the target to discard, if a foe |

## How we know it works

- **Rules:** Each skill has tests for its text, its limits and each **(call)**.
- **Slots:** Every slot-only skill is tested in both slots, with the max HP.
- **Lord:** Tests cover a full Kingdom, rejoining Ambitionists, the Lord's death with hidden members, and an instant win when Ambitionists rejoin.
- **Secrets:** From another seat nobody can tell that a player could become Lord, why a call was refused, or what Noble Candour showed.
- **Nothing else moved:** The same seed without the pack gives the same game as before.
- **Whole games:** Bot-only games with the pack, alone and with Strategic Advantage, finish at every table size.

## Settled while building the Lord

Points the design left open or put otherwise, as they are built (2026-12-30).

- **First turn:** An extra turn before the first normal one counts as the first.
- **Dragon Phoenix:**
  - It asks for the discard after the Generals' skills of that moment, so a card drawn with Decoy Walls may be the one discarded.
  - It takes a hand card only when the Sha's own damage brings the target to dying, not a later loss of HP.
- **Reign of Zhangwu** still takes the weapon while he is dying. He draws before his other General's skill acts.
- **Stirring Edict** is asked after every other skill of that moment. With Pang Tong as Deputy, Resurrection comes first, and if it is used the Edict is kept.
- **A lost skill** stays lost for the rest of the game, even if the same General gains it again.
- **Skills used from a face-down General:** The Banner strengthens them from the reveal on. A fully face-down Guan Yu is offered red cards only, as he shows no Kingdom yet.
- **A member who outlives the Lord** counts as an Ambitionist in Profiles. Lord Liu Bei is a General of his own there.
- **Used tag:** Only Stirring Edict has it. Older once per game skills show none.

## Art and voices needed

- **Pictures:** Cao Hong, Jiang Wan & Fei Yi, Jiang Qin, Empress He, Lord Liu Bei and Dragon Phoenix.
- **Reused:** The other four Generals have an Identity portrait.
- **Voices:** A death cry for each new General. Without one, the Kingdom's cry plays.
- **State on 2026-12-30:** The six pictures are still missing. Cao Hong, Jiang Qin, Xu Sheng and Empress He have their voices; Jiang Wan & Fei Yi and Lord Liu Bei have none.

## Left to the builder

- Names of effects, flags and files, and how the redirected card is stored.
- The look of tags, marks and badges within the current style.
- Exact bot thresholds, within the table above.
