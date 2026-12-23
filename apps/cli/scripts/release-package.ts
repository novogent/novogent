/**
 * `pnpm release:package --key <private key> --phone-key <private key> --notes <notes.json> --out
 * <folder> [--security | --urgent] [--first] [--commit <sha>]`: builds the `novogent` package of a
 * commit with a green `pnpm run ci` from `git archive` and signs it, the phone app's code in it with
 * its own key. `--security` marks a release that fixes a security
 * problem and `--urgent` one that installations take within a day. The marks of the release before
 * it carry over from the channel; `--first` says there is none. `notes.json` holds `en` and `tr`.
 * The folder gets the package and its signed manifest, checked as an installation checks them.
 *
 * `--again` signs the channel's newest release once more with today's date and builds nothing, so
 * installations see that the channel still speaks. Nothing here publishes.
 */
import { execFileSync, spawnSync, type ExecFileSyncOptions } from "node:child_process";
import { createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { readPackage } from "@novogent/installer";
import {
  CHANNEL_URL,
  compareReleases,
  ENVELOPE_NAME,
  keyLine,
  MAX_ENVELOPE_BYTES,
  measure,
  openRelease,
  openSignedPackage,
  packageName,
  packageUrl,
  readChannel,
  RELEASE_KEYS,
  sealRelease,
  type ReleaseManifest,
} from "@novogent/installer/release";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
/** pnpm runs this in apps/cli; a path is named from where the person stands. */
const given = (path: string) => resolve(process.env.INIT_CWD ?? repository, path);
const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    key: { type: "string" },
    "phone-key": { type: "string" },
    notes: { type: "string" },
    out: { type: "string" },
    commit: { type: "string", default: "HEAD" },
    security: { type: "boolean", default: false },
    urgent: { type: "boolean", default: false },
    first: { type: "boolean", default: false },
    again: { type: "boolean", default: false },
  },
});

const git = (...args: string[]) =>
  execFileSync("git", ["-C", repository, ...args], { encoding: "utf8" });

function need(value: string | undefined, flag: string): string {
  if (!value) throw new Error(`${flag} is missing`);
  return value;
}

/** The private key, which has to be the other half of a key installations know. */
function signingKey() {
  if (RELEASE_KEYS.length === 0)
    throw new Error(
      "no release key is built in; make one with pnpm release:key and list it in packages/installer/src/release/keys.ts",
    );
  const key = createPrivateKey(readFileSync(given(need(values.key, "--key"))));
  if (key.asymmetricKeyType !== "ed25519" || !RELEASE_KEYS.includes(keyLine(createPublicKey(key))))
    throw new Error("the key is not one RELEASE_KEYS lists, so no installation would take it");
  return key;
}

/**
 * The last manifest signed here, kept beside the key. Whoever can write the channel's releases can
 * serve an old one with a valid signature, so the channel alone does not say what the newest is.
 */
const keptPath = () => join(dirname(given(need(values.key, "--key"))), "last-signed-release.json");
const readKept = () =>
  existsSync(keptPath()) ? openRelease(readFileSync(keptPath(), "utf8"), RELEASE_KEYS) : null;

function sealInto(out: string, release: ReleaseManifest, key: KeyObject): void {
  const envelope = sealRelease(release, key);
  writeFileSync(join(out, ENVELOPE_NAME), envelope);
  writeFileSync(keptPath(), envelope);
}

const newest = async () =>
  openRelease(await readChannel(CHANNEL_URL, MAX_ENVELOPE_BYTES), RELEASE_KEYS);

/** The newest release's marks, which every later one repeats for whoever missed it. */
async function previousMarks(): Promise<
  Pick<ReleaseManifest, "securityVersion" | "urgentVersion">
> {
  if (values.first) return { securityVersion: null, urgentVersion: null };
  try {
    const [served, kept] = [await newest(), readKept()];
    return kept && compareReleases(kept, served) > 0 ? kept : served;
  } catch (error) {
    throw new Error(
      `the channel's newest release could not be read, and its security marks carry over (${error instanceof Error ? error.message : String(error)}); --first says there is none`,
      { cause: error },
    );
  }
}

async function signAgain(out: string): Promise<void> {
  const key = signingKey();
  const [served, kept] = [await newest(), readKept()];
  if (kept && compareReleases(kept, served) > 0)
    throw new Error(
      `the channel serves ${served.version}, older than the ${kept.version} signed here last; signing it again would make it look current`,
    );
  sealInto(out, { ...served, issuedAt: new Date().toISOString() }, key);
  console.log(`release:package: signed ${served.version} again in ${join(out, ENVELOPE_NAME)}`);
  console.log("To publish it, which replaces the file of the release:");
  console.log(
    `  gh release upload v${served.version} --repo novogent/novogent --clobber "${join(out, ENVELOPE_NAME)}"`,
  );
}

