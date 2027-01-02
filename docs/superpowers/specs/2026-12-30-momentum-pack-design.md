# Thế (Momentum) pack — design

Date: 2026-12-30. Status: Approved by the developer on 2026-12-30, the **(call)** points included. The Zhou Tai rule was added and approved on 2026-12-31. Part of `2026-12-26-formation-momentum-transformation-power-roadmap-design.md`.

## Intent

- **Why:** Thế (君临天下·势) is the second of the four General packs for Kingdom Wars. After Trận rewarded sitting together, Thế makes a player's pair of Generals something that can be spent, or broken by a foe.
- **What:** 8 ordinary Generals, Lord Zhang Jiao and his armor, plus one new rule: Removing a General.
- **Who it is for:** People who already play Guozhan here and want new Generals and team play.

## How to read this

- **VI** is the Vietnamese text players would see, **EN** the English one. The developer confirmed both on 2026-12-30; the Vietnamese still gets the usual native review in Finishing.
- **(call)** marks my reading where the source is silent or unclear. All are confirmed, except three added on 2027-01-02, while part 2 was built: The two about recasting and the Wooden Ox (Sneak Attack), and the one about a face-down Main General (Fallen Soul).
- The English skill names are my own proposals. The pack has no official English names.

## Decided by the developer

In the roadmap (2026-12-26 and 2026-12-28):

- First printings, original wording.
- The Lord is built inside the pack. Four pull requests: Rules, Generals, Lord, Finishing.
- The pack stays off in production until the developer switches it on.

On 2026-12-30:

1. **A face-down Deputy that must be removed** is revealed first, with every usual reveal bonus, and is then removed.
2. **The blank card** is "Soldier" in English and "Binh sĩ" in Vietnamese.
3. **Dong Zhuo's Collapse** follows the printed rule in Thế. Identity's version, which is kinder to him, stays as it is and is noted as a follow-up.
4. **In the code,** a Soldier is a real General without skills (approach A below).

## Goals

- All 8 Generals, Lord Zhang Jiao and the armor are playable by humans and bots, locally and online.
- Removing a General carries no General id, so Biến can use it.
- What was built for Lord Liu Bei alone becomes fit for any Lord.
- The pack works alone, and with Trận and Strategic Advantage.
- A game without the pack plays exactly as today, and stored games still load and replay.

## Non-goals

- Changing a Deputy (变更副将), and a full pile of unused Generals. Nothing in Thế draws from that pile, so both move to Biến.
- Changing the Identity versions of Ma Dai, Sun Ce, Dong Zhuo and Zhang Jiao.
- The revised armor of the later edition, and the 2025-2026 online versions of Zang Ba and Zhang Ren.
- Tuning bots by simulation beyond "legal, sensible, never harms its own side".

## Anti-goals

- The UI working out for itself who is a Soldier, how many Heavenly Soldiers count, or which cards are barred.
- Telling other players what Li Dian or Lord Zhang Jiao saw in the draw pile.
- A Soldier that counts as a Deputy General by accident.

## Sources

- **Rulebook 3.0:** `https://gltjk.com/sanguosha/rules/`, the General and equipment pages and the Guozhan glossary. It has the first-printing text of all nine Generals and the armor, and the rule for removing a General.
- **Open-source game:** QSanguosha-For-Hegemony, `MomentumPackage.lua` for texts and `momentum.cpp` for timing. Its texts agree with the rulebook.
- **LTKGeneralList** has later wordings for some skills. They are not used.

## Terms

| English | Vietnamese (draft) | Chinese |
|---|---|---|
| Momentum pack | Thế | 势 |
| Remove a General | Loại bỏ Tướng | 移除 |
| Soldier | Binh sĩ | 士兵 |
| Heavenly Soldier | Thiên binh | 天兵 |
| Yellow Turban Talisman | Hoàng Cân Thiên Binh Phù | 黄巾天兵符 |

"Compete" (đấu điểm), "chained" (bị xích), "Main-only skill" (Chủ tướng kỹ), "Deputy-only skill" (Phó tướng kỹ), "formation skill" (Trận pháp kỹ) and "Lord skill" (Quân chủ kỹ) keep their existing terms.

## Shared rule: Removing a General

- **VI:** Khi một Tướng bị loại bỏ, một Binh sĩ thay vào chỗ đó. Binh sĩ có cùng giới tính và thế lực với Tướng đó nhưng không có kỹ năng. Sinh lực tối đa không đổi.
- **EN:** When a General is removed, a Soldier takes its place. The Soldier has the same gender and Kingdom but no skills. Max HP does not change.

What it means for the General:

