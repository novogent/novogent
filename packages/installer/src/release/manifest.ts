import { createHash, createPublicKey, sign, verify, type KeyObject } from "node:crypto";

import { z } from "zod";

import { compareVersions } from "../detect/system";
import { compareBuilds, type Build } from "../steps/app";
import { packageUrl } from "./channel";

// A release as its maintainer signed it. The signature covers the manifest's exact bytes and is
// checked before anything reads them, so no field of an unsigned manifest is ever looked at.

/** Signed ahead of the bytes, so a signature made for anything else never passes for a release. */
const PURPOSE = Buffer.from("novogent-release-v1\n");

const version = z.string().regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/);
/** One spelling of a moment, because two builds of a version are ordered by comparing the text. */
const moment = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

export const releaseManifestSchema = z
  .object({
    schema: z.literal(1),
    product: z.literal("novogent"),
    version,
    builtAt: moment,
    commit: z.string().regex(/^[0-9a-f]{40}$/),
    /** When the manifest was signed; signing the same release again shows the channel is alive. */
    issuedAt: moment,
    package: z.object({
      url: z.string(),
      sha512: z.string().regex(/^[0-9a-f]{128}$/),
      bytes: z
        .number()
        .int()
        .positive()
        .max(256 * 1024 * 1024),
    }),
    /**
     * The newest version that fixed a security problem, and the newest whose fix was urgent. They
     * carry over from release to release, so an installation that missed one still learns of it.
     */
    securityVersion: version.nullable(),
    urgentVersion: version.nullable(),
    notes: z.object({ en: z.string().min(1).max(2_000), tr: z.string().min(1).max(2_000) }),
    minHermes: version,
    /** Fields an installed version has to understand; one it does not know stops it. */
    critical: z.array(z.string().max(64)).max(16).default([]),
  })
  .refine((release) => release.package.url === packageUrl(release.version), "Package address")
  .refine(
    ({ version: own, securityVersion, urgentVersion }) =>
      (securityVersion === null || compareVersions(securityVersion, own) <= 0) &&
      (urgentVersion === null ||
        (securityVersion !== null && compareVersions(urgentVersion, securityVersion) <= 0)),
    "Security marks",
  );
export type ReleaseManifest = z.infer<typeof releaseManifestSchema>;

const envelopeSchema = z.strictObject({
  manifest: z.base64().max(64 * 1024),
  signatures: z
    .array(z.strictObject({ key: z.string().max(64), signature: z.base64().max(128) }))
    .min(1)
    .max(8),
});

/** The largest envelope an installation reads. */
export const MAX_ENVELOPE_BYTES = 96 * 1024;

/** Why a release is not taken: not signed by a known key, or signed but not understood here. */
export type ReleaseRefusal = "signature" | "manifest" | "tooNew";

export class ReleaseRefused extends Error {
  override name = "ReleaseRefused";
  constructor(readonly reason: ReleaseRefusal) {
    super(`The release was refused: ${reason}`);
  }
}

/** A public key from its line in `RELEASE_KEYS`: the base64 of its SPKI form, Ed25519 only. */
export function publicKeyOf(line: string): KeyObject {
  const key = createPublicKey({ key: Buffer.from(line, "base64"), format: "der", type: "spki" });
  if (key.asymmetricKeyType !== "ed25519") throw new Error("A release key is an Ed25519 key");
  return key;
}

/** A public key's line for `RELEASE_KEYS`. */
export const keyLine = (key: KeyObject): string =>
  key.export({ format: "der", type: "spki" }).toString("base64");

/** Names the key a signature is from; it only finds the key and proves nothing. */
export const keyId = (line: string): string =>
  createHash("sha256").update(Buffer.from(line, "base64")).digest("hex").slice(0, 16);

const signedBytes = (manifest: Buffer) => Buffer.concat([PURPOSE, manifest]);

/** Signs a release with an Ed25519 private key and answers the text of its envelope. */
export function sealRelease(release: ReleaseManifest, key: KeyObject): string {
  const manifest = Buffer.from(JSON.stringify(releaseManifestSchema.parse(release)));
  const envelope = {
    manifest: manifest.toString("base64"),
    signatures: [
      {
        key: keyId(keyLine(createPublicKey(key))),
        signature: sign(null, signedBytes(manifest), key).toString("base64"),
      },
    ],
  };
  return `${JSON.stringify(envelope)}\n`;
}

const KNOWN_FIELDS = new Set(Object.keys(releaseManifestSchema.shape));

/** The release in an envelope one of `keys` signed; throws `ReleaseRefused` for anything else. */
export function openRelease(text: string, keys: readonly string[]): ReleaseManifest {
  if (Buffer.byteLength(text) > MAX_ENVELOPE_BYTES) throw new ReleaseRefused("signature");
  let envelope: z.infer<typeof envelopeSchema>;
  try {
    envelope = envelopeSchema.parse(JSON.parse(text));
  } catch {
    throw new ReleaseRefused("signature");
  }
  const manifest = Buffer.from(envelope.manifest, "base64");
  const signed = envelope.signatures.some(({ key, signature }) => {
    const line = keys.find((known) => keyId(known) === key);
    return (
      line !== undefined &&
      verify(null, signedBytes(manifest), publicKeyOf(line), Buffer.from(signature, "base64"))
    );
  });
  if (!signed) throw new ReleaseRefused("signature");

  let fields: unknown;
  try {
    fields = JSON.parse(manifest.toString("utf8"));
  } catch {
    throw new ReleaseRefused("manifest");
  }
  // Asked before the whole shape: a later format may differ in more than the fields it names.
  const later = z
    .object({ schema: z.number(), critical: z.array(z.string()).default([]) })
    .safeParse(fields);
  if (!later.success) throw new ReleaseRefused("manifest");
  if (later.data.schema !== 1 || later.data.critical.some((field) => !KNOWN_FIELDS.has(field)))
    throw new ReleaseRefused("tooNew");
  const release = releaseManifestSchema.safeParse(fields);
  if (!release.success) throw new ReleaseRefused("manifest");
  return release.data;
}

/** What runs now; `builtAt` is null where the server only knows its version. */
export type Built = Pick<Build, "version" | "builtAt">;

/** Orders two signed releases: by build, then by when each was signed. */
export const compareReleases = (a: ReleaseManifest, b: ReleaseManifest): number =>
  compareBuilds(a, b) || a.issuedAt.localeCompare(b.issuedAt);

/** Whether `release` is newer than what runs; a server that knows no build goes by the version. */
export const isNewer = (release: ReleaseManifest, installed: Built): boolean =>
  (installed.builtAt === null
    ? compareVersions(release.version, installed.version)
    : compareBuilds(release, installed)) > 0;

/** What `release` means to an installation of `installed`: whether it misses a security fix. */
export function urgencyOf(
  release: ReleaseManifest,
  installed: Built,
): "urgent" | "security" | "ordinary" {
  const misses = (fixed: string | null) =>
    fixed !== null && compareVersions(installed.version, fixed) < 0;
  if (misses(release.urgentVersion)) return "urgent";
  return misses(release.securityVersion) ? "security" : "ordinary";
}
