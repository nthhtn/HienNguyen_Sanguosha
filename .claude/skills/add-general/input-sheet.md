# Input sheet

Copy this table into the reply. Origin is `dev`, a source URL with the date fetched, or `empty`.

| Item | Value | Origin |
|---|---|---|
| Deck (Kingdom Wars, Identity) | | |
| Counterpart found (deck and id, or none) | | |
| Deck or decks to change | | |
| Add-on pack (its id and the deck it extends, or none) | | |
| English name | | |
| Chinese name | | |
| Vietnamese name (draft, approved at the Vietnamese gate) | | |
| Vietnamese title and skill names and wording (draft, approved at the Vietnamese gate) | | |
| Title (English, Chinese) | | |
| Kingdom (Wei, Shu, Wu, Qun) | | |
| Max HP | | |
| Gender | | |
| Skill 1: English name, Chinese name, wording | | |
| Skill 1: slot (Main-only, Deputy-only or both) | | |
| Skill 1: half-HP cost in that slot (yes or no) | | |
| Skill 1: formation kind (row, siege or none) | | |
| Skill 2 (and so on, with the same rows) | | |
| Synergistic Partners (General ids and the relation of each, or none) | | |
| Skin image (the full-size original) | | |
| Death voice (the original recording) | | |

Rules for the sheet:
- A value from a source is shown as that source's text, not paraphrased. Conflicts between sources are listed, not resolved.
- An `empty` Max HP, gender or Kingdom blocks the build until the developer answers.
- Max HP is the printed value. A half-HP cost goes in its own row and is never taken off here.
- The slot, half-HP cost and formation rows are Kingdom Wars only: For an Identity-only General they say `n/a`.
- A skin or voice is the original file, not a shrunk or re-encoded one: the build makes the small shipped copy, and it needs the original to do that.
- Synergistic Partners are Kingdom Wars only for now: for an Identity-only General the row says `n/a`. A partner who is not in the deck yet is still listed, by the id it will have (kebab-case, as the other ids).
- An `empty` skin or voice does not block. The General ships with the placeholder or its Kingdom's cry and the PR lists the gap.

## Edge cases to answer in each skill's rule text

- A hidden or unexposed seat: it has no Kingdom while hidden, and an Ambitionist is a Kingdom of one.
- A range that is "lifted": does the target still need to be in attack range?
- Who is the damage source, and what if there is none?
- Reveal timing: when can the skill be asked, and is it compulsory?
- Once per turn, per Play Phase, per damage, or per game?
- An empty hand, no legal target, or a full equipment slot.
- Synergistic Partners: which Generals pair with this one (pairs are mutual), and that the reward is the engine's, not the skill's: revealing the second General of a pair lets the seat draw 2 cards or recover 1 HP, once.
