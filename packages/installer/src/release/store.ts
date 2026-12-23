import { existsSync, readFileSync } from "node:fs";
import { uptime } from "node:os";
import { join } from "node:path";

import { z } from "zod";

import { alive } from "../backup/running";
import { writeAtomic } from "../state";

// What an installation knows of releases, beside `install.json` and not in the database: an update
// stops the server and may put the saved database back, and the record of it has to outlive both.
// The server writes `state.json`, and the process that updates writes `run.json`.

/** Where an installation keeps the release it saw, its update's record, log and download. */
export function releaseFiles(home: string) {
  const folder = join(home, "releases");
  return {
    folder,
    state: join(folder, "state.json"),
    run: join(folder, "run.json"),
    log: join(folder, "update.log"),
    /** The package while it is checked; removed when the update ends. */
    incoming: join(folder, "incoming"),
  };
}

const moment = z.iso.datetime();

export const checkProblemSchema = z.enum([
  /** GitHub did not answer, or the release has no signed manifest. */
  "unreachable",
  /** What it served is not signed by a key this version knows, or is malformed. */
  "refused",
  /** Signed, but it needs a newer Novogent to read it. */
  "tooNew",
  /** Signed, but older than a release seen before: an old copy, or a release taken back. */
  "older",
]);
export type CheckProblem = z.infer<typeof checkProblemSchema>;

const releaseStateSchema = z.object({
  schema: z.literal(1),
  /** Security updates install themselves; an owner turns it off in Settings. */
  automatic: z.boolean(),
  /** The last time the channel was asked, and why it gave nothing; null before the first time. */
  checked: z.object({ at: moment, problem: checkProblemSchema.nullable() }).nullable(),
  /** The last time the channel gave a genuine release that was not an old one. */
  goodAt: moment.nullable(),
  /** The newest release seen, as signed; everything that uses it checks the signature again. */
  envelope: z.string().nullable(),
  /** When that release was first seen. */
  seenAt: moment.nullable(),
  /** Since when a security update, and an urgent one, waits here; null while none does. */
  securityAt: moment.nullable(),
  urgentAt: moment.nullable(),
  /** The owner's own delay of the waiting security update. */
  postponedUntil: moment.nullable(),
  /** Updates to the waiting release that failed. */
  failed: z.array(moment),
  /** What people were told, by what it was about, with the cards that told them. */
  told: z.record(z.string(), z.array(z.string())),
  /** The update whose end is in the change log and told. */
  settledRun: z.string().nullable(),
});
export type ReleaseState = z.infer<typeof releaseStateSchema>;

/** What an installation knows before it asked for the first time. */
export const newReleaseState = (): ReleaseState => ({ ...NEW });

const NEW: ReleaseState = {
  schema: 1,
  automatic: true,
  checked: null,
  goodAt: null,
  envelope: null,
  seenAt: null,
  securityAt: null,
  urgentAt: null,
  postponedUntil: null,
  failed: [],
  told: {},
  settledRun: null,
};

/**
 * What the installation knows of releases. A record that cannot be read turns automatic
 * installation off, because it may have held the owner's own "off".
 */
export function readReleaseState(home: string): ReleaseState {
  const file = releaseFiles(home).state;
  if (!existsSync(file)) return newReleaseState();
  try {
    return releaseStateSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return { ...NEW, automatic: false };
  }
}

export function writeReleaseState(home: string, state: ReleaseState): void {
  writeAtomic(
    releaseFiles(home).state,
    `${JSON.stringify(releaseStateSchema.parse(state), null, 2)}\n`,
    0o600,
  );
}

const buildSchema = z.object({ version: z.string(), builtAt: z.string().nullable() });

export const runStageSchema = z.enum(["starting", "downloading", "checking", "installing"]);
export type RunStage = z.infer<typeof runStageSchema>;

export const runProblemSchema = z.enum([
  /** A backup, a restore or another change of the installation runs; it is tried again. */
  "busy",
  /** The package could not be downloaded. */
  "download",
  /** The release or its package is not the one that was signed. */
  "refused",
  /** The installed Hermes is older than the release needs. */
  "hermes",
  /** The installer stopped it, and the earlier version was put back. */
  "update",
  /** The process ended before it said how it went: a crash, or the computer went off. */
  "interrupted",
]);
export type RunProblem = z.infer<typeof runProblemSchema>;

const runEndSchema = z.object({
  at: moment,
  /** Null when the new version runs. */
  problem: runProblemSchema.nullable(),
  /** The last lines of the log of an update that failed. */
  detail: z.string().nullable(),
  /** Whether a server answered at the end. */
  answering: z.boolean(),
});
export type RunEnd = z.infer<typeof runEndSchema>;

const runSchema = z.object({
  id: z.uuid(),
  /** The owner who asked, a Bot by its id, or null when it installs itself. */
  by: z.object({ kind: z.enum(["person", "bot"]), id: z.string() }).nullable(),
  from: buildSchema,
  to: buildSchema,
  startedAt: moment,
  /** The process that updates, once it runs. */
  pid: z.number().int().positive().nullable(),
  stage: runStageSchema,
  end: runEndSchema.nullable(),
});
export type ReleaseRun = z.infer<typeof runSchema>;

/** The installation's last update from the release channel, or null. */
export function readRun(home: string): ReleaseRun | null {
  try {
    return runSchema.parse(JSON.parse(readFileSync(releaseFiles(home).run, "utf8")));
  } catch {
    return null;
  }
}

export function writeRun(home: string, run: ReleaseRun): void {
  writeAtomic(releaseFiles(home).run, JSON.stringify(runSchema.parse(run)), 0o600);
}

/** How long an update has to name its process before it counts as one that never started. */
const START_MS = 2 * 60_000;

/** Whether the update still runs; a process id from before the computer started is somebody else's. */
export function runs(run: ReleaseRun, now = Date.now()): boolean {
  if (run.end) return false;
  const started = Date.parse(run.startedAt);
  if (run.pid === null) return now - started < START_MS;
  return started > now - uptime() * 1000 && alive(run.pid);
}
