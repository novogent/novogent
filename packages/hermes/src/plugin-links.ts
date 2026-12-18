import { lstat, mkdir, readlink, realpath, symlink, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";

import { hermesRoot, profileFolder, type HermesInstall } from "./install";
import { assertProfileName } from "./profile-name";

type Install = Pick<HermesInstall, "home">;

/** Novogent's Hermes plugin, by the name Hermes finds it under in a profile's `plugins/`. */
export const PLUGIN = "novogent";
/** Novogent's memory provider (`hermes-plugin/memory/`), selected by this name (ADR-026). */
export const MEMORY_PROVIDER = "novogent-memory";
type PluginName = typeof PLUGIN | typeof MEMORY_PROVIDER;

/**
 * What a Bot's link of `plugin` points at: the main profile's own link, which the installer points
 * at the installed version, never the folder it resolves to now. A Bot linked to a version folder
 * keeps loading that version after every update.
 */
function pluginSource(install: Install, plugin: PluginName): string {
  const main = join(hermesRoot(install), "plugins", PLUGIN);
  return plugin === PLUGIN ? main : join(main, "memory");
}

/** Whether the main profile's plugin link leads to a folder. */
export const pluginInstalled = (install: Install): Promise<boolean> =>
  realpath(pluginSource(install, PLUGIN)).then(
    () => true,
    () => false,
  );

const present = (path: string) =>
  lstat(path).then(
    () => true,
    () => false,
  );

/**
 * Links `plugin` into the profile's own `plugins/`, where Hermes loads it for that profile, and
 * points a link that names another source at the main profile's link. A folder placed there stays,
 * and the main profile's own `plugins/novogent` is the installer's.
 */
export async function linkPlugin(install: Install, profile: string, plugin: PluginName) {
  assertProfileName(profile);
  const link = join(profileFolder(install, profile), "plugins", plugin);
  const source = pluginSource(install, plugin);
  if (link === source) return;
  const target = await readlink(link).catch(() => null);
  if (target === source) return;
  if (target !== null) await unlink(link);
  else if (await present(link)) return;
  await mkdir(dirname(link), { recursive: true });
  await symlink(source, link, process.platform === "win32" ? "junction" : "dir").catch(
    (error: unknown) => {
      if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
    },
  );
}

/**
 * Points the profile's existing plugin links at the main profile's link, so its next load reads the
 * installed version. Whether the profile has the plugin at all.
 */
export async function relinkPlugins(install: Install, profile: string): Promise<boolean> {
  const folder = join(profileFolder(install, profile), "plugins");
  if (!(await present(join(folder, PLUGIN)))) return false;
  await linkPlugin(install, profile, PLUGIN);
  if (await present(join(folder, MEMORY_PROVIDER)))
    await linkPlugin(install, profile, MEMORY_PROVIDER);
  return true;
}
