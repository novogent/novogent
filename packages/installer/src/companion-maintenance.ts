import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

import { HERMES_MIN_VERSION, resolveHermesInstall } from "@novogent/hermes/install";
import { z } from "zod";

import { alive } from "./backup/running";
import { companionService, withCompanionLock, type Companion } from "./companion";
import {
  companionLayout,
  companionName,
  connectionFile,
  pairedCompanion,
} from "./companion-config";
import { inspectHome } from "./detect/hermes";
import { compareVersions, detectSystem } from "./detect/system";
import type { Layout } from "./layout";
import { run } from "./run";
import { writeAtomic, type HermesChoice } from "./state";
import {
  activate,
  activeVersion,
  compareBuilds,
  installedRoot,
  installVersion,
  readPackage,
  type Build,
} from "./steps/app";
import { installPlugin, reloadNovogentPlugin, stopOwnGateway } from "./steps/hermes";
import { writeLauncher } from "./steps/node";
import { servicesFor, type Services } from "./steps/service";
import { Stop, type Ui } from "./ui";

interface Maintenance {
  home: string;
  address: string;
  action: "repair" | "update" | "rollback" | "uninstall";
  source: string;
  purge?: boolean;
  withHermes?: boolean;
}

const journal = z.strictObject({
  identity: z.string(),
  folder: z.string(),
  installed: z.boolean(),
  running: z.boolean(),
});
const receipt = z.strictObject({
  identity: z.string(),
  version: z.string(),
  pid: z.number().int(),
});

/** Never activate a link into a neighbouring installation, even for a recovery. */
function ownedBuild(layout: Layout, folder: string) {
  const root = installedRoot(layout, folder);
  for (const path of [
    root,
    join(root, "package.json"),
    join(root, "server", "companion.mjs"),
    join(root, "hermes-plugin"),
  ]) {
    if (realpathSync(path) !== path) throw new Error("Invalid companion package path");
  }
  const build = readPackage(root);
  if (build.folder !== folder) throw new Error("Invalid companion package version");
  return build;
}

function olderBuild(layout: Layout, current: Build): Build | null {
  let best: Build | null = null;
  for (const folder of readdirSync(layout.versions)) {
    try {
      const build = ownedBuild(layout, folder);
      if (compareBuilds(build, current) < 0 && (!best || compareBuilds(build, best) > 0))
        best = build;
    } catch {
      // An interrupted install or an unowned version is never a rollback target.
    }
  }
  return best;
}

/** Use this version's gateway client. Neither local check opens the company connection. */
async function probe(peer: Companion, build: Build, mode: "--idle" | "--verify") {
  const root = installedRoot(peer.layout, build.folder);
  const result = await run(
    process.execPath,
    [join(root, "server", "companion.mjs"), peer.base, peer.address, mode],
    { cwd: peer.workspace, timeoutMs: 90_000 },
  );
  return result.ok;
}

async function startConnected(peer: Companion, identity: string, build: Build, services: Services) {
  const { layout } = peer;
  const file = connectionFile(layout);
  rmSync(file, { force: true });
  await services.install(companionService(peer));
  await services.start("server", layout);
  const until = Date.now() + 90_000;
  while (Date.now() < until) {
    if (existsSync(file)) {
      const ack = receipt.parse(JSON.parse(readFileSync(file, "utf8")));
      if (ack.identity !== identity || ack.version !== build.folder || !alive(ack.pid))
        return false;
      if ((await services.status("server", layout)).running) return true;
    }
    await wait(500);
  }
  return false;
}

/** Companion maintenance never installs Hermes, runs a company server or applies migrations. */
export async function maintainCompanion(
  ui: Ui,
  options: Maintenance,
  manager?: Services,
): Promise<number> {
  const { t } = ui;
  try {
    if (options.purge || options.withHermes) throw new Stop(t("companion.options"));
    if (!companionName.safeParse(options.address).success)
      throw new Stop(t("companion.invalidName"));
    const peer = companionLayout(options.home, options.address, "install");
    if (!existsSync(peer.layout.home)) throw new Stop(t("companion.missing"));
    return await withCompanionLock(ui, peer, async () => {
      const record = pairedCompanion(peer.layout);
      if (!record) throw new Stop(t("companion.missing"));
      const services = manager ?? servicesFor((await detectSystem()).service.manager);
      if (!services) throw new Stop(t("companion.unavailable"));
      const { layout } = peer;
      if (readFileSync(join(layout.hermesHome, "install_id"), "utf8").trim() !== record.identity)
        throw new Stop(t("companion.foreign"));
      const install = await resolveHermesInstall({
        HERMES_BIN: record.bin,
        HERMES_AGENT_DIR: record.agentDir,
        HERMES_HOME: layout.hermesHome,
        HERMES_GATEWAY_LOCK_DIR: layout.hermesLocks,
      }).catch(() => null);
      if (!install?.version || compareVersions(install.version, HERMES_MIN_VERSION) < 0)
        throw new Stop(t("companion.incompatible", { min: HERMES_MIN_VERSION }));
      const choice: HermesChoice = {
        mode: "separate",
        bin: record.bin,
        agentDir: record.agentDir,
        version: install.version,
        home: layout.hermesHome,
        lockDir: layout.hermesLocks,
      };
      return changeCompanion(ui, options, peer, record.identity, services, choice);
    });
  } catch (error) {
    ui.fail(error instanceof Stop ? error.message : t("companion.maintenanceFailed"));
    return 1;
  }
}

