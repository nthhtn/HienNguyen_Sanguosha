# Strategic Advantage pack — design

Date: 2026-12-23. Branch: `claude/kingdom-wars-expansion-reuse-fbfdab`. Status: Approved by the developer on 2026-12-23. Part 1 is built on this branch, part 2 on `claude/strategic-advantage-part-2-391fdd`, part 3 on `claude/strategic-advance-part-3-7c7a59` and part 4 on `claude/strategic-advantage-part-4-a0832a`; none is merged. All four parts are built, and the pack stays off in production.

## Intent

- **Why:** Kingdom Wars has no expansion yet. Strategic Advantage (势备篇, Thế Bị Thiên) comes first because it is all cards and no Generals, and because it brings the ideas the later packs need: Big and small Kingdoms, formations, Treasures and alliance marks.
- **What:** An add-on pack a player ticks at setup. It adds 52 cards to the 108 of the Kingdom Wars deck, for 160.
- **Who it is for:** People who already play Guozhan here and want more depth without learning new Generals.

## Goals

- All 52 cards are dealt and playable, by humans and bots, in local games and online rooms.
- Every new card has rule text in English and Vietnamese, and a Wiki entry.
- The next expansion (Formation) can add cards and rules through the same pack system.
- A game without the pack plays exactly as it does today, and stored games still load and replay.

## Non-goals

- New Generals or skills.
- The 君临天下 (Power) wording of Alliance Feast and Lure Tiger, and the card 定澜夜明珠 (Transformation).
- The pack in Identity, in Landlord, in Hulao Gate, or in Guozhan played with the Identity deck.
- Tuning bot strength by simulation.

## Anti-goals

- A central switch over card ids.
- The UI working out for itself who is a big Kingdom, who is in a formation, or who may be given cards.
- Any leak of hidden information: What lies under the Wooden Ox, or whether a hidden hand card carries an alliance mark.
- Any change to Green Dragon Blade or Sky Scorcher in the Identity deck.

## Decided by the developer (2026-12-23)

- **Edition:** The original 势备 wording.
- **Alliance marks:** Giving cards to a player of another Kingdom draws as many cards as were given. Giving to a player with no Kingdom shown draws nothing.
- **Giving marked cards:** Once per Play Phase.
- **Burning Camps:** It burns its user too when they share a Kingdom with the next player, as the text says.
- **Imperial Order:** The extra 2014 rule for a card discarded unused is left out.
- **Art:** The developer supplies the 12 new pictures later.
- **Bots:** Basic rules. They play a card when it clearly helps and never harm their own side.
- **Build approach:** The pack holds its own cards (approach A below).

## Approaches

| Approach | For | Against |
|---|---|---|
| **A. The pack holds cards (picked)** | Later packs reuse it; the base deck is untouched | Decks must be put together at setup |
| **B. A second, 160-card deck** | Little new code | Every mix of packs needs its own deck |
| **C. Tag extra cards inside the Kingdom Wars deck** | One data file | Pack content is mixed into the base, and every reader must filter |

A was picked because five more Kingdom Wars packs may follow, and each can be ticked on its own.

## Terms

| English | Vietnamese (draft) | Id |
|---|---|---|
| Strategic Advantage | Thế Bị Thiên | Pack `strategicAdvantage` |
| Big Kingdom, small Kingdom | Đại Thế Lực, Tiểu Thế Lực | None |
| Formation (队列) | Đội hình | None |
| Alliance mark (连) | Dấu hợp tung | `alliance` on a card |
| Treasure | Bảo vật | Slot `treasure` |
| Drowning | Thủy Yêm Thất Quân | `drowning` |
| Threaten Emperor | Hiệp Thiên Tử Dĩ Lệnh Chư Hầu | `threaten-emperor` |
| Burning Camps | Hỏa Thiêu Liên Doanh | `burning-camps` |
| Fight Together | Lục Lực Đồng Tâm | `fight-together` |
| Alliance Feast | Liên Quân Thịnh Yến | `alliance-feast` |
| Lure Tiger | Điệu Hổ Ly Sơn | `lure-tiger` |
| Imperial Order | Sắc Lệnh | `imperial-order` |
| Green Dragon Blade | Thanh Long Yển Nguyệt Đao | `strategic-green-dragon-blade` |
| Sky Scorcher | Phương Thiên Họa Kích | `strategic-sky-scorcher` |
| Iron Armor | Minh Quang Khải | `iron-armor` |
| Breastplate | Hộ Tâm Kính | `breastplate` |
| Jing Fan | Kinh Phàm | `jing-fan` |
| Wooden Ox | Mộc Ngưu Lưu Mã | `wooden-ox` |
| Jade Seal | Ngọc Tỷ | `jade-seal` |

