import { kingdomWarsDifferenceNote, kingdomWarsGeneralRecords, type KingdomWarsGeneralRecord, type KingdomWarsGeneralSkillRecord } from './kingdomWarsGenerals';
import { kingdomWarsSkillFor, hasKingdomWarsVariant } from './kingdomWarsSkills';
import { skillTraits, splitIntoTabs, type SkillTrait, type WikiTab } from './wiki';

// Whether the game can play a Kingdom Wars skill: as its own variant ("worksAsKingdomWars"), as Identity's
// version when the rules are the same ("worksAsIdentity"), or not yet ("missing").
export type KingdomWarsSkillStatus = 'worksAsIdentity' | 'worksAsKingdomWars' | 'missing';

export interface WikiKingdomWarsSkill {
  name: string;
  nameZh: string | null;
  text: string;
  traits: SkillTrait[];
  status: KingdomWarsSkillStatus;
}

export interface WikiKingdomWarsGeneral {
  id: string;
  name: string;
  nameZh: string | null;
  title: string | null;
  kingdom: 'Wei' | 'Shu' | 'Wu' | 'Qun';
  maxHp: number;
  gender: 'male' | 'female';
  skills: WikiKingdomWarsSkill[];
  partners: string[];
  differenceNote: string | null;
  // A Lord General: the id of the record it is the Lord version of.
  lordOf: string | null;
  // Every skill is wired into the game (and there is at least one).
  skillsWorking: boolean;
}

export function kingdomWarsSkillStatus(record: KingdomWarsGeneralRecord, skill: KingdomWarsGeneralSkillRecord): KingdomWarsSkillStatus {
  if (!kingdomWarsSkillFor(record, skill)) return 'missing';
  return hasKingdomWarsVariant(record, skill) ? 'worksAsKingdomWars' : 'worksAsIdentity';
}

const KINGDOMS: Record<KingdomWarsGeneralRecord['force'], WikiKingdomWarsGeneral['kingdom']> = { wei: 'Wei', shu: 'Shu', wu: 'Wu', qun: 'Qun' };
const KINGDOM_ORDER: readonly WikiKingdomWarsGeneral['kingdom'][] = ['Wei', 'Shu', 'Wu', 'Qun'];

// The records a build shows: the base deck's, and those of the add-on packs in `addOnPackIds`.
export function recordsShown(records: readonly KingdomWarsGeneralRecord[], addOnPackIds: readonly string[]): KingdomWarsGeneralRecord[] {
  return records.filter((rec) => rec.pack === undefined || addOnPackIds.includes(rec.pack));
}

// `addOnPackIds` are the add-on packs the build shows (`libraryAddOnPackIds`).
export function wikiKingdomWarsGenerals(addOnPackIds: readonly string[] = []): WikiKingdomWarsGeneral[] {
  return recordsShown(kingdomWarsGeneralRecords(), addOnPackIds)
    .map((rec): WikiKingdomWarsGeneral => {
      const skills = rec.skills.map((s) => ({ name: s.name, nameZh: s.nameZh ?? null, text: s.text, traits: skillTraits(kingdomWarsSkillFor(rec, s)), status: kingdomWarsSkillStatus(rec, s) }));
      return {
        id: rec.id,
        name: rec.name,
        nameZh: rec.nameZh ?? null,
        title: rec.title ?? null,
        kingdom: KINGDOMS[rec.force],
        maxHp: rec.maxHp,
        gender: rec.gender,
        skills,
        partners: rec.synergisticPartners,
        differenceNote: kingdomWarsDifferenceNote(rec.id),
        lordOf: rec.lordOf ?? null,
        skillsWorking: skills.length > 0 && skills.every((s) => s.status !== 'missing'),
      };
    })
    .sort((a, b) => KINGDOM_ORDER.indexOf(a.kingdom) - KINGDOM_ORDER.indexOf(b.kingdom) || a.name.localeCompare(b.name));
}

export function wikiKingdomWarsGeneralTabs(addOnPackIds: readonly string[] = []): WikiTab<WikiKingdomWarsGeneral>[] {
  return splitIntoTabs(
    wikiKingdomWarsGenerals(addOnPackIds),
    KINGDOM_ORDER.map((k) => ({ key: k.toLowerCase(), label: k, holds: (g: WikiKingdomWarsGeneral) => g.kingdom === k })),
  );
}
