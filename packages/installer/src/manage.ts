import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

import { applyAccess, chooseAccess, type AccessFlags } from "./access";
import {
  backupFiles,
  BackupError,
  isRecoveryKey,
  readBackupSettings,
  runBackup,
  serverBackup,
  runRestore,
  backupProblemSchema,
  type RestoreStage,
} from "./backup";
import { databaseOf, recoveryState, type RecoveryState } from "./backup/make";
import { newerMigrations } from "./company-data";
import { commitAccess } from "./access-change";
import { defaultHermesHome, detectHermes, hermesHomeRoot, inspectHome } from "./detect/hermes";
import { detectSystem } from "./detect/system";
import { setupLink, waitForServer, waitsForOwner } from "./finish";
import { layoutOf, serviceHome, type Layout } from "./layout";
import { borrowedPort, closeWays, restartServer, tunnelNeedsPort } from "./listening";
import { hermesLines, homeLines, systemLines } from "./report";
import {
  readEnvFile,
  readOwnerCode,
  readInstallation,
  writeEnvFile,
  writeState,
  type InstallState,
} from "./state";
import { activate, activeVersion, currentRoot, readPackage } from "./steps/app";
import { downloadCloudflared, findCloudflared, startQuickTunnel } from "./steps/cloudflare";
import { isOwnHome, reloadNovogentPlugin, stopOwnGateway } from "./steps/hermes";
import { honchoAddress, honchoRunning, refreshHoncho, removeHoncho } from "./steps/honcho";
import { serverService, servicesFor, type Part } from "./steps/service";
import type { InstallerKey } from "./strings";
import type { Ui } from "./ui";
import { installedWorkspaces, readWorkspaces, workspaceAddress } from "./workspaces";

/** The installation at `home`, or null after telling the person there is none. */
export function installed(ui: Ui, home: string): { layout: Layout; state: InstallState } | null {
  const layout = layoutOf(home);
  const state = readInstallation(layout);
  if (!state) {
    ui.fail(ui.t("manage.notInstalled", { home }));
    return null;
  }
  return { layout, state };
}

/** `novogent doctor`: what this machine has for Novogent, read only. */
export async function doctor(ui: Ui, home: string): Promise<number> {
  const { t } = ui;
  ui.intro(t("doctor.title"));
  const layout = layoutOf(home);
  const state = readInstallation(layout);
  const [system, hermes] = await Promise.all([
    detectSystem(),
    detectHermes(process.env, state?.hermes.bin),
  ]);
  ui.note(systemLines(t, system).join("\n"), t("system.title"));
  ui.note(hermesLines(t, hermes).join("\n"), t("hermes.title"));
  const homes = new Set([hermesHomeRoot() ?? defaultHermesHome()]);
  if (state?.hermes.home) homes.add(state.hermes.home);
  ui.note(
    [...homes].flatMap((path) => homeLines(t, inspectHome(path))).join("\n"),
    t("home.title"),
  );
  if (state) await reportInstall(ui, layout, state);
  else ui.info(t("doctor.noInstall", { home }));
  ui.outro(t("doctor.done"));
  return 0;
}