- The two weapons keep the names players know. Only their ids differ from the Identity cards.
- The pack has no official English names. These come from QSanguosha.

## The 52 cards

Source: LTKGeneralList (`https://zhangshenxing.github.io/LTKGeneralList`, page updated 2020/10/21), the page the Kingdom Wars deck was taken from. **(连)** is an alliance mark; 13 cards have one.

**Cards the game already has (31):**

| Card | Copies | Printings |
|---|---|---|
| Sha | 9 | ♠4 ♠7 ♠8 ♣4 ♣6 ♣7 ♣8 ♥10 ♥J |
| Fire Attack | 2 | ♦8 ♦9 |
| Lightning Attack | 4 | ♠9 ♠10 ♠J(连) ♣5(连) |
| Shan | 7 | ♥4 ♥5 ♥6 ♥7 ♦6 ♦7 ♦K |
| Peach | 4 | ♥8 ♥9 ♦2 ♦3(连) |
| Wine | 2 | ♠6(连) ♣9 |
| Wuxie | 1 | ♠K |
| Wuxie Kingdom | 2 | ♣K ♦J |

**New cards (21):**

| Card | Type | Printings |
|---|---|---|
| Drowning | Tool | ♣Q ♥J |
| Threaten Emperor | Tool | ♠A(连) ♦A(连) ♦4(连) |
| Burning Camps | Tool | ♠4(连) ♣J(连) ♥Q(连) |
| Fight Together | Tool | ♠Q ♣J |
| Alliance Feast | Tool | ♥A |
| Lure Tiger | Tool | ♥2 ♦10(连) |
| Imperial Order | Tool | ♣3 |
| Green Dragon Blade | Weapon, range 3 | ♠5 |
| Sky Scorcher | Weapon, range 4 | ♦Q |
| Iron Armor | Armor | ♠2 |
| Breastplate | Armor | ♣2(连) |
| Jing Fan | Offensive Mount | ♥3(连) |
| Wooden Ox | Treasure | ♦5 |
| Jade Seal | Treasure | ♣A |

## Shared rules

Each point marked **(call)** is my reading where the source is silent. Check these while reading.

### Kingdoms

- **Kingdom:** The Kingdom a player shows with at least one face-up General. A player with both Generals face down has none.
- **Ambitionist:** A Kingdom of one, different from everyone's.
- **Big Kingdom:** The Kingdom with the most living players showing it, if that is at least 2. Kingdoms tied for the most are all big. **(call)**
- **Small Kingdom:** Every other shown Kingdom, but only while a big one exists. With no big Kingdom there is no small one. **(call)**
- **No Kingdom:** Neither big nor small.
- **Jade Seal:** While its wearer has a face-up General, the wearer's Kingdom is the only big one, even with one member. Every other shown Kingdom is small. An Ambitionist wearer alone is big. **(call)**
- **When it is read:** At the moment a rule asks. It is never stored.

### Formation

- **Formation:** Players of the same Kingdom sitting next to each other in an unbroken row, around the table. A player with no such neighbour is a row of one.
- **Gaps:** Eliminated players and players under Lure Tiger are skipped, so those on either side count as neighbours.
- **No Kingdom and Ambitionists:** Always a row of one. **(call)**

### Tools

- Each target of a Tool gets its own Wuxie check, as today. Wuxie Kingdom works on the new Tools too.
- Tools with several targets resolve in turn order from the user.
- Skills that stop black Tools or a named card apply as they do today.

## Card rules

### Drowning

- **VI:** Dùng cho một người chơi khác đang có trang bị. Người đó chọn: bỏ toàn bộ trang bị, hoặc chịu 1 sát thương Lôi từ bạn.
- **EN:** Use on another player wearing equipment. They choose: Discard all their equipment, or take 1 thunder damage from you.
- **Detail:** If they no longer wear anything when it takes effect, nothing happens. **(call)**

### Threaten Emperor

