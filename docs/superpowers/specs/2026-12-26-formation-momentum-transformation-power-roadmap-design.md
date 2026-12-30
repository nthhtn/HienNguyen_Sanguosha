# Trận, Thế, Biến, Quyền — roadmap for four Kingdom Wars packs

Date: 2026-12-26. Status: Approved by the developer on 2026-12-26.

This is the roadmap for all four packs. Each pack still gets its own design doc, with exact rule text, before any of its code is written.

## Intent

- **Why:** Kingdom Wars has one expansion, Strategic Advantage, and it adds cards only. These four packs (君临天下 阵, 势, 变, 权) add Generals, and each brings one new idea to the mode.
- **What:** Four add-on packs for the Kingdom Wars deck. Each holds 8 ordinary Generals, 1 Lord General and that Lord's Equipment card: 36 Generals and 4 cards in all.
- **Who it is for:** People who already play Guozhan here and want new Generals and team play.

## Goals

- Every General and card of a pack is playable by humans and bots, in local games and online rooms.
- Each pack is built and finished before the next one starts, and is switched on as soon as its art and review are in.
- A pack can be ticked alone or with any other Kingdom Wars pack, Strategic Advantage included.
- Text is in English and Vietnamese, with Wiki entries and a rules page for each new idea.
- A game without these packs plays exactly as today, and stored games still load and replay.

## Non-goals

- Later packs: 不臣篇 (Ambitionist Generals), 紫气东来 (Jin), 九变篇.
- The 2019 marks (先驱, 阴阳鱼, 珠联璧合 as saved marks) and the 鏖战 endgame.
- These Generals in the Identity deck, or any change to an Identity General of the same name.
- Tuning bots by simulation beyond "legal, sensible, never harms its own side".

## Anti-goals

- A central switch over General, skill or card ids.
- The UI working out for itself who is besieged, who is a Lord, or what a seat's Kingdom is.
- Leaking hidden information: A face-down Lord, a Deputy drawn in secret, or Zuo Ci's Forms.

## Decided by the developer (2026-12-26)

- **Lords:** Each Lord is built inside its own pack.
- **Release:** One pack at a time, art and Vietnamese review included.
- **Late art or review:** It does not stop the work. The built pack waits, switched off, and the next one starts.
- **Build order in a pack:** Rules, then Generals, then the Lord, then finishing (approach A).

## Approaches

| Approach | For | Against |
|---|---|---|
| **A. Rules, Generals, Lord, finishing (picked)** | Shared rules are designed once; matches Strategic Advantage | The first pull request has nothing new to play |
| **B. General by General** | Something playable sooner | Shared rules are shaped by their first user, then reworked |
| **C. All four packs' rules first** | One pass over the engine | Delays the first release, against the release decision |

## Order

1. **Trận** (Formation, 阵)
2. **Thế** (Momentum, 势)
3. **Biến** (Transformation, 变)
4. **Quyền** (Power, 权)

