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
