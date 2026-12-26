import type { Action, ContentRegistry, GameState, PendingChoice, PendingSelection, Seat } from 'engine';
import type { TargetRanker } from '../helpers';

type RespondAction = Extract<Action, { kind: 'RespondAction' }>;

// What a rule sees when the bot asks it. `legal` is the engine's offers with target templates filled by
// `fillPick`; `offered` is the engine's offers as given, templates unfilled.
export interface BotRuleContext {
  view: GameState;
  me: Seat;
  legal: Action[];
  offered: Action[];
  registry: ContentRegistry;
  rank: TargetRanker;
  // Hand cards beyond the hand limit, which the Discard Phase would throw away (0 unless `noWaste`). Rule D1.
  surplus: number;
  // A General's table value, from the policy's per-deck tables (rule R5).
  generalValue: (generalId: string) => number;
}

// One piece of bot knowledge about a card or skill, keyed by its id in a BotRuleRegistry. Every hook is optional;
// a rule fills in only the decisions it has an opinion on, and returns undefined to leave the rest to the ladder.
export interface BotRule {
  id: string;
  // A Play Phase action: tried before the general equip rule, early or late in the ladder, or last, when nothing else
  // is left to do (it ends the phase).
  play?: { when: 'equip' | 'early' | 'late' | 'last'; pick(ctx: BotRuleContext): Action | undefined };
  // Whether to use an optional ability when asked.
  wantsToUse?(ctx: BotRuleContext, choice: PendingChoice): boolean;
  // The cards or seats to pick for a selection, or 'cancel'.
  select?(ctx: BotRuleContext, selection: PendingSelection): string[] | 'cancel' | undefined;
  // The option to take in a choice.
  choose?(ctx: BotRuleContext, choice: PendingChoice): string | undefined;
  // The response to give in a response window.
  answer?(ctx: BotRuleContext, answers: RespondAction[]): RespondAction | undefined;
}

export type BotRuleRegistry = ReadonlyMap<string, BotRule>;

// Builds a registry in insertion order; a repeated id is a bug, not an override.
export function botRules(rules: BotRule[]): BotRuleRegistry {
  const map = new Map<string, BotRule>();
  for (const rule of rules) {
    if (map.has(rule.id)) throw new Error(`Duplicate bot rule "${rule.id}"`);
    map.set(rule.id, rule);
  }
  return map;
}

// The optional rule set on a rule-based policy; null leaves the policy exactly as it was before the registry.
export interface BotFeatures {
  rules: BotRuleRegistry | null;
  // Whether the bot reads the table: forces, a leading force and temporary alliances (Part 2).
  tableReading: boolean;
  // Whether the bot avoids wasted plays and wasted stops (Part 3).
  noWaste: boolean;
  // Whether the bot decides to answer a hit or take it, and refuses losing Duels (rule C); only with `noWaste`.
  answerRule: boolean;
  // How an Identity bot reads hidden roles: by weighing role deals; absent, by the older loyalty score.
  roleReading?: 'deals';
}

export const NO_FEATURES: BotFeatures = { rules: null, tableReading: false, noWaste: false, answerRule: false };
