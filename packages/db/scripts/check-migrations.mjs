#!/usr/bin/env node
// Refuses a schema its committed migrations do not reach. An installed server builds its database
// only from `src/migrations`, so a schema change without `pnpm db:generate` would never arrive
// there. Generates into a copy of the folder and fails when drizzle-kit writes a new migration.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const committed = join(pkg, "src", "migrations");
const temp = mkdtempSync(join(tmpdir(), "novogent-migrations-"));

try {
  const out = join(temp, "migrations");
  cpSync(committed, out, { recursive: true });
  const config = join(temp, "drizzle.config.mjs");
  writeFileSync(
    config,
    `export default ${JSON.stringify({ schema: join(pkg, "src", "schema", "index.ts"), out, dialect: "turso" })};\n`,
  );
  const result = spawnSync(
    join(pkg, "node_modules", ".bin", "drizzle-kit"),
    ["generate", "--config", config, "--name", "pending"],
    { cwd: pkg, encoding: "utf8" },
  );
  if (result.status !== 0) {
    process.stderr.write(result.stdout + result.stderr);
    throw new Error(`drizzle-kit generate exited with ${result.status}`);
  }
  const before = new Set(readdirSync(committed));
  const added = readdirSync(out).filter((name) => !before.has(name));
  if (added.length > 0) {
    console.error(
      "The schema in packages/db/src/schema has changes no committed migration applies.\n" +
        "Run `pnpm db:generate`, review the SQL and commit the new folder in src/migrations.",
    );
    process.exit(1);
  }
  console.log("Migrations reach the schema.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
