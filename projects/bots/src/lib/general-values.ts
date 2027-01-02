import { baseGeneralId, pairKey } from 'content';
import { lordVersionOf, pairHpSum } from 'engine';
import type { Action, ContentRegistry, GeneralSlot } from 'engine';
import { GENERAL_VALUES } from './general-values.data';
import { KINGDOM_WARS_PAIR_BONUSES, KINGDOM_WARS_VALUES } from './general-values.kingdom-wars.data';

type Choice = Extract<Action, { kind: 'ChooseGeneralsAction' }>;

// Max HP only breaks ties between pairs the table rates equally.
export const HP_TIEBREAK = 0.0001;

// The tables are generated into their own files so regenerating them never touches this code.
export { GENERAL_VALUES };

// One deck's table: values by full General id, the extra lift of a pair by `pairKey`, and what a General is
// worth in one slot where that differs.
export interface DeckTable {
  values: Readonly<Record<string, number>>;
  pairBonuses: Readonly<Record<string, number>>;
  slotValues?: Readonly<Record<string, { main?: number; deputy?: number }>>;
}

// The tables a policy picks Generals by: the Identity table (by base id), and a Kingdom Wars table or none.
export interface PickTables {
  identity: Readonly<Record<string, number>>;
  kingdomWars: DeckTable | null;
}

// The Lord Generals: Never dealt, so the fit has none. PROVISIONAL, made by hand: Lord Liu Bei's is Liu Bei's fitted value (-0.016)
// plus how much more often his seat won as the Lord than in the same deal without the Lord General (0.186: The mean of 0.247, 0.193
// and 0.117 at 4, 6 and 8 seats, 300 pairs of rule-based games each). Measure again when the bots or the fitted table change.
const LORD_VALUES: Readonly<Record<string, number>> = { 'kingdomWars:lord-liu-bei': 0.17 };

// PROVISIONAL, made by hand: Dong Zhuo has Brutality only as Main General, and Sun Ce Fallen Soul only as Deputy. The pack's Generals are not in the fit yet.
const SLOT_VALUES: DeckTable['slotValues'] = { 'kingdomWars:dong-zhuo': { main: 0.05 }, 'kingdomWars:sun-ce': { deputy: 0.05 } };

export const KINGDOM_WARS_TABLE: DeckTable = { values: { ...KINGDOM_WARS_VALUES, ...LORD_VALUES }, pairBonuses: KINGDOM_WARS_PAIR_BONUSES, slotValues: SLOT_VALUES };

const KINGDOM_WARS_PREFIX = 'kingdomWars:';

// A plain record is the Identity table alone, read by base id for every deck (the frozen behaviour).
export function pickTablesOf(v: Readonly<Record<string, number>> | PickTables): PickTables {
  return 'identity' in v && 'kingdomWars' in v && typeof v.identity === 'object' ? (v as PickTables) : { identity: v as Readonly<Record<string, number>>, kingdomWars: null };
}

// Rule R5: a `kingdomWars:` id reads the Kingdom Wars table by full id when there is one; any other id reads
// the Identity table by base id. Absent ids count 0. With a `slot`, a Kingdom Wars value for that slot wins.
export function generalValueIn(tables: PickTables, generalId: string, slot?: GeneralSlot): number {
  const deck = tables.kingdomWars;
  if (deck && generalId.startsWith(KINGDOM_WARS_PREFIX)) return (slot ? deck.slotValues?.[generalId]?.[slot] : undefined) ?? deck.values[generalId] ?? 0;
  return tables.identity[baseGeneralId(generalId)] ?? 0;
}

// The HP a choice is ranked by: the pair's sum before halving, or a lone General's printed HP.
export function choiceHp(registry: ContentRegistry, choice: Choice): number {
  const main = registry.generals.get(choice.mainId);
  const deputy = registry.generals.get(choice.deputyId ?? '');
  return main && deputy ? pairHpSum(main, deputy) : (main?.maxHp ?? 0);
}

// Rule R5: value(main) + value(deputy) + the pair's bonus (Kingdom Wars pairs only) + the max HP tiebreak. With a Kingdom Wars
// table, a Main General whose Lord version is in the game (`addOnPackIds`) is worth that Lord, as a bot always becomes him, or himself
// while the table has no value for the Lord.
export function pairScore(tables: Readonly<Record<string, number>> | PickTables, registry: ContentRegistry, choice: Choice, addOnPackIds: readonly string[] = []): number {
  const t = pickTablesOf(tables);
  // Guozhan choices always carry a Deputy; a one-General choice (a later mode) scores the Main alone.
  const deputyId = choice.deputyId ?? '';
  const bothKw = choice.mainId.startsWith(KINGDOM_WARS_PREFIX) && deputyId.startsWith(KINGDOM_WARS_PREFIX);
  const bonus = t.kingdomWars && bothKw ? (t.kingdomWars.pairBonuses[pairKey(choice.mainId, deputyId)] ?? 0) : 0;
  const lordId = t.kingdomWars ? lordVersionOf(choice.mainId, registry, addOnPackIds) : null;
  const hasLordValue = lordId !== null && (t.kingdomWars?.values[lordId] ?? t.kingdomWars?.slotValues?.[lordId]?.main) !== undefined;
  return generalValueIn(t, hasLordValue ? lordId : choice.mainId, 'main') + generalValueIn(t, deputyId, 'deputy') + bonus + HP_TIEBREAK * choiceHp(registry, choice);
}

// The highest-scoring choice; the first one on a tie.
export function bestPair(tables: Readonly<Record<string, number>> | PickTables, registry: ContentRegistry, choices: Choice[], addOnPackIds: readonly string[] = []): Choice {
  const t = pickTablesOf(tables);
  return choices.reduce((best, c) => (pairScore(t, registry, c, addOnPackIds) > pairScore(t, registry, best, addOnPackIds) ? c : best));
}
