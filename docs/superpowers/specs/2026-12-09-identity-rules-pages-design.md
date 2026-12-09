# Identity Rules Pages Design

Rules pages for Identity mode in the Wiki, beside the Guozhan pages. Drafted on 2026-12-09, awaiting the developer's approval.

## Intent

- **What.** The Wiki's Rules section explains Identity: Roles, setup, winning and kills.
- **Why.** The Rules section today is one set of pages written around Guozhan (Forces, Allegiance, the Deputy). A player of Identity has nothing to read, and the Identity design spec lists "Wiki pages" as a later stage.
- **Source.** The rule text is in `docs/superpowers/specs/2026-12-02-identity-mode-design.md` ("Rules"). The pages state it for players and add no rule.

## Goals, non-goals, anti-goals

- **Goals.**
  - A player can read how a game of Identity runs, from role dealing to the winner.
  - Guozhan's pages read exactly as they do now.
  - English and a Vietnamese draft for every string.
- **Non-goals.**
  - A page for the nine Lord skills and Zuo Ci (the developer left it out for now).
  - An Identity Tutorial, and the Wiki video player for the Lord-skill films. (Scenes were added on 2026-12-09 at the developer's request: Seats with real General art and the board's role badges on the three Identity pages, and a badge per role in the Glossary.)
  - Showing the pages in production.
- **Anti-goals.**
  - Identity text on a page Guozhan players read, or Guozhan text (Force, Deputy, reveal) on an Identity page.
  - A rule written only in a page: Each statement matches the Identity design spec and the engine.

## Constraints

- **Layering.** Components hold text and layout only. Numbers that the engine owns, such as the role table, come from `content` (the Identity mode's role sets), not a copy in the page.
- **Production gate.** The switch and the Identity pages follow `FEATURE_FLAGS.identity`, like the mode. A direct address to an Identity page in production redirects to the Guozhan Overview.
- **UI text.** English Title Case for names and short labels, sentence case for sentences. The Vietnamese is draft, sentence case.
- **Docs style.** Bullets, bold key terms and capitalization, as in `CLAUDE.md`.

## Approaches

- **A. A mode switch on Rules (chosen).**
  - The Rules index gets a Guozhan | Identity switch. Identity has its own Overview, Setup and Roles, and Winning and Kills pages; Turn, Attack, Judgment and Glossary are shared.
  - One copy of the shared rules, so a fix is made once. Costs an audit of the shared pages for Guozhan-only statements.
- **B. A page set per deck.** Rejected: Duplicates the Turn, Attack and Judgment text, so every rule fix is made twice.
- **C. One Identity page.** Rejected: The Rules section is split into short pages with an index, and one long page would not match it.

## The pages

Addresses: Guozhan keeps `/wiki/rules/<page>`. Identity uses `/wiki/rules/identity/<page>`.

| Page | Identity address | Content |
|---|---|---|
| Overview | `/identity/overview` | What the game is, the four roles in a line each, the beats of a game, how it ends |
| Setup and Roles | `/identity/setup` | Role table for 4 to 8 seats, who is revealed, General selection, HP, hands, first turn |
| Winning and Kills | `/identity/winning` | Each side's win condition, simultaneous deaths, rewards and penalties for killing |
| Turn, Attack, Judgment | `/identity/turn` and so on | The shared components |
| Glossary | `/identity/glossary` | Shared terms without the Guozhan-only ones, plus Lord, Loyalist, Rebel, Traitor |

### Setup and Roles (rule text)

- **Roles.** Lord, Loyalist, Rebel, Traitor.
- **Role sets.**

| Seats | Lord | Loyalist | Rebel | Traitor |
|---|---|---|---|---|
| 4 | 1 | 0 | 2 | 1 |
| 5 | 1 | 1 | 2 | 1 |
| 6 | 1 | 1 | 3 | 1 |
| 7 | 1 | 2 | 3 | 1 |
| 8 | 1 | 2 | 4 | 1 |

- **Dealing and reveal.** Roles are dealt at random. The Lord's role is public from the start. Every other role stays hidden until that seat dies.
- **General selection.** The Lord chooses first, from every General whose Lord skill is available, plus two random Generals without one. The other seats are then dealt 5 candidates (3 with too few Generals) and keep 1, all at the same time.
- **HP and hands.** A seat's max HP is its General's printed HP, and the Lord gets +1 at 5 or more seats. Each seat starts with 4 cards.
- **First turn.** The Lord goes first, then play goes counter-clockwise.

### Winning and Kills (rule text)

- **Lord and Loyalists.** Win when every Rebel and Traitor is dead.
- **Rebels.** Win when the Lord is dead and the Traitor is not the last seat alive.
- **Traitor.** Wins only when the Lord is dead and the Traitor is the last living seat, however the Lord died. Usually every Rebel and Loyalist falls first and the Traitor then kills the Lord one-on-one.
- **Several at once.** The Lord's death is checked first. If the Lord dies while any seat other than the Traitor lives, the Rebels win. If the Lord and the Traitor die together and nobody else lives, the Rebels win.
- **Killing a Rebel.** The killer draws 3 cards, whatever the killer's own role.
- **The Lord kills a Loyalist.** The Lord discards every hand and equipped card.
- **No bonus or penalty.** Killing a Loyalist or a Traitor (other than the Lord killing a Loyalist), a seat killing itself, and a death with no killer, such as Lightning.
- **A killing blow that ends the game.** The win check runs first, so no reward or penalty applies.

## What the builder decides

- **Switch.** How it looks in the index and on the phone layout, and how the open page stays when the switch changes (an Identity page that has no Guozhan twin goes to the Overview).
- **Audit.** Which sentences on the shared pages (Turn, Attack, Judgment, Glossary) name Forces, the Deputy or a reveal, and how each is made mode-aware (a second key, or a parameter).
- **Role table.** Read from the Identity mode's role sets in `content`, with a spec that fails when the page and the mode disagree.
- **Keys.** New catalog keys in `en.ts` and `vi.ts`, the Rules menu specs in both languages, and `npm run i18n:status` for the new draft text.

## Verification

- A spec per Identity page in English and Vietnamese, and one that keeps the role table equal to the mode's.
- A spec that the Guozhan pages are unchanged: The existing `rules.en.spec.ts` and `rules.vi.spec.ts` keep passing.
- A spec that, with the flag off, the switch is absent and an Identity address redirects.
- Not checked until a person looks: The pages in a browser, on the phone layout and in the dark theme.
