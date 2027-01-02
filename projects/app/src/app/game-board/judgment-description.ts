import { printedGeneralId } from 'engine';
import type { CardInstance, ContentRegistry, GameState } from 'engine';
import { generalDisplayData, judgmentOutcome, judgmentOutcomeText, judgmentReaderId, judgmentRuleText, strengthenedSkillIds, strengthenedSkillText } from 'content';
import type { JudgmentEffect, JudgmentVerdict } from 'content';
import { abilityDisplayName, cardFaceLabel, cardIdDisplayName, Force, seatForce, generalDisplayName, seatName, shownCardId } from '../labels';
import { Translator, localeOf } from '../i18n/translator';

export type JudgmentSource =
  | { kind: 'skill'; generalId: string | null; generalName: string; abilityName: string; skillText: string | null }
  | { kind: 'card'; cardName: string; seatName: string };

// Everything the judgment popup shows, read off the table's public state.
export interface JudgmentDescription {
  // The skill owner's seat force; for a card, the judged seat's; neutral when that seat has shown no General.
  force: Force;
  source: JudgmentSource;
  judgedSeatName: string;
  // The seat the verdict is read for: the one the effect lands on (the judged seat for a Delayed Tool).
  affectedSeatName: string;
  // As it stands now, after any replacements.
  card: CardInstance;
  // One line per replacement, oldest first.
  changes: { text: string; card: CardInstance }[];
  // No skill can change the card any more: the game waits for the acknowledgement.
  settled: boolean;
  // What the final card will do; only once settled, and only for a reader content has text for.
  outcome: string | null;
  // While not settled: a general line that names no one.
  waiting: string | null;
  // One sentence: what makes this judgment good or bad for the judged seat. Shown at the start.
  rule: string | null;
  // How it went for the judged seat's player and what the table is shown happening; only once settled.
  verdict: JudgmentVerdict | null;
  effect: JudgmentEffect | null;
  // The public HP of the seat that loses it, when the effect is damage.
  hp: { seatName: string; current: number; max: number | null } | null;
  // The cards that were replaced, oldest first; only the last three, so the stack stays readable.
  replaced: CardInstance[];
  // The judgment's identity: the card first turned up, which a replacement leaves alone and the next judgment of a
  // chain changes. The popup starts its sequence afresh when it changes.
  key: string;
  // A chain's cards set aside so far (empty when the reader has no chain), and whether the chain goes on past this card.
  aside: CardInstance[];
  continuing: boolean;
}

// How many replaced cards stay in view.
export const REPLACED_IN_VIEW = 3;

// The judgment on show, or null. `state` should be the public view: a hidden General or hand stays hidden.
export function judgmentDescription(state: GameState, registry: ContentRegistry, tr: Translator): JudgmentDescription | null {
  const view = state.judgmentView;
  if (!view) return null;
  const name = (seatId: string) => seatName(state.players, seatId, tr);
  const seatOf = (seatId: string) => state.seats.find((s) => s.id === seatId);
  const reader = view.reader;

  const strengthened = reader.kind === 'skill' && strengthenedSkillIds(state, reader.owner.seatId, registry).includes(reader.owner.skillId);

  let source: JudgmentSource;
  let force: Force;
  if (reader.kind === 'skill') {
    const owner = reader.owner;
    const sourceSeat = seatOf(owner.seatId);
    const general = sourceSeat?.generals?.[owner.slot];
    const shown = general && printedGeneralId(general);
    const generalId = shown && shown !== 'hidden' ? shown : null;
    const display = generalId ? generalDisplayData(generalId, localeOf(tr)) : null;
    const abilityName = abilityDisplayName(owner.skillId, tr);
    source = {
      kind: 'skill',
      generalId,
      generalName: generalId ? (display?.name ?? generalDisplayName(generalId, tr)) : generalDisplayName('hidden', tr),
      abilityName,
      skillText: (strengthened ? strengthenedSkillText(owner.skillId, localeOf(tr)) : null) ?? display?.skills.find((s) => s.id === owner.skillId)?.text ?? null,
    };
    force = seatForce(sourceSeat);
  } else {
    source = { kind: 'card', cardName: cardIdDisplayName(shownCardId(reader.card), tr), seatName: name(view.seatId) };
    force = seatForce(seatOf(view.seatId));
  }

  const changes = view.changes.map((change) => ({
    text: tr('judgment.changed', {
      owner: name(change.owner.seatId),
      ability: abilityDisplayName(change.abilityId, tr),
      old: cardFaceLabel(change.replaced),
      new: cardFaceLabel(change.card),
    }),
    card: change.card,
  }));

  let outcome: string | null = null;
  let verdict: JudgmentVerdict | null = null;
  let effect: JudgmentEffect | null = null;
  let hp: JudgmentDescription['hp'] = null;
  let affectedSeatName = name(view.seatId);
  if (view.settled) {
    const result = judgmentOutcome(state, view, registry);
    if (result) {
      const owner = name(result.seats.owner);
      outcome = judgmentOutcomeText(result.readerId, result.key, { seat: name(result.seats.seat), owner, source: result.seats.source ? name(result.seats.source) : owner }, localeOf(tr));
      verdict = result.verdict;
      affectedSeatName = name(result.seats.affected);
      effect = result.effect;
      if (result.effect.kind === 'damage') {
        const subjectId = result.seats[result.effect.subject];
        const subject = subjectId ? seatOf(subjectId) : undefined;
        if (subject) hp = { seatName: name(subject.id), current: Math.max(0, subject.combinedHp), max: subject.maxCombinedHp > 0 ? subject.maxCombinedHp : null };
      }
    }
  }

  // Never names who is deciding: the seat asked is the seat holding a skill that can change the judgment.
  const waiting = view.settled ? null : tr('judgment.waiting');

  return {
    force, source, judgedSeatName: name(view.seatId), affectedSeatName, card: view.card, changes, settled: view.settled, outcome, waiting,
    rule: judgmentRuleText(judgmentReaderId(reader), localeOf(tr), strengthened), verdict, effect, hp,
    replaced: view.changes.slice(-REPLACED_IN_VIEW).map((change) => change.replaced),
    key: (view.changes[0]?.replaced ?? view.card).instanceId,
    aside: view.aside ?? [],
    continuing: !!view.continuing,
  };
}

// A chain's popup (Goddess Luo's) stays open between its judgments: while the board is still playing what came between,
// the next judgment is not reached yet, and the open popup keeps the card and the set-aside cards in view instead of
// closing and opening again.
export function keepsChainPopupOpen(shown: JudgmentDescription | null, reached: boolean): boolean {
  return !reached && !!shown?.continuing;
}
