import { lstat, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import type { z } from "zod";

import { hermesRoot, profileFolder, type HermesInstall } from "./install";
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

// A Hermes rename moves the directory. A clone can copy previous_names and every file in it.
// Reject links and filesystems without an observable directory identity.
async function directoryProof(path: string) {
  const stat = await lstat(path, { bigint: true });
  if (!stat.isDirectory() || !stat.ino || stat.birthtimeNs <= 0n) {
    throw new Error("Cannot verify the Hermes profile directory");
  }
  return `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`;
}

/** Only an intact roster from the configured root can retire a missing profile. */
export async function verifyHome(
  install: Pick<HermesInstall, "home">,
  listing: z.infer<typeof profilesListSchema>,
): Promise<DiscoveredHome> {
  const root = await realpath(hermesRoot(install));
  const identity = installIdSchema.parse((await readFile(join(root, "install_id"), "utf8")).trim());
  if (identity !== listing.install_id) throw new Error("Hermes answered from another installation");
  const names = new Set<string>();
  const proofs = new Set<string>();
  const profiles: DiscoveredProfile[] = [];
  for (const { path, previous_names, ...profile } of listing.profiles) {
    const expected = profileFolder({ home: root }, profile.name);
    if (
      profile.is_default !== (profile.name === "default") ||
      names.has(profile.name) ||
      (await realpath(path)) !== expected ||
      (await realpath(expected)) !== expected
    ) {
      throw new Error("Inconsistent Hermes profile roster");
    }
    const proof = await directoryProof(expected);
    if (proofs.has(proof)) throw new Error("Ambiguous Hermes profile directory");
    names.add(profile.name);
    proofs.add(proof);
    profiles.push({ profile, previousNames: previous_names, proof });
  }
  if (!names.has("default")) throw new Error("Incomplete Hermes profile roster");
  return { identity, profiles };
}
