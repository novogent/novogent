#!/usr/bin/env node
/**
 * SessionStart: drop the marker that `stop-drift.mjs` uses to tell this
 * session's edits from the other contributors' work already in the checkout,
 * and surface the knowledge-index entry points.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { isEntryPoint, pass, readPayload, repositoryRoot } from "./hook-io.mjs";

export const REMINDER = [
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
  const lines = stats ? [`Context index: ${stats}`, ...REMINDER] : REMINDER;
  process.stdout.write(`${lines.join("\n")}\n`);
  pass();
};

if (isEntryPoint(import.meta.url)) await main();
