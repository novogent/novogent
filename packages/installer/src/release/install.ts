import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { isHeld, serviceHeld } from "../backup/running";
import { backupFiles } from "../backup/settings";
import { hermesVersion } from "../detect/hermes";
import { compareVersions } from "../detect/system";
import { waitForServer } from "../finish";
import { layoutOf, packageParts, type Layout } from "../layout";
import { restartServer } from "../listening";
import { readInstallation, type InstallState } from "../state";
import { currentRoot, readPackage } from "../steps/app";
import { runAsOneTask, serverService, servicesFor } from "../steps/service";
import { installedWorkspaces } from "../workspaces";
import { ChannelError, downloadPackage, type Fetch } from "./channel";
import { RELEASE_KEYS } from "./keys";
import { isNewer, openRelease, ReleaseRefused, type ReleaseManifest } from "./manifest";
import {
  readReleaseState,
  readRun,
  releaseFiles,
  runs,
  writeRun,
  type ReleaseRun,
  type RunEnd,
  type RunProblem,
  type RunStage,
} from "./store";
import { unpackRelease } from "./unpack";

// Installing a release the channel gave. The server only starts it: the update stops the server, so
// a process of its own does the work, the installed version's code decides whether the release is
// genuine, and the release's own `novogent update` switches to it, as one a person runs does.

/** The version and build `current` names, or null when nothing whole is installed. */
export function installedBuild(layout: Layout) {
  const root = currentRoot(layout);
  if (!root) return null;
  try {
    const { version, builtAt } = readPackage(root);
    return { version, builtAt };
  } catch {
    return null;
  }
}

/** What the updater does not need of the server that starts it: npm and Hermes run below it. */
const SECRETS = ["BETTER_AUTH_SECRET", "NOVOGENT_OWNER_CODE", "DATABASE_URL"];

/**
 * Has the installation update itself to the release it saw, in a process that outlives the server
 * (its unit stops only the server itself, and a launchd job's own session survives it; Task
 * Scheduler ends what a task started, so there it is a task of its own). Answers the record the
 * process keeps, or null while another update runs.
 */
export async function startRelease(
  home: string,
  release: ReleaseManifest,
  by: ReleaseRun["by"],
): Promise<ReleaseRun | null> {
  const layout = layoutOf(home);
  const last = readRun(home);
  const from = installedBuild(layout);
  if (!from || (last && runs(last))) return null;
  const record: ReleaseRun = {
    id: randomUUID(),
    by,
    from,
    to: { version: release.version, builtAt: release.builtAt },
    startedAt: new Date().toISOString(),
    pid: null,
    stage: "starting",
    end: null,
  };
  writeRun(home, record);
  const args = [
    join(layout.current, "bin", "novogent.mjs"),
    "update",
    "--release",
    "--yes",
    "--home",
    home,
  ];
  if (process.platform === "win32") await runAsOneTask("update", [layout.node, ...args], layout);
  else {
    const env = { ...process.env };
    for (const name of SECRETS) delete env[name];
    await new Promise<void>((started, failed) => {
      const child = spawn(process.execPath, args, { detached: true, stdio: "ignore", env });
      child.once("error", failed);
      child.once("spawn", () => {
        child.unref();
        started();
      });
    });
  }
  return record;
}

/** What `installRelease` depends on beyond the installation; tests give their own. */
export interface ReleaseTrust {
  keys: readonly string[];
  fetcher?: Fetch;
}

/** The installed version runs, and its server answers: started when it does not. */
async function answering(layout: Layout, state: InstallState): Promise<boolean> {
  const services = servicesFor(state.service);
  // Without a service there is no server to start; such an installation only announces updates.
  if (!services) return true;
  if ((await waitForServer(layout, state.port, 15_000)) !== null) return true;
  try {
    await restartServer(services, layout, serverService(layout));
  } catch {
    return false;
  }
  return (await waitForServer(layout, state.port, 5 * 60_000)) !== null;
}

const lastLines = (file: string) => {
  try {
    return readFileSync(file, "utf8").trim().split("\n").slice(-12).join("\n").slice(-2_000);
  } catch {
    return null;
  }
};

/** Whether a backup, a restore or another change of the installation runs right now. */
function busy(layout: Layout, state: InstallState): boolean {
  const homes = [
    layout.home,
    ...installedWorkspaces(layout, state).map((each) => each.layout.home),
  ];
  return serviceHeld(layout.home) || homes.some((home) => isHeld(backupFiles(home).running));
}