- **Before Trận:** Strategic Advantage ([PR 140](https://github.com/nthhtn/HienNguyen_Sanguosha/pull/140)) must be merged. It brings packs that hold cards, formations, big and small Kingdoms, and the Treasure slot.
- **Trận first:** It brings main-only and Deputy-only skills, formation skills and the Lord rules. Thế needs all three.
- **Biến and Quyền:** Both need the Lord rules. They do not need each other's rules, so they could swap.

## The four packs

*Italic* names already have an Identity General. Its art and code can help, but the Kingdom Wars wording usually differs.

| Pack | Id | Wei | Shu | Wu | Qun | Lord | Lord's card |
|---|---|---|---|---|---|---|---|
| **Trận** | `formation` | *Deng Ai*, Cao Hong | *Jiang Wei*, Jiang Wan and Fei Yi | *Xu Sheng*, Jiang Qin | *Yu Ji*, Empress He | Liu Bei (Shu) | 飞龙夺凤, Weapon ♠2 |
| **Thế** | `momentum` | Li Dian, Zang Ba | *Ma Dai*, Lady Mi | *Sun Ce*, Chen Wu and Dong Xi | *Dong Zhuo*, Zhang Ren | Zhang Jiao (Qun) | 太平要术, Armor ♥3 |
| **Biến** | `transformation` | *Xun You*, Lady Bian | *Ma Su*, Sha Moke | *Ling Tong*, Lü Fan | *Zuo Ci*, Li Jue and Guo Si | Sun Quan (Wu) | 定澜夜明珠, Treasure ♦K |
| **Quyền** | `power` | *Yu Jin*, Cui Yan and Mao Jie | *Fa Zheng*, Wang Ping | *Wu Guotai*, Lu Kang | Yuan Shu, Zhang Xiu | Cao Cao (Wei) | 六龙骖驾, Mount ♥K |

- **Counts:** 14 ordinary Generals have an Identity counterpart and 18 are new.
- **Ordinary versions of the Lords:** Liu Bei, Zhang Jiao, Sun Quan and Cao Cao are all in the base Kingdom Wars deck, which the Lord rules need.

## New rules by pack

These are summaries of the source rules. Exact text is confirmed in each pack's own design.

### Trận

- **Main-only skill (主将技):** Works only while its General is the Main General.
- **Deputy-only skill (副将技):** Works only while its General is the Deputy General.
- **Half-HP cost:** Deng Ai as Main and Jiang Wei as Deputy count half an HP less when the seat's max HP is worked out.
- **Siege (围攻):** A player is besieged when both neighbours share one Kingdom and the player is not of it.
- **Formation skill (阵法技):** A skill that reads formations or sieges. It has no effect with fewer than 4 living players.
- **Formation call (阵法召唤):** In the Play Phase, a player showing a General with a formation skill may invite players with no Kingdom shown to reveal, in turn order, if that could complete the formation.
- **Lord rules:** See the next section.

### Thế

- **Removing a General (移除):** The General goes back to the unused Generals. A Soldier takes its place, with the same gender and Kingdom and no skills.
- **Used by:** Lady Mi, Dong Zhuo and Zhang Ren.

### Biến

- **Changing the Deputy (变更副将):** The seat replaces its Deputy with an unused General of its Main General's Kingdom.
- **Used by:** Xun You, Ma Su and Lü Fan.
- **To settle in the Biến design:** How the new Deputy is found (first match from the pile, or a pick of three as online), and whether the limit is once per game or once per skill.

### Quyền

- **Military order (军令):** The issuer draws 2 of the 6 orders at random and picks one. The target chooses to obey or refuse, and the skill says what each choice brings.
- **Obeying counts** even if the target cannot carry out every part.
- **The six orders:**
  1. Deal 1 damage to a player the issuer names.
  2. Draw 1 card, then give the issuer 2 cards.
  3. Lose 1 HP.
  4. Until the end of the turn, cannot use or play hand cards, and all skills that are not compulsory are off.
  5. Turn over, and cannot recover HP until the end of the turn.
  6. Keep 1 hand card and 1 Equipment card, and discard the rest.
- **Used by:** Yu Jin, Wang Ping, Wu Guotai, Yuan Shu, and Lord Cao Cao through Yu Jin's skill.

## Lord rules

They are built once, in Trận, and reused by the other three packs.

- **Becoming the Lord:** At the start of their first turn, a player about to reveal a Main General who has a Lord version may replace it with the Lord. Lords are never dealt at setup.
- **No hiding:** A revealed Lord can never be turned face down.
- **Partners:** A Lord is a Synergistic Partner of every General of its Kingdom.
- **No Ambitionists beside a Lord:** When a Lord is revealed, Ambitionists of that Kingdom rejoin it. While the Lord lives, its Kingdom has no size limit.
- **The Lord dies:** Every other player of that Kingdom becomes an Ambitionist.
- **Effect on today's rules:** `2026-10-26-ambitionist-rules.md` says the status is permanent. That stays true in games without a Lord; these rules are the only exceptions.
- **Name:** The word is "Lord" in English. The older `lord` skill flag means Identity Lord skills, which stay off in Guozhan, so these skills need a separate marker.

## Pull requests in each pack

1. **Rules:** The pack entry (`production: false`), its checkbox and its new rules, tested with stand-in Generals. In Trận this also deals pack Generals in Guozhan and updates the `add-general` skill (see [What the code needs](#what-the-code-needs)).
2. **Generals:** The 8 ordinary Generals through the `add-general` skill, one commit each. Each commit is complete, with bot rules, approved Vietnamese and preview films; only pictures and voices may be missing. The developer confirms inputs, rule text and Vietnamese as usual.
3. **Lord:** The Lord, its Equipment card and its Kingdom-wide power. In Trận this also brings the Lord rules.
4. **Finishing:** The rules page, missing pictures and voices, a simulator run of bots with the whole pack, a look in the running app, and the native Vietnamese review. The developer then switches the pack on.

- Each one is merged by the developer before the next is cut from `main`.
- The pack's design doc comes before pull request 1.

## Shared calls (correct me on any of these)

- **Edition:** The original wording printed with each pack, not the 君临天下 revision. The two differ on three of the four Lord cards.
- **Source:** LTKGeneralList (`https://zhangshenxing.github.io/LTKGeneralList`) for Generals and cards, and the moegirl wiki's Guozhan page (`https://mzh.moegirl.org.cn/zh-cn/三国杀/国战模式`) for the rules. Everything taken from them is a draft until confirmed.
- **Lord's card:** It is in the deck whenever its pack is ticked, even if nobody becomes the Lord.
- **Packs do not need each other:** Cui Yan and Mao Jie use Threaten Emperor, and Yuan Shu counts as wearing the Jade Seal. Both effects work without Strategic Advantage's cards in the deck.
- **Switching on:** These packs may go live before Strategic Advantage does, as each has its own switch.

## What the code needs

| Need | First pack | Today |
|---|---|---|
| Kingdom Wars Generals tagged with a pack | Trận | `pack` exists on Generals; only Identity add-ons use it |
| Dealing a ticked pack's Generals in Guozhan | Trận | `guozhanPool` does not pass the ticked packs on, so they would never be dealt |
| `add-general` covering Kingdom Wars packs | Trận | It treats every pack General as an Identity one, and expects a crawled record |
| Skills limited to one slot, and half-HP cost | Trận | `combinedMaxHp` halves the two printed values; no slot limit |
| Siege helper and formation skills | Trận | `formationOf` arrives with PR 140 |
| Swapping a seat's General for its Lord | Trận | Nothing; allegiance is decided once and kept |
| Taking a General out and leaving a Soldier | Thế | Nothing |
| A full pile of unused Generals | Thế | Candidates a player was dealt but did not choose are dropped, so large tables have few or none left |
| Replacing the Deputy from the unused Generals | Biến | `GameState.spareGenerals` holds only Generals that were never dealt |
| A two-step order: issuer picks, target obeys or refuses | Quyền | The choice windows exist; no orders |
| Big Kingdom crown without Strategic Advantage | Quyền | Shown only when that pack is ticked; Yuan Shu needs it too |

- **Rules stay in content.** The engine gets general tools with no General, skill or card id in them.
- **Kingdom-wide powers** are abilities the Lord lends to seats of its Kingdom, not copies stored on each seat.

## Risks

- **Trận is the biggest pack.** It carries three rule sets. If its Lord part grows too large, split the Lord rules and Liu Bei into two pull requests.
- **Allegiance can now change mid-game.** Win checks, kill rewards, bots and the seat colours all read it. Trận's design must list every reader.
- **Zuo Ci and Lord Sun Quan** have the longest texts and need the most rule questions.
- **Unused Generals:** Guozhan deals many candidates per seat, so Biến's Deputy change can still find no General of the right Kingdom at a full table. Its design must say what happens then.
- **Art:** The developer supplies it, as for Strategic Advantage. 18 new Generals, 4 Lords and 4 cards have no pictures yet. A missing picture blocks a release, not the building.

## Left to the builder

- File layout, effect names and test structure, following `docs/architecture/content-and-extensibility.md`.
- The order of the 8 Generals inside a pack.

## Next step

The Trận design doc, with every rule and skill text for the developer to confirm.
