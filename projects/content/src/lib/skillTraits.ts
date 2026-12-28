import type { SkillDefinition } from 'engine';

// What a badge next to a skill name says: Main-Only or Deputy-Only (slotOnly), Formation Skill, then (an awakening skill is compulsory by nature, so it shows only Awakened Ability): Locked (compulsory), Awakened Ability, Limited (once per game) or Once Per Turn.
export type SkillTrait = 'mainOnly' | 'deputyOnly' | 'formation' | 'locked' | 'awakened' | 'limited' | 'oncePerTurn';

// The traits the game's code gives a skill, in the order the Wiki shows the badges. None when the game has no code for it.
export function skillTraits(skill: SkillDefinition | undefined): SkillTrait[] {
  if (!skill) return [];
  return [
    skill.slotOnly === 'main' ? 'mainOnly' : null,
    skill.slotOnly === 'deputy' ? 'deputyOnly' : null,
    skill.formation ? 'formation' : null,
    skill.compulsory && !skill.awakening ? 'locked' : null,
    skill.awakening ? 'awakened' : null,
    skill.limited ? 'limited' : null,
    skill.active?.usesPerTurn === 1 ? 'oncePerTurn' : null,
  ].filter((t): t is SkillTrait => t !== null);
}