/** Runs the release's own `novogent update`, with its words in the log. */
async function runUpdate(root: string, home: string, log: string): Promise<number> {
  const out = openSync(log, "w", 0o600);
  try {
    return await new Promise<number>((done) => {
      const child = spawn(
        process.execPath,
        [
          packageParts(root).bin,
          "update",
          "--yes",
          "--keep-hermes",
          "--lang",
          "en",
          "--home",
          home,
        ],
        { stdio: ["ignore", out, out], windowsHide: true },
      );
      child.once("error", () => done(127));
      child.once("close", (code) => done(code ?? 1));
    });
  } finally {
    closeSync(out);
  }
}

const problemOf = (error: unknown): RunProblem =>
  error instanceof ReleaseRefused
    ? "refused"
    : error instanceof ChannelError
      ? error.reason === "unreachable"
        ? "download"
        : "refused"
      : "update";

/**
 * The updating process (`novogent update --release`): checks the release the server saved again,
 * from its signature on, downloads its package, checks that too, and only then runs anything of it.
 * It keeps its record until the end, which says what runs now rather than what a step reported.
 */
export async function installRelease(
  home: string,
  trust: ReleaseTrust = { keys: RELEASE_KEYS },
): Promise<number> {
  const layout = layoutOf(home);
  const files = releaseFiles(home);
  const state = readInstallation(layout);
  let record = readRun(home);
  // The server asks for each update; a second start of the same one, or one by hand, does nothing.
  if (!state || !record || record.end || record.pid !== null || !runs(record)) return 2;
  const keep = (change: Partial<ReleaseRun>) => {
    record = { ...record!, ...change };
    writeRun(home, record);
  };
  const stage = (next: RunStage) => keep({ stage: next });
  keep({ pid: process.pid });

  let problem: RunProblem | null = null;
  let detail: string | null = null;
  let touched = false;
  try {
    stage("downloading");
    const saved = readReleaseState(home);
    const release = openRelease(saved.envelope ?? "", trust.keys);
    const from = installedBuild(layout);
    if (
      !from ||
      !isNewer(release, from) ||
      release.version !== record.to.version ||
      release.builtAt !== record.to.builtAt
    )
      throw new ReleaseRefused("manifest");
    const hermes = (await hermesVersion(state.hermes)) ?? state.hermes.version;
    if (hermes === null || compareVersions(hermes, release.minHermes) < 0) problem = "hermes";
    else if (busy(layout, state)) problem = "busy";
    else {
      rmSync(files.incoming, { recursive: true, force: true });
      mkdirSync(files.incoming, { recursive: true, mode: 0o700 });
      const file = join(files.incoming, "package.tgz");
      await downloadPackage(release.package, file, trust.fetcher);
      stage("checking");
      const root = await unpackRelease(file, join(files.incoming, "package"), release);
      stage("installing");
      touched = true;
      const code = await runUpdate(root, home, files.log);
      if (code !== 0) {
        problem = busy(layout, state) ? "busy" : "update";
        detail = lastLines(files.log);
      }
    }
  } catch (error) {
    problem = problemOf(error);
    detail = error instanceof Error ? error.message : String(error);
  }

  const up = touched ? await answering(layout, state) : true;
  const now = installedBuild(layout);
  const switched = now?.version === record.to.version && now.builtAt === record.to.builtAt;
  if (touched && switched && up) problem = null;
  else if (touched && !problem) problem = "update";
  rmSync(files.incoming, { recursive: true, force: true });
  keep({
    end: {
      at: new Date().toISOString(),
      problem,
      detail: problem ? detail : null,
      answering: up,
    },
  });
  return problem ? 1 : 0;
}

/**
 * How the last update ended, or null while it runs or when there was none. One whose process is
 * gone without an end counts by what runs now.
 */
export function endedRun(home: string): (ReleaseRun & { end: RunEnd }) | null {
  const record = readRun(home);
  if (!record || runs(record)) return null;
  if (record.end) return { ...record, end: record.end };
  const now = installedBuild(layoutOf(home));
  const switched = now?.version === record.to.version && now.builtAt === record.to.builtAt;
  return {
    ...record,
    end: {
      // Nobody noted when it broke off, and each reader has to get the same answer.
      at: record.startedAt,
      problem: switched ? null : "interrupted",
      detail: null,
      answering: true,
    },
  };
}
