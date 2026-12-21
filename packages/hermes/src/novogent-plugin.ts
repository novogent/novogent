import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";
import { linkPlugin, MEMORY_PROVIDER, PLUGIN, pluginInstalled } from "./plugin-links";
import { assertProfileName } from "./profile-name";

// Novogent's own Hermes plugin (`hermes-plugin/`), served by the API host under
// /api/plugins/novogent/. Hermes enables a plugin per profile and answers 404 where it is not
// installed or not enabled, so these calls name no profile: the installation's own one answers.

const healthSchema = z.object({
  ok: z.literal(true),
  plugin: z.literal(PLUGIN),
  version: z.string().min(1),
});
export type NovogentPluginHealth = z.infer<typeof healthSchema>;

const capabilitiesSchema = z.object({
  plugin: z.literal(PLUGIN),
  version: z.string().min(1),
  /** Ids of the Novogent modules the plugin serves. */
  modules: z.array(z.string().min(1)),
});
export type NovogentPluginCapabilities = z.infer<typeof capabilitiesSchema>;

type Api = Pick<HermesApi, "request">;

async function unlessAbsent<T>(answer: Promise<T>): Promise<T | null> {
  try {
    return await answer;
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) return null;
    throw error;
  }
}

/** The plugin's health on the company's Hermes, or null when that Hermes does not serve it. */
export function readHealth(api: Api): Promise<NovogentPluginHealth | null> {
  return unlessAbsent(
    api.request("GET", `/api/plugins/${PLUGIN}/health`, { schema: healthSchema }),
  );
}

/** What the plugin offers on the company's Hermes, or null when that Hermes does not serve it. */
export function readCapabilities(api: Api): Promise<NovogentPluginCapabilities | null> {
  return unlessAbsent(
    api.request("GET", `/api/plugins/${PLUGIN}/capabilities`, { schema: capabilitiesSchema }),
  );
}

/** The installation's main profile has no Novogent plugin to give a new Bot. */
export class NovogentPluginMissing extends Error {
  override name = "NovogentPluginMissing";
}

const run = promisify(execFile);

/** Refuses with `NovogentPluginMissing` when the main profile's plugin link leads nowhere. */
export async function requireInstalled(hub: HermesHub): Promise<void> {
  if (!(await pluginInstalled(hub.install)))
    throw new NovogentPluginMissing("The main profile has no novogent plugin");
}

const listedSchema = z.array(z.object({ name: z.string(), status: z.string() }).loose());

/**
 * Whether the profile's sessions have the plugin, so its tools and the operating policy, as
 * Hermes's own listing reports it (`plugins list --json`, status `enabled`).
 */
export async function isEnabled(hub: HermesHub, name: string): Promise<boolean> {
  const { stdout } = await hub.bot(name).readProfile(() =>
    run(hub.install.bin, ["-p", name, "plugins", "list", "--json"], {
      env: hermesProcessEnv(hub.install),
      timeout: 60_000,
      maxBuffer: 4 << 20,
    }),
  );
  const listed = listedSchema.parse(JSON.parse(stdout));
  return listed.some((plugin) => plugin.name === PLUGIN && plugin.status === "enabled");
}

/**
 * Gives a profile the main profile's plugin, so its sessions offer the plugin's tools
 * (`set_up_bot`). Hermes finds plugins in each profile's own `plugins/` and installs only from its
 * catalog or Git, so the profile links the main profile's copy (the hand-placed way `plugins adopt`
 * names) and turns it on; no gateway method does either at 0.23.4.
 */
export async function enable(hub: HermesHub, name: string): Promise<void> {
  await linkPlugin(hub.install, name, PLUGIN);
  await run(
    hub.install.bin,
    ["-p", name, "plugins", "enable", PLUGIN, "--no-allow-tool-override"],
    {
      env: hermesProcessEnv(hub.install),
      timeout: 60_000,
      maxBuffer: 1 << 20,
    },
  );
}

const configSaved = z.object({ ok: z.literal(true) });

/**
 * Selects Novogent's memory provider for a profile, or turns it off so the profile keeps Hermes's
 * built-in memory only. Hermes finds a provider in the profile's own `plugins/`, so the profile
 * links the main profile's copy, as `enable` does for the plugin.
 */
export async function setMemoryProvider(hub: HermesHub, name: string, on: boolean): Promise<void> {
  assertProfileName(name);
  if (on) {
    await requireInstalled(hub);
    await linkPlugin(hub.install, name, MEMORY_PROVIDER);
  }
  await hub.api.request("PUT", "/api/config", {
    profile: name,
    body: { config: { memory: { provider: on ? MEMORY_PROVIDER : "" } } },
    schema: configSaved,
  });
}
