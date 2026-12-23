import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { dirname, join } from "node:path";

import { HERMES_MIN_VERSION, HERMES_TESTED_VERSION } from "@novogent/hermes/install";
import { z } from "zod";

import { dumpLeavingRoom, freeBytes, KEEP_FREE_BYTES } from "./backup/archive";
import { BackupError } from "./backup/errors";
import { copyDatabase, databaseBytes, databaseOf } from "./backup/make";
import { holdRunning, holdService } from "./backup/running";
import { backupFiles } from "./backup/settings";
import { hermesVersion } from "./detect/hermes";
import { compareVersions, MIN_NODE } from "./detect/system";
import { waitForServer } from "./finish";
import { sharedHermesWarning } from "./impact";
import { layoutOf, packageParts, type Layout } from "./layout";
import { stopServer } from "./listening";
import { installed, refreshMemory, reloadPlugin, sizeOf } from "./manage";
import { run } from "./run";
import { Unverified } from "./single-home/identity";
import {
  promoteTransfer,
  singleHomeStore,
  transferSingleHome,
  type Transfer,
} from "./single-home/transfer";
import { readInstallation, writeState, type InstallState } from "./state";
import {
  activate,
  compareBuilds,
  currentRoot,
  installVersion,
  pruneVersions,
  readPackage,
  type Build,
} from "./steps/app";
import { updateHermes } from "./steps/hermes";
import { dumpHoncho, honchoBytes, honchoInstalled, honchoRunning } from "./steps/honcho";
import { describeNode, findNode, nodeIn, settleNode } from "./steps/node";
import { serverService, servicesFor, type Services } from "./steps/service";
import type { Ui } from "./ui";
import { installedWorkspaces } from "./workspaces";

/**
 * The update the package at `source` brings to the installation at `home`: the version that runs
 * and the one the package carries, when the package is a newer build; null when it is the same
 * build or an older one, or nothing is installed.
 */
export function pendingUpdate(home: string, source: string): { from: string; to: string } | null {
  const layout = layoutOf(home);
  const root = currentRoot(layout);
  if (!root || !readInstallation(layout)) return null;
  try {
    const [from, to] = [readPackage(root), readPackage(source)];
    return compareBuilds(to, from) > 0 ? { from: from.version, to: to.version } : null;
  } catch {
    return null;
  }
}

type Workspaces = ReturnType<typeof installedWorkspaces>;

/** Room an update needs beside the database's two copies: the new version's own packages. */
const VERSION_ROOM = 512 * 1024 * 1024;
/**
 * How long the new version has to answer, beyond what its migrations took on the copy; its start
 * copies the database and tries them once more before it runs them.
 */
const START_TIMEOUT_MS = 90_000;
/** A version that answers is asked again after this long, so one that falls over at once counts as failed. */
const STEADY_MS = 5_000;

/** What an update keeps to put the installation back as it was: `updates/<version folder>/`. */
function undoFiles(layout: Layout, folder: string) {
  const root = join(layout.home, "updates", folder);
  return {
    root,
    database: join(root, "novogent.db"),
    trial: join(root, "trial.db"),
    memory: join(root, "honcho.dump"),
  };
}

const trialSchema = z.object({ applied: z.array(z.string()), problems: z.array(z.string()) });

type Trial = { ok: true; applied: number; ms: number } | { ok: false; problem: string };

const lastLines = (text: string) => text.trim().split("\n").slice(-5).join("\n");

/**
 * Runs the new version's migrations on a copy of the saved database with the version's own code
 * (`server/check-migrations.mjs`), so a migration that fails or leaves the data unsound stops the
 * update before anything switches.
 */
