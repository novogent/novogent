/**
 * `node server/check-migrations.mjs <database> <migrations>`: what `novogent update` runs with a
 * version it installed, before it switches to it. It runs that version's migrations on `database`,
 * a copy of the company's database the update made, and prints what applied and what SQLite found
 * wrong as one JSON line; a migration that throws exits 1 with its message.
 */
import { trialMigrations } from "@novogent/db/migrate";

const [database, migrations] = process.argv.slice(2);
if (!database || !migrations) {
  console.error("usage: check-migrations.mjs <database> <migrations>");
  process.exit(2);
}
try {
  console.log(JSON.stringify(await trialMigrations(database, migrations)));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
