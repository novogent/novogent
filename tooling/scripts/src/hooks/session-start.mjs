#!/usr/bin/env node
/**
 * SessionStart: drop the marker that `stop-drift.mjs` uses to tell this
 * session's edits from the other contributors' work already in the checkout,
 * and print the entry points and the prose rules every reply follows.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { isEntryPoint, pass, readPayload, repositoryRoot } from "./hook-io.mjs";

export const REMINDER = [
  'Procedures and decisions: load the `novogent` skill before any work here, then the references its tables name (AGENTS.md "Load the Novogent skill first").',
  "Knowledge index: `pnpm ctx find <words>` when the name is unknown, `pnpm ctx unit|table|symbol|consumers|callers|callees <name>`, `pnpm ctx pattern <id|path>`, `pnpm ctx twins`,",
  "`pnpm ctx adr <id|words>`, `pnpm ctx recall <path>` for recorded traps (docs/memory/), `pnpm ctx impact --staged` for the checks a change needs.",
  "Shared checkout: it is long-lived and dirty; never stash, reset in any form, clean or checkout over a path.",
  "Hermes: develop only against the development Hermes in `.dev/hermes` (`pnpm dev:setup-hermes`, fake model `pnpm dev:fake-model`); never point HERMES_HOME at a production home.",
];

export const markerPath = (root, sessionId) =>
  join(root, ".cache", `claude-session-${(sessionId ?? "unknown").replace(/[^\w.-]/g, "_")}`);

export const writeMarker = (root, sessionId, now = Date.now()) => {
  const path = markerPath(root, sessionId);
  mkdirSync(join(root, ".cache"), { recursive: true });
  writeFileSync(path, `${new Date(now).toISOString()}\n`, "utf8");
  return path;
};

/**
 * Ledger of repository paths this session wrote with a file tool or through
 * a generator the git guard let it run. An mtime cannot tell this session's
 * edit from another contributor's in the same window; the ledger can.
 */
export const writesPath = (root, sessionId) => `${markerPath(root, sessionId)}.writes`;

export const recordWrite = (root, sessionId, path) => {
  mkdirSync(join(root, ".cache"), { recursive: true });
  appendFileSync(writesPath(root, sessionId), `${path}\n`, "utf8");
};

/** The paths this session wrote, empty when it wrote none or the ledger is unreadable. */
export const readWrites = (root, sessionId) => {
  try {
    return new Set(readFileSync(writesPath(root, sessionId), "utf8").split("\n").filter(Boolean));
  } catch {
    return new Set();
  }
};

export const UNSLOP = ".agents/skills/novogent/references/writing/unslop.md";
/** The host keeps 10,000 characters of a hook's output and cuts the rest to a short preview. */
export const OUTPUT_LIMIT = 10_000;

/** The prose rules as a block for the session, or the instruction to read them when they do not fit. */
export const proseRules = (root, room) => {
  let text;
  try {
    text = readFileSync(join(root, UNSLOP), "utf8");
  } catch {
    return undefined;
  }
  const block = `Prose rules for every reply and every text a person reads (AGENTS.md "Load unslop at session start"):\n\n${text.replace(/^<!--[\s\S]*?-->\s*/, "").trim()}`;
  return block.length <= room
    ? block
    : `Read ${UNSLOP} before the first reply (AGENTS.md "Load unslop at session start").`;
};

/** Returns the stats line when the index answers quickly, else undefined. */
export const statsLine = (root, timeout = 3_000) => {
  const result = spawnSync("pnpm", ["--silent", "ctx", "stats"], {
    cwd: root,
    encoding: "utf8",
    timeout,
  });
  if (result.error || result.status !== 0) return undefined;
  const lines = (result.stdout ?? "").trim().split("\n");
  return lines
    .reverse()
    .find((line) => /^units \d+/.test(line.trim()))
    ?.trim();
};

const main = async () => {
  const payload = await readPayload();
  const root = repositoryRoot();
  try {
    writeMarker(root, payload?.session_id);
  } catch {
    // A missing marker only degrades stop-drift to "skip"; never fail the session.
  }
  const stats = statsLine(root);
  const reminder = (stats ? [`Context index: ${stats}`, ...REMINDER] : REMINDER).join("\n");
  const rules = proseRules(root, OUTPUT_LIMIT - reminder.length - 3);
  process.stdout.write(`${rules ? `${reminder}\n\n${rules}` : reminder}\n`);
  pass();
};

if (isEntryPoint(import.meta.url)) await main();