async function checkTrial(
  node: string,
  root: string,
  undo: ReturnType<typeof undoFiles>,
): Promise<Trial> {
  const parts = packageParts(root);
  const check = join(parts.server, "check-migrations.mjs");
  const started = Date.now();
  const result = await run(node, [check, undo.trial, parts.migrations], {
    timeoutMs: 30 * 60_000,
  });
  if (!result.ok) return { ok: false, problem: lastLines(result.stderr || result.stdout) };
  const line = result.stdout.trim().split("\n").at(-1) ?? "";
  let parsed: z.infer<typeof trialSchema>;
  try {
    parsed = trialSchema.parse(JSON.parse(line));
  } catch {
    return { ok: false, problem: lastLines(result.stdout) };
  }
  if (parsed.problems.length > 0)
    return { ok: false, problem: parsed.problems.slice(0, 5).join("\n") };
  return { ok: true, applied: parsed.applied.length, ms: Date.now() - started };
}

const adoptedSchema = z.object({
  people: z.number().int().nonnegative(),
  unclaimed: z.number().int().nonnegative(),
});

/** Has the new version settle who may work with which Bot in the transferred company. */
async function adopt(node: string, root: string, trial: string, hermesRoot: string) {
  const script = join(packageParts(root).server, "adopt-company.mjs");
  const result = await run(node, [script, trial, hermesRoot], { timeoutMs: 10 * 60_000 });
  if (!result.ok) throw new Error(lastLines(result.stderr || result.stdout));
  return adoptedSchema.parse(JSON.parse(result.stdout.trim().split("\n").at(-1) ?? ""));
}

/** What stopped a transfer, in the person's words and with what it is about. */
const transferProblem = (ui: Ui, error: unknown): string =>
  error instanceof Unverified
    ? ui.t(`update.unverified.${error.doubt}`, { subject: error.subject })
    : `${ui.t("update.uncertain")}\n${error instanceof Error ? error.message : String(error)}`;

async function tryMigrations(
  node: string,
  root: string,
  undo: ReturnType<typeof undoFiles>,
): Promise<Trial> {
  copyFileSync(undo.database, undo.trial);
  try {
    return await checkTrial(node, root, undo);
  } finally {
    rmSync(undo.trial, { force: true });
  }
}

/** The migrations' trial as the person follows it; a package without one passes. */
const tryDatabase = (ui: Ui, node: string, root: string, undo: ReturnType<typeof undoFiles>) =>
  existsSync(join(packageParts(root).server, "check-migrations.mjs"))
    ? ui.task(
        ui.t("update.trying"),
        () => tryMigrations(node, root, undo),
        (result) =>
          !result.ok
            ? ui.t("update.trialFailed")
            : result.applied > 0
              ? ui.t("update.tried", { count: result.applied })
              : ui.t("update.noChanges"),
      )
    : Promise.resolve<Trial>({ ok: true, applied: 0, ms: 0 });

/** A single-home company brought into a fresh database, and what the new version settled in it. */
interface Moved {
  transfer: Transfer;
  adopted: z.infer<typeof adoptedSchema>;
}

/** Brings a single-home company into a fresh database at `undo.trial` and checks it there. */
const tryTransfer = (
  ui: Ui,
  layout: Layout,
  state: InstallState,
  node: string,
  root: string,
  undo: ReturnType<typeof undoFiles>,
) =>
  ui.task(
    ui.t("update.transferring"),
    async (): Promise<{ trial: Trial; moved?: Moved }> => {
      const schema = await checkTrial(node, root, undo);
      if (!schema.ok) return { trial: schema };
      chmodSync(undo.trial, 0o600);
      const transfer = await transferSingleHome(layout, state, databaseOf(layout), undo.trial);
      const adopted = await adopt(node, root, undo.trial, transfer.root);
      const verified = await checkTrial(node, root, undo);
      return verified.ok ? { trial: schema, moved: { transfer, adopted } } : { trial: verified };
    },
    ({ trial }) => ui.t(trial.ok ? "update.transferred" : "update.trialFailed"),
  );

/** What the owner finds changed after a transfer. */
function transferNotes({ t }: Ui, { transfer, adopted }: Moved): string[] {
  const deleted = [...transfer.retired.keys()].sort().join(", ");
  return [
    ...(deleted ? [t("update.deletedBots", { names: deleted })] : []),
    ...(adopted.people > 1 ? [t("update.severalPeople")] : []),
    ...(adopted.unclaimed ? [t("update.unclaimed", { count: adopted.unclaimed })] : []),
  ];
}

