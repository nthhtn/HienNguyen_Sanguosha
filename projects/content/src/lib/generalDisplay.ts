import { kingdomWarsGeneralRecords } from './kingdomWarsGenerals';
import { kingdomWarsSkillFor } from './kingdomWarsSkills';
import { abilityName, generalTextData, modeSkillText, type GeneralDisplayData } from './display';
import { LANDLORD_SKILLS } from './modes/landlordSkills';
import { HULAO_GATE_SKILLS } from './modes/hulaoGateSkills';
import { GENERAL_SKILLS } from './generals';
import { generalsData } from '../../data/generals';
import { skillIdOf } from './skillId';
import { skillTraits } from './skillTraits';
import { baseGeneralId, isKingdomWarsGeneralId, kingdomWarsGeneralId } from './generalIds';
import type { SkillDefinition } from 'engine';

// What a skill line takes from the definition the game plays for it: its badges, and the slot it is tied to.
const fromCode = (skill: SkillDefinition | undefined) => ({ traits: skillTraits(skill), ...(skill?.slotOnly ? { slotOnly: skill.slotOnly } : {}) });

// Presentation-facing view of a General. A Kingdom Wars skill carries `inGame`: whether the game plays it
// (as a variant or as Identity's skill). This lives apart from display.ts because it reads the skill
// registry, and the General skills import display.ts.
export function generalDisplayData(id: string, locale = 'en'): GeneralDisplayData | null {
  const text = generalTextData(id, locale);
  if (text && !isKingdomWarsGeneralId(id)) {
    const code = GENERAL_SKILLS.get(id);
    const data = generalsData[id]?.skills ?? [];
    return { ...text, skills: text.skills.map((s, i) => ({ ...s, ...fromCode(data[i] && code?.find((d) => d.id === skillIdOf(data[i].name))) })) };
  }
  if (!text) return text;
  const record = kingdomWarsGeneralRecords().find((g) => g.id === baseGeneralId(id));
  if (!record) return null;
  return {
    ...text,
    skills: text.skills.map((s, i) => {
      const skill = kingdomWarsSkillFor(record, record.skills[i]);
      return { ...s, inGame: skill !== undefined, ...fromCode(skill) };
    }),
  };
}

// A skill no General prints, gained in a mode (the Landlord's Soar and Domineer), as a General's skill line:
// its name, effect text and badges. null for any other skill.
export function modeSkillDisplayData(skillId: string, locale = 'en'): GeneralDisplayData['skills'][number] | null {
  const text = modeSkillText(skillId, locale);
  if (text === null) return null;
  return { name: abilityName(skillId, locale), text, traits: skillTraits([...LANDLORD_SKILLS, ...HULAO_GATE_SKILLS].find((s) => s.id === skillId)) };
}

// Any skill a seat gained, as a General's skill line: a mode's own skill (Soar, Asura, Reforge), else a skill some General prints
// (Lü Bu gains Horsemanship in Hulao Gate, Lord Liu Bei the Kingdom Wars Benevolence), with its name, effect text and badges in
// the language. null for an id nobody defines.
export function gainedSkillDisplayData(skillId: string, locale = 'en'): GeneralDisplayData['skills'][number] | null {
  const mode = modeSkillDisplayData(skillId, locale);
  if (mode) return mode;
  for (const [generalId, general] of Object.entries(generalsData)) {
    const index = general.skills.findIndex((s) => skillIdOf(s.name) === skillId);
    if (index >= 0) return generalDisplayData(generalId, locale)?.skills[index] ?? null;
  }
  for (const record of kingdomWarsGeneralRecords()) {
    const index = record.skills.findIndex((s) => kingdomWarsSkillFor(record, s)?.id === skillId);
    if (index >= 0) return generalDisplayData(kingdomWarsGeneralId(record.id), locale)?.skills[index] ?? null;
  }
  return null;
}