async function reportInstall(ui: Ui, layout: Layout, state: InstallState) {
  const { t } = ui;
  const services = servicesFor(state.service);
  const service = layoutOf(serviceHome(layout.home));
  const url = workspaceAddress(layout, state);
  const lines = [
    t("status.version", { version: state.version, root: currentRoot(layout) ?? "-" }),
    t("status.address", { url }),
    t("status.access", { kind: t(`status.kinds.${state.access.kind}`) }),
    t("status.workspace", { path: state.workspace }),
    t("status.hermes", { bin: state.hermes.bin, home: state.hermes.home ?? defaultHermesHome() }),
  ];
  if (services) {
    const server = await services.status("server", service);
    lines.push(t("status.server", { state: server.detail }));
    if (state.access.kind === "cloudflare" || state.access.kind === "cloudflare-token") {
      const tunnel = await services.status("tunnel", layout);
      lines.push(t("status.tunnel", { state: tunnel.detail }));
    }
  } else lines.push(t("status.noService"));
  const memory = honchoAddress(layout.home);
  if (memory) {
    const running = await honchoRunning(layout.home);
    lines.push(
      t("status.memory", {
        url: memory,
        state: t(
          running === null
            ? "status.memoryUnknown"
            : running
              ? "status.memoryUp"
              : "status.memoryDown",
        ),
      }),
    );
  }
  const health = await waitForServer(layout, state.port, 3_000);
  lines.push(
    health === null ? `✗ ${t("status.down")}` : `✓ ${t("status.up", { version: health })}`,
  );
  const ownerCode = service.home === layout.home && readOwnerCode(layout.ownerCode);
  if (ownerCode && health !== null && (await waitsForOwner(state.port)))
    lines.push(t("status.ownerLink", { link: setupLink(url, ownerCode) }));
  ui.note(lines.join("\n"), t("status.title"));
}

/** `novogent status`: the installation, its services and whether the server answers. */
export async function status(ui: Ui, home: string): Promise<number> {
  const found = installed(ui, home);
  if (!found) return 1;
  await reportInstall(ui, found.layout, found.state);
  return 0;
}

/**
 * `novogent start|stop|restart`: the server's service, and the tunnel's when it has one. A tunnel
 * that needs the server's port is started by the server itself, once it holds the port.
 */
export async function control(
  ui: Ui,
  home: string,
  action: "start" | "stop" | "restart",
): Promise<number> {
  const found = installed(ui, home);
  if (!found) return 1;
  const services = servicesFor(found.state.service);
  if (!services) {
    ui.fail(ui.t("manage.noService"));
    return 1;
  }
  if (action === "stop") await closeWays(found.layout);
  if (action === "restart") await restartServer(services, found.layout);
  else await services[action]("server", found.layout);
  for (const { layout, state } of [found, ...installedWorkspaces(found.layout, found.state)]) {
    if (state.access.kind === "cloudflare" && !tunnelNeedsPort(layout, state.access))
      await services[action]("tunnel", layout);
    if (action === "stop") await stopGateway(ui, state);
  }
  const done = {
    start: "manage.started",
    stop: "manage.stopped",
    restart: "manage.restarted",
  } as const;
  ui.ok(ui.t(done[action]));
  return 0;
}

/** `novogent logs [--follow] [--tunnel]`. */
export async function logs(ui: Ui, home: string, follow: boolean, part: Part): Promise<number> {
  const found = installed(ui, home);
  if (!found) return 1;
  const services = servicesFor(found.state.service);
  if (!services) {
    ui.fail(ui.t("manage.noService"));
    return 1;
  }
  return services.logs(part, found.layout, follow, ui.attach);
}

/**
 * Restarts the server and waits for it to answer, then runs `then`, so a step that needs the new
 * server (the plugin reload) finds it up.
 */
async function restartAndWait(
  ui: Ui,
  layout: Layout,
  state: InstallState,
  done: string,
  then?: (ui: Ui, state: InstallState) => Promise<void>,
): Promise<number> {
  const { t } = ui;
  const services = servicesFor(state.service);
  if (!services) {
    await then?.(ui, state);
    ui.outro(t("manage.restartYourself"));
    return 0;
  }
  // This version's service definition replaces the installed one, so a change to it reaches an
  // installation through its next update.
  await restartServer(services, layout, serverService(layout));
  const version = await ui.task(
    t("health.waiting"),
    () => waitForServer(layout, state.port),
    (answer) => (answer === null ? t("health.timeout") : t("health.up", { version: answer })),
  );
  await then?.(ui, state);
  ui.outro(version === null ? t("health.failed") : done);
  return version === null ? 1 : 0;
}