/** Puts the saved database back in place of the one the new version changed, journals and all. */
function putDatabaseBack(saved: string, database: string): void {
  const temp = `${database}.restoring`;
  copyFileSync(saved, temp);
  chmodSync(temp, 0o600);
  for (const suffix of ["-wal", "-shm", "-journal"])
    rmSync(`${database}${suffix}`, { force: true });
  renameSync(temp, database);
}

/** Removes what earlier updates kept for versions no longer installed. */
function pruneUndo(layout: Layout): void {
  const folder = join(layout.home, "updates");
  if (!existsSync(folder)) return;
  for (const name of readdirSync(folder))
    if (!existsSync(join(layout.versions, name)))
      rmSync(join(folder, name), { recursive: true, force: true });
}

/**
 * Whether the disk holds what the update writes: two copies of each database, the new version, and
 * each Honcho's dump with the reserve a dump leaves free.
 */
async function hasRoom(ui: Ui, layout: Layout, workspaces: Workspaces): Promise<boolean> {
  const companies = [
    { home: layout.home, database: databaseOf(layout) },
    ...workspaces.map(({ layout: child }) => ({ home: child.home, database: child.database })),
  ];
  let needed = VERSION_ROOM;
  let memory = 0;
  for (const { home, database } of companies) {
    needed += 2 * databaseBytes(database);
    memory += await honchoBytes(home);
  }
  if (memory > 0) needed += memory + KEEP_FREE_BYTES;
  const free = freeBytes(layout.home);
  if (free >= needed) return true;
  ui.fail(ui.t("update.noRoom", { needed: sizeOf(needed), free: sizeOf(free) }));
  return false;
}

/** Saves memory's database; a dump that fails or would fill the disk leaves no part behind. */
async function saveMemory(home: string, file: string): Promise<void> {
  try {
    await dumpLeavingRoom(
      file,
      () => freeBytes(dirname(file)),
      (signal) => dumpHoncho(home, file, signal),
    );
  } catch (error) {
    rmSync(file, { force: true });
    throw error;
  }
}

/** Starts the server and waits until it answers with `version` and still does a moment later. */
async function startAndCheck(
  ui: Ui,
  services: Services,
  layout: Layout,
  port: number,
  version: string,
  timeoutMs: number,
): Promise<boolean> {
  const { t } = ui;
  await services.install(serverService(layout));
  await services.start("server", layout);
  const answer = await ui.task(
    t("update.waiting", { version }),
    async () => {
      const first = await waitForServer(layout, port, timeoutMs);
      if (first !== version) return first;
      await new Promise((resolve) => setTimeout(resolve, STEADY_MS));
      return waitForServer(layout, port, 15_000);
    },
    (answered) =>
      answered === version ? t("health.up", { version }) : t("update.noAnswer", { version }),
  );
  return answer === version;
}

/**
 * `novogent update`: installs the `novogent` package at `source` (the command's own, or the one the
 * desktop app carries) and switches the installation to it without risking its data. The server
 * keeps running while the version installs; then it stops, the database is saved as it is (and
 * memory's, when Novogent runs Honcho here), and the new version's migrations run on a copy first.
 * Only a clean trial switches versions, and a version that does not answer puts the saved database
 * and the previous version back by itself. Hermes's own update cannot be taken back, so it runs after
 * the trial, `withHermes` or when the new version needs a newer Hermes than the installed one; one
 * that stays too old stops the update before it changes Novogent. The previous version stays for
 * `novogent rollback`.
 */
export const update = (
  ui: Ui,
  home: string,
  source: string,
  withHermes: boolean,
  options: UpdateOptions = {},
) => withNewerBuild(ui, home, source, withHermes, switchVersion, options);

export interface UpdateOptions {
  /** Never updates Hermes: a version that needs a newer one is refused, for a run nobody watches. */
  keepHermes?: boolean;
  /** The desktop app updates this installation from now on; left out, the `novogent` command does. */
  maintainer?: InstallState["maintainer"];
}

/**
 * Tries the update the package at `source` brings, on copies, while the installed version keeps
 * running: the new version's packages, its database changes and a single-home company's transfer.
 * It switches nothing, leaves Hermes alone and removes what it made. Hermes's own update and the new
 * version's start are not tried.
 */