async function changeCompanion(
  ui: Ui,
  options: Maintenance,
  peer: Companion,
  identity: string,
  services: Services,
  choice: HermesChoice,
) {
  const { layout, workspace } = peer;
  const { t } = ui;
  const pending = join(layout.home, ".maintenance");
  const interrupted = existsSync(pending)
    ? journal.parse(JSON.parse(readFileSync(pending, "utf8")))
    : null;
  if (interrupted && interrupted.identity !== identity) throw new Stop(t("companion.foreign"));
  const folder = interrupted?.folder ?? activeVersion(layout);
  if (!folder) throw new Stop(t("companion.missing"));
  const before = ownedBuild(layout, folder);
  let target = before;
  const node = {
    folder: dirname(process.execPath),
    version: process.versions.node,
    source: "system" as const,
  };
  if (!interrupted && options.action === "update") {
    const build = readPackage(options.source);
    const order = compareBuilds(build, before);
    if (order === 0) {
      ui.ok(t("update.same", { version: before.version }));
      return 0;
    }
    if (order < 0) throw new Stop(t("companion.older"));
    await ui.task(t("app.installing"), () => installVersion(layout, options.source, node));
    target = ownedBuild(layout, build.folder);
  }
  if (!interrupted && options.action === "rollback") {
    const older = olderBuild(layout, before);
    if (!older) throw new Stop(t("rollback.none"));
    target = older;
  }

  const profiles = inspectHome(layout.hermesHome).profiles;
  ui.info(t("companion.affected", { name: peer.address, bots: profiles.join(", ") }));
  mkdirSync(workspace, { recursive: true, mode: 0o700 });
  if (!(await probe(peer, before, "--idle"))) throw new Stop(t("companion.working"));
  const status = await services.status("server", layout);
  const previous = interrupted ?? {
    identity,
    folder,
    installed: status.installed,
    running: status.running,
  };
  const source = join(layout.current, "hermes-plugin");
  const refresh = async (build: Build) => {
    activate(layout, installedRoot(layout, build.folder));
    await installPlugin(choice, source, workspace);
    const reloaded = await reloadNovogentPlugin(layout.hermesHome);
    if (reloaded.failed.length) {
      // The control socket is unavailable on Windows. Only an idle, verified home may restart.
      if (!(await probe(peer, build, "--idle")) || !(await stopOwnGateway(choice))?.ok)
        return false;
    }
    return probe(peer, build, "--verify");
  };
  const restore = async () => {
    if ((await services.status("server", layout)).running) await services.stop("server", layout);
    if (!(await refresh(before))) return false;
    if (previous.running) {
      if (!(await startConnected(peer, identity, before, services))) return false;
    } else if (previous.installed) await services.install(companionService(peer));
    else await services.uninstall("server", layout);
    rmSync(pending, { force: true });
    return true;
  };
  if (interrupted) {
    const back = await restore().catch(() => false);
    ui.fail(t(back ? "companion.recovered" : "companion.recoveryFailed"));
    return 1;
  }
  writeAtomic(pending, JSON.stringify(previous), 0o600);
  try {
    if (status.running) await services.stop("server", layout);
    if (options.action === "uninstall") {
      if (!(await probe(peer, before, "--idle")) || !(await stopOwnGateway(choice))?.ok)
        throw new Stop(t("companion.maintenanceFailed"));
      if (status.installed) await services.uninstall("server", layout);
      const after = await services.status("server", layout);
      if (after.running || after.installed) throw new Stop(t("companion.maintenanceFailed"));
      rmSync(pending, { force: true });
      const plugin = join(layout.hermesHome, "plugins", "novogent");
      if (lstatSync(plugin, { throwIfNoEntry: false })?.isSymbolicLink()) rmSync(plugin);
      rmSync(connectionFile(layout), { force: true });
      rmSync(layout.current, { force: true });
      rmSync(layout.node, { force: true });
      rmSync(layout.versions, { recursive: true, force: true });
      ui.outro(t("companion.removed"));
      return 0;
    }
    if (options.action === "repair" && !existsSync(layout.node))
      writeLauncher(layout, node, choice.bin);
    if (!(await refresh(target)) || !(await startConnected(peer, identity, target, services)))
      throw new Stop(t("companion.maintenanceFailed"));
    rmSync(pending, { force: true });
    ui.outro(t("companion.maintained", { name: peer.address, version: target.version }));
    return 0;
  } catch {
    if (!existsSync(pending)) throw new Stop(t("companion.maintenanceFailed"));
    const back = await restore().catch(() => false);
    ui.fail(t(back ? "companion.recovered" : "companion.recoveryFailed"));
    return 1;
  }
}