- **VI:** Nếu bạn thuộc Đại Thế Lực, dùng cho chính mình: kết thúc giai đoạn ra bài. Cuối lượt, bạn có thể bỏ một lá trên tay để có thêm một lượt sau lượt này.
- **EN:** If you are of a big Kingdom, use on yourself: End your Play Phase. At the end of this turn you may discard a hand card to take an extra turn after it.
- **The check:** You must be of a big Kingdom when you play it. Losing that later changes nothing. **(call)**
- **The ask:** At the start of the End Phase, after the Discard Phase. With an empty hand there is no ask. **(call)**
- **Once a turn:** One extra turn at most from one turn. It may be played again in the extra turn. **(call)**
- **If cancelled:** The Play Phase goes on and there is no ask.

### Burning Camps

- **VI:** Dùng cho người chơi kế tiếp và mọi người cùng đội hình với người đó. Mỗi người chịu 1 sát thương Hỏa từ bạn.
- **EN:** Use on the next player and everyone in the same formation as them. Each takes 1 fire damage from you.
- **You can burn yourself:** If you share a Kingdom with the next player, you are in that row and are a target. The card's targets are shown before you confirm.
- **Targets are fixed when it is played.** A reveal during it adds no one. **(call)**

### Fight Together

- **VI:** Chọn mọi người chơi thuộc Đại Thế Lực, hoặc mọi người chơi thuộc Tiểu Thế Lực. Ai chưa bị xích thì bị xích, ai đang bị xích thì rút một lá. Có thể Đổi lại.
- **EN:** Choose all players of big Kingdoms, or all players of small Kingdoms. Each unchained one becomes chained; each chained one draws a card. Can be Recast.
- **No big Kingdom:** It can only be Recast.
- **The user** is a target if in the chosen group, and may play it with no Kingdom shown.

### Alliance Feast

- **VI:** Chọn một thế lực khác. Bạn rút số lá bằng số người còn sống của thế lực đó; sau đó mỗi người của họ hồi 1 Sinh lực, hoặc rút một lá và được gỡ xích.
- **EN:** Choose another Kingdom. You draw as many cards as it has living players; then each of them recovers 1 HP, or draws a card and is unchained.
- **The user** must have a Kingdom shown. **(call)**
- **The user is a target too**, and the first one. A Wuxie on the user stops only the user's draw. A Wuxie on another target stops only that player's choice.
- **X** is counted when the user's draw takes effect. **(call)**
- **The other Kingdom** must be shown by at least one player. An Ambitionist counts as a Kingdom of one. Only players showing it are counted. **(call)**
- **At full HP** only the draw can be chosen. The draw option also draws for a player who is not chained.

### Lure Tiger

- **VI:** Dùng cho một hoặc hai người chơi khác. Đến hết lượt, họ không tính vào khoảng cách và chỗ ngồi, không thể dùng bài và không thể là mục tiêu của lá bài nào. Sau đó bạn rút một lá.
- **EN:** Use on one or two other players. Until the end of the turn they do not count for distance or seating, cannot use cards, and cannot be the target of any card. You then draw a card.
- **No cards at all:** They cannot play or answer with a card, nor use a skill that turns cards into another card. Wuxie and Peach are included. **(call)**
- **No Peach for them:** Peach targets the dying player. So if a lured player is dying, nobody can save them with a card. This is the literal text. **(call)**
- **What still reaches them:** Skills that are not cards, and damage passed along chains. They are still alive: They count for winning, for Kingdom sizes and for the Kingdom limit.
- **The draw** happens once, after both targets, even if Wuxie cancelled them. **(call)**

### Imperial Order

- **VI:** Dùng cho mọi người chơi chưa có thế lực. Mỗi người chọn: lật một Tướng rồi rút một lá; bỏ một lá trang bị; hoặc mất 1 Sinh lực.
- **EN:** Use on every player with no Kingdom shown. Each chooses: Reveal a General, then draw a card; discard an Equipment card; or lose 1 HP.
- **Targets** include the user if they show no Kingdom. With no targets it cannot be played.
- **The equipment** may come from the hand or from what they wear. **(call)**
- **The reveal** is a normal one: They pick Main or Deputy, and reveal bonuses apply. A player who is barred from revealing is not offered it.
- **A target who already shows a Kingdom** when it reaches them is skipped. **(call)**
- **Left out:** Some 2014 texts add that the card, if it is discarded without being used, leaves the game and acts at the end of that turn. Our card source does not have it, and the developer left it out.

### Green Dragon Blade

