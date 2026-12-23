import { mkdirSync } from "node:fs";
import { posix } from "node:path";

import { extract, list } from "tar";

import { packageParts } from "../layout";
import { readPackage } from "../steps/app";
import { ReleaseRefused, type ReleaseManifest } from "./manifest";

/** Far more than a Novogent package unpacks to, and little enough not to fill a disk. */
const MAX_UNPACKED = 1024 ** 3;
const MAX_ENTRIES = 50_000;

/** Whether an archive's path stays in the one folder an npm package has, on every system. */
function staysInside(path: string): boolean {
  if (/[\\:\0]/.test(path) || path.startsWith("/")) return false;
  const parts = path.replace(/\/$/, "").split("/");
  return parts[0] === "package" && posix.normalize(path) === path && !parts.includes("..");
}

/**
 * Unpacks a release's package, whose hash was checked, into `folder` and answers its root. The
 * whole archive is read first: it holds plain files and folders under `package/` only. The package
 * has to be the build the manifest names, so a signature for one build never installs another.
 */
export async function unpackRelease(
  file: string,
  folder: string,
  release: ReleaseManifest,
): Promise<string> {
  let entries = 0;
  let bytes = 0;
  let sound = true;
  await list({
    file,
    strict: true,
    onEntry: (entry) => {
      entries += 1;
      bytes += entry.size;
      if (!["File", "OldFile", "Directory"].includes(entry.type) || !staysInside(entry.path))
        sound = false;
    },
  });
  if (!sound || entries === 0 || entries > MAX_ENTRIES || bytes > MAX_UNPACKED)
    throw new ReleaseRefused("manifest");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  await extract({ file, cwd: folder, strip: 1, strict: true });
  const built = readPackage(packageParts(folder).root);
  if (
    built.version !== release.version ||
    built.builtAt !== release.builtAt ||
    built.commit !== release.commit
  )
    throw new ReleaseRefused("manifest");
  return folder;
}
