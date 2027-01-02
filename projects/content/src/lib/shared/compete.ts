import type { CardInstance, CardShownEvent, CompeteRanks, ContentRegistry, Effect, GameState, GeneralOwner } from 'engine';
import { skillsInPlay } from 'engine';
import { handOf } from './queries';
import { ask, choiceOf, discardMoves, handZoneId, isLiving, selectionOf, skillStep, type SkillStep, used } from './skills';

// The skill that lets a seat keep the loser's competition card (Jian Yong's Ignore Formalities): whenever the seat competes,
// as the user or the target, it is asked before the cards are discarded.
export const COMPETE_KEEPER_SKILL = 'ignore-formalities';

// Competing (stage 9 spec): the user picks a hand card face down, then the
// target does; both are shown and discarded; the user wins only with a
// strictly higher rank (A is 1, K is 13), so a tie loses. Run as the owning
// skill's steps: its onStep hands every step to competeStep first, and gets
// `resultStep` with { ...data, target, won, userCard, targetCard }.
export function competeStart(state: GameState, owner: GeneralOwner, targetSeatId: string, resultStep: string, data: Record<string, unknown> = {}): Effect[] {
  // Nothing to compete with: the hand may have emptied since the skill was asked (a dying round).
  if (handOf(state, owner.seatId).length === 0) return [];
  return [
    selectionOf(state, owner, {
      of: 'cards',
      eligibleIds: handOf(state, owner.seatId).map((c) => c.instanceId),
      min: 1,
      max: 1,
      targetSeatId,
      then: { kind: 'skill-step', step: skillStep(owner, 'compete-user', { ...data, target: targetSeatId, resultStep }) },
    }),
  ];
}

const findCard = (state: GameState, id: unknown): CardInstance | undefined => state.zones.flatMap((z) => z.cards).find((c) => c.instanceId === id);
const firstPicked = (step: SkillStep) => ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
// The step's data without the selection's `picked`.
const carried = (step: SkillStep): Record<string, unknown> => {
  const { picked: _picked, ...rest } = step.data ?? {};
  return rest;
};

// The competing steps; null for any other step (the skill handles it).
export function competeStep(state: GameState, step: SkillStep, registry?: ContentRegistry): Effect[] | null {
  const { owner } = step;
  const target = step.data?.['target'] as string;
  if (step.step === 'compete-user') {
    if (!isLiving(state, target) || handOf(state, target).length === 0) return [];
    return [
      selectionOf(state, owner, {
        seatId: target,
        targetSeatId: target,
        of: 'cards',
        eligibleIds: handOf(state, target).map((c) => c.instanceId),
        min: 1,
        max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'compete-target', { ...carried(step), userCard: firstPicked(step) }) },
      }),
    ];
  }
  if (step.step === 'compete-target') {
    const userCard = findCard(state, step.data?.['userCard']);
    const targetCard = findCard(state, firstPicked(step));
    if (!userCard || !targetCard) return [];
    const shown: Effect[] = [
      { kind: 'ShowCardEffect', seatId: owner.seatId, cardInstanceId: userCard.instanceId, abilityId: owner.skillId },
      { kind: 'ShowCardEffect', seatId: target, cardInstanceId: targetCard.instanceId, abilityId: owner.skillId },
    ];
    // A side that may change its number is asked first, once both cards are shown; without one, the Compete is settled now.
    if (!registry || shiftersOf(state, [owner.seatId, target], registry).length === 0) return [...shown, ...settle(state, owner, carried(step), userCard, targetCard, registry)];
    return [...shown, skillStep(owner, COMPETE_SHOWN_STEP, { ...carried(step), targetCard: targetCard.instanceId, asked: [] })];
  }
  if (step.step === COMPETE_SHOWN_STEP) {
    const { asked, ranks, ...data } = step.data as ShownData;
    const userCard = findCard(state, data['userCard']);
    const targetCard = findCard(state, data['targetCard']);
    if (!userCard || !targetCard) return [];
    const shifter = registry && shiftersOf(state, [owner.seatId, target], registry).find((o) => !asked.includes(o.seatId));
    if (!shifter) return settle(state, owner, data, userCard, targetCard, registry, ranks);
    const next = skillStep(owner, COMPETE_SHOWN_STEP, { ...step.data, asked: [...asked, shifter.seatId] });
    return [ask(shifter, [skillStep(shifter, 'pick', { next })], [next], shifter.seatId === owner.seatId ? target : owner.seatId)];
  }
  return null;
}

