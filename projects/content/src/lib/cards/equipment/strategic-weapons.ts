import { makeEquipmentCard } from './index';

// The Strategic Advantage weapons. Each is a different card from the standard one of the same name.

// Green Dragon Blade (compulsory): the targets of its wearer's Sha cannot reveal Generals until that Sha has resolved
// (shaAt in cards/sha.ts reads the modifier).
export const strategicGreenDragonBladeCard = makeEquipmentCard('strategic-green-dragon-blade', 'Green Dragon Blade', 'weapon', 3, {
  abilities: { modifiers: { shaBlocksReveals: true } },
});

// Sky Scorcher: its wearer's Sha may take any number of targets whose Kingdoms all differ, a player with none shown always
// among them. Once a target dodges it, it has no effect on those it has not reached (`targetPick` and shaAt in cards/sha.ts).
export const strategicSkyScorcherCard = makeEquipmentCard('strategic-sky-scorcher', 'Sky Scorcher', 'weapon', 4, {
  abilities: { modifiers: { shaDistinctKingdoms: true } },
});