export const checkUpdate = (ui: Ui, home: string, source: string, withHermes: boolean) =>
  withNewerBuild(ui, home, source, withHermes, rehearse);

interface NewerBuild {
  layout: Layout;
  saved: InstallState;
  source: string;
  built: Build;
  fromRoot: string | null;
  withHermes: boolean;
  workspaces: Workspaces;
  options: UpdateOptions;
}

/** Runs `work` for a newer build with the installation and its backups held; an older one is refused. */
async function withNewerBuild(
  ui: Ui,
  home: string,
  source: string,
  withHermes: boolean,
  work: (ui: Ui, build: NewerBuild) => Promise<number>,
  options: UpdateOptions = {},
): Promise<number> {
  const { t } = ui;
  const found = installed(ui, home);
  if (!found) return 1;
  const { layout, state } = found;
  if (withHermes) {
    const warning = sharedHermesWarning(home, t);
    if (warning) {
      ui.fail(warning);
      return 1;
    }
  }
  const built = readPackage(source);
  const fromRoot = currentRoot(layout);
  const from = fromRoot ? readPackage(fromRoot) : null;
  if (from && compareBuilds(built, from) === 0) {
    ui.ok(t("update.same", { version: from.version }));
    return 0;
  }
  if (from && compareBuilds(built, from) < 0) {
    ui.fail(t("update.older", { version: built.version, installed: from.version }));
    return 1;
  }
  const releases: (() => void)[] = [];
  const lock = (directory: string) => {
    const files = backupFiles(directory);
    mkdirSync(files.folder, { recursive: true, mode: 0o700 });
    releases.push(holdRunning(files.running));
  };
  try {
    releases.push(holdService(home));
    lock(home);
    const workspaces = installedWorkspaces(layout, state);
    if (workspaces.length && built.workspaces !== 1) {
      ui.fail(t("update.incompatible"));
      return 1;
    }
    for (const workspace of workspaces) lock(workspace.layout.home);
    return await work(ui, {
      layout,
      saved: state,
      source,
      built,
      fromRoot,
      withHermes,
      workspaces,
      options,
    });
  } catch (error) {
    if (!(error instanceof BackupError && error.problem === "busy")) throw error;
    ui.fail(t("update.busy"));
    return 1;
  } finally {
    for (const release of releases.reverse()) release();
  }
}

const isOld = (version: string | null): version is string =>
  version !== null && compareVersions(version, HERMES_MIN_VERSION) < 0;

/**
 * The installed Hermes, and whether this update brings it up too; false when it has to and another
 * installation shares it. A Hermes that does not run at all (null) does not hold the update back:
 * `novogent repair` finds it.
 */
async function planHermes(
  ui: Ui,
  layout: Layout,
  hermes: InstallState["hermes"],
  asked: boolean,
  keep = false,
): Promise<{ version: string | null; due: boolean } | false> {
  const { t } = ui;
  const version = await hermesVersion(hermes);
  if (asked) return { version, due: true };
  if (!isOld(version)) return { version, due: false };
  if (keep) {
    ui.fail(t("update.hermesOld", { version, min: HERMES_MIN_VERSION }));
    return false;
  }
  ui.info(t("update.hermesNeeded", { version, min: HERMES_MIN_VERSION }));
  const warning = sharedHermesWarning(layout.home, t);
  if (!warning) return { version, due: true };
  ui.fail(warning);
  return false;
}

/** Runs Hermes's own update and answers the version it is at, or the problem when it is still too old. */
async function bringHermesUp(
  ui: Ui,
  hermes: InstallState["hermes"],
): Promise<{ version: string | null } | { problem: string }> {
  const { t } = ui;
  ui.step(t("hermes.updating"));
  const code = await updateHermes(ui.attach, hermes);
  if (code !== 0) ui.warn(t("hermes.updateFailed", { code }));
  const version = await hermesVersion(hermes);
  if (isOld(version))
    return { problem: t("update.hermesOld", { version, min: HERMES_MIN_VERSION }) };
  if (version && compareVersions(version, HERMES_TESTED_VERSION) > 0)
    ui.warn(t("update.hermesUntested", { version, tested: HERMES_TESTED_VERSION }));
  return { version };
}