- **VI:** Kỹ năng khóa: khi bạn dùng Sát, các mục tiêu không thể lật Tướng cho đến khi Sát đó xử lý xong.
- **EN:** Compulsory: When you use a Sha, its targets cannot reveal Generals until that Sha has resolved.
- **Skills of a face-down General** are not offered to them during it, as using one would reveal it.
- **Death** still reveals Generals.
- **The end** is when the last target's Sha steps are finished, its damage included.

### Sky Scorcher

- **VI:** Sát của bạn có thể nhắm bao nhiêu người chơi tùy ý, miễn là thế lực của họ khác nhau; người chưa có thế lực luôn chọn được. Nếu một mục tiêu dùng Thiểm né, Sát vô hiệu với các mục tiêu còn lại.
- **EN:** Your Sha may target any number of players whose Kingdoms all differ; players with no Kingdom shown can always be added. If one target dodges with Shan, the Sha has no effect on the rest.
- **Range:** Every target must be a legal target of that Sha.
- **"The rest"** means targets it has not reached yet. Damage already dealt stays. **(call)**
- **Other extra-target skills:** A skill that gives N extra targets lets N of the chosen players repeat a Kingdom. **(call)**
- **It is optional:** A Sha at one target works as usual.

### Iron Armor

- **VI:** Kỹ năng khóa: Hỏa Thiêu Liên Doanh, Hỏa Công và Hỏa Sát vô hiệu với bạn. Khi bạn thuộc Tiểu Thế Lực, bạn không thể bị xích.
- **EN:** Compulsory: Burning Camps, Blaze and a fire Sha have no effect on you. While you are of a small Kingdom you cannot be chained.
- **It cancels, it does not forbid:** You can still be chosen. The card is used and counts toward limits, but does nothing to you.
- **Already chained:** Putting it on, or becoming small, does not unchain you. **(call)**
- **Skills that ignore armor** ignore it as well.

### Breastplate

- **VI:** Khi bạn sắp chịu sát thương lớn hơn hoặc bằng Sinh lực hiện tại, bạn có thể đưa lá này từ khu trang bị vào chồng bài bỏ để ngăn sát thương đó.
- **EN:** When you are about to take damage equal to or above your HP, you may put this from your equipment into the discard pile to prevent it.
- **The amount** is the final one, after every increase.
- **HP loss** is not damage, so it does not apply.
- **A Sha that ignores armor** ignores it. **(call)**

### Jing Fan

- **VI:** Khoảng cách từ bạn đến người chơi khác giảm 1.
- **EN:** Your distance to other players is 1 less.

### Wooden Ox

- **VI:** Mỗi giai đoạn ra bài một lần, bạn có thể úp một lá trên tay dưới lá này (tối đa năm lá), rồi có thể chuyển nó sang khu trang bị của người chơi khác. Bạn có thể dùng các lá dưới nó như bài trên tay.
- **EN:** Once per Play Phase you may put a hand card face down under this (five at most), then you may move it to another player's equipment. You can use or play the cards under it as if they were in your hand.
- **Moving it:** Only right after putting a card under it, so not with five already there. The receiver must have no Treasure. The cards under it go along. **(call)**
- **Who sees the cards:** Only the current wearer. Everyone sees how many there are.
- **Not hand cards:** They do not count toward the hand size or the hand limit. They cannot be discarded, taken, shown or given as hand cards. **(call)**
- **Conversions:** A skill that uses hand cards as another card may use them. **(call)**
- **Losing it any other way** (stolen, discarded, replaced, death) puts the cards under it into the discard pile. **(call)**

### Jade Seal

- **VI:** Kỹ năng khóa: chỉ khi bạn có Tướng ngửa, cả ba điều sau có hiệu lực: thế lực của bạn là Đại Thế Lực duy nhất; bạn rút thêm một lá ở giai đoạn rút bài; đầu giai đoạn ra bài, xem như bạn dùng Tri Kỷ Tri Bỉ.
- **EN:** Compulsory: While you have a face-up General, your Kingdom is the only big one, you draw 1 extra card in the Draw Phase, and at the start of your Play Phase you count as using Ascertain.
- **All three effects** need a face-up General. With both face down, the Seal does nothing.
- **The Ascertain** needs a target and cannot be Recast. It has no physical card, and Wuxie can cancel it. If no one can be targeted it is skipped.

### Alliance marks

