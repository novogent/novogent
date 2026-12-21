import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";

import { z } from "zod";

import { compareVersions } from "../detect/system";
import type { Layout } from "../layout";
import { packageParts } from "../layout";
import { run, type RunResult } from "../run";
import type { NodeChoice } from "../state";
import { npmCommand } from "./node";

const manifestSchema = z.object({
  name: z.literal("novogent"),
  version: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.+-]*$/),
  novogent: z
    .object({
      workspaces: z.number().optional(),
      commit: z.string().nullable(),
      builtAt: z.string(),
    })
    .optional(),
});

/** The version and build a `novogent` package carries in its manifest. */
export function readPackage(root: string) {
  const manifest = manifestSchema.parse(
    JSON.parse(readFileSync(packageParts(root).manifest, "utf8")),
  );
  const builtAt = manifest.novogent?.builtAt ?? null;
  return {
    version: manifest.version,
    workspaces: manifest.novogent?.workspaces ?? 0,
    commit: manifest.novogent?.commit ?? null,
    builtAt,
    /** The folder under `versions/`: two builds of one version (development) never share one. */
    folder: builtAt
      ? `${manifest.version}-${builtAt.replace(/\D/g, "").slice(0, 14)}`
      : manifest.version,
  };
}

export type Build = ReturnType<typeof readPackage>;

/** Orders two builds of the `novogent` package, by version and then by when each was built. */
export function compareBuilds(a: Build, b: Build): number {
  return compareVersions(a.version, b.version) || (a.builtAt ?? "").localeCompare(b.builtAt ?? "");
}

/** npm of the Node the installation settled on. */
function npm(node: Pick<NodeChoice, "folder">, args: string[]): Promise<RunResult> {
  const command = npmCommand(node, args);
  return run(command.command, command.args, { env: command.env, timeoutMs: 600_000 });
}

export function installedRoot(layout: Layout, folder: string) {
  if (!manifestSchema.shape.version.safeParse(folder).success)
    throw new Error("Invalid installation version");
  return join(layout.versions, folder, "node_modules", "novogent");
}

/** The package `current` points at, or null before the first install. */
export function currentRoot(layout: Layout): string | null {
  try {
    return realpathSync(layout.current);
  } catch {
    return null;
  }
}

/**
 * The folder under `versions/` that `current` points into, or null. Both sides are compared with
 * symlinks resolved, so an installation reached through one still knows which version runs.
 */
export function activeVersion(layout: Layout): string | null {
  const root = currentRoot(layout);
  if (!root) return null;
  try {
    const inside = relative(realpathSync(layout.versions), root);
    if (!inside || inside.startsWith("..") || isAbsolute(inside)) return null;
    return inside.split(sep)[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Installs the package at `source` as a version of its own: `npm pack` makes its tarball and `npm
 * install` puts it with its dependencies (the database's native binding for this machine among
 * them) under `versions/<folder>/`. The running version is not touched until `activate`.
 */
export async function installVersion(
  layout: Layout,
  source: string,
  node: Pick<NodeChoice, "folder">,
): Promise<string> {
  const { folder, builtAt } = readPackage(source);
  const target = installedRoot(layout, folder);
  // The same build again (a rerun of onboard): the installed copy, possibly the running one, stays.
  if (existsSync(join(target, "package.json")) && readPackage(target).builtAt === builtAt)
    return target;
  if (activeVersion(layout) === folder) throw new Error("Cannot replace the active version");
  const work = mkdtempSync(join(tmpdir(), "novogent-pack-"));
  try {
    const packed = await npm(node, ["pack", source, "--pack-destination", work, "--silent"]);
    if (!packed.ok) throw new Error(`npm pack: ${(packed.stderr || packed.stdout).trim()}`);
    const tarball = readdirSync(work).find((name) => name.endsWith(".tgz"));
    if (!tarball) throw new Error("npm pack wrote no tarball");
    const prefix = join(layout.versions, folder);
    rmSync(prefix, { recursive: true, force: true });
    mkdirSync(prefix, { recursive: true });
    const installed = await npm(node, [
      "install",
      "--prefix",
      prefix,
      "--omit=dev",
      "--no-audit",
      "--no-fund",
      "--loglevel=error",
      join(work, tarball),
    ]);
    if (!installed.ok)
      throw new Error(`npm install: ${(installed.stderr || installed.stdout).trim()}`);
    return target;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Points `current` at an installed version, replacing the link in one rename. */
export function activate(layout: Layout, root: string): void {
  const next = `${layout.current}.next`;
  rmSync(next, { force: true, recursive: false });
  symlinkSync(root, next, process.platform === "win32" ? "junction" : "dir");
  if (process.platform === "win32") rmSync(layout.current, { force: true, recursive: false });
  renameSync(next, layout.current);
}

/** Removes installed versions beyond the newest `keep`, never the one `current` names. */
export function pruneVersions(layout: Layout, keep = 3): string[] {
  if (!existsSync(layout.versions)) return [];
  const active = activeVersion(layout);
  const folders = readdirSync(layout.versions)
    .map((name) => ({ name, path: join(layout.versions, name) }))
    .filter((entry) => statSync(entry.path).isDirectory())
    .sort((a, b) => statSync(b.path).mtimeMs - statSync(a.path).mtimeMs);
  const removed: string[] = [];
  for (const entry of folders.slice(keep)) {
    if (entry.name === active) continue;
    rmSync(entry.path, { recursive: true, force: true });
    removed.push(entry.name);
  }
  return removed;
}
