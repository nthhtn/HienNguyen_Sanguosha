import type { Static } from '@sinclair/typebox';
import type { GameRules } from 'engine';
import type { LastGame } from './game';
import type { CreateRoomBodySchema, JoinRoomBodySchema, RoomRulesSchema } from './schemas/rooms';

export type RoomVisibility = 'open' | 'solo';
export type RoomStatus = 'lobby' | 'playing' | 'closed';
export type MemberKind = 'human' | 'bot';

export type CreateRoomBody = Static<typeof CreateRoomBodySchema>;
// The rules a host can change, as the server takes them.
export type RoomRules = Static<typeof RoomRulesSchema>;
// Who plays the Landlord in a Landlord room: the host, or a seat drawn at random.
export type LandlordChoice = NonNullable<RoomRules['landlord']>;
// The rules a room record keeps: the engine's, plus the Landlord choice the server turns into `landlordSeatId` at game start.
export type RoomStoredRules = GameRules & { landlord?: LandlordChoice };
export type JoinRoomBody = Static<typeof JoinRoomBodySchema>;

// How many seats a room may have. The server decides; clients only offer it.
export interface SeatLimits {
  min: number;
  max: number;
}

// A game mode this server hosts, with the content packs a room may pick for it.
export interface ModeOffer {
  id: string;
  // Single General (one General per player) or Dual General (a Main and a Deputy); the mode picker badges each mode with it.
  style: 'single' | 'dual';
  // `addOn`: an add-on pack, ticked beside the base pack instead of chosen in place of it.
  packs: { id: string; developmentOnly: boolean; addOn?: boolean }[];
  defaultPackId: string;
  developmentOnly: boolean;
  seatLimits: SeatLimits;
}

export interface RoomMemberView {
  playerId: string;
  name: string;
  // A bot's name id: clients show its name in their own language. Absent for a person and for old bots.
  botNameId?: string;
  kind: MemberKind;
  // The member's lobby side (a mode's side id); null when the mode has none.
  side: string | null;
  // The seat this member plays in the running game; null in the lobby.
  seatId: string | null;
  isRegistered: boolean;
  connected: boolean;
  // A bot is playing this human's seat in the running game.
  botControlled: boolean;
}

// A room as every member sees it. Nothing in it is secret: no user ids.
export interface RoomSnapshot {
  id: string;
  visibility: RoomVisibility;
  status: RoomStatus;
  seatCount: number;
  // The engine rules without the deck: the room's content packs decide the cards.
  rules: Omit<RoomStoredRules, 'deck'>;
  modeId: string;
  contentPackIds: string[];
  hostPlayerId: string | null;
  // In join order. Seat order is only drawn when a game starts.
  members: RoomMemberView[];
  // The room's last game, until another starts. Kept in memory only.
  lastGame: LastGame | null;
  seatLimits: SeatLimits;
}

export interface RoomListItem {
  id: string;
  visibility: RoomVisibility;
  hostName: string | null;
  memberCount: number;
  capacity: number;
  status: RoomStatus;
  youAreMember: boolean;
  modeId: string;
  contentPackIds: string[];
}

// GET /api/rooms: your rooms first, then the other open rooms, newest first.
export interface RoomList {
  rooms: RoomListItem[];
  // The Guozhan limits. Each mode's own limits are in `modes`.
  seatLimits: SeatLimits;
  // The modes this server will host.
  modes: ModeOffer[];
}

export interface RoomCreated {
  id: string;
}
