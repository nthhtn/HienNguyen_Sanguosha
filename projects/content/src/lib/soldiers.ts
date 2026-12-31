import type { GeneralDefinition } from 'engine';
import { kingdomWarsGeneralId } from './generalIds';

// A Soldier stands in for a General removed from play: no skills, and one for each Kingdom and gender. It is never
// dealt, listed or offered. HP 0 is deliberate: a reader that forgets the removed General shows up as wrong HP.
type SoldierKingdom = 'Wei' | 'Shu' | 'Wu' | 'Qun';
type Gender = NonNullable<GeneralDefinition['gender']>;

const soldierId = (kingdom: GeneralDefinition['kingdom'], gender: Gender): string => kingdomWarsGeneralId(`soldier-${kingdom.toLowerCase()}-${gender}`);

export const SOLDIERS: readonly GeneralDefinition[] = (['Wei', 'Shu', 'Wu', 'Qun'] satisfies SoldierKingdom[]).flatMap((kingdom) =>
  (['male', 'female'] satisfies Gender[]).map((gender): GeneralDefinition => ({ id: soldierId(kingdom, gender), kingdom, gender, maxHp: 0, soldier: true, skills: [] })),
);

// The Soldier who replaces a General: same Kingdom and gender (male when the General has none).
export function soldierIdFor(general: Pick<GeneralDefinition, 'kingdom' | 'gender'>): string {
  return soldierId(general.kingdom, general.gender ?? 'male');
}

const NAMES: Record<string, string> = { en: 'Soldier', vi: 'Binh sĩ' };
const IDS = new Set(SOLDIERS.map((s) => s.id));

// A Soldier's name in the language (English when it has none); null for any other General id.
export function soldierName(id: string, locale = 'en'): string | null {
  return IDS.has(id) ? (NAMES[locale] ?? NAMES['en']) : null;
}