// The Compete's result: who won by the cards' numbers, or by `ranks` when a skill changed one, and where the cards go.
function settle(state: GameState, owner: GeneralOwner, data: Record<string, unknown>, userCard: CardInstance, targetCard: CardInstance, registry?: ContentRegistry, ranks?: CompeteRanks): Effect[] {
  const target = data['target'] as string;
  const won = ranks ? ranks.user > ranks.target : userCard.rank > targetCard.rank;
  const both = [userCard.instanceId, targetCard.instanceId];
  // A competing seat that keeps the loser's card is asked first; declining discards both as always.
  const keeper = registry
    ? [owner.seatId, target].flatMap((id) => (isLiving(state, id) ? skillsInPlay(state, id, registry).filter((p) => p.skill.id === COMPETE_KEEPER_SKILL && p.owner.kind === 'general').map((p) => p.owner as GeneralOwner) : []))[0]
    : undefined;
  const loserCard = won ? targetCard : userCard;
  const winnerCard = won ? userCard : targetCard;
  const keep: Effect[] = keeper
    ? [
        ...discardMoves(state, [winnerCard.instanceId]),
        ...(keeper.seatId === (won ? target : owner.seatId) ? [] : [{ kind: 'MoveCardEffect' as const, cardInstanceId: loserCard.instanceId, toZoneId: handZoneId(state, keeper.seatId) }]),
      ]
    : [];
  const result = used(owner, won ? 'compete-won' : 'compete-lost', target);
  return [
    ...(keeper ? [ask(keeper, [used(keeper, 'kept'), ...keep], discardMoves(state, both))] : discardMoves(state, both)),
    ranks ? ({ ...result, ranks } as Effect) : result,
    skillStep(owner, data['resultStep'] as string, { ...data, won, userCard: userCard.instanceId, targetCard: targetCard.instanceId }),
  ];
}

// ── A changed number ───────────────────────────────────────────────────────
// A skill with the modifier `competeShift` may change the number of its owner's Compete card (Eagle's Flight). With such a
// skill on a side, the result waits at COMPETE_SHOWN_STEP of the competing skill: each side that has one is asked in turn,
// the user first, and the numbers changed so far are carried in the step.
const COMPETE_SHOWN_STEP = 'compete-shown';
interface ShownData extends Record<string, unknown> {
  asked: string[];
  ranks?: CompeteRanks;
}

// Each living side's first skill that may change its number, hidden Generals included: the ask reveals them.
function shiftersOf(state: GameState, seatIds: string[], registry: ContentRegistry): GeneralOwner[] {
  return seatIds.flatMap((id) => {
    const held = isLiving(state, id) ? skillsInPlay(state, id, registry).find((p) => p.skill.modifiers?.competeShift && p.owner.kind === 'general') : undefined;
    return held ? [held.owner as GeneralOwner] : [];
  });
}

const RANKS = { lowest: 1, highest: 13 };
/** Raising or lowering, by option id. */
export const COMPETE_SHIFTS = { 'rank-up': 1, 'rank-down': -1 } as const;
export type CompeteShift = keyof typeof COMPETE_SHIFTS;

// The `pick` step of a skill that changes its owner's number by `by`: raise or lower it, between 1 and 13, then the Compete
// goes on. The numbers are carried only once one differs from its card.
export function shiftStep(state: GameState, step: SkillStep, by: number): Effect[] {
  const { owner } = step;
  const next = step.data?.['next'] as SkillStep;
  const asked = competeIn(state, next);
  if (!asked) return [];
  const side = next.owner.seatId === owner.seatId ? 'user' : 'target';
  const before: CompeteRanks = { user: asked.user.rank, target: asked.target.rank };
  const option = (id: CompeteShift, text: string) => {
    const ranks = { ...before, [side]: shiftedRank(before[side], id, by) };
    const changed = ranks.user !== asked.user.card.rank || ranks.target !== asked.target.card.rank;
    return { id, shows: { kind: 'label' as const, text }, effects: [used(owner), { ...next, data: { ...next.data, ...(changed ? { ranks } : {}) } }] };
  };
  return [choiceOf(state, owner, { verb: 'pick', targetSeatId: asked[side === 'user' ? 'target' : 'user'].seatId, options: [option('rank-up', `Raise by ${by}`), option('rank-down', `Lower by ${by}`)] })];
}

/** The number `rank` becomes. */
export const shiftedRank = (rank: number, shift: CompeteShift, by: number) => Math.min(RANKS.highest, Math.max(RANKS.lowest, rank + COMPETE_SHIFTS[shift] * by));

export interface CompeteSide {
  seatId: string;
  card: CardInstance;
  // What its card counts as so far.
  rank: number;
}
export interface CompeteAsked {
  user: CompeteSide;
  target: CompeteSide;
}

// Both sides of the Compete waiting at `step`. The cards are read off the log: both were shown, so any seat's view has them.
function competeIn(state: GameState, step: SkillStep): CompeteAsked | null {
  const { userCard, targetCard, target, ranks } = step.data as ShownData;
  const shown = (id: unknown) => [...state.log].reverse().find((e): e is CardShownEvent => e.kind === 'CardShownEvent' && e.card.instanceId === id)?.card;
  const [mine, theirs] = [shown(userCard), shown(targetCard)];
  if (!mine || !theirs) return null;
  return { user: { seatId: step.owner.seatId, card: mine, rank: ranks?.user ?? mine.rank }, target: { seatId: target as string, card: theirs, rank: ranks?.target ?? theirs.rank } };
}

/** The Compete whose number the pending choice may change (the ask, or the pick after it); null for any other choice. */
export function competeAsked(state: GameState): CompeteAsked | null {
  const choice = state.pendingChoice;
  const waiting = choice?.options.flatMap((o) => o.effects as Effect[]).find((e): e is SkillStep => e.kind === 'SkillStepEffect' && e.step === COMPETE_SHOWN_STEP);
  const sides = waiting ? competeIn(state, waiting) : null;
  if (!sides) return null;
  // Each side changes its number once, so the chooser's is still its card's, whatever the option read here would make it.
  const own = (side: CompeteSide): CompeteSide => (side.seatId === choice!.seatId ? { ...side, rank: side.card.rank } : side);
  return { user: own(sides.user), target: own(sides.target) };
}