- **Face down:** The General is revealed first, as a normal reveal with its bonuses and skills. When those are done, it is removed.
- **Its own skills** are gone, limited ones included.
- **Skills the player gained** from elsewhere stay, even when they were gained through the removed General. **(call)**
- **Cards a removed General's skill stored** (Farms, Illusions, the cards of Zhou Tai's Refuting Death) go to the discard pile. **(call)**
- **Zhou Tai at 0 HP or less** is kept alive only by those cards. Once they are gone the player is dying, and can be saved as usual. **(call)**
- **Effects already running** (a barred colour, a lowered hand limit) go on until they would end. **(call)**

What it means for the player:

- **"Has a Deputy General"** is false once the Deputy is a Soldier. So a Soldier cannot be removed again.
- **A Soldier is face up** and cannot be turned face down. **(call)**
- **HP, max HP and Kingdom** stay as they were.
- **The rounding draw** is paid once, when both places are face up for the first time. If the Main General is still face down when the Deputy is removed, it comes when the Main General is revealed. The removed General's printed HP is what counts, also when that player becomes the Lord. **(call)**
- **No partners:** A Soldier is nobody's Synergistic Partner, and not even a Lord makes a pair with it. A bonus already taken stays. **(call)**
- **Either General can be removed:** Lady Mi can remove herself as Main General. No effect removes a Lord.

The removed General:

- **It goes back to the unused Generals.** The seat remembers which General it was, so Biến can count it as unused.
- **Everyone may know it.** Seat Details and the Game Over screen name the General that was there. **(call)**

## The 8 Generals

HP is the printed value. "In game" means an Identity General of that name exists.

| General | Vietnamese | Kingdom | HP | Gender | Title (EN) | Title (VI) | In game |
|---|---|---|---|---|---|---|---|
| Li Dian 李典 | Lý Điển | Wei | 3 | Male | Man of Principle | Thấu hiểu đại nghĩa | No |
| Zang Ba 臧霸 | Tang Bá | Wei | 4 | Male | Warden of Qing and Xu | Trấn giữ Thanh Từ | No |
| Ma Dai 马岱 | Mã Đại | Shu | 4 | Male | Takes Charge in Danger | Lâm nguy thụ mệnh | Yes |
| Lady Mi 糜夫人 | Mi phu nhân | Shu | 3 | Female | Fragrance in Troubled Times | Trầm hương thời loạn | No |
| Sun Ce 孙策 | Tôn Sách | Wu | 4 | Male | Little Conqueror of Jiangdong | Tiểu Bá Vương Giang Đông | Yes |
| Chen Wu & Dong Xi 陈武&董袭 | Trần Vũ & Đổng Tập | Wu | 4 | Male | Fierce in Spirit | Tráng hoài kích liệt | No |
| Dong Zhuo 董卓 | Đổng Trác | Qun | 4 | Male | Daemon King | Ma vương | Yes |
| Zhang Ren 张任 | Trương Nhiệm | Qun | 4 | Male | Deadly Marksman | Thần xạ đoạt mệnh | No |

**Synergistic Partners:**

- Li Dian and Yue Jin.
- Zang Ba and Zhang Liao.
- Ma Dai and Ma Chao.
- Sun Ce with Zhou Yu, Taishi Ci and Da Qiao.
- Lady Mi, Chen Wu & Dong Xi, Dong Zhuo and Zhang Ren have none in the source.

### Li Dian (Lý Điển)

**Quiet Respect (Tuân tuân, 恂恂)**

- **VI:** Khi giai đoạn rút bài của bạn bắt đầu, bạn có thể bỏ việc rút bài để xem bốn lá trên cùng của chồng bài rút, lấy hai lá trong đó và đặt hai lá còn lại xuống đáy chồng bài rút.
- **EN:** When your Draw Phase starts, you may give up drawing to look at the top 4 cards of the draw pile, take 2 of them and put the other 2 at the bottom.
- **The order** of the two at the bottom is yours. **(call)**
- **Skills that add to your draw** do nothing that turn, as you do not draw. **(call)**
- **What the rest see:** That you took 2 cards, not which.

**Forget Grudges (Vong khích, 忘隙)**

- **VI:** Mỗi khi bạn gây 1 sát thương cho người khác, hoặc chịu 1 sát thương do người khác gây ra, nếu người đó còn sống, bạn có thể để cả hai cùng rút một lá.
- **EN:** Each time you deal 1 damage to another player, or take 1 damage from another player, if they are alive, you may have both of you draw 1 card.
- **Once per point:** 2 damage asks twice.
- **Damage without a source** (Lightning) gives nothing.
- **Damage passed along chains** counts for its source, as usual. **(call)**

### Zang Ba (Tang Bá)

**Bar the River (Hoành giang, 横江)**

