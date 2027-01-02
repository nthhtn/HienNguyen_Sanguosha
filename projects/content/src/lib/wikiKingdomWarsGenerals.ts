import { kingdomWarsDifferenceNote, kingdomWarsGeneralRecords, type KingdomWarsGeneralRecord, type KingdomWarsGeneralSkillRecord } from './kingdomWarsGenerals';
import { kingdomWarsSkillFor, hasKingdomWarsVariant } from './kingdomWarsSkills';
import { PACKS } from './modes/registry';
import { KINGDOM_WARS_PACKS, skillTraits, splitIntoTabs, type SkillTrait, type WikiPack, type WikiTab } from './wiki';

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
  // The add-on pack the General belongs to, or 'Base' for one of the Kingdom Wars deck itself.
  expansion: Extract<WikiPack, 'Base' | 'StrategicAdvantage' | 'Formation' | 'Momentum'>;
  skills: WikiKingdomWarsSkill[];
  partners: string[];
  // How the General differs from Identity's. Kept as data; the Wiki does not show it.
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

// The order of the records, as in the Identity Wiki: By Kingdom, the base deck first and then the add-on packs in the order
// `PACKS` lists them. Within each of those, a Lord General comes first, then by name.
type Ordered = Pick<KingdomWarsGeneralRecord, 'force' | 'pack' | 'lordOf' | 'name'>;
const PACK_IDS = Object.keys(PACKS);
const packRank = (rec: Ordered) => (rec.pack === undefined ? -1 : PACK_IDS.indexOf(rec.pack));
const lordRank = (rec: Ordered) => (rec.lordOf ? 0 : 1);
export function byWikiOrder(a: Ordered, b: Ordered): number {
  return KINGDOM_ORDER.indexOf(KINGDOMS[a.force]) - KINGDOM_ORDER.indexOf(KINGDOMS[b.force]) || packRank(a) - packRank(b) || lordRank(a) - lordRank(b) || a.name.localeCompare(b.name);
}

// `addOnPackIds` are the add-on packs the build shows (`libraryAddOnPackIds`).
export function wikiKingdomWarsGenerals(addOnPackIds: readonly string[] = []): WikiKingdomWarsGeneral[] {
  return recordsShown(kingdomWarsGeneralRecords(), addOnPackIds)
    .sort(byWikiOrder)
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
        expansion: rec.pack === undefined ? 'Base' : KINGDOM_WARS_PACKS[rec.pack],
        skills,
        partners: rec.synergisticPartners,
        differenceNote: kingdomWarsDifferenceNote(rec.id),
        lordOf: rec.lordOf ?? null,
        skillsWorking: skills.length > 0 && skills.every((s) => s.status !== 'missing'),
      };
    });
}

export function wikiKingdomWarsGeneralTabs(addOnPackIds: readonly string[] = []): WikiTab<WikiKingdomWarsGeneral>[] {
  return splitIntoTabs(
    wikiKingdomWarsGenerals(addOnPackIds),
    KINGDOM_ORDER.map((k) => ({ key: k.toLowerCase(), label: k, holds: (g: WikiKingdomWarsGeneral) => g.kingdom === k })),
  );
}
