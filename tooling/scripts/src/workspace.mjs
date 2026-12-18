/**
 * The pnpm workspace as the repository checks see it: the root manifest, the
 * manifests the `packages` globs of `pnpm-workspace.yaml` select, and its
 * catalogs.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";

const skipDirectories = new Set(["node_modules", ".git", "dist", "build", ".cache", ".turbo"]);

/** A repository without `pnpm-workspace.yaml` is a single package with no catalog. */
export function readWorkspace(root) {
  const file = join(root, "pnpm-workspace.yaml");
  const workspace = existsSync(file) ? (parse(readFileSync(file, "utf8")) ?? {}) : {};
  return {
    patterns: workspace.packages ?? [],
    catalog: workspace.catalog ?? {},
    catalogs: workspace.catalogs ?? {},
    overrides: workspace.overrides ?? {},
  };
}

// pnpm workspace globs use `*` for one directory level and `**` for any depth.
function* matchPattern(root, pattern) {
  const segments = pattern.split("/").filter(Boolean);
  function* descend(directory, index) {
    if (index === segments.length) {
      if (existsSync(join(directory, "package.json"))) yield directory;
      return;
    }
    const segment = segments[index];
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    if (segment === "**") {
      yield* descend(directory, index + 1);
      for (const entry of entries)
        if (entry.isDirectory() && !skipDirectories.has(entry.name))
          yield* descend(join(directory, entry.name), index);
    } else if (segment === "*") {
      for (const entry of entries)
        if (entry.isDirectory() && !skipDirectories.has(entry.name))
          yield* descend(join(directory, entry.name), index + 1);
    } else if (existsSync(join(directory, segment)))
      yield* descend(join(directory, segment), index + 1);
  }
  yield* descend(root, 0);
}

/** Repository-relative manifest paths, the root `package.json` first, then sorted. */
export function manifestPaths(root, patterns = readWorkspace(root).patterns) {
  const found = new Set();
  for (const pattern of patterns)
    for (const directory of matchPattern(root, pattern))
      found.add(relative(root, join(directory, "package.json")));
  found.delete("package.json");
  const sorted = [...found].sort();
  return existsSync(join(root, "package.json")) ? ["package.json", ...sorted] : sorted;
}

/** Every workspace manifest parsed, keyed by its repository-relative path. */
export function readManifests(root, patterns) {
  return manifestPaths(root, patterns).map((path) => ({
    path,
    manifest: JSON.parse(readFileSync(join(root, path), "utf8")),
  }));
}