- **VI:** Mỗi khi bạn chịu 1 sát thương, bạn có thể giảm 1 giới hạn bài trên tay của người đang trong lượt cho đến hết lượt này. Khi lượt đó kết thúc, nếu người đó không bỏ lá nào trong giai đoạn bỏ bài, bạn rút một lá.
- **EN:** Each time you take 1 damage, you may lower the hand limit of the player whose turn it is by 1 until the turn ends. When that turn ends, if they discarded no card in the Discard Phase, you draw 1 card.
- **Once per point:** 2 damage can lower it by 2. The limit never goes below 0.
- **One card at most** for each turn, however often you used the skill.
- **Your own turn counts,** for example with Lightning.
- **A skipped Discard Phase** means nothing was discarded, so you draw. **(call)**
- **If the player whose turn it is dies,** the turn still ends and you draw. **(call)**

### Ma Dai (Mã Đại)

**Horsemanship (Mã thuật, 马术)** — compulsory

- **VI:** Khoảng cách của bạn tính đến người chơi khác giảm 1.
- **EN:** Your distance calculated to other players is reduced by 1.
- **Same rules** as Ma Chao's skill in this deck, and the two add up.

**Sneak Attack (Tiềm tập, 潜袭)**

- **VI:** Vào giai đoạn bắt đầu, bạn có thể phán xét, rồi chọn một người có khoảng cách 1 tính từ bạn. Người đó không thể dùng hoặc đánh bài trên tay cùng màu với kết quả trong lượt này.
- **EN:** In your Start Phase, you may judge, then choose a player at distance 1 from you. This turn they cannot use or play hand cards of the result's colour.
- **After the judgment** you must choose if anyone is at distance 1. With nobody there, nothing happens.
- **Colour** is that of the card as it would be used. A hand card turned into another card keeps its colour. Two hand cards of different colours used as one card have no colour, so they are allowed. **(call)**
- **Hand cards only:** Worn Equipment, stored cards and the Eight Trigrams still work.
- **Discarding** a barred card, or paying a cost with it, is allowed.
- **Recasting** a barred card (Chains) is allowed: It is discarded to draw a card, not used. **(call)**
- **A hand card with a card under the Wooden Ox,** used together as one, is barred when both have the barred colour: The card they make has that colour and uses a hand card. Two cards under the Wooden Ox are free. **(call)**
- **Changing a judgment:** Sima Yi's Demonic Talent plays a hand card, so a barred one cannot replace the judgment. Zhang Jiao's Dark Sorcery interchanges the cards, which is no play, so it is allowed. **(call)**
- **Everyone sees** who is barred, and from which colour.
- **Not the Identity skill:** That one has the same name, but lowers max HP.

### Lady Mi (Mi phu nhân)

**Gentlewoman (Khuê tú, 闺秀)**

- **VI:** Sau khi bạn lật Tướng này, bạn có thể rút hai lá. Sau khi Tướng này bị loại bỏ, bạn có thể hồi 1 Sinh lực.
- **EN:** After you reveal this General, you may draw 2 cards. After this General is removed, you may recover 1 HP.
- **Every reveal counts,** also after she was turned face down.
- **However she is removed:** By her own skill or by Zhang Ren.
- **The reveal of a dead player** gives nothing.

**Save the Heir (Tồn tự, 存嗣)**

- **VI:** Trong giai đoạn ra bài, bạn có thể loại bỏ Tướng này và chọn một người chơi. Người đó có Dũng quyết. Nếu đó là người khác, họ rút hai lá.
- **EN:** In your Play Phase, you may remove this General and choose a player. They gain Bold Resolve. If it is another player, they draw 2 cards.
- **Any player** may be chosen, of any Kingdom, and yourself too.
- **From face down:** Using it reveals her, so Gentlewoman's 2 cards come first.
- **Order:** She is removed, you may recover 1 HP, then the other player gains the skill and draws.

**Bold Resolve (Dũng quyết, 勇决)** — gained through Save the Heir

- **VI:** Khi lá Sát do một người cùng thế lực dùng trong giai đoạn ra bài của họ được xử lý xong và vào chồng bài bỏ, nếu đó là lá bài đầu tiên họ dùng trong giai đoạn đó, họ có thể lấy lại lá đó.
- **EN:** When a Sha that a player of your Kingdom used in their Play Phase is resolved and enters the discard pile, if it was the first card they used in that phase, they may take it back.
- **It belongs to the player,** not to one of their Generals. It works while both are face down, never reveals one, and stays for the rest of the game, whatever happens to the Generals. **(call)**
- **"Your Kingdom" is the holder's.** The holder always counts, also as an Ambitionist or with no Kingdom shown. What counts is the Kingdom shown when the Sha is resolved: The user may reveal a General during it.
- **The user of the Sha decides** and takes the card.
- **First card of any kind:** A Wine or an Equipment before the Sha uses up the chance.
- **A Sha made of other cards:** They take all the cards that made it. A Sha with no card gives nothing. **(call)**
- **If another skill took the card first** (Cao Cao), it is not in the discard pile, so there is nothing to take.
- **Two holders in one Kingdom** still give the card back once.

