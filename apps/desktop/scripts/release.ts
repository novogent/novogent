/**
 * `pnpm desktop:release [--dry-run] [--commit <sha>] [--publish-dir <dir>] --signed <dir>`: publishes the desktop
 * app of one commit to the release channel, the public GitHub repository `build.publish` names in
 * package.json, which every installed app asks for updates. Without `--publish-dir` it builds from
 * `git archive` of the commit in a folder of its own, so the release is that commit and nothing of
 * the working tree, and builds the installers of the system it runs on. With `--publish-dir` it
 * publishes the release files already built in that folder, as the hosted workflow does after the
 * macOS, Windows and Linux jobs upload their artifacts. `--signed <dir>` holds the `novogent` package
 * and signed manifest `pnpm release:package` made of the same commit: the installers carry that
 * build, and installed servers update to it. Both refuse a commit without a green `pnpm run ci`, a
 * package without a valid signature, a text a translated language still lacks (`pnpm i18n check`),
 * a version the channel already has above it, and a release that already holds this system's files.
 * `--dry-run` lists what it would publish and keeps the build or the files.
 * Publishing needs `gh` signed in with the right to the channel.
 */
import { execFileSync, spawnSync, type ExecFileSyncOptions } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { ENVELOPE_NAME, openSignedPackage, packageName } from "@novogent/installer/release";
import { z } from "zod";

import {
  decideRelease,
  macUpdateChannel,
  missingFiles,
  releaseFiles,
  releaseTag,
  type ExistingRelease,
} from "./release-plan.ts";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const { values } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    commit: { type: "string" },
    "publish-dir": { type: "string" },
    signed: { type: "string" },
  },
});
const dryRun = values["dry-run"] ?? false;
const publishDir = values["publish-dir"] ? resolve(values["publish-dir"]) : null;

/** Null when the program fails, for a question whose answer may be "none". */
function ask(command: string, args: string[]): string | null {
  const result = spawnSync(command, args, { encoding: "utf8" });
  return result.status === 0 ? result.stdout : null;
}

const fail = (message: string): never => {
  console.error(`desktop:release: ${message}`);
  process.exit(1);
};

/** Between releases a new text shows in English; a release has every text in every language. */
function requireTranslations(root: string): void {
  const check = spawnSync("node", ["tooling/scripts/src/i18n.mjs", "check"], {
    cwd: root,
    encoding: "utf8",
  });
  if (check.status === 0) return;
  const message = `pnpm i18n check: ${check.stderr.trim()}`;
  if (!dryRun) throw new Error(message);
  console.warn(`desktop:release: ${message}`);
}

const commit = execFileSync(
  "git",
  ["-C", repository, "rev-parse", "--verify", values.commit ?? "HEAD"],
  { encoding: "utf8" },
).trim();
const show = (path: string) =>
  execFileSync("git", ["-C", repository, "show", `${commit}:${path}`], { encoding: "utf8" });

// The gate a push needs (AGENTS.md "Push a green main only") holds for a release too.
const marker = join(repository, ".cache", "ci", `${commit}.json`);
const green =
  existsSync(marker) &&
  z.object({ status: z.literal("green") }).safeParse(JSON.parse(readFileSync(marker, "utf8")))
    .success;
if (!green) {
  const message = `${commit.slice(0, 12)} has no green pnpm run ci`;
  if (!dryRun) fail(message);
  console.warn(`desktop:release: ${message}; a release of it would be refused`);
}

const manifest = z
  .object({
    version: z.string(),
    build: z.object({
      publish: z.object({ provider: z.literal("github"), owner: z.string(), repo: z.string() }),
    }),
  })
  .parse(JSON.parse(show("apps/desktop/package.json")));
const version = manifest.version;
const novogent = /NOVOGENT_VERSION = "([^"]+)"/.exec(show("packages/api/src/version.ts"))?.[1];
if (novogent !== version)
  fail(`apps/desktop/package.json carries ${version} and NOVOGENT_VERSION is ${novogent}`);
const channel = `${manifest.build.publish.owner}/${manifest.build.publish.repo}`;
const tag = releaseTag(version);

/** The signed package's folder, or null for a dry run without a valid one. */
async function signedPackage(): Promise<string | null> {
  try {
    if (!values.signed) throw new Error("--signed <dir> names no signed package");
    const keys = "packages/installer/src/release/keys.ts";
    if (show(keys) !== readFileSync(join(repository, keys), "utf8"))
      throw new Error(`${keys} differs from the one in ${commit.slice(0, 12)}`);
    const folder = resolve(process.env.INIT_CWD ?? repository, values.signed);
    await openSignedPackage(folder, { version, commit });
    return folder;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!dryRun) return fail(message);
    console.warn(`desktop:release: ${message}; a release without it would be refused`);
    return null;
  }
}
const signed = await signedPackage();

const channelFound = ask("gh", [
  "repo",
  "view",
  channel,
  "--json",
  "visibility",
  "--jq",
  ".visibility",
]);
if (channelFound === null) {
  const message = `the channel ${channel} does not exist or gh cannot read it`;
  if (!dryRun) fail(message);
  console.warn(`desktop:release: ${message}`);
} else if (channelFound.trim() !== "PUBLIC") {
  fail(`the channel ${channel} is not public, so installed apps cannot read it`);
}
const latest =
  channelFound === null
    ? null
    : ask("gh", ["api", `repos/${channel}/releases/latest`, "--jq", ".tag_name"])?.trim() || null;
