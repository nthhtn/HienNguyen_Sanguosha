import { Kysely, Migration, Migrator } from 'kysely';
import * as accounts from './migrations/0001_accounts';
import * as rooms from './migrations/0002_rooms';
import * as games from './migrations/0003_games';
import * as chat from './migrations/0004_chat';
import * as botNames from './migrations/0005_bot_names';
import * as seatResults from './migrations/0006_game_seat_results';
import * as seatResultsFailed from './migrations/0007_seat_results_failed';
import * as identities from './migrations/0008_identities';
import * as roomMode from './migrations/0009_room_mode';
import * as roomPlayerSide from './migrations/0010_room_player_side';
import { Database } from './postgres/schema';

// Listed explicitly rather than read from disk, so migrations run the same
// under tsx, ts-jest and a bundled build. Names sort in the order they apply.
const MIGRATIONS: Record<string, Migration> = {
  '0001_accounts': accounts,
  '0002_rooms': rooms,
  '0003_games': games,
  '0004_chat': chat,
  '0005_bot_names': botNames,
  '0006_game_seat_results': seatResults,
  '0007_seat_results_failed': seatResultsFailed,
  '0008_identities': identities,
  '0009_room_mode': roomMode,
  '0010_room_player_side': roomPlayerSide,
};

export async function migrateToLatest(db: Kysely<Database>): Promise<void> {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => MIGRATIONS } });
  const { error } = await migrator.migrateToLatest();
  if (error) throw error;
}
