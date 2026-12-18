import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import ts from "./compiler";

interface PackageEntry {
  dir: string;
  exports: unknown;
}

/**
 * `@novogent/*` name to directory and exports map, built once per repository root. Keyed by root
 * because tests materialize a fresh fixture tree per case.
 */
const packageIndexByRoot = new Map<string, Map<string, PackageEntry>>();

export const readJson = (path: string): unknown => {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch {
    return undefined;
  }
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const workspacePackages = (repoRoot: string): Map<string, PackageEntry> => {
  const cached = packageIndexByRoot.get(repoRoot);
  if (cached) return cached;
  const index = new Map<string, PackageEntry>();
  for (const parent of ["apps", "packages", "tooling"]) {
    let names: string[];
    try {
      names = readdirSync(join(repoRoot, parent));
    } catch {
      continue;
    }
    for (const name of names) {
      const manifest = readJson(join(repoRoot, parent, name, "package.json"));
      if (!isRecord(manifest) || typeof manifest.name !== "string") continue;
      if (!manifest.name.startsWith("@novogent/")) continue;
      index.set(manifest.name, { dir: join(repoRoot, parent, name), exports: manifest.exports });
    }
  }
  packageIndexByRoot.set(repoRoot, index);
  return index;
};

/** The target an exports map gives a subpath, wildcards included. */
const exportTarget = (exportsMap: unknown, subpath: string): string | null => {
  const readTarget = (value: unknown): string | null => {
    if (typeof value === "string") return value;
    if (isRecord(value)) {
      for (const condition of ["types", "import", "default"]) {
        const nested = readTarget(value[condition]);
        if (nested) return nested;
      }
    }
    return null;
  };
  if (typeof exportsMap === "string") return subpath === "." ? exportsMap : null;
  if (!isRecord(exportsMap)) return null;
  const direct = exportsMap[subpath];
  if (direct !== undefined) return readTarget(direct);
  for (const [key, value] of Object.entries(exportsMap)) {
    const star = key.indexOf("*");
    if (star === -1) continue;
    const prefix = key.slice(0, star);
    const suffix = key.slice(star + 1);
    if (!subpath.startsWith(prefix) || !subpath.endsWith(suffix)) continue;
    if (subpath.length < prefix.length + suffix.length) continue;
    const target = readTarget(value);
    if (target)
      return target.replace("*", subpath.slice(prefix.length, subpath.length - suffix.length));
  }
  return null;
};

const isFile = (path: string): boolean => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

const MODULE_EXTENSIONS = [".ts", ".tsx", ".mts", ".js", ".mjs"];

/** The file a module path names, trying TypeScript extensions and `index` files. */
export const resolveToFile = (candidate: string): string | null => {
  const attempts = [
    candidate,
    // An ESM-style `./x.js` specifier names `x.ts` in TypeScript source.
    candidate.replace(/\.js$/, ".ts"),
    candidate.replace(/\.js$/, ".tsx"),
    ...MODULE_EXTENSIONS.map((extension) => `${candidate}${extension}`),
    ...MODULE_EXTENSIONS.map((extension) => join(candidate, `index${extension}`)),
  ];
  return attempts.find(isFile) ?? null;
};

interface AliasRule {
  prefix: string;
  targets: string[];
}

const aliasRulesByUnit = new Map<string, AliasRule[]>();

/** The `paths` aliases (`@/*`) of the app or package that owns a file, read from its tsconfig.json. */
const aliasRules = (unitDir: string): AliasRule[] => {
  const cached = aliasRulesByUnit.get(unitDir);
  if (cached) return cached;
  const rules: AliasRule[] = [];
  const configPath = join(unitDir, "tsconfig.json");
  if (existsSync(configPath)) {
    const parsed = ts.parseConfigFileTextToJson(configPath, readFileSync(configPath, "utf8"));
    const compilerOptions = isRecord(parsed.config) ? parsed.config.compilerOptions : undefined;
    const paths = isRecord(compilerOptions) ? compilerOptions.paths : undefined;
    if (isRecord(paths)) {
      for (const [pattern, targets] of Object.entries(paths)) {
        if (!pattern.endsWith("/*") || !Array.isArray(targets)) continue;
        rules.push({
          prefix: pattern.slice(0, -1),
          targets: targets
            .filter((target): target is string => typeof target === "string")
            .map((target) => join(unitDir, target.replace(/\*$/, ""))),
        });
      }
    }
  }
  aliasRulesByUnit.set(unitDir, rules);
  return rules;
};

const unitDirOf = (repoRoot: string, absoluteFile: string): string | null => {
  const parts = relative(repoRoot, absoluteFile).split(sep);
  if (parts.length < 3 || !["apps", "packages", "tooling"].includes(parts[0] ?? "")) return null;
  return join(repoRoot, parts[0] ?? "", parts[1] ?? "");
};

/**
 * Resolve a specifier to a first-party file: relative paths, the owning unit's tsconfig aliases and
 * `@novogent/*` exports maps. Returns null for an external package or an unresolvable path.
 */
export const resolveSpecifier = (
  specifier: string,
  fromFile: string,
  repoRoot: string,
): string | null => {
  if (specifier.startsWith(".")) return resolveToFile(resolve(dirname(fromFile), specifier));
  const unitDir = unitDirOf(repoRoot, fromFile);
  if (unitDir) {
    for (const rule of aliasRules(unitDir)) {
      if (!specifier.startsWith(rule.prefix)) continue;
      for (const target of rule.targets) {
        const file = resolveToFile(join(target, specifier.slice(rule.prefix.length)));
        if (file) return file;
      }
    }
  }
  if (!specifier.startsWith("@novogent/")) return null;
  for (const [name, entry] of workspacePackages(repoRoot)) {
    if (specifier !== name && !specifier.startsWith(`${name}/`)) continue;
    const subpath = specifier === name ? "." : `.${specifier.slice(name.length)}`;
    const target = exportTarget(entry.exports, subpath);
    return target ? resolveToFile(join(entry.dir, target)) : null;
  }
  return null;
};

/** A workspace manifest: the root `package.json` or one of an app, package or tooling unit. */
export const isManifest = (relativePath: string): boolean =>
  relativePath === "package.json" ||
  /^(apps|packages|tooling)\/[^/]+\/package\.json$/.test(relativePath);

const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;

export interface ManifestDependency {
  field: (typeof DEPENDENCY_FIELDS)[number];
  name: string;
  /** 1-based line of the dependency's key, for the report. */
  line: number;
}

/** Every dependency a manifest declares; an unparsable manifest declares none. */
export const manifestDependencies = (content: string): ManifestDependency[] => {
  let manifest: unknown;
  try {
    manifest = JSON.parse(content);
  } catch {
    return [];
  }
  if (!isRecord(manifest)) return [];
  return DEPENDENCY_FIELDS.flatMap((field) => {
    const dependencies = manifest[field];
    if (!isRecord(dependencies)) return [];
    return Object.keys(dependencies).map((name) => {
      const offset = content.indexOf(`"${name}"`);
      return { field, name, line: offset === -1 ? 1 : content.slice(0, offset).split("\n").length };
    });
  });
};
