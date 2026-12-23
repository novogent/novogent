import { createHash, generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";

import type { Fetch } from "./channel";
import { packageUrl } from "./channel";
import { keyLine, sealRelease, type ReleaseManifest } from "./manifest";

// Throwaway keys and releases for tests; every run makes its own and nothing is written down.

export function testKey() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return { privateKey, line: keyLine(publicKey) };
}

/** A signed-off release of `version`, not yet sealed; `fields` replace any of its own. */
export const testRelease = (
  version: string,
  fields: Partial<ReleaseManifest> = {},
): ReleaseManifest => ({
  schema: 1,
  product: "novogent",
  version,
  builtAt: "2026-12-10T00:00:00.000Z",
  commit: "a".repeat(40),
  issuedAt: "2026-12-10T01:00:00.000Z",
  package: { url: packageUrl(version), sha512: "0".repeat(128), bytes: 1 },
  securityVersion: null,
  urgentVersion: null,
  notes: { en: "Fixes a problem.", tr: "Bir sorunu giderir." },
  minHermes: "1.0.0",
  critical: [],
  ...fields,
});

/** The package fields a manifest carries for `file`. */
export function measured(version: string, file: string): ReleaseManifest["package"] {
  const bytes = readFileSync(file);
  return {
    url: packageUrl(version),
    sha512: createHash("sha512").update(bytes).digest("hex"),
    bytes: bytes.length,
  };
}

/** A channel that serves `files` by address; every other address is not found. */
export const testChannel =
  (files: Record<string, string | Buffer | Response>, asked: RequestInit[] = []): Fetch =>
  async (url, init) => {
    asked.push(init);
    const found = files[url];
    if (found instanceof Response) return found.clone();
    return found === undefined
      ? new Response("Not found", { status: 404 })
      : new Response(typeof found === "string" ? found : new Uint8Array(found));
  };

export { sealRelease };
