import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { parse as parseYaml } from "yaml";

import { ROOT_DIR, toPosix, toRepoRelative } from "./paths";
import type { UnitKind, UnitRecord } from "./types";

interface PackageManifest {
  name?: string;
  exports?: Record<string, unknown> | string;
  main?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

const KIND_BY_BASE: Record<string, UnitKind> = {
  apps: "app",
  packages: "package",
  tooling: "tooling",
};

/** `packages:` globs of pnpm-workspace.yaml; the three workspace roots when the file is unreadable. */
const workspaceGlobs = (): string[] => {
  const file = join(ROOT_DIR, "pnpm-workspace.yaml");
  try {
    const parsed = parseYaml(readFileSync(file, "utf8")) as { packages?: unknown };
    const globs = Array.isArray(parsed?.packages)
      ? parsed.packages.filter((entry): entry is string => typeof entry === "string")
      : [];
    if (globs.length) return globs;
  } catch {
    // fall through to the default layout
  }
  return ["apps/*", "packages/*", "tooling/*"];
};

/** Directories a workspace glob names that hold a package.json; `dir/*` and `dir/**` are expanded. */
const manifestDirs = (glob: string): string[] => {
  if (glob.startsWith("!")) return [];
  const base = glob.replace(/\/\*\*?$/, "");
  const absolute = join(ROOT_DIR, base);
  if (!existsSync(absolute)) return [];
  if (base === glob) return existsSync(join(absolute, "package.json")) ? [absolute] : [];
  const found: string[] = [];
  const walk = (dir: string, depth: number) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === "node_modules" || entry.name.startsWith("."))
        continue;
      const child = join(dir, entry.name);
      if (existsSync(join(child, "package.json"))) found.push(child);
      if (depth > 1) walk(child, depth - 1);
    }
  };
  walk(absolute, glob.endsWith("/**") ? 3 : 1);
  return found;
};

/** Pick the file an export-map entry points at; conditional objects resolve to their first string. */
const exportTarget = (value: unknown): string | undefined => {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["import", "default", "node", "require"]) {
      const target = exportTarget(record[key]);
      if (target) return target;
    }
    for (const nested of Object.values(record)) {
      const target = exportTarget(nested);
      if (target) return target;
    }
  }
  return undefined;
};

const normalizeExports = (dir: string, manifest: PackageManifest): Record<string, string> => {
  const result: Record<string, string> = {};
  const field = manifest.exports;
  if (!field) {
    if (manifest.main) result["."] = posix.join(dir, manifest.main);
    return result;
  }
  if (typeof field === "string") {
    result["."] = posix.join(dir, field);
    return result;
  }
  for (const [subpath, value] of Object.entries(field)) {
    const target = exportTarget(value);
    if (!target || !subpath.startsWith(".")) continue;
    result[subpath] = posix.join(dir, target);
  }
  return result;
};

/** JSON with comments and trailing commas, as tsconfig files allow. */
const parseJsonc = (text: string): unknown => {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      out += char;
      if (char === "\\") out += text[++i] ?? "";
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      out += char;
    } else if (char === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (char === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i++;
    } else {
      out += char;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
};

interface TsConfig {
  extends?: string | string[];
  compilerOptions?: { paths?: Record<string, string[]>; baseUrl?: string };
}

/**
 * `compilerOptions.paths` of a unit's tsconfig.json, following relative
 * `extends`, with targets made repository-relative. A package `extends`
 * (`expo/tsconfig.base`) is not followed: none of those declare paths here.
 */
export const readTsconfigPaths = (dir: string): Record<string, string[]> => {
  const visit = (file: string, depth: number): Record<string, string[]> => {
    if (depth > 5 || !existsSync(file)) return {};
    let config: TsConfig;
    try {
      config = parseJsonc(readFileSync(file, "utf8")) as TsConfig;
    } catch {
      return {};
    }
    const parents = (Array.isArray(config.extends) ? config.extends : [config.extends])
      .filter((entry): entry is string => typeof entry === "string" && entry.startsWith("."))
      .map((entry) => join(dirname(file), entry.endsWith(".json") ? entry : `${entry}.json`));
    const inherited = Object.assign({}, ...parents.map((parent) => visit(parent, depth + 1)));
    const own = config.compilerOptions?.paths;
    if (!own) return inherited;
    const base = join(dirname(file), config.compilerOptions?.baseUrl ?? ".");
    const mapped: Record<string, string[]> = {};
    for (const [pattern, targets] of Object.entries(own))
      mapped[pattern] = (Array.isArray(targets) ? targets : []).map((target) =>
        toRepoRelative(join(base, target)),
      );
    return { ...inherited, ...mapped };
  };
  return visit(join(ROOT_DIR, dir, "tsconfig.json"), 0);
};

const hasTests = (absoluteDir: string, manifest: PackageManifest): boolean =>
  Boolean(manifest.scripts?.test) ||
  ["tests", "test", "__tests__"].some((name) => existsSync(join(absoluteDir, name)));

const probe = (dir: string, relativeFile: string): string | undefined =>
  existsSync(join(ROOT_DIR, dir, relativeFile)) ? posix.join(dir, relativeFile) : undefined;

/** Workspace units keyed by package name, from every manifest the workspace globs name. */
export const discoverUnits = (): Record<string, UnitRecord> => {
  const units: Record<string, UnitRecord> = {};
  for (const glob of workspaceGlobs()) {
    for (const absoluteDir of manifestDirs(glob)) {
      let manifest: PackageManifest;
      try {
        manifest = JSON.parse(readFileSync(join(absoluteDir, "package.json"), "utf8"));
      } catch {
        continue;
      }
      if (!manifest.name) continue;
      const dir = toPosix(toRepoRelative(absoluteDir));
      const workspaceDeps = Object.entries({
        ...manifest.dependencies,
        ...manifest.peerDependencies,
        ...manifest.devDependencies,
      })
        .filter(([, version]) => version.startsWith("workspace:"))
        .map(([name]) => name);
      const exports = normalizeExports(dir, manifest);
      units[manifest.name] = {
        name: manifest.name,
        dir,
        kind: KIND_BY_BASE[dir.split("/")[0] ?? ""] ?? "package",
        exports,
        paths: readTsconfigPaths(dir),
        scripts: manifest.scripts ?? {},
        dependencies: [...new Set(workspaceDeps)].sort(),
        dependents: [],
        hasTests: hasTests(absoluteDir, manifest),
        schemaEntry: probe(dir, "src/schema/index.ts"),
      };
    }
  }
  for (const unit of Object.values(units)) {
    for (const dependency of unit.dependencies) units[dependency]?.dependents.push(unit.name);
  }
  for (const unit of Object.values(units)) unit.dependents.sort();
  return units;
};

/** Longest-prefix owner of a repository-relative path. */
export const unitForPath = (
  units: Record<string, UnitRecord>,
  path: string,
): UnitRecord | undefined => {
  let best: UnitRecord | undefined;
  for (const unit of Object.values(units)) {
    if (path === unit.dir || path.startsWith(`${unit.dir}/`)) {
      if (!best || unit.dir.length > best.dir.length) best = unit;
    }
  }
  return best;
};