### Sun Ce (Tôn Sách)

**Passion (Kích ngang, 激昂)**

- **VI:** Khi bạn dùng Quyết Đấu hoặc Sát đỏ, hoặc trở thành mục tiêu của một trong hai lá đó, bạn có thể rút một lá.
- **EN:** When you use a Duel or a red Sha, or become the target of one, you may draw 1 card.
- **Optional,** and once per card you use, however many targets it has. Identity's version is compulsory and pays for each target, so this is a skill of its own. **(call)**
- **Timing:** After the targets are chosen, before anyone answers.

**Eagle's Flight (Ưng dương, 鹰扬)**

- **VI:** Khi bài đấu điểm của bạn được lật, bạn có thể tăng hoặc giảm 3 số của lá đó cho lần đấu điểm này.
- **EN:** When your Compete card is shown, you may raise or lower its number by 3 for this Compete.
- **Either side:** Whether you started the Compete or not.
- **You see both cards** before you decide.
- **From A to K:** The number stays between 1 and 13.
- **Lowering** is useful when losing suits you, or an ally should win.

**Fallen Soul (Hồn thương, 魂殇)** — Deputy-only

- **VI:** Phó tướng kỹ. Tướng này được tính giảm nửa điểm Sinh lực. Vào giai đoạn bắt đầu, nếu Sinh lực của bạn là 1, bạn có Anh tư và Anh hồn trong lượt này.
- **EN:** Deputy-only. This General counts half an HP less. In your Start Phase, if your HP is 1, you have Heroic Demeanor and Heroic Spirit this turn.
- **Heroic Demeanor:** Draw 1 more card in your Draw Phase, if you like.
- **Heroic Spirit** works in the same Start Phase: Another player draws X and discards 1, or draws 1 and discards X (X is the HP you have lost).
- **If your Main General already has one of them,** you get no second copy, as with Identity's Sun Ce. **(call)**
- **Also when that Main General is face down:** The log shows the same gains as beside any other General, but the skill asks once, not twice. From the ask that does not come, others can infer a face-down Zhou Yu or Sun Jian. **(call)**

### Chen Wu & Dong Xi (Trần Vũ & Đổng Tập)

**Shared Shackles (Đoạn tiết, 断绁)**

- **VI:** Mỗi giai đoạn ra bài một lần, bạn có thể xích một người chơi khác, rồi bạn cũng bị xích.
- **EN:** Once per Play Phase, you may chain another player. Then you are chained too.
- **The other player** must not be chained yet, and must be able to be.
- **If you are already chained,** you stay so. It never frees you.

**Fight to the Death (Phấn mệnh, 奋命)**

- **VI:** Vào giai đoạn kết thúc, nếu bạn đang bị xích, bạn có thể bỏ một lá bài của mỗi người đang bị xích.
- **EN:** In your End Phase, if you are chained, you may discard 1 card of every chained player.
- **You are one of them:** You choose which of your own cards goes, from hand or equipment.
- **From the others:** A hand card, unseen, or a worn one. Not a card in the Judgment slot.
- **All or none:** You cannot leave out an ally. A player with no cards is skipped.
- **Order:** Turn order, from you.

### Dong Zhuo (Đổng Trác)

**Extortion (Hoành chinh, 横征)**

- **VI:** Khi giai đoạn rút bài của bạn bắt đầu, nếu bạn còn 1 Sinh lực hoặc không có bài trên tay, bạn có thể bỏ việc rút bài để lấy một lá bài ở khu vực của mỗi người chơi khác.
- **EN:** When your Draw Phase starts, if you have 1 HP or no hand cards, you may give up drawing to take 1 card from the area of every other player.
- **Area** means the hand (unseen), worn Equipment or the Judgment slot.
- **All of them:** You take from allies as well. A player with no cards is skipped.

**Brutality (Bạo lăng, 暴凌)** — Main-only, compulsory

- **VI:** Chủ tướng kỹ, kỹ năng khóa. Khi giai đoạn ra bài của bạn kết thúc, nếu Tướng này đang ngửa và bạn có Phó tướng, bạn loại bỏ Phó tướng, tăng 3 Sinh lực tối đa, hồi 3 Sinh lực và có Băng hoại.
- **EN:** Main-only, compulsory. When your Play Phase ends, if this General is face up and you have a Deputy General, remove the Deputy, gain 3 max HP, recover 3 HP and gain Collapse.
- **Never asks to reveal:** A face-down Dong Zhuo is not asked, as the skill needs him face up already.
- **A skipped Play Phase** does not end, so nothing happens.