const existingJson =
  channelFound === null
    ? null
    : ask("gh", ["release", "view", tag, "--repo", channel, "--json", "tagName,isDraft,assets"]);
const existing: ExistingRelease | null = existingJson
  ? (({ tagName, isDraft, assets }) => ({
      tag: tagName,
      draft: isDraft,
      assets: assets.map((asset) => asset.name),
    }))(
      z
        .object({
          tagName: z.string(),
          isDraft: z.boolean(),
          assets: z.array(z.object({ name: z.string() })),
        })
        .parse(JSON.parse(existingJson)),
    )
  : null;

console.log(`desktop:release: Novogent ${version} from ${commit.slice(0, 12)} to ${channel}`);
const build = publishDir ? null : mkdtempSync(join(tmpdir(), "novogent-release-"));
let keep = dryRun;
try {
  let output: string;
  if (publishDir) {
    console.log(`desktop:release: publishing files from ${publishDir}`);
    requireTranslations(repository);
    output = publishDir;
  } else {
    console.log(`desktop:release: building in ${build}`);
    const archive = spawnSync("git", ["-C", repository, "archive", "--format=tar", commit], {
      maxBuffer: 1 << 30,
    });
    if (archive.status !== 0) throw new Error(`git archive: ${String(archive.stderr)}`);
    execFileSync("tar", ["-x", "-C", build!], { input: archive.stdout });
    requireTranslations(build!);
    const inherit: ExecFileSyncOptions = { cwd: build!, stdio: "inherit" };
    execFileSync("pnpm", ["install", "--frozen-lockfile"], inherit);
    // The installer carries the signed build itself; a second build would not equal it.
    if (signed)
      await openSignedPackage(
        signed,
        { version, commit },
        join(build!, "apps", "cli", "dist", "package"),
      );
    else execFileSync("pnpm", ["-w", "novogent:pack"], inherit);
    execFileSync("pnpm", ["--filter", "desktop", "run", "build"], inherit);
    execFileSync("pnpm", ["--filter", "desktop", "run", "icon"], inherit);
    const builder = ["--filter", "desktop", "exec", "tsx", "scripts/builder.ts"];
    if (process.platform === "darwin")
      builder.push(`--config.publish.channel=${macUpdateChannel(process.arch)}`);
    execFileSync("pnpm", [...builder, "--publish", "never"], inherit);
    output = join(build!, "apps", "desktop", "release");
  }
  const files = releaseFiles(readdirSync(output));
  if (!files.some((name) => name.startsWith("latest")))
    throw new Error(`electron-builder wrote no update file into ${output}`);
  const missing = files
    .filter((name) => name.endsWith(".yml"))
    .flatMap((name) => missingFiles(readFileSync(join(output, name), "utf8"), files));
  if (missing.length > 0) throw new Error(`no file is called ${missing.join(", ")}`);
  const decision = decideRelease({ version, latest, existing, files });
  for (const name of files)
    console.log(`  ${name}  ${Math.round(statSync(join(output, name)).size / (1 << 20))} MB`);
  if (decision.kind === "refuse") throw new Error(decision.reason);
  if (dryRun) {
    console.log(
      `desktop:release: dry run; would ${decision.kind} ${tag}. ${build ? "The build stays" : "The files stay"} in ${output}`,
    );
    process.exit(0);
  }

  if (!signed) throw new Error("a release needs its signed package");
  const paths = files.map((name) => join(output, name));
  const signedPaths = [packageName(version), ENVELOPE_NAME].map((name) => join(signed, name));
  if (decision.kind === "create" || decision.kind === "finish") {
    // A draft takes every file first, so no app ever reads a release without its update file, and
    // no server one without its signed package. The checked copies replace a draft's own.
    const notes = `Novogent ${version}, built from ${commit.slice(0, 12)}. What's new opens in the app after the update.`;
    const all = [...paths, ...signedPaths];
    const take =
      decision.kind === "finish"
        ? ["release", "upload", tag, "--repo", channel, "--clobber", ...all]
        : [
            "release",
            "create",
            tag,
            "--repo",
            channel,
            "--draft",
            "--title",
            `Novogent ${version}`,
            "--notes",
            notes,
            ...all,
          ];
    execFileSync("gh", take, { stdio: "inherit" });
    execFileSync("gh", ["release", "edit", tag, "--repo", channel, "--draft=false", "--latest"], {
      stdio: "inherit",
    });
  } else {
    execFileSync("gh", ["release", "upload", tag, "--repo", channel, ...paths], {
      stdio: "inherit",
    });
  }
  console.log(
    `desktop:release: published ${tag} to https://github.com/${channel}/releases/tag/${tag}`,
  );
} catch (error) {
  keep = true;
  fail(
    `${error instanceof Error ? error.message : String(error)} (${build ? `the build stays in ${build}` : `the files stay in ${publishDir}`})`,
  );
} finally {
  if (build && !keep) rmSync(build, { recursive: true, force: true });
}
