import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";

import { hermesRoot, profileFolder, type HermesInstall } from "./install";
import { assertProfileName, PROFILE_NAME } from "./profile-name";
import { installIdSchema, type profilesListSchema, type HermesProfile } from "./schemas";

export interface DiscoveredProfile {
  profile: HermesProfile;
  previousNames: readonly string[];
  proof: string;
}

export interface DiscoveredHome {
  identity: string;
  profiles: DiscoveredProfile[];
}

// A gateway can keep a deleted profile in its roster until the multiplexer rescans.
// Only a finished Hermes deletion permits ignoring that stale row, or a rename: Hermes leaves the
// old name's record unfinished for good once the directory has moved, which `moved` tells.
async function deleted(root: string, name: string, moved?: (name: string) => Promise<boolean>) {
  if (name === "default") return false;
  assertProfileName(name);
  const marker = join(root, "profiles", ".deleted", name);
  try {
    if ((await realpath(marker)) !== marker) throw new Error("Invalid Hermes deletion record");
    if ((await readFile(marker, "utf8")).trim() === "deleted") return true;
    if (await moved?.(name)) return true;
    throw new Error("Unfinished Hermes profile deletion");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return false;
    throw error;
  }
}

// A Hermes rename moves the directory. A clone can copy previous_names and every file in it.
// Reject links and filesystems without an observable directory identity.
export async function profileDirectory(
  root: string,
  profile: string,
  moved?: (name: string) => Promise<boolean>,
) {
  if (await deleted(root, profile, moved)) return null;
  const path = profileFolder({ home: root }, profile);
  if ((await realpath(path)) !== path) throw new Error("Inconsistent Hermes profile directory");
  const stat = await lstat(path, { bigint: true });
  if (!stat.isDirectory() || !stat.ino || stat.birthtimeNs <= 0n) {
    throw new Error("Cannot verify the Hermes profile directory");
  }
  return { path, proof: `${stat.dev}:${stat.ino}:${stat.birthtimeNs}` };
}

/** Hermes's own marker in the folder of a profile its shared gateway does not serve. */
export const PARKED = "gateway.parked";
export const isParked = (path: string): Promise<boolean> =>
  lstat(join(path, PARKED)).then(
    () => true,
    () => false,
  );

const historySchema = z.object({ previous_names: z.array(z.string()).nullish() }).nullish();

/** The names Hermes records a profile had before; its shared gateway leaves them off the roster. */
async function namesBefore(root: string, profile: string): Promise<string[]> {
  try {
    const text = await readFile(join(root, "profiles", profile, "profile.yaml"), "utf8");
    return historySchema.parse(parseYaml(text))?.previous_names ?? [];
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw error;
  }
}

/** Only an intact roster from the configured root can retire a missing profile. */
export async function verifyHome(
  install: Pick<HermesInstall, "home">,
  listing: z.infer<typeof profilesListSchema>,
  expectedNames: readonly string[] = [],
): Promise<DiscoveredHome> {
  const root = await realpath(hermesRoot(install));
  const identity = installIdSchema.parse((await readFile(join(root, "install_id"), "utf8")).trim());
  if (identity !== listing.install_id) throw new Error("Hermes answered from another installation");
  const names = new Set<string>();
  const proofs = new Set<string>();
  const profiles: DiscoveredProfile[] = [];
  const history = new Map<string, string[]>();
  for (const { name, previous_names } of listing.profiles) {
    // A renamed profile appears under a name nobody expected; the others need no file read.
    const read = name !== "default" && !expectedNames.includes(name);
    history.set(name, [...previous_names, ...(read ? await namesBefore(root, name) : [])]);
  }
  const renamed = new Set([...history.values()].flat());
  const moved = async (name: string) => {
    const present = await readdir(join(root, "profiles"));
    if (present.includes(name)) return false;
    if (renamed.has(name)) return true;
    // A directory the roster lacks may be the moved one. With none, it was deleted under a later name.
    return !present.some((each) => PROFILE_NAME.test(each) && !history.has(each));
  };
  for (const { path, previous_names: _listed, ...profile } of listing.profiles) {
    if (profile.is_default !== (profile.name === "default") || names.has(profile.name))
      throw new Error("Inconsistent Hermes profile roster");
    names.add(profile.name);
    const directory = await profileDirectory(root, profile.name, moved);
    if (!directory) continue;
    const { path: expected, proof } = directory;
    if ((await realpath(path)) !== expected) throw new Error("Inconsistent Hermes profile roster");
    if (proofs.has(proof)) throw new Error("Ambiguous Hermes profile directory");
    proofs.add(proof);
    profiles.push({ profile, previousNames: history.get(profile.name) ?? [], proof });
  }
  if (!names.has("default")) throw new Error("Incomplete Hermes profile roster");
  // Hermes omits siblings on a directory read error. A partial response cannot close bindings.
  const missing = expectedNames.filter((name) => !names.has(name));
  if (missing.length) {
    const present = new Set(await readdir(join(root, "profiles")));
    for (const name of missing)
      if (!(await deleted(root, name, moved)) && present.has(name))
        throw new Error("Incomplete Hermes profile roster");
  }
  return { identity, profiles };
}