- **VI:** Mỗi giai đoạn ra bài một lần, bạn có thể trao tối đa ba lá có dấu hợp tung trên tay cho một người chơi khác thế lực hoặc chưa có thế lực. Nếu người đó đã có thế lực, bạn rút số lá bằng số lá đã trao.
- **EN:** Once per Play Phase you may give up to three marked hand cards to one player of a different Kingdom, or with none shown. If they show a Kingdom, you draw as many cards as you gave.
- **The giver** must have a Kingdom shown. An Ambitionist may give to anyone. **(call)**
- **It is not using a card:** Wuxie cannot stop it, and the receiver cannot refuse.
- **What is public:** The number of cards given and the mark itself. The receiver alone sees which cards they are.
- **A player under Lure Tiger** can still be given cards, since no card targets them. **(call)**

## How it is built

### The pack

- **Registration:** `PACKS.strategicAdvantage = { deckId: 'kingdomWars', production: false, addOn: true }`, listed in Guozhan's `packIds`. The existing setup check already refuses it with the Identity deck.
- **Card list:** The pack owns a data file with its printings, under `projects/content/data/packs/strategic-advantage/`. Card names and texts sit beside it.
- **Dealing:** `buildDeckSpec` takes the ticked packs and adds their printings to the deck's. With none ticked the list, its order and the shuffle are the same as today.
- **Stored games:** They keep `GameRules.addOnPackIds`, as they do for Identity. A game without the pack has no new fields in its state.
- **Production:** The flag stays `false` until all four parts are merged and the developer switches it on.

### Engine additions

| Addition | Needed by |
|---|---|
| Slot `treasure` | Wooden Ox, Jade Seal |
| `alliance` on `CardInstance`, removed when the card is masked | Alliance marks |
| Action to give marked cards, with its protocol schema | Alliance marks |
| "Away from the table" for a seat this turn, separate from `isInPlay` | Lure Tiger |
| A secret pile per seat for cards under a Treasure | Wooden Ox |
| One place that lists the cards a seat can use as hand cards | Wooden Ox |
| Reveal block for named seats while a Sha resolves | Green Dragon Blade |
| Target pick with "at most one per group, plus N" | Sky Scorcher |
| Chaining that an ability can refuse | Iron Armor |

- **Rules stay in content.** Big and small Kingdoms and formations are helpers in `shared/kingdom.ts`. The engine gets only general tools, with no card id in it.
- **Lure Tiger must not reuse Retreat.** Retreat discards all cards and counts the seat as out of play.
- **Reused with changes:** `cancelsCardsOnOwner` for Iron Armor. Today it serves General skills only, leaves out cards the owner used, and does not ask whether armor is ignored. Iron Armor needs all three: It is equipment, it stops the wearer's own Burning Camps, and a Sha that ignores armor gets through.
- **Reused as is:** `endFlagOf('Play')` and `GrantExtraTurnEffect` for Threaten Emperor, `recastEffects` for Fight Together, and the Silver Lion trigger as the model for Breastplate.

### Setup and online

- **Fix first:** The Create Room and Play Vs Bots dialogs send no packs when Guozhan and the Kingdom Wars deck are chosen, so a ticked add-on would be dropped without a word. They must send it.
- **Checkbox:** "Strategic Advantage" appears under the Expansion label once Guozhan with Kingdom Wars is chosen, in every setup screen that shows add-ons.
- **Labels:** A room and a past game name the pack beside the deck.
- **Seats:** The limits do not change, as the pack has no Generals.

### Game board

- **Treasure:** A fifth equipment slot on the seat tile and in the phone details window. The Wooden Ox shows the number of cards under it, and its wearer can open them and play them.
- **Alliance mark:** A small 连 badge on marked cards you can see.
- **Giving cards:** A "Give Alliance Cards" button in the Play Phase when the game offers the action. You pick 1 to 3 cards, then a player.
- **Big Kingdom:** A small crown on the seats of a big Kingdom, but only in games with the pack.
- **Lure Tiger:** A lured seat is dimmed with the label "Lured Away".
- **Wording:** All text follows the UI text rules in `CLAUDE.md`. New Vietnamese starts as a draft.

### Wiki

- The Kingdom Wars card pages show the pack's cards with a pack label, and the Treasures tab appears when it has cards.
- A rules page covers big and small Kingdoms, formations, Treasures and alliance marks.
- A production build hides all of this until the pack is switched on.

