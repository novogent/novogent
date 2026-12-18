import { existsSync, statSync } from "node:fs";
import { dirname, join, posix } from "node:path";

import { ROOT_DIR, SOURCE_EXTENSIONS, toPosix } from "./paths";
import { unitForPath } from "./discover";
import type { UnitRecord } from "./types";

const candidatesFor = (base: string): string[] => [
  base,
  `${base}.ts`,
  `${base}.tsx`,
  `${base}.mts`,
  `${base}.js`,
  `${base}.mjs`,
  `${base}.jsx`,
  `${base}/index.ts`,
  `${base}/index.tsx`,
  `${base}/index.js`,
  `${base}/index.mjs`,
  base.replace(/\.js$/, ".ts"),
  base.replace(/\.js$/, ".tsx"),
  base.replace(/\.mjs$/, ".mts"),
];

const isFile = (absolute: string): boolean => existsSync(absolute) && statSync(absolute).isFile();

const firstExisting = (base: string): string | undefined => {
  for (const candidate of candidatesFor(base)) {
    if (SOURCE_EXTENSIONS.test(candidate) && isFile(join(ROOT_DIR, candidate)))
      return toPosix(posix.normalize(candidate));
  }
  return undefined;
};

/** Match a specifier against an exports or paths key, which may hold one `*`; returns the captured part. */
const matchPattern = (pattern: string, value: string): string | undefined => {
  const star = pattern.indexOf("*");
  if (star < 0) return pattern === value ? "" : undefined;
  const prefix = pattern.slice(0, star);
  const suffix = pattern.slice(star + 1);
  if (!value.startsWith(prefix) || !value.endsWith(suffix)) return undefined;
  if (value.length < prefix.length + suffix.length) return undefined;
  return value.slice(prefix.length, value.length - suffix.length);
};

/** The target a pattern map gives a key: exact keys first, then the longest matching `*` prefix. */
const mapThrough = <T>(
  map: Record<string, T>,
  key: string,
): { target: T; captured: string } | undefined => {
  if (key in map) return { target: map[key] as T, captured: "" };
  let best: { target: T; captured: string; prefix: number } | undefined;
  for (const [pattern, target] of Object.entries(map)) {
    if (!pattern.includes("*")) continue;
    const captured = matchPattern(pattern, key);
    if (captured === undefined) continue;
    const prefix = pattern.indexOf("*");
    if (!best || prefix > best.prefix) best = { target, captured, prefix };
  }
  return best;
};

/** A specifier through the importing unit's tsconfig `paths`, the way the compiler and bundler read it. */
const throughPaths = (unit: UnitRecord | undefined, specifier: string): string | undefined => {
  if (!unit) return undefined;
  const mapped = mapThrough(unit.paths, specifier);
  if (!mapped) return undefined;
  for (const target of mapped.target) {
    const found = firstExisting(target.replace("*", mapped.captured));
    if (found) return found;
  }
  return undefined;
};

/** A workspace package specifier through the owner's export map, the boundary the runtime uses. */
const throughWorkspace = (
  units: Record<string, UnitRecord>,
  specifier: string,
): string | undefined => {
  let owner: UnitRecord | undefined;
  for (const unit of Object.values(units)) {
    if (specifier === unit.name || specifier.startsWith(`${unit.name}/`)) {
      if (!owner || unit.name.length > owner.name.length) owner = unit;
    }
  }
  if (!owner) return undefined;
  const subpath = specifier === owner.name ? "." : `./${specifier.slice(owner.name.length + 1)}`;
  const mapped = mapThrough(owner.exports, subpath);
  if (mapped) return firstExisting(mapped.target.replace("*", mapped.captured));
  if (Object.keys(owner.exports).length) return undefined;
  return subpath === "."
    ? firstExisting(posix.join(owner.dir, "src/index"))
    : firstExisting(posix.join(owner.dir, "src", subpath));
};

/**
 * Resolve an import specifier to a repository-relative source file.
 *
 * Relative specifiers resolve against the importing file. Bare specifiers go
 * through the importing unit's tsconfig `paths` first (`@/utils/orpc`), then
 * through a workspace package's export map, including `./*` patterns; a
 * subpath the map does not export returns undefined rather than a guess.
 */
export const resolveSpecifier = (
  fromFile: string,
  specifier: string,
  units: Record<string, UnitRecord>,
): string | undefined => {
  if (specifier.startsWith(".")) {
    return firstExisting(posix.normalize(posix.join(dirname(fromFile), specifier)));
  }
  if (specifier.startsWith("node:")) return undefined;
  return (
    throughPaths(unitForPath(units, fromFile), specifier) ?? throughWorkspace(units, specifier)
  );
};