**Collapse (Băng hoại, 崩坏)** — compulsory, gained through Brutality

- **VI:** Kỹ năng khóa. Vào giai đoạn kết thúc, nếu bạn không phải người có ít Sinh lực nhất, bạn phải chọn: mất 1 Sinh lực, hoặc giảm 1 Sinh lực tối đa.
- **EN:** Compulsory. In your End Phase, if you do not have the lowest HP, choose: Lose 1 HP, or lower your max HP by 1.
- **The lowest** includes ties: If nobody has less HP than you, nothing happens.
- **First time:** The End Phase of the turn in which he gained it.

### Zhang Ren (Trương Nhiệm)

**Pierce the Heart (Xuyên tâm, 穿心)**

- **VI:** Khi Sát hoặc Quyết Đấu bạn dùng trong giai đoạn ra bài của mình gây sát thương cho một mục tiêu khác thế lực có Phó tướng, bạn có thể ngăn sát thương đó. Người đó phải chọn: bỏ mọi trang bị rồi mất 1 Sinh lực, hoặc loại bỏ Phó tướng.
- **EN:** When a Sha or Duel you use in your Play Phase deals damage to a target of another Kingdom who has a Deputy General, you may prevent that damage. They must choose: Discard all their Equipment and then lose 1 HP, or remove their Deputy General.
- **No Equipment:** They can only remove the Deputy.
- **Another Kingdom:** The target must show a Kingdom. One with no Kingdom shown cannot be chosen. An Ambitionist can. **(call)**
- **A face-down Deputy** counts as one, and is revealed first.
- **If Zhang Ren is face down** and revealing him would make you two one Kingdom, he is not offered. **(call)**
- **Only the target's own damage:** Not what passes along chains or was moved to another player.
- **The whole damage** is prevented, whatever its amount, so nothing that follows damage happens.

**Arrowhead (Phong thỉ, 锋矢)** — formation skill

- **VI:** Trận pháp kỹ. Khi bạn là người vây, nếu bạn hoặc người vây còn lại dùng Sát lên người bị vây, người đó phải bỏ một lá trang bị đang mặc.
- **EN:** Formation skill. While you are a besieger, when you or the other besieger uses a Sha on the besieged player, they must discard 1 worn Equipment card.
- **Their choice** which one. With nothing worn, nothing happens.
- **Before the Shan,** so a discarded armor no longer helps against that Sha.
- **Automatic:** Nobody is asked whether to use it.
- **The formation call** is the one for sieges, as with Jiang Qin.

## Lord Zhang Jiao (Quân chủ Trương Giác)

| Kingdom | HP | Gender | Title (EN) | Title (VI) |
|---|---|---|---|---|
| Qun | 4 | Male | Herald of a New Age | Người mở đường thời đại |

- **He replaces** Zhang Jiao of the base deck, who has 3 HP. So becoming the Lord can raise max HP and HP by 1.
- **Lord rules** are those of Trận, unchanged.

**Enlightened Heart (Ngộ tâm, 悟心)**

- **VI:** Khi giai đoạn rút bài của bạn bắt đầu, bạn có thể xem X lá trên cùng của chồng bài rút và xếp lại thứ tự của chúng (X là số người Quần).
- **EN:** When your Draw Phase starts, you may look at the top X cards of the draw pile and put them back in any order (X is the number of Qun players).
- **Then you draw** as usual.
- **Qun players** are the living ones who show Qun, you included. Ambitionists do not count.

**Spread the Faith (Hoằng pháp, 弘法)** — Lord skill, compulsory

- **VI:** Quân chủ kỹ, kỹ năng khóa. Bạn có Hoàng Cân Thiên Binh Phù. Vào giai đoạn bắt đầu, nếu không có Thiên binh nào, bạn đặt X lá trên cùng của chồng bài rút lên Tướng này làm Thiên binh (X là số người Quần).
- **EN:** Lord skill, compulsory. You hold the Yellow Turban Talisman. In your Start Phase, if there are no Heavenly Soldiers, put the top X cards of the draw pile on this General as Heavenly Soldiers (X is the number of Qun players).
- **Face up** for all to see.
- **When he dies** they go to the discard pile.

**Yellow Turban Talisman (Hoàng Cân Thiên Binh Phù, 黄巾天兵符)** — part of Spread the Faith

