import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { reloadPlugins } from "@novogent/hermes/control";
import { HERMES_TESTED_INSTALL, hermesProcessEnv, hermesRoot } from "@novogent/hermes/install";
import { relinkPlugins } from "@novogent/hermes/plugin-links";
import { z } from "zod";

import { inspectHome } from "../detect/hermes";
import { assertCompanyPath } from "../layout";
import { run } from "../run";
import type { HermesChoice } from "../state";
import type { Ui } from "../ui";

// Hermes is installed and updated only through its own installer and `hermes update`
// (AGENTS.md "Hermes first, for capabilities"); Novogent never copies or patches it.

/** Hermes's own page of its installer, for a person who installs Hermes themselves. */
const INSTALLER = {
  posix: "https://hermes-agent.nousresearch.com/install.sh",
  windows: "https://hermes-agent.nousresearch.com/install.ps1",
} as const;

export const installerUrl = () =>
  process.platform === "win32" ? INSTALLER.windows : INSTALLER.posix;

type InstallScript = keyof typeof HERMES_TESTED_INSTALL.sha256;

const installScript = (): InstallScript =>
  process.platform === "win32" ? "install.ps1" : "install.sh";

/** The install script of the Hermes release Novogent was tested with, which Novogent itself runs. */
export const testedInstallerUrl = () =>
  `https://raw.githubusercontent.com/NousResearch/hermes-agent/${HERMES_TESTED_INSTALL.commit}/scripts/${installScript()}`;

/** Hermes's install script could not be had, or is not the one Novogent expects; nothing ran. */
export class InstallerDownloadError extends Error {
  override name = "InstallerDownloadError";
  constructor(
    readonly reason: "changed" | "unreachable",
    options?: ErrorOptions,
  ) {
    super(`Hermes's install script is ${reason}: ${testedInstallerUrl()}`, options);
  }
}

