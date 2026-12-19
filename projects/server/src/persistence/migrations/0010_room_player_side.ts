import { Kysely, sql } from 'kysely';

// A member's lobby side (a mode's side id, such as 'landlord'), kept with the room. Null for a member
// added before sides existed and for a mode that has none.
const UP = [`ALTER TABLE room_players ADD COLUMN side text`];

const DOWN = [`ALTER TABLE room_players DROP COLUMN side`];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function up(db: Kysely<any>): Promise<void> {
  for (const statement of UP) await sql.raw(statement).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function down(db: Kysely<any>): Promise<void> {
  for (const statement of DOWN) await sql.raw(statement).execute(db);
}
