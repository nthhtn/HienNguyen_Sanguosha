import { makeEquipmentCard } from './index';

// The Strategic Advantage weapons. Each is a different card from the standard one of the same name.

// Green Dragon Blade (compulsory): the targets of its wearer's Sha cannot reveal Generals until that Sha has resolved
// (shaAt in cards/sha.ts reads the modifier).
export const strategicGreenDragonBladeCard = makeEquipmentCard('strategic-green-dragon-blade', 'Green Dragon Blade', 'weapon', 3, {
  abilities: { modifiers: { shaBlocksReveals: true } },
});
