import type { GeneralDefinition, SkillDefinition } from '../registry/types';

export type GeneralSlot = 'main' | 'deputy';

/** The skills a General has in `slot`: its printed ones, less those tied to the other slot. */
export function slotSkills(general: Pick<GeneralDefinition, 'skills'> | undefined, slot: GeneralSlot): SkillDefinition[] {
  return general?.skills.filter((skill) => !skill.slotOnly || skill.slotOnly === slot) ?? [];
}