async function rehearse(
  ui: Ui,
  { layout, saved, source, built, withHermes, workspaces }: NewerBuild,
): Promise<number> {
  const { t } = ui;
  ui.intro(t("update.checkTitle", { version: built.version }));
  if (!(await hasRoom(ui, layout, workspaces))) return 1;
  const hermes = await planHermes(ui, layout, saved.hermes, withHermes);
  if (!hermes) return 1;
  const choice = await findNode(saved.hermes.bin);
  if (!choice) {
    ui.fail(t("node.missing", { min: MIN_NODE }));
    return 1;
  }
  ui.info(describeNode(ui, choice));
  const node = nodeIn(choice.folder);
  const database = databaseOf(layout);
  const single = existsSync(database) && singleHomeStore(database);
  if (single && existsSync(undoFiles(layout, built.folder).database)) {
    ui.fail(t("update.savedTransfer"));
    return 1;
  }
  const version = join(layout.versions, built.folder);
  const installedBefore = existsSync(version);
  const undo = undoFiles(layout, `${built.folder}.check`);
  let trial: Trial = { ok: true, applied: 0, ms: 0 };
  let moved: Moved | undefined;
  try {
    const root = await ui.task(
      t("app.installing"),
      () => installVersion(layout, source, choice),
      () => t("update.checkInstalled"),
    );
    rmSync(undo.root, { recursive: true, force: true });
    mkdirSync(undo.root, { recursive: true, mode: 0o700 });
    try {
      if (single) ({ trial, moved } = await tryTransfer(ui, layout, saved, node, root, undo));
      const others = [
        ...(existsSync(database) && !single ? [database] : []),
        ...workspaces.map((child) => child.layout.database),
      ];
      for (const file of others) {
        if (!trial.ok) break;
        await copyDatabase(file, undo.database);
        chmodSync(undo.database, 0o600);
        trial = await tryDatabase(ui, node, root, undo);
        rmSync(undo.database, { force: true });
      }
    } catch (error) {
      trial = {
        ok: false,
        problem: single
          ? transferProblem(ui, error)
          : error instanceof Error
            ? error.message
            : String(error),
      };
    }
  } finally {
    rmSync(undo.root, { recursive: true, force: true });
    if (!installedBefore) rmSync(version, { recursive: true, force: true });
  }
  if (!trial.ok) {
    ui.note(trial.problem, t("update.stoppedBy"));
    ui.fail(t("update.checkFailed", { version: saved.version }));
    return 1;
  }
  const notes = [
    ...(moved ? [...transferNotes(ui, moved), t("update.checkOneWay")] : []),
    ...(hermes.due ? [t("update.checkHermes")] : []),
    t("update.checkUntried"),
  ];
  ui.note(notes.join("\n"), t("update.checkBefore"));
  ui.outro(t("update.checkDone", { version: saved.version }));
  return 0;
}

