import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createFingerprintAsync, SourceSkips } from "@expo/fingerprint";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export type System = "ios" | "android";
export const SYSTEMS: readonly System[] = ["ios", "android"];

/**
 * A hash of everything the native part of the app is made of. Scripts, what git ignores and where a
 * package lies on this computer are no part of it, and neither is the native version, which follows
 * from the hash.
 */
export async function fingerprint(system: System): Promise<string> {
  const { hash } = await createFingerprintAsync(app, {
    platforms: [system],
    sourceSkips:
      SourceSkips.PackageJsonScriptsAll |
      SourceSkips.GitIgnore |
      SourceSkips.AutolinkingConfigPaths |
      SourceSkips.ExpoConfigRuntimeVersionIfString,
  });
  return hash;
}