/** Stops the gateway of Novogent's own Hermes home after its server stopped; see `stopOwnGateway`. */
async function stopGateway(ui: Ui, state: InstallState): Promise<void> {
  const { t } = ui;
  if (!isOwnHome(state.hermes)) return;
  const result = await ui.task(
    t("gateway.stopping"),
    () => stopOwnGateway(state.hermes),
    (answer) => (answer?.ok === false ? t("gateway.notStopped") : t("gateway.stopped")),
  );
  if (result && !result.ok)
    ui.warn((result.stderr || result.stdout).trim().split("\n").slice(-3).join("\n"));
}

/** Brings the Honcho Novogent set up here to this version's compose file and images. */
export async function refreshMemory(ui: Ui, layout: Layout, state: InstallState): Promise<void> {
  const { t } = ui;
  if (!honchoAddress(layout.home)) return;
  const result = await ui.task(
    t("memory.updating"),
    () => refreshHoncho(layout.home, state.port),
    (answer) => (answer === "failed" ? t("memory.updateFailed") : t("memory.updated")),
  );
  if (result === "failed") ui.warn(t("memory.updateFailedNote"));
}

/**
 * The plugin's files changed with the version, but a running gateway keeps the modules it loaded;
 * this has it load them again, after the server, so the new hooks call routes that exist.
 */
export async function reloadPlugin(ui: Ui, state: InstallState): Promise<void> {
  const { t } = ui;
  const result = await ui.task(
    t("plugin.reloading"),
    () => reloadNovogentPlugin(state.hermes.home, state.hermes.lockDir),
    ({ reloaded, failed }) =>
      reloaded.length > 0
        ? t("plugin.reloaded", { count: reloaded.length })
        : failed.length > 0
          ? t("plugin.notReloaded")
          : t("plugin.noGateway"),
  );
  if (result.failed.length > 0)
    ui.warn(t("plugin.reloadFailed", { bots: result.failed.join(", ") }));
}

/** `novogent connect`: changes how people reach the installation and restarts what it needs. */
export async function connect(ui: Ui, home: string, flags: AccessFlags): Promise<number> {
  const { t } = ui;
  const found = installed(ui, home);
  if (!found) return 1;
  const { layout, state } = found;
  ui.intro(t("connect.title"));
  const kind = await chooseAccess(ui, flags, state.access);
  const plan = await applyAccess(ui, kind, {
    layout,
    port: state.port,
    flags,
    current: state.access,
  });
  const next = await commitAccess(layout, state, plan);
  ui.address(plan.url, t("connect.address"));
  return restartAndWait(ui, layout, next, t("connect.done", { url: plan.url }));
}

/**
 * `novogent tunnel --quick`: a temporary Cloudflare address with no account, for a first try. The
 * server trusts it until `until` settles (Ctrl+C in a terminal), when the address goes away again.
 * cloudflared reaches the server through a port this process holds, never one the server can leave.
 */
export async function quickTunnel(ui: Ui, home: string, until: Promise<void>): Promise<number> {
  const { t } = ui;
  const found = installed(ui, home);
  if (!found) return 1;
  const { layout, state } = found;
  const bin =
    findCloudflared(layout) ??
    (await ui.task(
      t("access.cloudflare.downloading"),
      () => downloadCloudflared(layout),
      () => t("access.cloudflare.downloaded"),
    ));
  const lent = new AbortController();
  const { url, child, ended } = await ui.task(t("quick.starting"), async () =>
    startQuickTunnel(bin, await borrowedPort(layout, state.port, lent.signal)),
  );
  const services = servicesFor(state.service);
  let answered = false;
  try {
    const saved = readEnvFile(layout.env);
    const trusted = [saved.TRUSTED_ORIGINS, url].filter(Boolean).join(",");
    writeEnvFile(layout.env, { ...saved, TRUSTED_ORIGINS: trusted });
    if (services) await restartServer(services, layout);
    answered = (await waitForServer(layout, state.port)) !== null;
    if (answered) {
      ui.address(url, t("quick.ready"));
      ui.warn(t("quick.temporary"));
      await Promise.race([until, ended]);
    }
  } finally {
    child.kill();
    lent.abort();
    // Read again: remote access may have changed in Settings while the address was up.
    const now = readEnvFile(layout.env);
    const kept = (now.TRUSTED_ORIGINS ?? "")
      .split(",")
      .filter((origin) => origin && origin !== url);
    writeEnvFile(layout.env, { ...now, TRUSTED_ORIGINS: kept.join(",") || undefined });
  }
  if (services) await restartServer(services, layout);
  if (!answered) {
    ui.fail(t("health.failed"));
    return 1;
  }
  ui.outro(t("quick.closed"));
  return 0;
}

