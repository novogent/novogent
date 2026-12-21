import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";

import { z } from "zod";

import type { BotConnection } from "./connection";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";
import { assertProfileName } from "./profile-name";
import { refreshPromptsAfterSave } from "./profiles";

// A Bot's plugins and Hermes's curated plugin catalog, through `hermes plugins`. Hermes finds a
// profile's plugins in that profile's own folder, and its dashboard routes install and enable only
// for the profile the API host runs as, so these calls take the CLI with `-p` (no gateway method
// covers plugins at 0.23.4).

const run = promisify(execFile);

/** Catalog and plugin names as Hermes writes them; never starting with "-", so never an option. */
export const PLUGIN_NAME = /^[a-z0-9][a-z0-9._-]{0,99}$/;

// Novogent's own plugin is set up and kept by Novogent; a switch for it would cut the Bot off.
const MANAGED = new Set(["novogent"]);
// Plugins for Hermes's own desktop app change a screen Novogent never shows.
const HIDDEN_CATEGORIES = new Set(["desktop"]);
const SEARCH_LIMIT = 40;
const INSTALL_TIMEOUT_MS = 10 * 60_000;
const JOB_KEPT_MS = 30 * 60_000;

function assertPluginName(name: string): void {
  if (!PLUGIN_NAME.test(name)) throw new Error(`Invalid plugin name: ${JSON.stringify(name)}`);
}

async function hermes(hub: HermesHub, args: string[], maxBuffer = 4 << 20): Promise<string> {
  const { stdout } = await run(hub.install.bin, args, {
    env: hermesProcessEnv(hub.install),
    timeout: 90_000,
    maxBuffer,
  });
  return stdout;
}

const installedSchema = z.array(
  z
    .object({
      name: z.string(),
      status: z.string(),
      version: z.string().nullish(),
      description: z.string().nullish(),
      source: z.string().nullish(),
      removed: z.unknown().nullish(),
    })
    .loose(),
);

export interface BotPlugin {
  name: string;
  description: string;
  version: string | null;
  enabled: boolean;
  /** From Hermes's curated catalog rather than a Git address someone gave. */
  fromCatalog: boolean;
  /** Taken out of the catalog since it was installed. */
  removed: boolean;
}

/** The plugins installed into a Bot's profile, each on or off, without the ones Novogent keeps. */
export async function listBotPlugins(hub: HermesHub, profile: string): Promise<BotPlugin[]> {
  assertProfileName(profile);
  const rows = installedSchema.parse(
    JSON.parse(await hermes(hub, ["-p", profile, "plugins", "list", "--user", "--json"])),
  );
  return rows
    .filter((row) => !MANAGED.has(row.name))
    .map((row) => ({
      name: row.name,
      description: (row.description ?? "").trim(),
      version: row.version ?? null,
      enabled: row.status === "enabled",
      fromCatalog: (row.source ?? "").startsWith("catalog:"),
      removed: row.removed !== null && row.removed !== undefined,
    }));
}

/** Turns an installed plugin on or off for one Bot, never letting it replace Hermes's own tools. */
export async function setBotPluginEnabled(
  hub: HermesHub,
  profile: string,
  name: string,
  on: boolean,
): Promise<boolean> {
  assertProfileName(profile);
  assertPluginName(name);
  if (MANAGED.has(name)) throw new Error(`${name} is managed by Novogent`);
  await hermes(
    hub,
    on
      ? ["-p", profile, "plugins", "enable", name, "--no-allow-tool-override"]
      : ["-p", profile, "plugins", "disable", name],
    1 << 20,
  );
  await refreshPromptsAfterSave(hub, profile);
  return on;
}

const capabilitiesSchema = z
  .object({
    provides_tools: z.array(z.string()).nullish(),
    provides_hooks: z.array(z.string()).nullish(),
    requires_env: z.array(z.union([z.string(), z.object({ name: z.string() }).loose()])).nullish(),
  })
  .loose();

const entrySchema = z
  .object({
    name: z.string(),
    title: z.string().nullish(),
    description: z.string().nullish(),
    maintainer: z.string().nullish(),
    tier: z.string().nullish(),
    category: z.string().nullish(),
    version: z.string().nullish(),
    repo: z.string().nullish(),
    docs_url: z.string().nullish(),
    capabilities: capabilitiesSchema.nullish(),
    known_issues: z.array(z.unknown()).nullish(),
    needs_newer_hermes: z.unknown().nullish(),
  })
  .loose();

