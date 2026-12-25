import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { z } from "zod";

import { inContainer } from "../detect/system";
import { layoutOf } from "../layout";
import { writeAtomic } from "../state";
import { startGatewayService, stopGatewayOf } from "../steps/hermes";
import { BackupError } from "./errors";
import { hermesHomeOf, manifestSchema, PARTS, recoveryState, type RecoveryState } from "./make";
import { dropHeld, recoverInterrupted, restoreOpened } from "./restore";
import {
  failedRestore,
  readWaitingRestore,
  writeRestoreRecord,
  writeWaitingRestore,
  type WaitingRestore,
} from "./restore-record";
import { processMark } from "./running";
import type { RestoreProblem, RestoreRecord } from "./schemas";
import { backupFiles } from "./settings";
import { switchOpen } from "./switch";

// Where no service manager can stop the server and start it again (an image), the restore opens and
// proves the backup while the server runs, leaves it here and ends the server. The next start puts
// the data in place before anything opens it.

const MAX_ATTEMPTS = 3;
const GATEWAY_STOP_MS = 60_000;
const MAIN = "default";

// The server has no log of its own this early; its service or container keeps these lines.
// @allow-console
const say = (line: string) => console.error(`[novogent] ${line}`);

const intentSchema = z.object({ desired_state: z.string().nullish() });

/** The main gateway, and those of the profiles a person gave one of their own that is to run. */
function gatewaysOf(hermesHome: string): string[] {
  const profiles = join(hermesHome, "profiles");
  const own = (existsSync(profiles) ? readdirSync(profiles) : []).filter((name) => {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(name)) return false;
    try {
      const text = readFileSync(join(profiles, name, "gateway_state.json"), "utf8");
      return intentSchema.parse(JSON.parse(text)).desired_state === "running";
    } catch {
      return false;
    }
  });
  return [MAIN, ...own];
}

/** Whether a Hermes gateway still runs in this container. */
const gatewayRuns = (): boolean =>
  readdirSync("/proc")
    .filter((name) => /^\d+$/.test(name))
    .some((pid) => {
      try {
        return readFileSync(`/proc/${pid}/cmdline`, "utf8").includes("\0gateway\0run\0");
      } catch {
        return false;
      }
    });

/** The gateways a restore stopped and nothing started since. */
function stoppedGateways(home: string): string[] {
  try {
    const text = readFileSync(backupFiles(home).gateways, "utf8");
    return z.array(z.string()).parse(JSON.parse(text));
  } catch {
    return [];
  }
}

/** Stops the gateways, whose names stay on the disk until `startGateways` brings them back. */
async function stopGateways(home: string, state: RecoveryState): Promise<void> {
  const names = new Set([...gatewaysOf(hermesHomeOf(state)), ...stoppedGateways(home)]);
  writeAtomic(backupFiles(home).gateways, JSON.stringify([...names]), 0o600);
  for (const name of names) await stopGatewayOf(state.hermes, name);
  // The container's supervisor takes the order and returns while a gateway still writes.
  if (!inContainer() || process.platform !== "linux") return;
  const until = Date.now() + GATEWAY_STOP_MS;
  while (gatewayRuns()) {
    if (Date.now() > until) throw new BackupError("busy", "Hermes's gateway did not stop");
    await sleep(500);
  }
}

/** Starts the gateways a restore stopped, after its end as after a start that was cut short. */
async function startGateways(home: string): Promise<void> {
  const names = stoppedGateways(home);
  const state = names.length ? recoveryState(layoutOf(home)) : null;
  if (state)
    for (const name of names) {
      if (name !== MAIN && !existsSync(join(hermesHomeOf(state), "profiles", name))) continue;
      const started = await startGatewayService(state.hermes, name);
      if (!started.ok) say(`Hermes's gateway (${name}) starts with the first message instead.`);
    }
  rmSync(backupFiles(home).gateways, { force: true });
}

/** The other problems name a refusal the person sees while asking; this one ends unattended. */
const problemOf = (error: unknown): RestoreProblem =>
  error instanceof BackupError && error.problem === "hermes" ? "hermesRefused" : "failed";

async function carryOut(home: string, waiting: WaitingRestore): Promise<void> {
  const files = backupFiles(home);
  const folder = join(files.folder, waiting.folder);
  let record: RestoreRecord = {
    startedAt: waiting.startedAt,
    pid: process.pid,
    mark: processMark(),
    stage: "stopping",
    backupAt: waiting.backupAt,
    undo: waiting.undo,
    end: null,
  };
  const keep = (change: Partial<RestoreRecord>) => {
    record = { ...record, ...change };
    writeRestoreRecord(home, record);
  };
  try {
    if (waiting.attempts >= MAX_ATTEMPTS)
      throw new Error(`Novogent ended ${MAX_ATTEMPTS} times while the backup was put in place`);
    writeWaitingRestore(home, { ...waiting, attempts: waiting.attempts + 1 });
    keep({});
    say("Restoring the backup. Novogent opens when it is done.");
    const state = recoveryState(layoutOf(home));
    if (!state) throw new BackupError("notInstalled", `No installation at ${home}`);
    const manifest = manifestSchema.parse(
      JSON.parse(readFileSync(join(folder, PARTS.manifest), "utf8")),
    );
    await stopGateways(home, state);
    dropHeld(home);
    await restoreOpened(
      home,
      { folder, manifest, machine: null },
      {
        step: (stage) => keep({ stage }),
        waiting: files.waiting,
        carriedOut: ({ hermesNote, workspaceAside, memory }) =>
          keep({
            stage: "starting",
            end: {
              outcome: "done",
              at: new Date().toISOString(),
              backupAt: waiting.backupAt,
              undo: waiting.undo,
              hermesNote,
              workspaceAside,
              memory: memory === "restored" || memory === "absent" ? memory : "failed",
              server: "started",
            },
          }),
      },
    );
    if (waiting.upload) rmSync(files.upload(waiting.upload), { force: true });
    say("The backup is restored.");
  } catch (error) {
    // Half of the old data and half of the new is in place; no server may open that.
    if (switchOpen(home)) throw error;
    const words = error instanceof Error ? error.message : String(error);
    // The request leaves with the switch, so without it the new data is in place, whole.
    if (!existsSync(files.waiting)) return say(`The backup is restored. ${words}`);
    rmSync(files.waiting, { force: true });
    rmSync(folder, { recursive: true, force: true });
    keep({ end: failedRestore(problemOf(error), { undo: waiting.undo, detail: words || null }) });
    say(`The backup was not restored, and the data is as it was. ${words}`);
  }
}

/**
 * Run before anything opens an installation's data: settles a restore whose process ended partway,
 * then puts in place the one that waits for this start. A failed one leaves the data as it was; it
 * throws only when a switch between old and new data cannot be settled either way.
 */
export async function recoverInstalledRestore(home: string): Promise<void> {
  await recoverInterrupted(home);
  const { waiting } = backupFiles(home);
  if (existsSync(waiting)) {
    // The server names its folder to itself only later in its start.
    process.env.NOVOGENT_HOME ||= home;
    let request: WaitingRestore | null = null;
    try {
      request = readWaitingRestore(home);
    } catch {
      rmSync(waiting, { force: true });
      say("A restore that waited for this start could not be read; the data is as it was.");
    }
    if (request) await carryOut(home, request);
  }
  await startGateways(home);
}
