import { combinedMaxHp } from '../domain/factories';
import type { GeneralDefinition, SkillDefinition } from '../registry/types';

export type GeneralSlot = 'main' | 'deputy';

/** The skills a General has in `slot`: its printed ones, less those tied to the other slot. */
export function slotSkills(general: Pick<GeneralDefinition, 'skills'> | undefined, slot: GeneralSlot): SkillDefinition[] {
  return general?.skills.filter((skill) => !skill.slotOnly || skill.slotOnly === slot) ?? [];
}

type HpGeneral = Pick<GeneralDefinition, 'maxHp' | 'skills'>;

/** A General's HP in `slot` before halving: the printed value, 1 lower if a skill of that slot costs half an HP. */
export function slotHp(general: HpGeneral, slot: GeneralSlot): number {
  return general.maxHp - (slotSkills(general, slot).some((skill) => skill.halfHpCost) ? 1 : 0);
}

/** Main and Deputy added: odd means half an HP is rounded away. */
export function pairHpSum(main: HpGeneral, deputy: HpGeneral): number {
  return slotHp(main, 'main') + slotHp(deputy, 'deputy');
}

/** A seat's max HP: the sum halved, rounded down. */
export function pairMaxHp(main: HpGeneral, deputy: HpGeneral): number {
  return combinedMaxHp(slotHp(main, 'main'), slotHp(deputy, 'deputy'));
}