/** Signs the phone app's code into the build, once the app has a certificate to check it against. */
function phoneCode(build: string, inherit: ExecFileSyncOptions): string[] {
  if (!existsSync(join(build, "apps", "native", "certificate.pem"))) {
    console.warn(
      "release:package: the phone app has no certificate, so this release has no code for it",
    );
    return [];
  }
  const out = join(build, "phone");
  const signing = ["--key", given(need(values["phone-key"], "--phone-key")), "--out", out];
  execFileSync("pnpm", ["--filter", "native", "phone:code", ...signing], inherit);
  return [`--phone=${out}`];
}

async function signNew(out: string): Promise<void> {
  const key = signingKey();
  const notes = JSON.parse(readFileSync(given(need(values.notes, "--notes")), "utf8")) as {
    en: string;
    tr: string;
  };
  const commit = git("rev-parse", "--verify", values.commit).trim();
  const show = (path: string) => git("show", `${commit}:${path}`);
  const marker = join(repository, ".cache", "ci", `${commit}.json`);
  const gate = existsSync(marker)
    ? (JSON.parse(readFileSync(marker, "utf8")) as { status?: unknown })
    : null;
  if (gate?.status !== "green") throw new Error(`${commit.slice(0, 12)} has no green pnpm run ci`);
  const keysFile = "packages/installer/src/release/keys.ts";
  if (show(keysFile) !== readFileSync(join(repository, keysFile), "utf8"))
    throw new Error(`${keysFile} differs from the one in ${commit.slice(0, 12)}`);
  const constant = (path: string, name: string) => {
    const value = new RegExp(`${name} = "([^"]+)"`).exec(show(path))?.[1];
    if (!value) throw new Error(`${path} names no ${name}`);
    return value;
  };
  const version = constant("packages/api/src/version.ts", "NOVOGENT_VERSION");
  const minHermes = constant("packages/hermes/src/install.ts", "HERMES_MIN_VERSION");
  const marks = await previousMarks();
  if (existsSync(join(out, packageName(version))) || existsSync(join(out, ENVELOPE_NAME)))
    throw new Error(`${out} already holds a signed release`);

  const build = mkdtempSync(join(tmpdir(), "novogent-package-"));
  try {
    const archive = spawnSync("git", ["-C", repository, "archive", "--format=tar", commit], {
      maxBuffer: 1 << 30,
    });
    if (archive.status !== 0) throw new Error(`git archive: ${String(archive.stderr)}`);
    execFileSync("tar", ["-x", "-C", build], { input: archive.stdout });
    const inherit: ExecFileSyncOptions = { cwd: build, stdio: "inherit" };
    execFileSync("pnpm", ["install", "--frozen-lockfile"], inherit);
    const phone = phoneCode(build, inherit);
    const bundle = ["--filter", "@novogent/cli", "bundle", `--commit=${commit}`, ...phone];
    execFileSync("pnpm", bundle, inherit);
    const dist = join(build, "apps", "cli", "dist");
    const built = readPackage(join(dist, "package"));
    if (built.version !== version || built.commit !== commit || !built.builtAt)
      throw new Error("the build does not name its version, commit and time");
    const file = join(out, packageName(version));
    copyFileSync(join(dist, packageName(version)), file);
    const release: ReleaseManifest = {
      schema: 1,
      product: "novogent",
      version,
      builtAt: built.builtAt,
      commit,
      issuedAt: new Date().toISOString(),
      package: { url: packageUrl(version), ...(await measure(file)) },
      securityVersion: values.security || values.urgent ? version : marks.securityVersion,
      urgentVersion: values.urgent ? version : marks.urgentVersion,
      notes: { en: notes.en, tr: notes.tr },
      minHermes,
      critical: [],
    };
    sealInto(out, release, key);
    await openSignedPackage(out, { version, commit }, join(build, "checked"));
    const kind = values.urgent ? "urgent security" : values.security ? "security" : "ordinary";
    console.log(`release:package: Novogent ${version}, an ${kind} release, is signed in ${out}`);
    console.log("The release workflow takes both files from a draft release. To make it:");
    console.log(
      `  gh release create v${version} --repo novogent/novogent --draft --target ${commit} --title "Novogent ${version}" --notes "Novogent ${version}, built from ${commit.slice(0, 12)}." "${file}" "${join(out, ENVELOPE_NAME)}"`,
    );
  } finally {
    rmSync(build, { recursive: true, force: true });
  }
}

try {
  const out = given(need(values.out, "--out"));
  mkdirSync(out, { recursive: true });
  await (values.again ? signAgain(out) : signNew(out));
} catch (error) {
  console.error(`release:package: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