- **VI:** Mỗi Thiên binh được tính thêm là một người Quần trong các hiệu ứng của bạn. Khi bạn sắp mất Sinh lực, bạn có thể bỏ một Thiên binh để không mất. Người Quần có thể dùng hoặc đánh một Thiên binh làm Sát.
- **EN:** Each Heavenly Soldier counts as one more Qun player in your effects. When you would lose HP, you may discard a Heavenly Soldier to prevent it. Qun players may use or play a Heavenly Soldier as a Sha.
- **Counting:** The printed text lets him count any number of them. More is never worse, so all always count and he is not asked. **(call)**
- **Your effects** are Enlightened Heart and the armor while he wears it, not the armor on another player. **(call)**
- **Losing HP is not damage.** A Sha that hits him cannot be stopped this way.
- **One Heavenly Soldier** stops the whole loss, whatever its amount.
- **Who may use them:** Everyone who shows Qun, the Lord included, without asking him. Ambitionists and players with no Kingdom shown may not. **(call)**
- **As a Sha:** It keeps its suit and number. In a Play Phase it counts toward the limit and needs a target in range. It can also answer Duel, Barbarians and Borrowed Sword.
- **Only while** the Lord is alive and has the skill.

**Seek the Way (Vấn đạo, 问道)**

- **VI:** Mỗi giai đoạn ra bài một lần, bạn có thể bỏ một lá đỏ để lấy Thái Bình Yếu Thuật từ chồng bài bỏ hoặc từ khu trang bị của một người chơi.
- **EN:** Once per Play Phase, you may discard a red card to take Way of Peace from the discard pile or from a player's equipment.
- **The red card** comes from your hand or your equipment.
- **From anyone,** yourself included. It goes to your hand.
- **The armor itself is red.** You may discard it as the cost and take it back at once. If you were wearing it, you lose it first, with all that follows.
- **Only offered** if the armor will be there to take once the cost is paid. **(call)**

## The armor

**Way of Peace (Thái Bình Yếu Thuật, 太平要术)** — Armor, ♥3

- **VI:** Bạn không chịu sát thương lửa và sét. Giới hạn bài trên tay của những người cùng thế lực với bạn tăng X (X là số người cùng thế lực với bạn). Khi bạn mất lá này khỏi khu trang bị, bạn mất 1 Sinh lực rồi rút hai lá.
- **EN:** You take no fire or lightning damage. The hand limit of the players of your Kingdom is raised by X (X is the number of players of your Kingdom). When this card leaves your equipment, you lose 1 HP, then draw 2 cards.
- **You are one of them.** An Ambitionist raises only their own limit, by 1.
- **A wearer with no Kingdom shown** raises nobody's limit. **(call)**
- **Losing it** means any way: Discarded, taken, or replaced by another armor.
- **At 1 HP** you are dying first. If you are saved, you draw the 2 cards.
- **A dead player's armor** does nothing.
- **An attack that ignores armor** (Qinggang Sword) ignores the protection from fire and lightning. **(call)**
- **In the deck** whenever the pack is ticked, even with no Lord. Anyone may wear it.

## Approaches

How a removed General is kept in the code. The developer picked A on 2026-12-30.

| Approach | For | Against |
|---|---|---|
| **A. A Soldier is a real General (picked)** | Gender, Kingdom, name, picture and "no skills" work with today's readers | Many seats can share one Soldier id, so code that expects unique ids must allow it |
| **B. A "removed" mark on the slot** | No new entries | Every reader of a General must check the mark, and each miss is a bug |
| **C. An empty slot** | Clean on paper | A Main General must exist today; gender and Kingdom need a new home |

The order of the work (Rules, Generals, Lord, Finishing) was settled in the roadmap.

## How it is built

### Pull requests

1. **Rules:**
   - The pack entry `momentum` (add-on of `kingdomWars`, `production: false`), its checkbox and its name in rooms and past games.
   - The 8 Soldiers, and the effect that removes a General, tested with stand-in Generals.
   - Soldiers on the game board, in the Action History, in results and for bots.
2. **Generals:** The 8 through the `add-general` skill, one commit each. Each brings the tools only it needs, its bot rules and its Vietnamese. Pictures and voices may be missing.
3. **Lord:** What was built for one Lord becomes fit for several, then Way of Peace, then Lord Zhang Jiao.
4. **Finishing:** Rules page, preview films, missing art and voices, bot-only runs, a look in the running app, native Vietnamese review.

Each one is merged by the developer before the next is cut from `main`, unless the developer asks to stack them.

### Engine and content

