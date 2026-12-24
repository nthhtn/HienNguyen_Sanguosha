import { EQUIP_SLOTS, EquipSlot, Seat } from 'engine';
import type { MessageKey } from '../i18n/messages';

export const SLOT_ICONS: Record<EquipSlot, { label: MessageKey; icon: string }> = {
  weapon: { label: 'slot.weapon', icon: 'gavel' },
  armor: { label: 'slot.armor', icon: 'shield' },
  defensiveMount: { label: 'slot.defensiveMount', icon: 'add' },
  offensiveMount: { label: 'slot.offensiveMount', icon: 'remove' },
  treasure: { label: 'slot.treasure', icon: 'diamond' },
};

// The slots a seat's board shows: the Treasure only where the game gave the seat a pile under one.
export function shownSlots(seat: Seat): EquipSlot[] {
  return EQUIP_SLOTS.filter((slot) => slot !== 'treasure' || !!seat.underTreasure);
}
