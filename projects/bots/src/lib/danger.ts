import { baseGeneralId, skillDanger, strengthenedSkillIds } from 'content';
import type { SkillDanger } from 'content';
import { lostSkill, slotSkills } from 'engine';
import type { ContentRegistry, GameState, GeneralSlot, Seat } from 'engine';
import { GENERAL_VALUES } from './general-values';

const WEIGHT: Record<SkillDanger, number> = { high: 2, medium: 1, low: 0 };
// How many points one unit of the measured General value is worth next to the hand ratings.
const VALUE_SCALE = 10;

// The seat that holds the General rated, and the view the bot has of the game.
export interface DangerHolder {
  view: GameState;
  seat: Seat;
}

// Rule 4: a General's danger = its highest skill rating weight (Identity's Lord skills are not rated; an unrated skill
// counts 0) + 10 x its value in the General value table (by base id; absent counts 0; a Lord General has the value of
// the General it replaces). With a `slot`, only the skills it has there count. With its `holder` too, a skill the seat
// has lost does not count, and one in its stronger version weighs one step more, up to high.
export function generalDanger(generalId: string, registry: ContentRegistry, slot?: GeneralSlot, holder?: DangerHolder): number {
  const general = registry.generals.get(generalId);
  const skills = slot ? slotSkills(general, slot) : (general?.skills ?? []);
  const stronger = holder ? strengthenedSkillIds(holder.view, holder.seat.id, registry) : [];
  const weight = skills.reduce((max, s) => {
    const rating = s.lord || (slot && holder && lostSkill(holder.seat, slot, s.id)) ? undefined : skillDanger(s.id);
    return Math.max(max, rating ? Math.min(WEIGHT.high, WEIGHT[rating] + (stronger.includes(s.id) ? 1 : 0)) : 0);
  }, 0);
  return weight + VALUE_SCALE * (GENERAL_VALUES[baseGeneralId(general?.lordOf ?? generalId)] ?? 0);
}

// How the table functions (seatDanger) rate one General of a seat.
export type DangerRating = (generalId: string, slot?: GeneralSlot, holder?: DangerHolder) => number;

export function dangerOf(registry: ContentRegistry): DangerRating {
  return (generalId, slot, holder) => generalDanger(generalId, registry, slot, holder);
}