/** `novogent rollback`: back to the version installed before the current one. */
export async function rollback(ui: Ui, home: string): Promise<number> {
  const found = installed(ui, home);
  if (!found) return 1;
  const { layout, state } = found;
  const active = activeVersion(layout);
  const older = readdirSync(layout.versions)
    .filter((name) => name !== active && !name.endsWith(".partial"))
    .map((name) => join(layout.versions, name))
    .filter((path) => statSync(path).isDirectory())
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  if (!older) {
    ui.fail(ui.t("rollback.none"));
    return 1;
  }
  const root = join(older, "node_modules", "novogent");
  const registry = "20261221001404_hermes_installations";
  if (
    existsSync(join(layout.current, "migrations", registry)) &&
    !existsSync(join(root, "migrations", registry))
  ) {
    ui.fail(ui.t("rollback.incompatible"));
    return 1;
  }
  const children = installedWorkspaces(layout, state);
  // The older version refuses a database a newer one changed, so say it while this one still runs.
  const undo = join(layout.home, "updates", active ?? "");
  const changed = [
    { file: databaseOf(layout), saved: join(undo, "novogent.db") },
    ...children.map((child) => ({
      file: child.layout.database,
      saved: join(undo, "workspaces", child.record.id, "novogent.db"),
    })),
  ].filter(({ file }) => newerMigrations(file, join(root, "migrations")).length > 0);
  if (changed.length > 0) {
    ui.fail(ui.t("rollback.newerData"));
    for (const paths of changed.filter(({ saved }) => existsSync(saved)))
      ui.info(ui.t("rollback.savedData", paths));
    return 1;
  }
  const { version, folder, workspaces } = readPackage(root);
  if (children.length && workspaces !== 1) {
    ui.fail(ui.t("update.incompatible"));
    return 1;
  }
  activate(layout, root);
  for (const target of [found, ...children])
    writeState(target.layout, { ...target.state, version, updatedAt: new Date().toISOString() });
  return restartAndWait(ui, layout, state, ui.t("rollback.done", { folder }), async () => {
    for (const target of [found, ...children]) await reloadPlugin(ui, target.state);
  });
}

/**
 * `novogent uninstall`: removes the services and the installed versions. The data (database,
 * secret, Novogent's own Hermes home, the workspace) stays unless `--purge` names it, so a
 * reinstall finds the company again.
 */
