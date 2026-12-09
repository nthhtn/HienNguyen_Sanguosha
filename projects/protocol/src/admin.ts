import type { GameSummaryPlayer } from './history';
import type { GeneralRecord, ProfileMode, ProfileStats, WinLoss } from './profile';

// The admin dashboard: one row per user, registered or guest, with game counts (Admin dashboard design).
export interface AdminUserRow {
  id: string;
  displayName: string;
  kind: 'registered' | 'guest';
  // Null for a guest.
  email: string | null;
  // Epoch milliseconds.
  createdAt: number;
  lastSeenAt: number;
  games: number;
  wins: number;
  losses: number;
  eliminated: number;
  // Games that gave the user neither a win nor a loss.
  noResult: number;
  soloGames: number;
  onlineGames: number;
  currentStreak: number;
  bestStreak: number;
  // wins / (wins + losses); null when no game was decided.
  winRate: number | null;
}

export interface AdminUsersResponse {
  users: AdminUserRow[];
}

export interface AdminSignInBody {
  username: string;
  password: string;
}

// A record in one game mode: the deck the games were played with.
export interface ModeRecord extends WinLoss {
  deck: string;
}

// A user's Profile numbers, plus a record per game mode and for every General played.
export interface AdminProfile extends ProfileStats {
  byMode: ModeRecord[];
  allGenerals: GeneralRecord[];
}

// One finished game in a user's History.
export interface AdminGameRow {
  gameId: string;
  // Epoch milliseconds.
  finishedAt: number;
  deck: string;
  outcome: 'win' | 'loss' | 'none';
  // The seat the user played.
  yourSeat: string;
  // Null when the General was never shown, or the game has no seat result.
  mainGeneralId: string | null;
  deputyGeneralId: string | null;
  players: GameSummaryPlayer[];
}

export interface AdminUserGames {
  games: AdminGameRow[];
}

// Every General's name in each language, by the id a seat result stores. The admin app has no game content of its own.
export interface AdminGeneralNames {
  // `image` is the General's classic portrait URL (the game's default art), or null when it has none.
  names: Record<string, { en: string; vi: string; image: string | null }>;
}

// A General across all users: how many people used it, and its record over every seat result that used it (main or deputy).
export interface AdminGeneralTotal extends WinLoss {
  generalId: string;
  players: number;
}

// A game mode (the deck) across all users. `games` counts distinct finished games; wins and losses count human seat results,
// so a game with several humans adds several.
export interface AdminModeTotal {
  deck: string;
  games: number;
  players: number;
  wins: number;
  losses: number;
  winRate: number | null;
}

export interface AdminGeneralsResponse {
  mode: ProfileMode;
  generals: AdminGeneralTotal[];
}

export interface AdminModesResponse {
  mode: ProfileMode;
  modes: AdminModeTotal[];
}