| Need | First used by | Today |
|---|---|---|
| Soldiers: 8 entries, 4 Kingdoms by 2 genders | Rules | Nothing. They are never dealt, never in the Wiki's list of Generals, and never offered as a choice |
| Removing a General | Rules | Only the Lord swap replaces a seated General |
| Remembering which General was removed | Rules | The Lord swap forgets the replaced General. The rounding draw (`guozhan.ts`) and the Lord swap (`resolve.ts`) must read the removed General's HP, as the 8 shared Soldiers have none of their own |
| "Has a Deputy General" | Rules | Everyone in Guozhan has one, so nothing asks |
| Giving up the draw for something else | Li Dian, Dong Zhuo | `atDrawPhase`, as in Raid |
| Take 2 of 4, the rest to the bottom | Li Dian | Star Gazing arranges cards, but nobody takes any |
| Another seat's hand limit for one turn | Zang Ba | `handLimit` reads the seat's own skills only |
| Barring a colour of hand cards for one turn | Ma Dai | Nothing. Playing, answering and turning cards into others must all respect it |
| First card used in a Play Phase, and taking a Sha back | Lady Mi | Nothing. Such a skill acts for its whole Kingdom |
| Changing a Compete number | Sun Ce | `competeStep` compares the printed ranks directly |
| Gaining a skill for one turn | Sun Ce | `GrantTurnSkillEffect` |
| Preventing damage for a choice | Zhang Ren | `before:DamageEffect` |
| A siege skill that acts when a Sha is used | Zhang Ren | Jiang Qin's is a plain modifier. The Action History calls any use of a formation skill a "formation call" (`action-history.ts`), so this one needs its own wording |
| Hand limit raised by a worn card, for a whole Kingdom | The armor | `handLimit` does not read worn cards |
| Preventing a loss of HP | Lord Zhang Jiao | `before:LoseHpEffect` can be hooked, but nothing does so yet |
| Using and answering with cards stored on another seat | Lord Zhang Jiao | Turning cards into others reads the user's own cards only. `Turn.borrowed` lends hand cards for a turn, but cannot feed this |

- **Partner lists are mutual.** Yue Jin, Zhang Liao, Ma Chao, Zhou Yu, Taishi Ci and Da Qiao must list their new partners too, or `synergisticPartners.spec.ts` fails.
- **Collapse is a skill of its own here** (`kingdomWars:collapse`), so Identity's stays as it is.
- **Heavenly Soldiers** need a place of their own on the seat:
  - Not `stash`: Yu Ji keeps his Illusions there, and he can be Lord Zhang Jiao's Deputy when Trận is ticked too. Neither skill may see the other's cards.
  - Not `pile`: A seat with cards there does not die at 0 HP.
  - It exists only once he is the Lord, so games without him keep the same state.
- **Removing a General** discards the stored cards of that General's skills only. Lord Zhang Jiao keeps his Heavenly Soldiers when his Deputy Yu Ji is removed.
- **Bold Resolve is held by the player.** Today every gained skill sits under one General (`gainedSkills` has a slot) and is hidden or silenced with it, so this needs another way to hold it.
- **`invariants.ts`** in the simulator fails when two seats hold the same General. It must allow Soldiers, and check that a Soldier has the Kingdom of its seat.

### Notes for part 2

Found while part 1 was built. The names are those in the code today.

- **Gentlewoman after a removal:** Two places drop her "recover 1 HP" today, as she no longer holds the skill once she is a Soldier.
  - `gatherTriggeredSkills` (engine `triggers.ts`) needs a case for a skill that acts after its own General's removal, like the one for `afterDeath`.
  - `askerRemoved` (engine `resolve.ts`) needs an exception for it, or her question is dropped.
- **Save the Heir:** Queue the gain of Bold Resolve and the 2 cards as direct effects behind the removal. A `SkillStepEffect` of hers would be dropped once she is gone.
- **The Wiki:** `KINGDOM_WARS_PACKS` (content `wiki.ts`) needs a `momentum` entry, and its type the name, once the pack has Generals or cards.
- **Bold Resolve:** A question about a skill gained in a Soldier's slot names and shows the removed General (`describeAsk` reads `printedGeneralId`). Decide who holds the skill, as said above.

### Making the Lord code fit a second Lord

From "Before the next Lord General" in `docs/deferrals.md`:

- **The strengthened tag** is named after Liu Bei's Banner. It must come from the Lord who strengthens.
- **`strengthensKingdom`** stays Liu Bei's. Lord Zhang Jiao strengthens no printed skill; he lends the Talisman instead.
- **Kept cards** (`claimsCard`, `takenWhenWorn`, `lastKeeperUse`) and **Reign of Zhangwu** stay as they are: Lord Zhang Jiao fetches his armor, but does not keep it. The deferral moves on to Biến.
- **`allegiance.ts`** in the Wiki shows the Lord rules only when Trận is offered. It must ask whether any offered pack has a Lord.
- **Two Lords in one game** are now possible, one for Shu and one for Qun. Each rules only over his own Kingdom.

### Game board

- **A Soldier** shows as a plain portrait in the Kingdom's colour, with the name "Soldier". Seat Details says which General was there.
- **Removal** has its own line in the Action History: Who lost which General, and by which skill.
- **A barred colour** shows as a mark on the player's tile until the turn ends. Your own barred cards cannot be picked.
- **A lowered or raised hand limit** shows wherever the hand limit is shown today.
- **Heavenly Soldiers** lie face up on the Lord's tile, like Illusions. When you may use them, they are offered next to your hand.
- **Lord:** The hint in General Selection and the badge are those of Trận.
- **The besieged mark** also shows for Zhang Ren.