export async function uninstall(ui: Ui, home: string, purge: boolean): Promise<number> {
  const { t } = ui;
  const found = installed(ui, home);
  if (!found) return 1;
  const { layout, state } = found;
  const companions = join(layout.home, "companions");
  const canPurge = () => {
    if (readWorkspaces(home, state.port).length) {
      ui.fail(t("update.protected"));
      return false;
    }
    if (!existsSync(companions) || readdirSync(companions).length === 0) return true;
    ui.fail(t("companion.protected"));
    return false;
  };
  if (purge && !canPurge()) return 1;
  const services = servicesFor(state.service);
  const children = installedWorkspaces(layout, state);
  await closeWays(layout);
  if (services) await services.uninstall("server", layout);
  // Before the versions go: the gateways run the plugin from the current one.
  for (const target of [found, ...children]) {
    if (services) await services.uninstall("tunnel", target.layout);
    await stopGateway(ui, target.state);
    await removeHoncho(target.layout.home, false);
  }
  rmSync(layout.versions, { recursive: true, force: true });
  rmSync(layout.current, { force: true });
  rmSync(layout.node, { force: true });
  if (purge) {
    // `--purge` already names the deletion; a person at the terminal confirms it once more.
    const confirmed =
      !ui.attended ||
      (await ui.confirm(t("uninstall.purgeQuestion", { home: layout.home }), false));
    if (confirmed) {
      await removeHoncho(layout.home, true);
      if (!canPurge()) return 1;
      rmSync(layout.home, { recursive: true, force: true });
    }
  }
  ui.ok(
    existsSync(layout.home)
      ? t("uninstall.keptData", { home: layout.home })
      : t("uninstall.purged"),
  );
  return 0;
}

