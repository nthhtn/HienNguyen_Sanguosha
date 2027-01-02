import type { RoomListItem } from 'protocol';
import { englishTranslator, type Translator } from '../i18n/translator';

// The status column of the Rooms list.
export function roomStatusLabel(room: RoomListItem, tr: Translator = englishTranslator): string {
  if (room.status === 'playing') return tr('rooms.status.playing');
  return room.memberCount >= room.capacity ? tr('rooms.status.full') : tr('rooms.status.waiting');
}

// Whether to enable Join. The server decides for real when asked.
export function canJoin(room: RoomListItem): boolean {
  return room.status === 'lobby' && room.memberCount < room.capacity;
}

// The name column of the Rooms list: the host, or Play vs Bots for your solo room.
export function roomTitle(room: RoomListItem, tr: Translator = englishTranslator): string {
  return room.visibility === 'solo' ? tr('setup.mode.bots') : (room.hostName ?? tr('rooms.defaultTitle'));
}

// "last-stand" and "extra_pack" read as "Last Stand" and "Extra Pack": an id never reaches the screen as it is.
function titleCaseId(id: string): string {
  return id
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// The game mode of a room: Guozhan, Identity, Landlord, Hulao Gate.
export function roomModeLabel(modeId: string, tr: Translator = englishTranslator): string {
  if (modeId === 'guozhan') return tr('roomMode.guozhan');
  if (modeId === 'identity') return tr('roomMode.identity');
  if (modeId === 'landlord') return tr('roomMode.landlord');
  if (modeId === 'hulao-gate') return tr('roomMode.hulaoGate');
  return titleCaseId(modeId);
}

// A room's setup in one line: the mode and, when it says more, the base pack (Guozhan · Kingdom Wars; just
// Identity when the pack carries the mode's own name), then each add-on pack (Identity + OKF).
export function roomSetupLabel(room: { modeId: string; contentPackIds: readonly string[] }, tr: Translator = englishTranslator): string {
  const mode = roomModeLabel(room.modeId, tr);
  const [pack, ...addOns] = room.contentPackIds.map((id) => roomPackLabel(id, tr));
  const base = pack === undefined || pack === mode ? mode : `${mode} · ${pack}`;
  return [base, ...addOns].join(' + ');
}

// A content pack of a room: Kingdom Wars, Identity.
export function roomPackLabel(packId: string, tr: Translator = englishTranslator): string {
  if (packId === 'kingdomWars') return tr('roomPack.kingdomWars');
  if (packId === 'identity') return tr('roomPack.identity');
  if (packId === 'okf') return tr('roomPack.okf');
  if (packId === 'god') return tr('roomPack.god');
  if (packId === 'strategicAdvantage') return tr('roomPack.strategicAdvantage');
  if (packId === 'formation') return tr('roomPack.formation');
  if (packId === 'momentum') return tr('roomPack.momentum');
  return titleCaseId(packId);
}
