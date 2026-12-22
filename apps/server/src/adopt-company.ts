/**
 * `node server/adopt-company.mjs <database> <hermes root>`: what `novogent update` runs with the
 * version it installed on the private copy a single-home company was transferred into. It settles
 * who may work with which Bot and prints what it could not settle as one JSON line.
 */
import { adoptCompany } from "@novogent/api/company/adopted";
import { createDb } from "@novogent/db";

const [database, root] = process.argv.slice(2);
if (!database || !root) {
  console.error("usage: adopt-company.mjs <database> <hermes root>");
  process.exit(2);
}
const db = createDb({ DATABASE_URL: `file:${database}` });
try {
  console.log(JSON.stringify(await adoptCompany(db, root)));
} catch (error) {
  // A failed query names only itself; its cause says what the database refused.
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  console.error(cause instanceof Error ? cause.message : String(cause));
  process.exitCode = 1;
} finally {
  db.$client.close();
}
