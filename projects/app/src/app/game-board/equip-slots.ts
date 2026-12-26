import { CardInstance, EQUIP_SLOTS, EquipSlot, Seat } from 'engine';
import { equipSlotOf } from 'content';
import type { MessageKey } from '../i18n/messages';
import type { Translator } from '../i18n/translator';
import { cardIdDisplayName } from '../labels';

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

// The Treasure among a seat's worn cards.
export const wornTreasure = (equipment: readonly CardInstance[]): CardInstance | undefined => equipment.find((c) => equipSlotOf(c.definitionId) === 'treasure');

// The name of the Treasure cards lie under; the slot's own word when it is not worn (any more).
export function treasureName(treasure: CardInstance | null | undefined, tr: Translator): string {
  return treasure ? cardIdDisplayName(treasure.definitionId, tr) : tr(SLOT_ICONS.treasure.label);
}

// "3 cards under Wooden Ox", by the Treasure among a seat's worn cards.
export function underCountText(n: number, equipment: readonly CardInstance[], tr: Translator): string {
  return tr(n === 1 ? 'seat.underCount.one' : 'seat.underCount', { n, treasure: treasureName(wornTreasure(equipment), tr) });
}
