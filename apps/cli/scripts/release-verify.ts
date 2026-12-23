/**
 * `pnpm release:verify <folder> [--commit <sha>] [--unpack]`: checks a signed package as an
 * installation does, against the keys and the version of this checkout, and with `--unpack` puts it
 * where the desktop build takes the `novogent` package from, so every installer carries the build
 * that was signed. A release without a valid signature ends here with exit code 1.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { openSignedPackage } from "@novogent/installer/release";

const cli = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(cli, "../..");
const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  allowPositionals: true,
  options: { commit: { type: "string" }, unpack: { type: "boolean", default: false } },
});

try {
  if (!positionals[0]) throw new Error("name the folder of the signed package");
  const version = /NOVOGENT_VERSION = "([^"]+)"/.exec(
    readFileSync(join(root, "packages", "api", "src", "version.ts"), "utf8"),
  )?.[1];
  if (!version) throw new Error("packages/api/src/version.ts names no NOVOGENT_VERSION");
  const commit =
    values.commit ??
    spawnSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim();
  const target = join(cli, "dist", "package");
  if (values.unpack) rmSync(target, { recursive: true, force: true });
  // pnpm runs this in apps/cli; the folder is named from where the person stands.
  const folder = resolve(process.env.INIT_CWD ?? root, positionals[0]);
  const release = await openSignedPackage(
    folder,
    { version, commit },
    values.unpack ? target : undefined,
  );
  console.log(
    `release:verify: ${folder} holds Novogent ${release.version}, built ${release.builtAt} and signed ${release.issuedAt}`,
  );
} catch (error) {
  console.error(`release:verify: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
