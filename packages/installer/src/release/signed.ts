import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

import { ENVELOPE_NAME, packageName } from "./channel";
import { RELEASE_KEYS } from "./keys";
import { openRelease, type ReleaseManifest } from "./manifest";
import { unpackRelease } from "./unpack";

// The release side: what `pnpm release:package` wrote is checked as an installation will check it,
// before a desktop build carries it and before anything is published.

/** A file's size and SHA-512, as a manifest names them. */
export async function measure(file: string): Promise<{ sha512: string; bytes: number }> {
  const hash = createHash("sha512");
  await pipeline(createReadStream(file), hash);
  return { sha512: hash.digest("hex"), bytes: statSync(file).size };
}

/**
 * The release whose envelope and package are in `folder`, checked against the keys this version
 * carries, and unpacked into `unpackTo` when that is given. Throws, in words for the maintainer,
 * for a release installations would refuse, and while no key is built in.
 */
export async function openSignedPackage(
  folder: string,
  expected: { version: string; commit: string },
  unpackTo?: string,
  keys: readonly string[] = RELEASE_KEYS,
): Promise<ReleaseManifest> {
  if (keys.length === 0)
    throw new Error(
      "no release key is built in; make one with pnpm release:key and list it in packages/installer/src/release/keys.ts",
    );
  const envelope = join(folder, ENVELOPE_NAME);
  const file = join(folder, packageName(expected.version));
  for (const path of [envelope, file])
    if (!existsSync(path))
      throw new Error(`${path} is missing; make the signed package with pnpm release:package`);
  const release = openRelease(readFileSync(envelope, "utf8"), keys);
  if (release.version !== expected.version || release.commit !== expected.commit)
    throw new Error(
      `the signed package is ${release.version} of ${release.commit.slice(0, 12)}, not ${expected.version} of ${expected.commit.slice(0, 12)}`,
    );
  const { sha512, bytes } = await measure(file);
  if (sha512 !== release.package.sha512 || bytes !== release.package.bytes)
    throw new Error(`${file} is not the package that was signed`);
  if (unpackTo) await unpackRelease(file, unpackTo, release);
  return release;
}