async function switchVersion(
  ui: Ui,
  { layout, saved, source, built, fromRoot, withHermes, workspaces, options }: NewerBuild,
): Promise<number> {
  const { t } = ui;
  ui.intro(t("update.title"));
  const database = databaseOf(layout);
  const hasDatabase = existsSync(database);
  if (!(await hasRoom(ui, layout, workspaces))) return 1;
  const hermes = await planHermes(ui, layout, saved.hermes, withHermes, options.keepHermes);
  if (!hermes) return 1;
  const withVersion = (version: string | null): InstallState => ({
    ...saved,
    hermes: { ...saved.hermes, version: version ?? saved.hermes.version },
  });
  let state = withVersion(hermes.version);
  let node = await settleNode(ui, layout, state.hermes.bin);
  const siblings = workspaces.map(({ record, layout: child, state: before }) => ({
    layout: child,
    before,
    undo: undoFiles(layout, join(built.folder, "workspaces", record.id)),
    next: { ...before, node, version: built.version, updatedAt: new Date().toISOString() },
    memorySaved: false,
  }));
  const root = await ui.task(
    t("app.installing"),
    () => installVersion(layout, source, node),
    () => t("app.installed", { folder: built.folder }),
  );
  const undo = undoFiles(layout, built.folder);
  if (existsSync(undo.database) && hasDatabase && singleHomeStore(database)) {
    ui.fail(t("update.savedTransfer"));
    return 1;
  }
  rmSync(undo.root, { recursive: true, force: true });
  mkdirSync(undo.root, { recursive: true, mode: 0o700 });
  const services = servicesFor(state.service);
  const dropNewVersion = () => {
    // A failed filesystem undo may have left the original database in the recovery directory.
    if (!existsSync(database) && existsSync(undo.database)) return;
    rmSync(join(layout.versions, built.folder), { recursive: true, force: true });
    rmSync(undo.root, { recursive: true, force: true });
  };

  // From here the server is stopped, so the saved database is exactly the one the new version
  // migrates; every way out below starts a version again.
  if (services)
    await ui.task(
      t("update.stopping"),
      () => stopServer(services, layout),
      () => t("update.stopped"),
    );
  let trial: Trial = { ok: true, applied: 0, ms: 0 };
  let memorySaved = false;
  let moved: Moved | undefined;
  let single = false;
  try {
    single = hasDatabase && singleHomeStore(database);
    if (single) {
      ({ trial, moved } = await tryTransfer(ui, layout, state, layout.node, root, undo));
    } else if (hasDatabase) {
      await ui.task(
        t("update.saving"),
        () => copyDatabase(database, undo.database),
        () => t("update.saved", { file: undo.database }),
      );
      chmodSync(undo.database, 0o600);
    }
    if (trial.ok && honchoInstalled(layout.home) && (await honchoRunning(layout.home)) === true) {
      try {
        await ui.task(
          t("update.savingMemory"),
          () => saveMemory(layout.home, undo.memory),
          () => t("update.memorySaved", { file: undo.memory }),
        );
        memorySaved = true;
      } catch (error) {
        if (error instanceof BackupError) trial = { ok: false, problem: t("update.diskFilled") };
        else ui.warn(t("update.memoryNotSaved"));
      }
    }
    if (trial.ok && hasDatabase && !single) trial = await tryDatabase(ui, layout.node, root, undo);
    for (const child of siblings) {
      if (!trial.ok) break;
      mkdirSync(child.undo.root, { recursive: true, mode: 0o700 });
      await copyDatabase(child.layout.database, child.undo.database);
      chmodSync(child.undo.database, 0o600);
      const result = await tryMigrations(layout.node, root, child.undo);
      if (!result.ok) {
        trial = result;
        break;
      }
      trial.ms += result.ms;
      if (honchoInstalled(child.layout.home) && (await honchoRunning(child.layout.home)) === true) {
        try {
          await saveMemory(child.layout.home, child.undo.memory);
          child.memorySaved = true;
        } catch (error) {
          if (error instanceof BackupError) trial = { ok: false, problem: t("update.diskFilled") };
          else ui.warn(t("update.memoryNotSaved"));
        }
      }
    }
    if (trial.ok && hermes.due) {
      const up = await bringHermesUp(ui, saved.hermes);
      if ("problem" in up) trial = { ok: false, problem: up.problem };
      else {
        state = withVersion(up.version);
        // Hermes's update may have moved its Node; the launcher follows it.
        node = await settleNode(ui, layout, state.hermes.bin);
        for (const child of siblings) child.next = { ...child.next, node };
      }
    }
  } catch (error) {
    trial = {
      ok: false,
      problem: single
        ? transferProblem(ui, error)
        : error instanceof Error
          ? error.message
          : String(error),
    };
  }

  if (!trial.ok) {
    ui.note(trial.problem, t("update.stoppedBy"));
    dropNewVersion();
    if (!services) {
      ui.fail(t("update.unchanged", { version: state.version }));
      return 1;
    }
    const back = await startAndCheck(
      ui,
      services,
      layout,
      state.port,
      state.version,
      START_TIMEOUT_MS,
    );
    ui.fail(
      back
        ? t("update.unchanged", { version: state.version })
        : t("update.stillDown", { version: state.version }),
    );
    return 1;
  }

  const transfer = moved?.transfer;
  const next: InstallState = {
    ...state,
    node,
    version: built.version,
    maintainer: options.maintainer,
    updatedAt: new Date().toISOString(),
  };
  let answered = false;
  let undoTransfer: (() => void) | undefined;
  const restore = () => {
    undoTransfer?.();
    for (const child of siblings) {
      if (services) putDatabaseBack(child.undo.database, child.layout.database);
      writeState(child.layout, child.before);
    }
  };
  try {
    if (transfer) {
      undoTransfer = await promoteTransfer(transfer, database, undo.trial, undo.database);
      ui.ok(t("update.saved", { file: undo.database }));
    }
    activate(layout, root);
    writeState(layout, next);
    for (const child of siblings) writeState(child.layout, child.next);
    answered =
      !services ||
      (await startAndCheck(
        ui,
        services,
        layout,
        state.port,
        built.version,
        START_TIMEOUT_MS + 4 * trial.ms,
      ));
    if (services && answered) {
      const checks = await Promise.all(
        siblings.map((child) => waitForServer(child.layout, child.next.port, 5000)),
      );
      answered = checks.every((version) => version === built.version);
    }
  } catch (error) {
    ui.warn(
      transfer
        ? transferProblem(ui, error)
        : error instanceof Error
          ? error.message
          : String(error),
    );
  }
  if (!answered) {
    if (!services) {
      restore();
      if (fromRoot) activate(layout, fromRoot);
      writeState(layout, state);
      dropNewVersion();
      ui.fail(t("update.unchanged", { version: state.version }));
      return 1;
    }
    ui.fail(t("update.didNotStart", { version: built.version }));
    ui.step(t("update.serverOutput"));
    await services.logs("server", layout, false, ui.attach);
    return revert(
      ui,
      services,
      layout,
      state,
      fromRoot,
      hasDatabase && !transfer ? undo.database : null,
      () => {
        if (transfer) dropNewVersion();
        else rmSync(join(layout.versions, built.folder), { recursive: true, force: true });
      },
      restore,
    );
  }

  if (services) {
    await reloadPlugin(ui, next);
    for (const child of siblings) {
      await reloadPlugin(ui, child.next);
      if (child.memorySaved || !honchoInstalled(child.layout.home))
        await refreshMemory(ui, child.layout, child.next);
      else ui.warn(t("update.memoryKept"));
    }
    if (memorySaved || !honchoInstalled(layout.home)) await refreshMemory(ui, layout, next);
    else ui.warn(t("update.memoryKept"));
  }
  if (moved) for (const note of transferNotes(ui, moved)) ui.warn(note);
  else {
    pruneVersions(layout);
    pruneUndo(layout);
  }
  ui.outro(t(services ? "update.done" : "manage.restartYourself"));
  return 0;
}

/**
 * Puts the installation back after the new version did not answer: the database as it was saved,
 * the previous version, its record and its service, and starts it.
 */
async function revert(
  ui: Ui,
  services: Services,
  layout: Layout,
  state: InstallState,
  fromRoot: string | null,
  saved: string | null,
  dropNewVersion: () => void,
  undoTransfer?: () => void,
): Promise<number> {
  const { t } = ui;
  if (!fromRoot) {
    ui.fail(t("update.cannotRevert"));
    return 1;
  }
  ui.step(t("update.reverting", { version: state.version }));
  await stopServer(services, layout);
  undoTransfer?.();
  if (saved) putDatabaseBack(saved, databaseOf(layout));
  activate(layout, fromRoot);
  writeState(layout, state);
  dropNewVersion();
  const back = await startAndCheck(
    ui,
    services,
    layout,
    state.port,
    state.version,
    START_TIMEOUT_MS,
  );
  if (back) ui.warn(t("update.reverted", { version: state.version }));
  else
    ui.fail(
      t("update.revertFailed", {
        version: state.version,
        file: saved ?? databaseOf(layout),
      }),
    );
  return 1;
}
