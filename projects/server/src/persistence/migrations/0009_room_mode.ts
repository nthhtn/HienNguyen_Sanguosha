import { Kysely, sql } from 'kysely';

// The game mode and content packs a room (and each game started in it) plays with. Null on rows from
// before this stage: those are Guozhan games on the default packs. No backfill.
const UP = [
  `ALTER TABLE rooms ADD COLUMN mode_id text`,
  `ALTER TABLE rooms ADD COLUMN content_pack_ids jsonb`,
  `ALTER TABLE games ADD COLUMN mode_id text`,
  `ALTER TABLE games ADD COLUMN content_pack_ids jsonb`,
];

const DOWN = [
  `ALTER TABLE games DROP COLUMN content_pack_ids`,
  `ALTER TABLE games DROP COLUMN mode_id`,
  `ALTER TABLE rooms DROP COLUMN content_pack_ids`,
  `ALTER TABLE rooms DROP COLUMN mode_id`,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function up(db: Kysely<any>): Promise<void> {
  for (const statement of UP) await sql.raw(statement).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function down(db: Kysely<any>): Promise<void> {
  for (const statement of DOWN) await sql.raw(statement).execute(db);
}
