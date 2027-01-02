import type { SkillDefinition } from 'engine';
import { HULAO_GATE_SKILLS } from '../modes/hulaoGateSkills';
import { LANDLORD_SKILLS } from '../modes/landlordSkills';
import { KINGDOM_WARS_QUN_GAINED_SKILLS } from './kingdom-wars-qun';
import { KINGDOM_WARS_SHU_GAINED_SKILLS } from './kingdom-wars-shu';

// Every skill no General prints: a mode gives it (the Landlord's Soar and Domineer; Hulao Gate's four), or another skill does in
// play (Brutality gives Collapse, Save the Heir gives Bold Resolve). They are in ContentRegistry.skills, and their name and text in MODE_SKILL_NAMES and
// MODE_SKILL_TEXTS (display.ts). A new force file with one is one import and one spread.
export const GAINED_ONLY_SKILLS: readonly SkillDefinition[] = [...LANDLORD_SKILLS, ...HULAO_GATE_SKILLS, ...KINGDOM_WARS_QUN_GAINED_SKILLS, ...KINGDOM_WARS_SHU_GAINED_SKILLS];