/** The script's exact bytes: Windows PowerShell reads its encoding from the first ones. */
async function downloadInstaller(sha256: string): Promise<Uint8Array> {
  let script: Uint8Array;
  try {
    const response = await fetch(testedInstallerUrl(), { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    script = new Uint8Array(await response.arrayBuffer());
  } catch (cause) {
    throw new InstallerDownloadError("unreachable", { cause });
  }
  if (createHash("sha256").update(script).digest("hex") !== sha256)
    throw new InstallerDownloadError("changed");
  return script;
}

/** Whether Hermes's installer would find a Hermes in the folder it installs into. */
function hermesInPlace(env: NodeJS.ProcessEnv = process.env): boolean {
  const windows = process.platform === "win32";
  const root =
    env.HERMES_HOME ||
    (windows
      ? join(env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "hermes")
      : join(homedir(), ".hermes"));
  const folder = (!windows && env.HERMES_INSTALL_DIR) || join(root, "hermes-agent");
  return existsSync(join(folder, ".git"));
}

/**
 * Runs Hermes's own installer where the person follows it (`ui.attach`), so its progress and any
 * question it asks reach them. `--non-interactive` leaves the model sign-in to Novogent's welcome.
 * A new Hermes gets the tested release. One already in that folder is never pinned, because a pin
 * would move a newer one back: there Hermes's installer decides, and it only moves forward.
 */
export async function installHermes(
  attach: Ui["attach"],
  options: { skipBrowser: boolean },
  sha256: Readonly<Record<InstallScript, string>> = HERMES_TESTED_INSTALL.sha256,
): Promise<number> {
  const script = await downloadInstaller(sha256[installScript()]);
  const pin = hermesInPlace() ? null : HERMES_TESTED_INSTALL.commit;
  // A new folder of this account each time: a name another account can guess, it can fill first.
  const folder = mkdtempSync(join(tmpdir(), "novogent-hermes-installer-"));
  try {
    if (process.platform === "win32") {
      const file = join(folder, "install.ps1");
      writeFileSync(file, script, { flag: "wx" });
      const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file, "-NonInteractive"];
      if (pin) args.push("-Commit", pin);
      if (options.skipBrowser) args.push("-SkipBrowser");
      return await attach("powershell.exe", args);
    }
    const file = join(folder, "install.sh");
    writeFileSync(file, script, { mode: 0o700, flag: "wx" });
    const args = [file, "--non-interactive"];
    if (pin) args.push("--commit", pin);
    if (options.skipBrowser) args.push("--skip-browser");
    return await attach("bash", args);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** `hermes update` where the person follows it: Hermes's own update path. */
export const updateHermes = (
  attach: Ui["attach"],
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
) =>
  attach(choice.bin, ["update"], {
    env: hermesProcessEnv({ home: choice.home ?? undefined, lockDir: choice.lockDir ?? undefined }),
  });

const envOf = (choice: Pick<HermesChoice, "home" | "lockDir">) =>
  hermesProcessEnv({ home: choice.home ?? undefined, lockDir: choice.lockDir ?? undefined });

/**
 * Hermes's own backup of the whole home (`hermes backup`): every profile, its sessions, memory,
 * skills, scheduled jobs, settings, keys and sign-ins, its live databases copied consistently.
 * `partial` is a zip Hermes wrote with some files left out (its exit status 1). An aborted `signal`
 * ends it as `failed`.
 */
export async function backupHermes(
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
  file: string,
  signal?: AbortSignal,
): Promise<"complete" | "partial" | "failed"> {
  const result = await run(choice.bin, ["backup", "--output", file, "--keep", "0"], {
    env: envOf(choice),
    timeoutMs: 60 * 60_000,
    signal,
  });
  if (result.ok) return "complete";
  return result.code === 1 && existsSync(file) ? "partial" : "failed";
}

/** How `hermes import` went: `refused` wrote nothing; `incomplete` left some files out. */
export interface HermesImport {
  outcome: "complete" | "incomplete" | "refused";
  /** The last lines Hermes printed, when it did not restore everything. */
  lines: string;
}

/**
 * Puts a `hermes backup` zip into this installation's Hermes home (`hermes import --force`); its
 * gateway must be stopped first.
 */
export async function importHermes(
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
  file: string,
  sandbox: string,
): Promise<HermesImport> {
  const result = await run(choice.bin, ["import", file, "--force"], {
    // Import also creates shell aliases and external provider files. Keep those
    // writes inside the disposable staging area, away from the person's account.
    env: {
      ...envOf(choice),
      HOME: sandbox,
      USERPROFILE: sandbox,
      XDG_CONFIG_HOME: join(sandbox, ".config"),
      XDG_DATA_HOME: join(sandbox, ".local", "share"),
    },
    timeoutMs: 60 * 60_000,
  });
  const lines = (result.stderr || result.stdout).trim().split("\n").slice(-8).join("\n");
  if (result.ok) return { outcome: "complete", lines: "" };
  // Hermes ends a restore that wrote files with this summary line, whatever its status.
  return {
    outcome: /^Import (?:in)?complete:/m.test(result.stdout) ? "incomplete" : "refused",
    lines,
  };
}

/**
 * Makes a new Hermes home usable: Hermes lays out a home the first time a command runs on it, so
 * one read-only command does it. The lock directory is owner-only, as Hermes wants it.
 */
export async function prepareHome(choice: HermesChoice, cwd: string): Promise<void> {
  if (choice.home) mkdirSync(choice.home, { recursive: true, mode: 0o700 });
  if (choice.lockDir) mkdirSync(choice.lockDir, { recursive: true, mode: 0o700 });
  const result = await run(choice.bin, ["profile", "list"], {
    env: envOf(choice),
    cwd,
    timeoutMs: 180_000,
  });
  if (!result.ok)
    throw new Error((result.stderr || result.stdout).trim() || "hermes profile list failed");
}

/**
 * Links the package's `hermes-plugin/` into the home's main profile as `plugins/novogent` and turns
 * it on, as `pnpm dev:setup-hermes` does for the development home. A link Novogent made before is
 * repointed; a real folder there (someone's own copy) is left alone and reported.
 */
export async function installPlugin(
  choice: HermesChoice,
  source: string,
  cwd?: string,
): Promise<"linked" | "kept-folder"> {
  const link = join(hermesRoot({ home: choice.home ?? undefined }), "plugins", "novogent");
  if (choice.mode === "existing") assertCompanyPath(dirname(link));
  mkdirSync(dirname(link), { recursive: true });
  let state: "absent" | "link" | "folder" = "absent";
  try {
    state = lstatSync(link).isSymbolicLink() ? "link" : "folder";
  } catch {
    state = "absent";
  }
  if (state === "folder") return "kept-folder";
  if (state === "link" && readlinkSafe(link) !== source) {
    rmSync(link);
    state = "absent";
  }
  if (state === "absent")
    symlinkSync(source, link, process.platform === "win32" ? "junction" : "dir");
  const result = await run(choice.bin, ["plugins", "enable", "novogent"], {
    env: envOf(choice),
    cwd,
    timeoutMs: 120_000,
  });
  if (!result.ok)
    throw new Error((result.stderr || result.stdout).trim() || "hermes plugins enable failed");
  return "linked";
}

/** The Bots whose running gateway loaded Novogent's plugin again, had none, or kept the old one. */
/**
 * Prepares the Hermes home and turns Novogent's plugin on in it from the installed version
 * (`current`), where the person follows both, as onboard and repair do.
 */
export async function readyHome(ui: Ui, choice: HermesChoice, workspace: string, current: string) {
  const { t } = ui;
  await ui.task(
    t("hermes.preparing"),
    () => prepareHome(choice, workspace),
    () => t("hermes.prepared"),
  );
  const plugin = await ui.task(
    t("plugin.enabling"),
    () => installPlugin(choice, join(current, "hermes-plugin"), workspace),
    (result) => (result === "linked" ? t("plugin.enabled") : t("plugin.keptFolder")),
  );
  if (plugin === "kept-folder") ui.warn(t("plugin.keptFolderNote"));
}

export interface PluginReloads {
  reloaded: string[];
  absent: string[];
  failed: string[];
}

/**
 * After an update or a rollback changed the plugin's files under `current`, points each Bot's
 * plugin link at the main profile's link and asks the gateway that serves the Bot to load the
 * plugin again (Hermes's `reload-plugins`), so its new hooks serve now instead of after the
 * gateway's next restart.
 */
export async function reloadNovogentPlugin(
  home: string | null,
  lockDir?: string | null,
): Promise<PluginReloads> {
  const install = { home: home ?? undefined, lockDir: lockDir ?? undefined };
  const result: PluginReloads = { reloaded: [], absent: [], failed: [] };
  for (const profile of inspectHome(hermesRoot(install)).profiles) {
    // Hermes loads a plugin per profile home; a Bot without the link has nothing new to load.
    const linked = await relinkPlugins(install, profile).catch(() => null);
    if (linked === false) continue;
    result[linked === null ? "failed" : await reloadPlugins(install, profile)].push(profile);
  }
  return result;
}

function readlinkSafe(link: string): string | null {
  try {
    return readlinkSync(link);
  } catch {
    return null;
  }
}

/** Whether the Hermes home is Novogent's own, whose gateway stops when Novogent stops. */
export const isOwnHome = (choice: Pick<HermesChoice, "mode" | "home">) =>
  choice.mode === "separate" && choice.home !== null;

/**
 * Stops the gateway of Novogent's own Hermes home through Hermes (`gateway stop`), live turns
 * included, as stopping or removing Novogent means; a restart leaves it running. A person's own
 * home keeps its gateway: their own clients may use it, and Hermes ends one it started once idle.
 * Null when the home is not Novogent's own.
 */
export async function stopOwnGateway(choice: HermesChoice) {
  if (!isOwnHome(choice)) return null;
  return stopGatewayOf(choice);
}

/** One gateway serves the home; a profile a person set apart has one of its own. */
const ofProfile = (profile: string) => (profile === "default" ? [] : ["-p", profile]);

/**
 * Stops the gateway of any Hermes home, live turns included: a restore replaces the whole home,
 * and Hermes refuses to import into a home whose gateway runs.
 */
export const stopGatewayOf = (
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
  profile = "default",
) =>
  run(choice.bin, [...ofProfile(profile), "gateway", "stop", "--yes"], {
    env: envOf(choice),
    timeoutMs: 120_000,
  });

/**
 * Starts the gateway service `hermes gateway install` made. Hermes first rewrites a service
 * definition an older Hermes left behind, which its attach refuses as unverified.
 */
export const startGatewayService = (
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
  profile = "default",
) =>
  run(choice.bin, [...ofProfile(profile), "gateway", "start"], {
    env: envOf(choice),
    timeoutMs: 120_000,
  });

/** The one JSON line a Hermes command answers with, or null when it printed none. */
function jsonLine(stdout: string): unknown {
  const line = stdout.trim().split("\n").at(-1);
  if (!line) return null;
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

const serviceStatusSchema = z.object({ installed: z.boolean() });

/**
 * Whether the home's gateway runs as a login service, as Hermes reports it without starting or
 * changing anything (`gateway service-status`); null when Hermes cannot say.
 */
export async function gatewayServiceInstalled(
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
): Promise<boolean | null> {
  const result = await run(choice.bin, ["gateway", "service-status", "--json"], {
    env: envOf(choice),
    timeoutMs: 60_000,
  });
  const status = serviceStatusSchema.safeParse(jsonLine(result.stdout));
  return result.ok && status.success ? status.data.installed : null;
}

/**
 * Brings the home's gateway service in line with the installed Hermes and starts it; null when the
 * home has no service, which is left so: a person may have declined one.
 */
export async function refreshGatewayService(
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
) {
  if ((await gatewayServiceInstalled(choice)) !== true) return null;
  return startGatewayService(choice);
}

/**
 * Hermes's gateway as a service of its own (`hermes gateway install`), so routines keep running and
 * a Novogent restart never ends a turn. `--if-missing` keeps a service the home already has and a
 * decline the person recorded; the refresh then updates a service an older Hermes installed.
 */
export async function settleGatewayService(choice: HermesChoice) {
  const installed = await run(
    choice.bin,
    ["gateway", "install", "--if-missing", "--start-now", "--start-on-login"],
    { env: envOf(choice), timeoutMs: 180_000 },
  );
  if (!installed.ok) return installed;
  return (await refreshGatewayService(choice)) ?? installed;
}

const verdictSchema = z.object({
  state: z.string(),
  reason_code: z.string().nullish(),
  detail: z.string().nullish(),
});

/** Whether the server can reach the main Bot's gateway, and Hermes's own words when it cannot. */
export interface GatewayCheck {
  ready: boolean;
  reason: string | null;
}

/**
 * Attaches to the main Bot's gateway as the server does, starting it as the server would, and
 * keeps only Hermes's verdict: the single-use ticket a ready gateway grants is dropped unread.
 */
export async function checkGateway(
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
): Promise<GatewayCheck> {
  const result = await run(
    choice.bin,
    ["-p", "default", "gateway", "attach", "--json", "--start"],
    {
      env: envOf(choice),
      timeoutMs: 150_000,
    },
  );
  // Exit 0 is a granted ticket, whatever state it was granted in (a restart's wait is attachable).
  if (result.ok) return { ready: true, reason: null };
  const verdict = verdictSchema.safeParse(jsonLine(result.stdout));
  if (!verdict.success)
    return { ready: false, reason: result.stderr.trim().split("\n").at(-1) || null };
  const { state, reason_code: code, detail } = verdict.data;
  return {
    ready: false,
    reason: [`gateway ${state}: ${code ?? "not ready"}`, detail].filter(Boolean).join("\n"),
  };
}

/** Runs `checkGateway` where the person follows it, with Hermes's own words when it fails. */
export async function reportGateway(
  ui: Ui,
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
): Promise<boolean> {
  const { t } = ui;
  const check = await ui.task(
    t("gateway.checking"),
    () => checkGateway(choice),
    (result) => (result.ready ? t("gateway.reachable") : t("gateway.unreachable")),
  );
  if (!check.ready && check.reason) ui.note(check.reason, t("gateway.reasonTitle"));
  return check.ready;
}