/** A size as people read it: "34 MB". */
export const sizeOf = (bytes: number) =>
  bytes < 1 << 20
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${Math.round(bytes / (1 << 20))} MB`;

/**
 * What a backup and a restore need to know of the Novogent at `home`, or null after saying why it
 * cannot be: none is there, or another user runs the command (root in a container), whose files the
 * server could not read afterwards.
 */
function recoverable(ui: Ui, home: string): RecoveryState | null {
  const state = recoveryState(layoutOf(home));
  const folder = statSync(home, { throwIfNoEntry: false });
  if (!state || !folder) {
    ui.fail(ui.t("manage.notInstalled", { home }));
    return null;
  }
  if (!state.installed && process.getuid && process.getuid() !== folder.uid) {
    ui.fail(ui.t("backup.otherUser"));
    return null;
  }
  return state;
}

/** `novogent backup`: a backup now, with the settings Settings, Backups keeps. */
export async function backupNow(ui: Ui, home: string): Promise<number> {
  const { t } = ui;
  if (!recoverable(ui, home)) return 1;
  if (!readBackupSettings(home).recipient) {
    ui.fail(t("backup.off"));
    return 1;
  }
  ui.intro(t("backup.title"));
  try {
    const asked = await serverBackup(home, null);
    const { last, notes } =
      asked?.kind === "run"
        ? { last: asked.last, notes: [] }
        : await runBackup(home, {
            step: (step) => ui.step(t(`backup.steps.${step}`)),
          });
    if (last.missing.includes("machines")) ui.warn(t("backup.missingMachines"));
    if (last.missing.includes("memory")) ui.warn(t("backup.missingMemory"));
    if (last.missing.includes("hermesFiles")) ui.warn(t("backup.missingHermesFiles"));
    if (last.missing.includes("memoryElsewhere")) ui.warn(t("backup.missingMemoryElsewhere"));
    if (last.folder === "failed") ui.warn(t("backup.folderFailed"));
    if (last.s3 === "failed") ui.warn(t("backup.s3Failed"));
    for (const note of notes) ui.info(note);
    const file = join(home, "backups", last.name ?? "");
    ui.outro(t("backup.done", { file, size: sizeOf(last.size ?? 0) }));
    return 0;
  } catch (error) {
    const problem = backupProblemSchema.safeParse(error instanceof BackupError && error.problem);
    if (!problem.success) throw error;
    ui.fail(t(`backup.problems.${problem.data}`));
    return 1;
  }
}

/**
 * `novogent restore <file>`: puts a backup in place of this installation's data, here or on another
 * computer after `novogent onboard`, through the restore Settings, Backups runs too (`runRestore`);
 * the undo is restoring the backup it takes of this installation first. In a container it leaves the
 * opened backup for the next start and ends the server.
 */
export async function restore(ui: Ui, home: string, file: string, key?: string): Promise<number> {
  const { t } = ui;
  const state = recoverable(ui, home);
  if (!state) return 1;
  const language = readInstallation(layoutOf(home))?.language ?? "en";
  if (!existsSync(file) || !statSync(file).isFile()) {
    ui.fail(t("restore.noFile", { file }));
    return 1;
  }
  ui.intro(t("restore.title"));
  const recoveryKey =
    key ??
    (await ui.secret(t("restore.askKey"), (value) =>
      isRecoveryKey(value) ? undefined : t("restore.notAKey"),
    ));
  const date = (iso: string) => new Date(iso).toLocaleString(language, { calendar: "gregory" });
  const undoFile = (name: string) => join(backupFiles(home).folder, name);
  const end = await runRestore(home, { place: "file", file }, recoveryKey, {
    stage: (stage) => ui.step(t(RESTORE_STAGES[stage])),
    opened: (manifest) => {
      ui.ok(t("restore.opened", { date: date(manifest.createdAt) }));
      ui.note(
        [
          t("restore.summary", {
            date: date(manifest.createdAt),
            novogent: manifest.novogent,
            hermes: manifest.hermes.version ?? "?",
          }),
          t(manifest.honcho ? "restore.summaryMemory" : "restore.summaryNoMemory"),
        ].join("\n"),
        t("restore.summaryTitle"),
      );
    },
    undoMade: (made) => {
      ui.ok(t("restore.undoPointMade", { file: made.file }));
      // Said before the server ends, which in a container ends this command too.
      if (!state.installed)
        ui.note(
          [t("restore.nextStart"), t("restore.nextStartUndo", { file: made.file })].join("\n"),
        );
    },
    memoryFailed: (problem) =>
      ui.warn(t("restore.memoryFailed", { problem: t(`memory.problems.${problem}`) })),
  });
  if (!end) return 0;

  if (end.outcome === "failed") {
    if (end.problem === "wrongKey" || end.problem === "notABackup" || end.problem === "otherAccess")
      ui.fail(t(`restore.${end.problem}`));
    else if (end.problem === "otherVersion") {
      ui.fail(t("restore.otherVersion"));
      if (end.detail) ui.info(end.detail);
    } else if (end.problem === "busy") ui.fail(t("backup.problems.busy"));
    else if (end.problem === "undoPoint" && end.backupProblem)
      ui.fail(t(`backup.problems.${end.backupProblem}`));
    else if (end.problem === "hermesRefused") {
      // Nothing of this installation changed when Hermes refused; it runs again as it was.
      ui.fail(t("restore.hermesRefused"));
      if (end.detail) ui.info(end.detail);
      ui.outro(t(servicesFor(state.service) ? "restore.unchanged" : "restore.startYourself"));
    } else {
      ui.fail(t("restore.failed"));
      if (end.detail) ui.info(end.detail);
      if (end.changed && end.undo) ui.info(t("restore.undo", { file: undoFile(end.undo) }));
    }
    return 1;
  }
  if (end.hermesNote) ui.warn(`${t("restore.hermesNote")}\n${end.hermesNote}`);
  if (end.workspaceAside) ui.info(t("restore.workspaceAside", { folder: end.workspaceAside }));
  if (end.server === "startYourself") ui.info(t("restore.startYourself"));
  if (end.server === "notAnswering") ui.warn(t("health.failed"));
  ui.outro(t("restore.done", { file: undoFile(end.undo) }));
  return end.server === "notAnswering" ? 1 : 0;
}

/** The installer's words for each stage of a restore. */
const RESTORE_STAGES = {
  fetching: "restore.fetching",
  opening: "restore.opening",
  undoPoint: "restore.undoPoint",
  stopping: "restore.stopping",
  hermes: "restore.steps.hermes",
  database: "restore.steps.database",
  workspace: "restore.steps.workspace",
  memory: "restore.steps.memory",
  starting: "health.waiting",
} as const satisfies Record<RestoreStage, InstallerKey>;
