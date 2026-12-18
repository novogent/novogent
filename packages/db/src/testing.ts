import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { createDb, type Database } from "./index";

/** A database for one test, deleted with its directory by `close`. */
export interface TestDatabase {
  readonly db: Database;
  readonly url: string;
  close(): void;
}

const packageDir = fileURLToPath(new URL("..", import.meta.url));
let template: string | undefined;

/**
 * Applies the current schema once per process with `drizzle-kit push`, the same tool that
 * creates the development database, so tests never run against a hand-written copy of it.
 */
function schemaTemplate(): string {
  if (template) return template;
  const dir = mkdtempSync(join(tmpdir(), "novogent-db-template-"));
  process.once("exit", () => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "template.db");
  const result = spawnSync(join(packageDir, "node_modules/.bin/drizzle-kit"), ["push", "--force"], {
    cwd: packageDir,
    env: { ...process.env, DATABASE_URL: `file:${file}` },
    encoding: "utf8",
  });
  if (result.status !== 0)
    throw new Error(
      `drizzle-kit push failed (${result.status}): ${result.stderr || result.stdout}`,
    );
  template = file;
  return file;
}

/** A fresh SQLite database with the current schema in a temporary directory. */
export function createTestDatabase(): TestDatabase {
  const source = schemaTemplate();
  const dir = mkdtempSync(join(tmpdir(), "novogent-db-test-"));
  const file = join(dir, "novogent.db");
  copyFileSync(source, file);
  const url = `file:${file}`;
  const db = createDb({ DATABASE_URL: url });
  return {
    db,
    url,
    close() {
      db.$client.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