### Art

- **New pictures needed:** 12 cards, supplied by the developer. The two weapons use the pictures the Identity cards have.
- **Until they exist:** The card shows its name and text without a picture. Missing art blocks switching the pack on for players, not the building.

### Bots

"Ally" means a player the bot already treats as on its side.

| Card | When the bot plays it |
|---|---|
| Drowning | At a foe wearing equipment, the most worn first |
| Drowning, as target | Takes the damage at 3 HP or more with 2 or more cards worn, else discards |
| Threaten Emperor | Last in its turn, if a hand card will be left to discard |
| Burning Camps | If more foes than allies burn, itself counted as an ally, and never when it could die |
| Fight Together | On the group with more unchained foes than unchained allies, else Recast |
| Alliance Feast | On the smallest foe Kingdom that still gives cards |
| Alliance Feast, as target | Recovers when hurt, else draws |
| Lure Tiger | Only when it brings a foe into Sha range and it holds a Sha |
| Imperial Order | When a foe or an unknown player is a target and the bot is not |
| Imperial Order, as target | Reveals, else discards equipment, else loses HP |
| Breastplate | Always used when asked |
| Wooden Ox | Stores a card it would otherwise discard; passes it only to an ally |
| Equipment | Worn by the general rule; Iron Armor and Jade Seal are preferred |
| Alliance marks | Gives when it draws in return, never a Peach, and never to the last foe |

## Build order

Each part is its own pull request, and each includes its bot rules, Vietnamese drafts, Wiki text and tests.

1. **Pack and simple cards:** The pack system, the dialog fix, the 31 familiar cards, Jing Fan, big and small Kingdoms, Drowning, Fight Together, Alliance Feast, Breastplate and Iron Armor.
2. **Treasures:** The slot, Jade Seal and Wooden Ox.
3. **Table rules:** Formations, Burning Camps, Lure Tiger, Imperial Order, Threaten Emperor, Green Dragon Blade and Sky Scorcher.
4. **Alliance marks:** Giving cards, the badge and the button.

- **Partial decks:** Until part 3 is merged, the pack deals only the cards that work. A test names the ones still missing.
- **Marks in the data:** The `alliance` marks are in the data file from part 1. They are shown and used from part 4.

## How we know it works

- **Data:** A test counts 52 cards, 13 marks and 160 in all, and checks each printing against the source list.
- **Rules:** Each card has tests for its rule, its limits and each **(call)** above.
- **Nothing else moved:** The same seed without the pack gives the same game as before. Identity's two weapons keep their tests.
- **Secrets:** Tests look at the game from another seat and find neither the cards under the Wooden Ox nor the mark on a hidden card.
- **Whole games:** Bot-only games with the pack, from 2 seats to the largest table, finish without errors.
- **By eye:** Each part is tried in the browser on a wide window and at phone size.

## Left to the builder

- File layout inside the pack folder, names of effects and flags, and how the reveal block and the lured state are stored.
- The look of the crown, the badge and the lured seat, within the current style.
- Exact bot thresholds, within the table above.

## Changes during the build

Where the build differs from the text above, or settles what it left open.

### Part 1

- **Iron Armor:** It uses `stopsSha` and its own Tool trigger, not `cancelsCardsOnOwner`, which stays as it was.
- **Refusing a chain:** It needed no engine change; a `before:SetChainedEffect` trigger is enough.
- **Breastplate:** It tests the amount in its effect, not its trigger condition, since triggers are gathered on the damage before increases.
- **Alliance Feast:**
  - X counts everyone showing the chosen Kingdom when the draw takes effect.
  - It is not offered at a Kingdom with no targetable player.
- **Play menu:** A hand card's plays that start with the player themself are listed, not grouped in pairs.
- **Bots:**
  - They got an `equip` play tier, so Iron Armor is worn ahead of the general equip rule.
  - They avoid Drowning where chains would hurt their side.
- **Crown:** It is an inline SVG.

### Part 2

