/**
 * What a desktop release decides before it publishes anything: how a macOS build is signed and
 * which update channel it reads, whether this version may go to the release channel, and which of
 * electron-builder's files go with it.
 */
import { compareVersions } from "@novogent/installer";

/** The channel's release of `version`. */
export const releaseTag = (version: string): string => `v${version}`;

/** The update channel a macOS build publishes and reads, so arm64 and x64 metadata never collide. */
export const macUpdateChannel = (arch: string): string =>
  arch === "arm64" ? "latest-arm64" : "latest-x64";

/**
 * The electron-builder arguments that sign a macOS build ad hoc when electron-builder has no
 * certificate to sign it with: none in `CSC_LINK` or `CSC_NAME`, and none it may take from the
 * keychain. Unsigned, the bundle keeps only Electron's own signature, which no longer matches it,
 * and macOS refuses it as a damaged app. Beside a revoked certificate it names the valid one,
 * because electron-builder takes the first the keychain lists, and macOS refuses a revoked one too.
 */
export function macSignatureArgs(input: {
  env: Readonly<Record<string, string | undefined>>;
  /** What `security find-identity -v -p codesigning` prints. */
  identities: string;
}): string[] {
  const { env, identities } = input;
  if (env.CSC_LINK?.trim() || env.CSC_NAME?.trim()) return [];
  // electron-builder falls back to any valid identity, an Apple Development one included. A
  // revoked one is listed with its error after the name.
  const listed =
    env.CSC_IDENTITY_AUTO_DISCOVERY === "false"
      ? []
      : [...identities.matchAll(/^\s*\d+\) ([0-9A-F]{40}) "([^"]*)"[ \t]*(\(.*\))?[ \t]*$/gm)].map(
          ([, hash, name, error]) => ({ hash, name, error }),
        );
  const valid = listed.filter((identity) => !identity.error);
  if (valid.length > 0) {
    if (valid.length === listed.length) return [];
    const best =
      valid.find(({ name }) => name?.startsWith("Developer ID Application:")) ?? valid[0];
    return [`--config.mac.identity=${best?.hash}`];
  }
  // The hardened runtime's library validation refuses ad-hoc frameworks, which have no team.
  return ["--config.mac.identity=-", "--config.mac.hardenedRuntime=false"];
}

/** A release of this version already on the channel, with the names of its files. */
export interface ExistingRelease {
  tag: string;
  /** Not published yet: the maintainer's draft, which holds the signed package. */
  draft: boolean;
  assets: readonly string[];
}

export type ReleaseDecision =
  | { kind: "create" }
  /** The draft of this version gets the installers and is then published. */
  | { kind: "finish" }
  /** The release exists without this system's files: they go into it. */
  | { kind: "add" }
  | { kind: "refuse"; reason: string };

/**
 * A new release only for a version above the channel's latest, so every app sees it as newer; a
 * release of this version that lacks this system's files takes them, which is how the macOS and
 * Windows builds join the Linux one. `files` are the installers, without the signed package.
 */
export function decideRelease(input: {
  version: string;
  latest: string | null;
  existing: ExistingRelease | null;
  files: readonly string[];
}): ReleaseDecision {
  const { version, latest, existing, files } = input;
  if (existing) {
    const taken = files.filter((name) => existing.assets.includes(name));
    if (taken.length > 0)
      return {
        kind: "refuse",
        reason: `${existing.tag} already has ${taken.join(", ")}; raise NOVOGENT_VERSION for a new release`,
      };
    if (!existing.draft) return { kind: "add" };
  }
  if (latest !== null && compareVersions(version, latest.replace(/^v/, "")) <= 0)
    return {
      kind: "refuse",
      reason: `the channel's latest is ${latest}; raise NOVOGENT_VERSION above it for a new release`,
    };
  return { kind: existing ? "finish" : "create" };
}

/** electron-builder's update files and the installers and block maps they name. */
const SHIPPED = /^(latest(-[a-z0-9]+)*\.yml|.+\.(AppImage|deb|dmg|zip|exe|blockmap))$/;

/** The files of electron-builder's output folder that go to the channel. */
export const releaseFiles = (names: readonly string[]): string[] =>
  names.filter((name) => SHIPPED.test(name)).sort();

/**
 * The files an update file names that are not among `files`. An app asks for exactly that name, and
 * GitHub changes a name with spaces, so such a release could not update anyone.
 */
export const missingFiles = (updateFile: string, files: readonly string[]): string[] =>
  [...updateFile.matchAll(/^\s*- url: (.+)$/gm)]
    .map((match) => (match[1] ?? "").trim())
    .filter((name) => !files.includes(name));