export interface CatalogPlugin {
  name: string;
  title: string;
  description: string;
  maintainer: string;
  /** Hermes's review tier: `official`, `verified` or `community`. */
  tier: string;
  version: string | null;
  repo: string | null;
  docsUrl: string | null;
  tools: string[];
  hooks: number;
  /** Settings it reads from the environment, usually a service key. */
  needsKeys: string[];
  knownIssues: number;
  /** The entry needs a newer Hermes than this installation runs. */
  tooNew: boolean;
  installed: boolean;
}

const httpsOrNull = (value: string | null | undefined): string | null =>
  value?.startsWith("https://") ? value : null;

/** Catalog entries matching the words, marked when this Bot already has them. */
export async function searchPluginCatalog(
  hub: HermesHub,
  profile: string,
  query: string,
): Promise<CatalogPlugin[]> {
  const [found, installed] = await Promise.all([
    hermes(hub, ["plugins", "search", "--json", "--", query], 16 << 20),
    listBotPlugins(hub, profile),
  ]);
  const { results } = z.object({ results: z.array(entrySchema) }).parse(JSON.parse(found));
  const have = new Set(installed.map((plugin) => plugin.name));
  return results
    .filter((entry) => PLUGIN_NAME.test(entry.name))
    .filter((entry) => !HIDDEN_CATEGORIES.has((entry.category ?? "").trim()))
    .slice(0, SEARCH_LIMIT)
    .map((entry) => ({
      name: entry.name,
      title: entry.title?.trim() || entry.name,
      description: (entry.description ?? "").trim(),
      maintainer: (entry.maintainer ?? "").trim(),
      tier: (entry.tier ?? "community").trim(),
      version: entry.version ?? null,
      repo: httpsOrNull(entry.repo),
      docsUrl: httpsOrNull(entry.docs_url),
      tools: entry.capabilities?.provides_tools ?? [],
      hooks: entry.capabilities?.provides_hooks?.length ?? 0,
      needsKeys: (entry.capabilities?.requires_env ?? []).map((key) =>
        typeof key === "string" ? key : key.name,
      ),
      knownIssues: entry.known_issues?.length ?? 0,
      tooNew: entry.needs_newer_hermes !== null && entry.needs_newer_hermes !== undefined,
      installed: have.has(entry.name),
    }));
}

type JobState = "running" | "done" | "failed";
type Jobs = Map<string, { state: JobState; at: number }>;
const installs = new WeakMap<BotConnection, Jobs>();

/**
 * Starts installing a catalog plugin into a Bot's profile and turning it on; the result names the
 * job to follow. `--yes-deps` is the person's own consent to the plugin's Python packages, given by
 * the install press after Novogent showed what the plugin adds. Hermes's scan still refuses a risky one.
 */
export function startPluginInstall(hub: HermesHub, profile: string, name: string): string {
  assertProfileName(profile);
  assertPluginName(name);
  const now = Date.now();
  const bot = hub.bot(profile);
  const jobs: Jobs = installs.get(bot) ?? new Map();
  installs.set(bot, jobs);
  for (const [id, job] of jobs) if (now - job.at > JOB_KEPT_MS) jobs.delete(id);
  const id = randomUUID();
  jobs.set(id, { state: "running", at: now });
  const child = spawn(
    hub.install.bin,
    ["-p", profile, "plugins", "install", name, "--enable", "--yes-deps"],
    { env: hermesProcessEnv(hub.install), stdio: "ignore", timeout: INSTALL_TIMEOUT_MS },
  );
  const settle = (state: JobState) => {
    const job = jobs.get(id);
    if (job?.state === "running") jobs.set(id, { ...job, state, at: Date.now() });
  };
  child.on("error", () => settle("failed"));
  child.on("exit", (code) => {
    if (code !== 0 || !hub.isCurrent(bot)) return settle("failed");
    void refreshPromptsAfterSave(hub, profile).finally(() => settle("done"));
  });
  return id;
}

/** Where an install stands; a job this server does not know (after a restart) reads as failed. */
export function pluginInstallState(bot: BotConnection, id: string): JobState {
  const job = installs.get(bot)?.get(id);
  return job && Date.now() - job.at <= JOB_KEPT_MS ? job.state : "failed";
}