- **Dealt so far:** 41 of the 52 cards. Six kinds (11 copies) wait for part 3.
- **Wooden Ox:**
  - **Once per Play Phase** is counted by player and card, not by copy. A player who gets the Ox back in the same Play Phase cannot use it again; an extra Play Phase gives a new use.
  - **Cancelling** the first pick leaves the use available. Declining the move spends it and keeps the Ox.
  - **Usable** includes answers and rescues: A Peach under the Ox can save someone, and a Wuxie under it can cancel a Tool.
  - **Replacing a judgment** (Sima Yi, Zhang Jiao) cannot use the cards under the Ox, although Sima Yi's English text says "play". Ruled on 2026-12-25.
  - **"Last hand card"** rules read the real hand, so a Sha under the Ox is never the last hand card for Sky Scorcher.
  - **Another card's effect that moves the Ox** to a player (Clever Change) is a loss, so its cards are discarded.
  - **The Ox used as another card** (Country Scene) is a loss too. Fighting Saint cannot use it, as that skill takes hand cards only.
  - **A Treasure played from under the Ox** it replaces ends up worn, and only the other cards under the Ox are discarded.
  - **A former wearer** no longer sees the cards after a move, but their own log still names those they put there.
- **Jade Seal:**
  - **One legal target** for its Ascertain: It is used on that player with no question.
  - **A skipped or replaced draw** gets no extra card.
  - **A General revealed during the wearer's Play Phase** makes the Kingdom the only big one at once, with no late Ascertain.
  - **Skills that count seats** are not touched. It changes only which Kingdom is big.
- **The Stars:** A card put among God Zhuge Liang's Stars was named in every player's log. Now only its owner's log names it, as with cards under a Treasure, and others read that a card was put there.
- **Lord skills:** The question whether a helper can answer for the Lord reads the real hand only. Lord skills exist only in Identity, whose deck never holds the pack.
- **Board:**
  - The fifth slot shows only in games with Treasures. Other games keep four.
  - The wearer's cards under the Ox lie in the hand's row, after a labelled divider.
  - The number on the Ox opens a window that lists them. On a phone the wearer opens it from Seat Details.
- **Bots:** They store the card they would discard first, by the order they already discard in.
- **Whole games:** Where the cards lie is now checked after every action. The other end-of-game checks still run at the end, as some give false alarms in the middle of a game.

### Part 3

- **All 52 cards are dealt.** The alliance marks still do nothing.
- **Lure Tiger:**
  - Harvest, Peach Garden and Lightning skip a lured player, as they target each player in turn. Ruled on 2026-12-25. Amass does too.
  - Diao Chan's Sow Discord takes no lured player: One can neither use the Duel nor be its target.
  - A lured player who is dying is shown as Dying on the board, not as Lured Away.
- **Burning Camps:**
  - A player in the row whom it cannot target is left out, and the others still burn. Ruled on 2026-12-25.
  - Kingdom Wars Behind the Curtain cancels the card for its owner instead: They are a target who takes no damage.
- **Threaten Emperor:** The ask is a turn flag read by a Guozhan trigger, so two cards in one turn still give one ask.
- **Green Dragon Blade:** A Sha that Displace moves blocks its new target too, and the first target stays blocked until the Sha is over.
- **Sky Scorcher:**
  - A Sha at several targets reaches them one at a time, in seat order from the user.
  - Close Combat's extra target may repeat a Kingdom only if that player is near.
  - Armor that stops the Sha is no dodge, so the Sha goes on to the next target.
- **Play menu:** Only a card whose two targets play different parts (Coerce) asks for them one after the other. Before, Burning Camps at exactly two players would have.
- **Bots:** They got a `last` play tier for Threaten Emperor.

### Part 4

- **One action:** `GiveAllianceCardsAction` is offered as a template and sent filled in. The engine opens no selection for it, as a pending one would tell the table that the player holds marked cards, even if they then cancel.
- **The rule's place:** Content holds it as `ContentRegistry.allianceGift`: The limits, who may receive, and whether the giver draws.
- **The protocol schema** did not change. It already takes any action by its kind and seat, and the server accepts only what the engine offered.
- **Order:** The gift is logged, the cards move, then the giver draws. Whether the receiver shows a Kingdom is read when the gift is made.
- **The last hand card:** A skill that reacts to an empty hand (Linked Camps) acts as well as the gift's draw.
- **Wooden Ox:** Marked cards under it cannot be given, as they are not hand cards.
- **Who sees which cards:** The giver and the receiver. Everyone else sees how many.
- **Bots:**
  - They give nothing once a single living player who is not an ally is left. Ruled on 2026-12-25.
  - They give only to a player who makes them draw: A truce partner first, else the one they would attack last.
  - They give after their other plays, and before putting a card under a Wooden Ox.
