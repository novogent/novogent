/**
 * The migration rules of the PreToolUse(Bash) guard. drizzle-kit generate
 * diffs the whole schema in the shared checkout against the last snapshot, so
 * it is refused while a schema file holds a change this session did not
 * write. A generated migration folder leaves only through the owning tool,
 * because the next generate diffs against the snapshot it holds.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

/** The schema sources `packages/db/drizzle.config.ts` reads (`./src/schema/index.ts` and its imports). */
export const SCHEMA_SOURCE = /^packages\/db\/src\/schema\//;
export const MIGRATIONS = "packages/db/src/migrations";
/** Written by `pnpm auth:generate` (the better-auth CLI), a schema source like any other. */
export const AUTH_SCHEMA = "packages/db/src/schema/auth.ts";

const RUNNERS = new Set(["pnpm", "npm", "yarn", "turbo", "npx", "pnpx", "bun", "bunx"]);
const REMOVERS = new Set(["rm", "mv", "unlink", "rmdir"]);
const DRIZZLE_KIT = /(?:^|\/)drizzle-kit$/;

/**
 * Whether a segment runs the migration generator, through a package script or
 * drizzle-kit itself; a command that only names the script, such as a grep for
 * it, does not.
 */
export const runsMigrationGenerate = (tokens) => {
  const [program] = tokens;
  if (DRIZZLE_KIT.test(program ?? "")) return tokens.includes("generate");
  if (!RUNNERS.has(program)) return false;
  return (
    tokens.includes("db:generate") ||
    (tokens.some((token) => DRIZZLE_KIT.test(token)) && tokens.includes("generate"))
  );
};

/** Whether a segment runs `auth:generate`, which rewrites the better-auth schema source. */
export const runsAuthGenerate = (tokens) =>
  RUNNERS.has(tokens[0]) && tokens.includes("auth:generate");

/** Repository paths of uncommitted schema sources: modified, added, deleted or new. */
export const dirtySchemaSources = (root) => {
  const result = spawnSync(
    "git",
    ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", "packages/db/src/schema"],
    { cwd: root, encoding: "utf8" },
  );
  if (result.status !== 0) return [];
  const records = result.stdout.split("\0");
  const paths = [];
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (record.length < 4) continue;
    paths.push(record.slice(3));
    // A rename or copy carries its source path as the next record.
    if (/[RC]/.test(record.slice(0, 2))) i++;
  }
  return paths.filter((path) => SCHEMA_SOURCE.test(path));
};

/**
 * Refuse a generate while a dirty schema source is not among `writes`, the
 * paths this session wrote with a file tool or through `auth:generate`.
 */
export const classifyGenerate = (dirty, writes) => {
  const foreign = dirty.filter((path) => !writes.has(path));
  if (foreign.length === 0) return null;
  const shown = foreign.slice(0, 5).join(", ");
  const more = foreign.length > 5 ? ` and ${foreign.length - 5} more` : "";
  return {
    blocked: true,
    reason: `Blocked: db:generate writes every uncommitted schema change into one migration, and ${shown}${more} hold changes this session did not write (AGENTS.md "Keep edits attributable to the request"). Wait until the session that changed them commits, then generate yours; a change of your own counts once you make it through Edit or Write, or through \`pnpm auth:generate\`, which record it for this session.`,
  };
};

/**
 * Refuse removing or moving a path under the migrations folder; `current` is
 * the directory the segment runs in.
 */
export const classifyMigrationRemoval = (tokens, current, root) => {
  const [program, ...rest] = tokens;
  let args = null;
  if (REMOVERS.has(program)) args = rest;
  else if (program === "git" && (rest[0] === "rm" || rest[0] === "mv")) args = rest.slice(1);
  if (!args) return null;
  const folder = resolve(root, MIGRATIONS);
  const touches = args
    .filter((arg) => !arg.startsWith("-"))
    .some((arg) => {
      const target = resolve(current, arg);
      return target === folder || target.startsWith(`${folder}/`);
    });
  if (!touches) return null;
  return {
    blocked: true,
    reason: `Blocked: removing or moving generated migration files by hand can break the snapshot chain the next \`pnpm db:generate\` diffs against (AGENTS.md "Generate through the owning tool"). The installed drizzle-kit has no command that discards a migration: correct the schema and run \`pnpm db:generate\` again so a new migration carries the correction, verify the folder with \`pnpm --filter @novogent/db exec drizzle-kit check\`, and report a migration that must go for the maintainer to remove.`,
  };
};
