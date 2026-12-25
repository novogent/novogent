import { existsSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";

import {
  applyAccess,
  chooseAccess,
  releaseAccess,
  type AccessFlags,
  type AccessKind,
  type AccessPlan,
} from "./access";
import {
  defaultHermesHome,
  detectHermes,
  hermesHomeIn,
  hermesHomeRoot,
  inspectHome,
  isHermesHome,
  probe,
  programIn,
  type HermesCandidate,
} from "./detect/hermes";
import {
  detectSystem,
  installationPort,
  portFree,
  type ServiceManager,
  type SystemReport,
} from "./detect/system";
import { answersOn, waitForServer, waitsForOwner } from "./finish";
import { assertCompanyPath, DEFAULT_PORT, defaultWorkspace, layoutOf, type Layout } from "./layout";
import { installTunnel, stopServer, tunnelNeedsPort } from "./listening";
import { homeLines, hermesLines, systemLines } from "./report";
import { writeServerEnv } from "./server-env";
import { run } from "./run";
import {
  ensureOwnerCode,
  readState,
  securePrivate,
  writeState,
  type HermesChoice,
  type InstallState,
} from "./state";
import { activate, installVersion, pruneVersions, readPackage } from "./steps/app";
import {
  InstallerDownloadError,
  installHermes,
  installerUrl,
  readyHome,
  reportGateway,
  settleGatewayService,
  testedInstallerUrl,
  updateHermes,
} from "./steps/hermes";
import { detectDocker, HonchoError, honchoSupported, setUpHoncho } from "./steps/honcho";
import { settleNode } from "./steps/node";
import { serverService, servicesFor, type Services } from "./steps/service";
import type { Language } from "@novogent/i18n/catalog";
import { Stop, type Ui } from "./ui";

export interface OnboardFlags extends AccessFlags {
  home: string;
  /** The `novogent` package to install: the command's own, or the one the desktop app carries. */
  source: string;
  language: Language;
  hermes?: string;
  hermesBin?: string;
  workspace?: string;
  port?: string;
  service: boolean;
  gatewayService: boolean;
  skipBrowser: boolean;
  /** Prepares Honcho, the memory service, in Docker; left out, the person is asked. */
  memory?: boolean;
}

/** How an installation that finished can be reached, for the caller to show or open. */
export interface OnboardResult {
  home: string;
  port: number;
  /** The address people open. */
  url: string;
  /** The address this computer opens: `url` when it is HTTPS, else `http://localhost:<port>`. */
  here: string;
  /** The other addresses the server trusts. */
  others: string[];
  access: AccessKind;
  /** The owner code while the installation still waits for its first account, else null. */
  ownerCode: string | null;
  /** Whether a service runs the server; without one the person starts it. */
  running: boolean;
}

/** Walks up from `folder` to a `.git`: Hermes would hand a Bot that repository as its project. */
function insideGitRepository(folder: string): string | null {
  let current = resolve(folder);
  for (;;) {
    if (existsSync(join(current, ".git"))) return current;
    const parent = resolve(current, "..");
    if (parent === current) return null;
    current = parent;
  }
}

export async function checkSystem(ui: Ui): Promise<SystemReport> {
  const { t } = ui;
  const system = await ui.task(t("system.checking"), detectSystem, () => t("system.checked"));
  ui.note(systemLines(t, system).join("\n"), t("system.title"));
  if (system.memoryMb.total < 2048) ui.warn(t("system.lowMemory"));
  if (system.diskFreeMb !== null && system.diskFreeMb < 5 * 1024) ui.warn(t("system.lowDisk"));
  if (system.container) ui.warn(t("system.inContainer"));
  return system;
}

type HermesAction = "use" | "update" | "install" | "folder" | "stop";

const sameFile = (a: string, b: string) => {
  try {
    return realpathSync(a) === realpathSync(b);
  } catch {
    return resolve(a) === resolve(b);
  }
};

/** Whether `home` is the separate Hermes home of a Novogent installation, which nothing else may take. */
function heldByNovogent(home: string): boolean {
  if (existsSync(join(dirname(home), "install.json"))) return true;
  try {
    assertCompanyPath(home);
    return false;
  } catch {
    return true;
  }
}

/** Asks for the folder of a Hermes no search found, until the answer holds one. */
async function askHermesFolder(ui: Ui, options: { program: boolean }): Promise<string> {
  const { t } = ui;
  const answer = await ui.text(t("hermes.folderQuestion"), {
    initial: "",
    folder: true,
    validate: (value) => {
      const folder = value.trim();
      if (!isAbsolute(folder)) return t("workspace.absolute");
      const home = hermesHomeIn(folder);
      if (!home) return t("hermes.folderEmpty");
      if (heldByNovogent(home)) return t("hermes.folderTaken");
      return options.program && !programIn(home) ? t("hermes.folderNoProgram") : undefined;
    },
  });
  const home = hermesHomeIn(answer.trim());
  if (!home) throw new Stop(t("hermes.folderEmpty"));
  return home;
}

/** Hermes's installer, tried again as often as the person asks when its script is not the right one. */
async function runInstaller(ui: Ui, skipBrowser: boolean): Promise<number> {
  const { t } = ui;
  for (;;) {
    try {
      return await installHermes(ui.attach, { skipBrowser });
    } catch (error) {
      if (!(error instanceof InstallerDownloadError)) throw error;
      const problem = t(
        error.reason === "changed" ? "hermes.installerChanged" : "hermes.installerUnreachable",
        { url: testedInstallerUrl() },
      );
      const next = await ui.select<"retry" | "stop">(
        problem,
        [
          { value: "retry", label: t("hermes.retry") },
          { value: "stop", label: t("hermes.stop") },
        ],
        // An unattended run takes this answer, and would ask the same address without end.
        ui.attended ? "retry" : "stop",
      );
      if (next === "stop") throw new Stop(problem);
    }
  }
}

/**
 * Finds every Hermes on the machine, explains what each can do, and settles on one: the one found
 * (`hermesBin` first), after Hermes's own update when it is too old, or a new one from Hermes's own
 * installer. A named Hermes (`hermesBin`, or the one an installation saved) is the only one updated:
 * an update restarts the gateway of every agent that runs on that Hermes, so one the person did not
 * name is updated or installed over only when they choose it, never as an unattended default.
 * `saved` is the program an installation runs on now, looked at first but not treated as named.
 */
export async function settleHermes(
  ui: Ui,
  flags: Pick<OnboardFlags, "hermes" | "hermesBin" | "skipBrowser">,
  sharedRuntime = false,
  saved?: string,
): Promise<HermesCandidate> {
  const { t } = ui;
  let installedNow = false;
  /** The home the person pointed at, whose program is the named Hermes from then on. */
  let folder: string | null = null;
  for (let round = 0; round < 3; round += 1) {
    // The old Hermes somebody named is not asked about again once they had a new one installed.
    const asked = installedNow ? undefined : flags.hermesBin;
    const wanted = (folder && programIn(folder)) ?? asked;
    const env = {
      ...process.env,
      ...(wanted ? { HERMES_BIN: wanted } : {}),
      ...(folder ? { HERMES_HOME: folder } : {}),
    };
    const report = await ui.task(
      t("hermes.looking"),
      () => detectHermes(env, saved),
      (found) => t("hermes.found", { count: found.candidates.length }),
    );
    ui.note(hermesLines(t, report).join("\n"), t("hermes.title"));
    const named = wanted
      ? report.candidates.find((candidate) => sameFile(candidate.bin, wanted))
      : undefined;
    if (named && !named.version)
      throw new Stop(t("hermes.namedBroken", { bin: named.bin, problem: named.error ?? "" }));
    if (named?.compatible && !named.gatewayClient)
      throw new Stop(t("hermes.namedNoClient", { bin: named.bin }));
    const best = named ?? report.best;
    const usable = best && best.compatible && best.gatewayClient ? best : null;
    if (sharedRuntime && (!usable || !named))
      throw new Stop(t("hermes.stopped", { url: installerUrl() }));
    // With the named Hermes gone, another one is changed only when the person picks it.
    // Nor is the installer an unattended answer twice.
    const otherHermes = (Boolean(wanted) || installedNow) && !named;

    const elsewhere = { value: "folder", label: t("hermes.folder") } as const;
    let action: HermesAction;
    if (usable) {
      action = flags.hermes === "install" && !installedNow ? "install" : "use";
    } else if (best?.version && !best.compatible) {
      action = await ui.select<HermesAction>(
        t("hermes.oldQuestion", { version: best.version, min: report.minVersion }),
        [
          { value: "update", label: t("hermes.update"), hint: `${best.bin} update` },
          { value: "install", label: t("hermes.install"), hint: testedInstallerUrl() },
          ...(named ? [] : [elsewhere]),
          { value: "stop", label: t("hermes.stop") },
        ],
        otherHermes ? "stop" : "update",
      );
    } else {
      action = await ui.select<HermesAction>(
        t("hermes.missingQuestion"),
        [
          { value: "install", label: t("hermes.install"), hint: testedInstallerUrl() },
          elsewhere,
          { value: "stop", label: t("hermes.stop"), hint: t("hermes.stopHint") },
        ],
        otherHermes ? "stop" : "install",
      );
    }

    if (action === "use" && usable)
      return folder ? { ...usable, source: "folder", home: folder } : usable;
    if (action === "stop") throw new Stop(t("hermes.stopped", { url: installerUrl() }));
    if (action === "folder") {
      folder = await askHermesFolder(ui, { program: true });
      continue;
    }
    if (action === "update" && best) {
      ui.step(t("hermes.updating"));
      const code = await updateHermes(ui.attach, { bin: best.bin, home: best.home, lockDir: null });
      if (code !== 0) ui.warn(t("hermes.updateFailed", { code }));
      continue;
    }
    ui.step(t("hermes.installing", { url: testedInstallerUrl() }));
    const code = await runInstaller(ui, flags.skipBrowser);
    if (code !== 0) throw new Stop(t("hermes.installFailed", { code }));
    installedNow = true;
    folder = null;
    ui.ok(t("hermes.installed"));
  }
  throw new Stop(t("hermes.notSettled"));
}

/** How a home is recorded: null is Hermes's own default, which only holds while `HERMES_HOME` is unset. */
const recordedHome = (home: string): string | null =>
  !hermesHomeRoot() && sameFile(home, defaultHermesHome()) ? null : home;

/**
 * The home that "your Hermes" means, null for Hermes's own default: the folder the person just named,
 * `HERMES_HOME`, the one this installation already lives in, or where the only Hermes keeps its own.
 */
function ownHome(hermes: HermesCandidate, previous: HermesChoice | undefined): string | null {
  if (hermes.source === "folder" && hermes.home) return recordedHome(hermes.home);
  const envRoot = hermesHomeRoot();
  if (envRoot) return envRoot;
  if (previous?.mode === "existing") return previous.home;
  if (isHermesHome(defaultHermesHome()) || !hermes.home || heldByNovogent(hermes.home)) return null;
  return hermes.home;
}

/**
 * Which Hermes home the company lives in, and the Hermes that runs it. An existing home brings its
 * agents along as Bots; a separate home keeps the person's own Hermes untouched and gets its own
 * machine registry.
 */
export async function chooseHome(
  ui: Ui,
  flags: Pick<OnboardFlags, "hermes">,
  layout: Layout,
  hermes: HermesCandidate,
  previous: HermesChoice | undefined,
): Promise<HermesChoice> {
  const { t } = ui;
  const own = ownHome(hermes, previous);
  const existingPath = own ?? defaultHermesHome();
  const existing = inspectHome(existingPath);
  const separate = inspectHome(layout.hermesHome);
  ui.note(
    [...homeLines(t, existing), ...(separate.exists ? homeLines(t, separate) : [])].join("\n"),
    t("home.title"),
  );

  const busy =
    existing.profiles.length > 1 || existing.gateway.alive || existing.model.name !== null;
  const initial =
    hermes.source === "folder"
      ? "existing"
      : (previous?.mode ?? (existing.exists && busy ? "separate" : "existing"));
  const answer =
    flags.hermes === "existing" || flags.hermes === "separate"
      ? flags.hermes
      : await ui.select<HermesChoice["mode"] | "folder">(
          t("home.question"),
          [
            {
              value: "separate",
              label: t("home.separate"),
              hint: t("home.separateHint", { path: layout.hermesHome }),
            },
            {
              value: "existing",
              label: t("home.existing"),
              hint: existing.exists
                ? t("home.existingHint", { path: existingPath, count: existing.profiles.length })
                : t("home.existingNew", { path: existingPath }),
            },
            { value: "folder", label: t("home.folder") },
          ],
          initial,
        );
  if (answer === "folder") {
    const home = await askHermesFolder(ui, { program: false });
    const found = inspectHome(home);
    ui.note(homeLines(t, found).join("\n"), t("home.title"));
    if (found.gateway.alive) ui.info(t("home.sharedGateway"));
    // A home with a Hermes of its own keeps running on it, whichever one the search settled on.
    const bin = programIn(home);
    const its = bin ? await probe({ bin, source: "folder" }, home) : null;
    const runs = its?.compatible && its.gatewayClient ? its : hermes;
    return {
      mode: "existing",
      bin: runs.bin,
      agentDir: runs.agentDir ?? "",
      home: recordedHome(home),
      lockDir: null,
      version: runs.version,
    };
  }
  const mode = answer;
  if (mode === "existing") {
    assertCompanyPath(existingPath);
    if (existing.gateway.alive) ui.info(t("home.sharedGateway"));
  }
  return {
    mode,
    bin: hermes.bin,
    agentDir: hermes.agentDir ?? "",
    home: mode === "separate" ? layout.hermesHome : own,
    lockDir: mode === "separate" ? layout.hermesLocks : null,
    version: hermes.version,
  };
}

async function chooseWorkspace(ui: Ui, flags: OnboardFlags, previous?: string): Promise<string> {
  const { t } = ui;
  const answer = await ui.text(t("workspace.question"), {
    initial: flags.workspace ?? previous ?? defaultWorkspace(),
    folder: true,
    validate: (value) => (isAbsolute(value.trim()) ? undefined : t("workspace.absolute")),
  });
  const folder = resolve(answer.trim());
  assertCompanyPath(folder);
  const repository = insideGitRepository(folder);
  if (repository) ui.warn(t("workspace.inRepository", { repository }));
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  return folder;
}

/** Whether this installation's server holds `port`: its service runs and the port answers as Novogent. */
async function ownServerOn(
  port: number,
  layout: Layout,
  manager: ServiceManager,
): Promise<boolean> {
  const services = servicesFor(manager);
  if (services && !(await services.status("server", layout)).running) return false;
  return answersOn(port);
}

async function choosePort(
  ui: Ui,
  flags: OnboardFlags,
  layout: Layout,
  manager: ServiceManager,
  previous?: number,
): Promise<number> {
  const { t } = ui;
  if (flags.port) {
    const port = Number(flags.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      throw new Stop(t("port.invalid", { port: flags.port }));
    return port;
  }
  const port = await installationPort(DEFAULT_PORT, previous, (held) =>
    ownServerOn(held, layout, manager),
  );
  const from = previous ?? DEFAULT_PORT;
  if (port !== from) ui.info(t("port.moved", { from, to: port }));
  return port;
}

/**
 * Prepares memory's Honcho in Docker (its files and images, minutes on a first download) so that
 * Settings, Memory only starts it once a search model is picked. Never stops the installation.
 */
async function prepareMemory(ui: Ui, flags: OnboardFlags, layout: Layout, port: number) {
  const { t } = ui;
  if (flags.memory === false) return;
  if (!honchoSupported()) {
    ui.info(t("memory.elsewhere"));
    return;
  }
  const docker = await detectDocker();
  if (docker !== "ready") {
    ui.info(t(`memory.docker.${docker}`));
    return;
  }
  if (!(flags.memory ?? (await ui.confirm(t("memory.ask"), true)))) return;
  try {
    await ui.task(
      t("memory.preparing"),
      () => setUpHoncho(layout.home, { serverPort: port, model: null }),
      () => t("memory.prepared"),
    );
    ui.info(t("memory.turnOn"));
  } catch (error) {
    ui.warn(
      error instanceof HonchoError ? t(`memory.problems.${error.problem}`) : t("memory.failed"),
    );
  }
}

async function installServices(
  ui: Ui,
  services: Services,
  layout: Layout,
  plan: AccessPlan,
  previousConnector: boolean,
) {
  const { t } = ui;
  await ui.task(
    t("service.installing"),
    async () => {
      // The earlier connector may need the port the server leaves now.
      if (previousConnector && (await services.status("tunnel", layout)).installed)
        await services.stop("tunnel", layout);
      await stopServer(services, layout);
      await services.install(serverService(layout));
      if (plan.connector) await installTunnel(services, layout, plan.access, plan.connector);
      else if (previousConnector) await services.uninstall("tunnel", layout);
    },
    () => t("service.installed", { manager: services.manager }),
  );
  await ui.task(
    t("service.starting"),
    async () => {
      await services.start("server", layout);
      if (plan.connector && !tunnelNeedsPort(layout, plan.access))
        await services.restart("tunnel", layout);
    },
    () => t("service.started"),
  );
}

/**
 * Installs or reinstalls Novogent on this machine, step by step (`novogent onboard`, the desktop
 * app's "Install on this computer"). Null when it stopped; it has told the person why.
 */
export async function onboard(ui: Ui, flags: OnboardFlags): Promise<OnboardResult | null> {
  const { t } = ui;
  const layout = layoutOf(flags.home);
  const source = readPackage(flags.source);
  ui.intro(t("onboard.title", { version: source.version }));
  try {
    const previous = readState(layout) ?? undefined;
    if (previous) ui.info(t("onboard.again", { version: previous.version, home: layout.home }));

    const system = await checkSystem(ui);
    const hermes = await settleHermes(ui, flags, false, previous?.hermes.bin);
    const choice = await chooseHome(ui, flags, layout, hermes, previous?.hermes);
    // Before the first file goes in: it can hold a key.
    securePrivate(layout);
    const node = await settleNode(ui, layout, choice.bin);
    const workspace = await chooseWorkspace(ui, flags, previous?.workspace);
    const port = await choosePort(ui, flags, layout, system.service.manager, previous?.port);
    if (!previous && !(await portFree(port))) ui.warn(t("port.busy", { port }));
    const accessKind = await chooseAccess(ui, flags, previous?.access);

    const services = flags.service ? servicesFor(system.service.manager) : null;
    if (flags.service && !services) ui.warn(t("service.unavailable"));
    if (services?.manager === "systemd" && system.service.linger === false) {
      // logind lets a user keep their own services after sign-out without sudo by default (polkit
      // set-self-linger); where a policy refuses it, the person runs the sudo command once.
      const linger = await run("loginctl", ["enable-linger"], { timeoutMs: 20_000 });
      if (linger.ok) ui.ok(t("service.lingerOn"));
      else ui.warn(t("service.linger", { user: system.user }));
    }

    ui.step(t("onboard.applying"));
    const installed = await ui.task(
      t("app.installing"),
      () => installVersion(layout, flags.source, node),
      () => t("app.installed", { folder: source.folder }),
    );
    activate(layout, installed);
    pruneVersions(layout);

    await readyHome(ui, choice, workspace, layout.current);

    if (previous && previous.access.kind !== accessKind) await releaseAccess(previous.access);
    const plan = await applyAccess(ui, accessKind, {
      layout,
      port,
      flags,
      ...(previous ? { current: previous.access } : {}),
    });
    const now = new Date().toISOString();
    const state: InstallState = {
      schema: 1,
      version: source.version,
      language: flags.language,
      port,
      workspace,
      hermes: choice,
      node,
      access: plan.access,
      service: services?.manager ?? "none",
      gatewayService: false,
      installedAt: previous?.installedAt ?? now,
      updatedAt: now,
    };
    writeServerEnv(layout, state, plan);
    const ownerCode = ensureOwnerCode(layout.ownerCode);

    // Hermes's gateway unit does not carry HERMES_GATEWAY_LOCK_DIR, so a separate home's gateway
    // would join the person's machine registry; there the server starts it (`gateway ensure`).
    if (services && flags.gatewayService && choice.mode === "existing") {
      const gateway = await ui.task(
        t("gateway.installing"),
        () => settleGatewayService(choice),
        (result) => (result.ok ? t("gateway.installed") : t("gateway.failed")),
      );
      state.gatewayService = gateway.ok;
      if (!gateway.ok)
        ui.warn((gateway.stderr || gateway.stdout).trim().split("\n").slice(-3).join("\n"));
    }
    writeState(layout, state);

    if (services) {
      await installServices(
        ui,
        services,
        layout,
        plan,
        previous?.access.kind === "cloudflare" || previous?.access.kind === "cloudflare-token",
      );
      const version = await ui.task(
        t("health.waiting"),
        () => waitForServer(layout, port),
        (answer) => (answer === null ? t("health.timeout") : t("health.up", { version: answer })),
      );
      if (version === null) {
        ui.fail(t("health.failed"));
        ui.note(`novogent logs --home ${layout.home}`, t("health.logsTitle"));
        return null;
      }
    } else {
      ui.note(
        `${layout.node} ${join(layout.current, "bin", "novogent.mjs")} serve --home ${layout.home}`,
        t("service.runYourself"),
      );
    }
    if (!(await reportGateway(ui, choice))) ui.warn(t("gateway.repairLater"));

    await prepareMemory(ui, flags, layout, port);

    // Until the first account exists the address goes out as the setup link with the owner code;
    // a server that cannot be asked (no service) still waits for it.
    const waiting = services ? (await waitsForOwner(port)) !== false : true;
    return {
      home: layout.home,
      port,
      url: plan.url,
      here: plan.url.startsWith("https://") ? plan.url : `http://localhost:${port}`,
      others: plan.trusted.filter((url) => url !== plan.url),
      access: plan.access.kind,
      ownerCode: waiting ? ownerCode : null,
      running: services !== null,
    };
  } catch (error) {
    if (error instanceof Stop) {
      ui.fail(error.message);
      ui.outro(t("onboard.stopped"));
      return null;
    }
    throw error;
  }
}