### Bots

| Skill | What the bot does |
|---|---|
| Quiet Respect | Always; takes the 2 cards it values most |
| Forget Grudges | With an ally always; with a foe only when it needs cards more than they do |
| Bar the River | On a foe always; never on an ally or itself |
| Sneak Attack | Always judges; bars the foe it wants to attack, an ally only if nobody else is at distance 1 and then the one it hurts least |
| Gentlewoman | Always draws; always recovers |
| Save the Heir | When hurt and the General is worth less than the skill to its side; on an ally with a Sha, or itself |
| Bold Resolve | Always takes the card back |
| Passion, Fallen Soul | Always |
| Eagle's Flight | When 3 more, or 3 less, changes who wins in its favour |
| Shared Shackles, Fight to the Death | On a foe; discards only when more foes than allies are chained |
| Extortion | When it brings more than the normal draw, and allies lose less than foes |
| Collapse | Lowers max HP while hurt, else loses HP as long as it stays above 1 |
| Pierce the Heart | When the target's Deputy or Equipment is worth more than the damage; never when the damage would kill |
| Choosing against Pierce the Heart | Keeps the Deputy only with HP to spare |
| Reveal as Lord | Always, as in Trận |
| Enlightened Heart | Always; best cards on top |
| Heavenly Soldiers | As its own Sha when it has none; the Lord keeps the last one against a loss of HP |
| Seek the Way | When the armor is within reach and it holds a red card it can spare |
| Way of Peace | Wears it if of a Kingdom; does not replace it at 1 HP |
| A Soldier | Counts for nothing in value and danger |

## Hidden information

- **Quiet Respect and Enlightened Heart:** Only the owner sees the cards, also in stored steps and in what the server sends to others.
- **Pierce the Heart** is not offered against an ally of a face-down Zhang Ren, and only his player can notice that.
- **Bar the River, Sneak Attack and removal** are open to all.

## How we know it works

- **Rules:** Each skill has tests for its text, its limits and each **(call)**.
- **Removal:** Tested in both slots, face up and face down, with a gained skill, with stored cards, and with each General that asks about face-down or revealed Generals.
- **Slots:** Every slot-only skill is tested in both slots, with the max HP.
- **Two card piles:** Lord Zhang Jiao with Yu Ji as Deputy, and Yu Ji's removal.
- **Bold Resolve** on a player with both Generals face down, and after the holder's General is removed.
- **Two Lords:** A game with Liu Bei and Zhang Jiao both as Lords, and the death of one of them.
- **Secrets:** From another seat, the whole state is checked for each new skill, as in Trận.
- **Nothing else moved:** The same seed without the pack gives the same state after every action, not only at the end.
- **Whole games:** Bot-only games finish at every table size: The pack alone, with Trận, with Strategic Advantage, and with both.

## Risks

- **Heavenly Soldiers** are the largest piece: Every place where a Sha can be used or answered must know them. If the Lord part grows too large, Way of Peace and the Lord clean-up go first in a pull request of their own.
- **Lord Zhang Jiao may be too strong,** as Liu Bei is in bot games. His win rate is measured in Finishing, and tuning is the developer's decision.
- **Long games:** Way of Peace and Heavenly Soldiers raise hand limits a lot. The bot runs watch the number of turns.
- **Dong Zhuo with 5 or more max HP** is new for the HP display in Guozhan. The phone tile needs a look.

## Art and voices needed

- **Pictures:** Li Dian, Zang Ba, Lady Mi, Chen Wu & Dong Xi, Zhang Ren, Lord Zhang Jiao, Way of Peace, and a male and a female Soldier.
- **Where to look first:** The QSanguosha Hegemony project has all of them, the Soldiers too (`sujiang`, `sujiangf`), under CC BY-NC-ND 4.0. Its card pictures are small, so check Baidu Baike and wiki.biligame.com for a larger armor. Ask the developer before downloading.
- **Reused:** Ma Dai, Sun Ce and Dong Zhuo have an Identity portrait.
- **Voices:** A death cry for each new General. Without one, the Kingdom's cry plays.

## Follow-ups noted, not done here

- **Identity's Collapse** triggers only when Dong Zhuo has more HP than everyone else. The printed rule is "not the lowest". To be added to `docs/deferrals.md` in the Rules part.
- **Biến:** The full pile of unused Generals, and changing a Deputy, Soldiers included.

## Left to the builder

- Names of effects, flags and files, and how a seat remembers a removed General.
- The order of the 8 Generals.
- The look of the Soldier, the barred-colour mark and the Heavenly Soldiers within the current style.
- Exact bot thresholds, within the table above.
