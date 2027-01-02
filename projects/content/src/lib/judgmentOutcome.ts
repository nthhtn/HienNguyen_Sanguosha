import type { ContentRegistry, GameState, JudgmentReader, JudgmentView } from 'engine';
import { captureOutcome } from './cards/capture';
import { eightTrigramsOutcome } from './cards/equipment/eight-trigrams';
import { lightningOutcome } from './cards/lightning';
import { starvationOutcome } from './cards/starvation';
import { duelingHeroesOutcome } from './generals/fire';
import { violentTyrantOutcome } from './generals/forest';
import { colourFor } from './shared/suits';
import { fightingSoulOutcome } from './generals/wind';
import { lamentOutcome, militaryFarmOutcome } from './generals/mountain';
import { sneakAttackColour } from './generals/kingdom-wars-shu';
import { ironCavalryOutcome } from './generals/shu';
import { lightningStrikeOutcome } from './generals/wind';
import { riverGoddessOutcome, unyieldingOutcome } from './generals/wei';
import { secretPlanOutcome, sneakAttackOutcome } from './generals/okf2012';
import { productionOutcome } from './generals/okf2014';

// What a settled judgment will do to the table, in outcome keys that `judgmentOutcomeText`
// (display.ts) has text for. Every decision is the reader's own: the function its `onJudged`
// calls, so the text cannot disagree with the rule.
export interface JudgmentOutcome {
  // A card reader's id (the card it counts as) or a skill reader's skill id.
  readerId: string;
  key: string;
  // How it went for the judged seat's player, and what the table is shown happening.
  verdict: JudgmentVerdict;
  effect: JudgmentEffect;
  // Seat ids: the judged seat, the reader's owner, a third seat it acts on (a damage source), and the seat the
  // effect lands on, whose point of view the verdict takes (the judged seat unless the reader says otherwise).
  seats: { seat: string; owner: string; source: string | null; affected: string };
}

// Good or bad for the player of the seat the effect lands on (`seats.affected`); neutral when neither reading
// means anything (Dueling Heroes: only which colour is allowed differs).
export type JudgmentVerdict = 'good' | 'bad' | 'neutral';

// What the popup shows happening, as data: `subject` is whose HP is lost.
export type JudgmentEffect =
  | { kind: 'damage'; amount: number; subject: 'seat' | 'owner' | 'source' }
  | { kind: 'skip-phase'; phase: 'Draw' | 'Play' }
  | { kind: 'keep-phase'; phase: 'Draw' | 'Play' }
  | { kind: 'pass-on' }
  | { kind: 'none' };

export interface JudgmentPresentation {
  verdict: JudgmentVerdict;
  effect: JudgmentEffect;
}

const NONE: JudgmentEffect = { kind: 'none' };
const good = (effect: JudgmentEffect = NONE): JudgmentPresentation => ({ verdict: 'good', effect });
const bad = (effect: JudgmentEffect = NONE): JudgmentPresentation => ({ verdict: 'bad', effect });
const neutral: JudgmentPresentation = { verdict: 'neutral', effect: NONE };

const EIGHT_TRIGRAMS: Record<string, JudgmentPresentation> = { shan: good(), none: bad() };
const RIVER_GODDESS: Record<string, JudgmentPresentation> = { again: good(), ends: bad() };
const LIGHTNING_STRIKE: Record<string, JudgmentPresentation> = { damage: bad({ kind: 'damage', amount: 2, subject: 'seat' }), none: good() };

// By reader id, then outcome key (the keys of `JUDGMENT_OUTCOMES` in display.ts). Each row is read from
// the affected seat's player's point of view (a reader that lands on another seat has an AFFECTED entry); a spec checks that every key with text has a row here.
const PRESENTATION: Record<string, Record<string, JudgmentPresentation>> = {
  lightning: { struck: bad({ kind: 'damage', amount: 3, subject: 'seat' }), moves: good({ kind: 'pass-on' }), stays: good() },
  capture: { skip: bad({ kind: 'skip-phase', phase: 'Play' }), spared: good({ kind: 'keep-phase', phase: 'Play' }) },
  starvation: { skip: bad({ kind: 'skip-phase', phase: 'Draw' }), spared: good({ kind: 'keep-phase', phase: 'Draw' }) },
  'eight-trigrams': EIGHT_TRIGRAMS,
  'eight-arrays': EIGHT_TRIGRAMS,
  // The cost lands on the damage source, so these read from the source's side.
  unyielding: { 'discard-or-damage': bad(), damage: bad({ kind: 'damage', amount: 1, subject: 'source' }), spared: good() },
  'river-goddess': RIVER_GODDESS,
  'kingdomWars:goddess-luo': RIVER_GODDESS,
  // The Sha's target is the seat affected: unblockable is bad for it.
  'iron-cavalry': { unblockable: bad(), none: good() },
  'lightning-strike': LIGHTNING_STRIKE,
  'kingdomWars:lightning-strike': LIGHTNING_STRIKE,
  'dueling-heroes': { red: neutral, black: neutral },
  // Either colour may hit the target or miss it, and it is not picked yet.
  'kingdomWars:sneak-attack': { red: neutral, black: neutral },
  'military-farm': { farm: good(), discard: bad() },
  'violent-tyrant': { heal: good(), nothing: bad() },
  'expand-and-recover': { heal: good(), draw: good() },
  'fighting-soul': { saved: good(), dies: bad() },
  'secret-plan': { black: good(), red: bad() },
  production: { black: good(), red: neutral },
  // The target is the seat affected: its max HP is cut, or the damage simply goes ahead.
  'sneak-attack': { cut: bad(), damage: neutral },
  lament: { heal: good(), draw: good(), discard2: good(), discard1: good(), 'face-down': good(), 'face-up': good(), none: bad() },
};

