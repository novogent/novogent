#!/usr/bin/env node
/**
 * Stop: refuse to end the turn while this session left a declaration without
 * the artifact its owning tool generates.
 *
 * The working tree is shared, so a whole-tree `git status` also reports other
 * contributors' work; the declaration checks are therefore restricted to files
 * this session wrote (`session-writes.mjs` ledger, plus the generators the git
 * guard let it run). Generated artifacts and memory edits count when modified
 * after this session started (SessionStart marker, transcript birth time as
 * fallback).
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  isEntryPoint,
  pass,
  readPayload,
  recordRefusal,
  repositoryRoot,
  ruleOf,
} from "./hook-io.mjs";
import { AUTH_SCHEMA, MIGRATIONS, SCHEMA_SOURCE } from "./migration-guard.mjs";
import { markerPath, readWrites } from "./session-start.mjs";

const MIGRATION = /^packages\/db\/src\/migrations\//;
const AUTH_CONFIG = /^packages\/auth\/src\/.+\.(ts|tsx|mts)$/;
const CONTEXT_SOURCE = (path) =>
  path === "tooling/context/patterns.yaml" || path.startsWith("docs/memory/");

/** Parse `git status --porcelain -uall`; rename entries report the new path. */
export const parseStatus = (output) =>
  output
    .split("\n")
    .filter((line) => line.length > 3)
    .map((line) => {
      const path = line.slice(3).trim();
      const arrow = path.lastIndexOf(" -> ");
      return (arrow === -1 ? path : path.slice(arrow + 4)).replace(/^"|"$/g, "");
    })
    .filter(Boolean);

/**
 * Whether the repository keeps generated migrations: drizzle-kit writes one
 * folder per migration, and before the first one exists the development
 * database is built from the schema with `pnpm db:push`.
 */
export const usesMigrations = (root) => {
  try {
    return readdirSync(join(root, MIGRATIONS), { withFileTypes: true }).some((entry) =>
      entry.isDirectory(),
    );
  } catch {
    return false;
  }
};

/** The text of every `name: <open>…<close>` value, matched by bracket depth. */
const balancedValues = (text, name, open, close) => {
  const found = [];
  const pattern = new RegExp(`\\b${name}\\s*:\\s*\\${open}`, "g");
  for (const match of text.matchAll(pattern)) {
    let depth = 0;
    for (let index = match.index + match[0].length - 1; index < text.length; index++) {
      if (text[index] === open) depth++;
      else if (text[index] === close && --depth === 0) {
        found.push(text.slice(match.index, index + 1));
        break;
      }
    }
  }
  return found;
};

/**
 * What the better-auth CLI reads to produce the schema: the better-auth
 * imports, the `plugins` lists and the `additionalFields` declarations,
 * whitespace-insensitive. Other option edits (origins, cookies, secrets)
 * change no table.
 */
export const authSignature = (text) =>
  [
    ...(text.match(/^import[^;]*["'](?:better-auth|@better-auth\/)[^"']*["'];?$/gm) ?? []),
    ...balancedValues(text, "plugins", "[", "]"),
    ...balancedValues(text, "additionalFields", "{", "}"),
  ]
    .map((part) => part.replace(/\s+/g, ""))
    .join("\n");

/**
 * `written` holds for paths this session wrote; `recent` for paths modified
 * since it started, by anyone. Declarations are judged by `written`, because
 * another contributor's schema edit is not this session's to generate for.
 * Generated artifacts and memory entries come from commands (`db:generate`,
 * `ctx remember`) that no file-tool ledger sees, so they are judged by
 * `written` or `recent`.
 */
export const classifyDrift = ({
  changed,
  written,
  recent,
  ctxCheck,
  migrations = () => true,
  authChanged = () => false,
}) => {
  const reasons = [];
  const declared = changed.filter(written);
  const regenerated = changed.filter((path) => written(path) || recent(path));
  if (
    declared.some((path) => SCHEMA_SOURCE.test(path)) &&
    !regenerated.some((path) => MIGRATION.test(path)) &&
    migrations()
  )
    reasons.push(
      'Schema changed without a generated migration: run `pnpm db:generate` and review the SQL, or state that migration generation is out of scope (AGENTS.md "Generate through the owning tool").',
    );
  // A regeneration that reproduced the same schema leaves no diff, so the
  // ledger entry the git guard records for `auth:generate` also counts.
  if (
    declared.some((path) => AUTH_CONFIG.test(path) && authChanged(path)) &&
    !written(AUTH_SCHEMA) &&
    !recent(AUTH_SCHEMA)
  )
    reasons.push(
      `better-auth plugins or fields changed without a regenerated schema: run \`pnpm auth:generate\` and review the diff of ${AUTH_SCHEMA} (AGENTS.md "Generate through the owning tool").`,
    );
  if (regenerated.some(CONTEXT_SOURCE)) {
    const result = ctxCheck();
    if (result.status !== 0)
      reasons.push(
        `\`pnpm ctx:check\` failed (AGENTS.md "Memory entries or pattern exemplars"):\n${result.output.trim()}`,
      );
  }
  return reasons.length === 0
    ? { blocked: false }
    : { blocked: true, reason: reasons.join("\n\n") };
};

const sessionStart = (root, payload) => {
  const candidates = [markerPath(root, payload?.session_id), payload?.transcript_path];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const stats = statSync(candidate);
      const birth = stats.birthtimeMs || stats.mtimeMs;
      if (birth > 0) return birth;
    } catch {
      continue;
    }
  }
  return undefined;
};

const main = async () => {
  const payload = await readPayload();
  if (payload?.stop_hook_active) pass();
  const root = repositoryRoot();

  const status = spawnSync("git", ["status", "--porcelain", "-uall"], {
    cwd: root,
    encoding: "utf8",
    timeout: 20_000,
  });
  if (status.error || status.status !== 0) pass();

  const since = sessionStart(root, payload);
  const recent = (path) => {
    if (since === undefined) return false;
    try {
      return statSync(resolve(root, path)).mtimeMs >= since;
    } catch {
      return false;
    }
  };

  const authChanged = (path) => {
    const head = spawnSync("git", ["show", `HEAD:${path}`], { cwd: root, encoding: "utf8" });
    try {
      const after = readFileSync(resolve(root, path), "utf8");
      return authSignature(head.status === 0 ? head.stdout : "") !== authSignature(after);
    } catch {
      return false;
    }
  };

  const writes = readWrites(root, payload?.session_id);
  const verdict = classifyDrift({
    changed: parseStatus(status.stdout ?? ""),
    written: (path) => writes.has(path),
    recent,
    migrations: () => usesMigrations(root),
    authChanged,
    ctxCheck: () => {
      const result = spawnSync("pnpm", ["ctx:check"], {
        cwd: root,
        encoding: "utf8",
        timeout: 60_000,
      });
      // An unrunnable check is a reporting gap, not a reason to hold the turn.
      if (result.error || result.status === null) return { status: 0, output: "" };
      return { status: result.status, output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
    },
  });
  if (!verdict.blocked) pass();

  recordRefusal(
    {
      rule: ruleOf(verdict.reason),
      hook: "stop-drift",
      session: payload?.session_id,
      subject: verdict.reason.slice(0, 200),
      reason: verdict.reason,
    },
    root,
  );
  process.stdout.write(
    `${JSON.stringify({ hookSpecificOutput: { hookEventName: "Stop", stopReason: verdict.reason } })}\n`,
  );
  process.stderr.write(`${verdict.reason}\n`);
  process.exit(2);
};

if (isEntryPoint(import.meta.url)) await main();
