import { BASE_GENERAL_IDS, FIRE_GENERAL_IDS, FOREST_GENERAL_IDS, generalDisplayData, generalSkinUrl, kingdomWarsGeneralId, kingdomWarsGeneralIds, MOUNTAIN_GENERAL_IDS, WIND_GENERAL_IDS } from 'content';
import type { AdminGeneralNames } from 'protocol';

let cached: AdminGeneralNames['names'] | null = null;

// The name and the classic portrait URL of every General the game can deal, in English and Vietnamese, by the id a seat result stores: an Identity
// General under its own id, a Kingdom Wars General under its `kingdomWars:` id. Computed once.
export function generalNames(): AdminGeneralNames['names'] {
  if (cached) return cached;
  const ids = [...BASE_GENERAL_IDS, ...WIND_GENERAL_IDS, ...FIRE_GENERAL_IDS, ...FOREST_GENERAL_IDS, ...MOUNTAIN_GENERAL_IDS, ...kingdomWarsGeneralIds().map(kingdomWarsGeneralId)];
  const names: AdminGeneralNames['names'] = {};
  for (const id of ids) {
    const en = generalDisplayData(id, 'en')?.name;
    // generalSkinUrl defaults to the classic art set: the admin dashboard never picks another.
    if (en) names[id] = { en, vi: generalDisplayData(id, 'vi')?.name ?? en, image: generalSkinUrl(id) };
  }
  return (cached = names);
}