const has = (table: object, key: string) => Object.prototype.hasOwnProperty.call(table, key);

// null for a reader or key with no row.
export function judgmentPresentation(readerId: string, key: string): JudgmentPresentation | null {
  if (!has(PRESENTATION, readerId) || !has(PRESENTATION[readerId], key)) return null;
  return PRESENTATION[readerId][key];
}

export function judgmentReaderId(reader: JudgmentReader): string {
  return reader.kind === 'card' ? reader.card.as : reader.owner.skillId;
}

interface Decision {
  key: string;
  source?: string | null;
}
type Decide = (state: GameState, view: JudgmentView, registry: ContentRegistry) => Decision;

const READERS: Record<string, Decide> = {
  lightning: (state, view, registry) => ({ key: lightningOutcome(state, view.seatId, view.card, registry) }),
  capture: (state, view, registry) => ({ key: captureOutcome(state, view.seatId, view.card, registry) }),
  starvation: (state, view, registry) => ({ key: starvationOutcome(state, view.seatId, view.card, registry) }),
  'eight-trigrams': (state, view, registry) => ({ key: eightTrigramsOutcome(state, view.seatId, view.card, registry) }),
  // The skill has the card's ability.
  'eight-arrays': (state, view, registry) => ({ key: eightTrigramsOutcome(state, view.seatId, view.card, registry) }),
  // The judged seat is the skill's owner; the damage source rides in the judgment's data.
  unyielding: (state, view, registry) => {
    const source = view.data?.['sourceSeatId'] as string;
    return { key: unyieldingOutcome(state, view.seatId, view.card, source, registry), source };
  },
  'river-goddess': (state, view, registry) => ({ key: riverGoddessOutcome(state, view.seatId, view.card, registry) }),
  // Kingdom Wars Goddess Luo decides as River Goddess does; only what happens to a black card differs (its text).
  'kingdomWars:goddess-luo': (state, view, registry) => ({ key: riverGoddessOutcome(state, view.seatId, view.card, registry) }),
  'iron-cavalry': (state, view, registry) => ({ key: ironCavalryOutcome(state, view.seatId, view.card, registry) }),
  'lightning-strike': (state, view, registry) => ({ key: lightningStrikeOutcome(state, view.seatId, view.card, registry) }),
  // Kingdom Wars Lightning Strike judges and strikes as Identity's; only who he may pick differs.
  'kingdomWars:lightning-strike': (state, view, registry) => ({ key: lightningStrikeOutcome(state, view.seatId, view.card, registry) }),
  'kingdomWars:sneak-attack': (state, view, registry) => ({ key: sneakAttackColour(state, view.seatId, view.card, registry) }),
  'dueling-heroes': (state, view, registry) => ({ key: duelingHeroesOutcome(state, view.seatId, view.card, registry) }),
  'military-farm': (state, view, registry) => ({ key: militaryFarmOutcome(state, view.seatId, view.card, registry) }),
  'expand-and-recover': (state, view, registry) => ({ key: colourFor(state, view.seatId, view.card, registry) === 'red' ? 'heal' : 'draw' }),
  'violent-tyrant': (state, view, registry) => ({ key: violentTyrantOutcome(state, view.seatId, view.card, registry) }),
  'fighting-soul': (_state, view) => ({ key: fightingSoulOutcome(view.card) }),
  // The judged seat is the victim; the damage source rides in the judgment's data.
  'secret-plan': (state, view, registry) => ({ key: secretPlanOutcome(state, view.seatId, view.card, registry) }),
  production: (state, view, registry) => ({ key: productionOutcome(state, view.seatId, view.card, registry) }),
  // The judged seat is Ma Dai; the target of his Sha rides in the judgment's data.
  'sneak-attack': (state, view, registry) => {
    const target = (view.data?.['damage'] as { target?: { seatId?: string } } | undefined)?.target?.seatId ?? null;
    return { key: sneakAttackOutcome(state, view.seatId, view.card, registry), source: target };
  },
  lament: (state, view, registry) => {
    const source = view.data?.['source'] as string | undefined;
    return { key: lamentOutcome(state, view.seatId, source, view.card, registry), source: source ?? null };
  },
};

// Readers whose effect lands on a seat other than the judged one: the seat it lands on, if it can be told.
const AFFECTED: Record<string, (view: JudgmentView, decision: Decision) => string | undefined> = {
  'iron-cavalry': (view) => (view.data?.['step'] as { target?: { seatId?: string } } | undefined)?.target?.seatId,
  unyielding: (_view, decision) => decision.source ?? undefined,
  'sneak-attack': (_view, decision) => decision.source ?? undefined,
};

// The ids of every reader with an outcome (for the coverage spec).
export const judgmentReaderIds = (): string[] => Object.keys(READERS);

// null when the reader has no entry.
export function judgmentOutcome(state: GameState, view: JudgmentView, registry: ContentRegistry): JudgmentOutcome | null {
  const readerId = judgmentReaderId(view.reader);
  if (!Object.prototype.hasOwnProperty.call(READERS, readerId)) return null;
  const decision = READERS[readerId](state, view, registry);
  const owner = view.reader.kind === 'skill' ? view.reader.owner.seatId : view.seatId;
  const shown = judgmentPresentation(readerId, decision.key) ?? neutral;
  const affected = AFFECTED[readerId]?.(view, decision) ?? view.seatId;
  return { readerId, key: decision.key, ...shown, seats: { seat: view.seatId, owner, source: decision.source ?? null, affected } };
}
