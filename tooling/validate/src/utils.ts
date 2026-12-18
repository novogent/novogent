import { builtinModules, isBuiltin } from "node:module";
import { basename, posix } from "node:path";

/** kebab-case: lowercase letters, digits, hyphens. */
export const KEBAB_CASE_REGEX = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

export const TYPESCRIPT_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts"] as const;
export const SCRIPT_EXTENSIONS: readonly string[] = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
];

export const extensionOf = (relativePath: string): string => {
  const name = basename(relativePath);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot);
};

export const isScriptFile = (relativePath: string): boolean =>
  SCRIPT_EXTENSIONS.includes(extensionOf(relativePath)) && !relativePath.includes("node_modules/");

/** A test module: `*.test.*` or `*.spec.*`. Package tests sit beside their source; tooling tests under `tests/`. */
export const isTestFile = (relativePath: string): boolean =>
  /\.(test|spec)\.[cm]?[jt]sx?$/.test(relativePath);

/** Test modules and the helpers and fixtures that only tests load. */
export const isTestPath = (relativePath: string): boolean =>
  isTestFile(relativePath) || /(^|\/)(tests|__tests__|fixtures)\//.test(relativePath);

export const isDeclarationFile = (relativePath: string): boolean => relativePath.endsWith(".d.ts");

/** Tool configuration such as `vite.config.ts` or `babel.config.js`; it runs in Node at build time. */
export const isConfigFile = (relativePath: string): boolean =>
  /\.config\.[cm]?[jt]s$/.test(basename(relativePath));

/**
 * Output of a generator ("Generate through the owning tool"): the TanStack Router route tree, the
 * varlock environment modules, the better-auth schema and Drizzle migrations.
 */
export const isGeneratedArtifact = (relativePath: string): boolean =>
  basename(relativePath) === "routeTree.gen.ts" ||
  /^(apps|packages)\/[^/]+\/(src\/)?env\.ts$/.test(relativePath) ||
  relativePath === "packages/db/src/schema/auth.ts" ||
  relativePath.startsWith("packages/db/src/migrations/");

/** The workspace unit a path belongs to: `apps/web`, `packages/core`, `tooling/validate`. */
export const getUnitDir = (relativePath: string): string | null => {
  const match = /^(apps|packages|tooling)\/([^/]+)\//.exec(relativePath);
  return match ? `${match[1]}/${match[2]}` : null;
};

/** Resolve a relative specifier against the importing file; returns a normalized repository path. */
export const resolveRelative = (fromRelativePath: string, specifier: string): string =>
  posix.normalize(posix.join(posix.dirname(fromRelativePath), specifier));

/** True when a relative specifier leaves the importer's workspace unit. */
export const crossesUnitBoundary = (fromRelativePath: string, specifier: string): boolean => {
  if (!specifier.startsWith(".")) return false;
  const fromUnit = getUnitDir(fromRelativePath);
  if (!fromUnit) return false;
  const target = resolveRelative(fromRelativePath, specifier);
  return target !== fromUnit && !target.startsWith(`${fromUnit}/`);
};

/** "axios/lib/x" -> "axios", "@scope/pkg/sub" -> "@scope/pkg". */
export const getPackageName = (specifier: string): string => {
  const parts = specifier.split("/");
  if (specifier.startsWith("@")) return parts.slice(0, 2).join("/");
  return parts[0] ?? specifier;
};

/** True for `@scope/pkg` itself and any of its subpaths. */
export const matchesPackage = (specifier: string, name: string): boolean =>
  specifier === name || specifier.startsWith(`${name}/`);

/** A Node built-in, with or without the `node:` prefix (`fs`, `node:test`, `node:fs/promises`). */
export const isNodeBuiltin = (specifier: string): boolean =>
  specifier.startsWith("node:") ||
  isBuiltin(specifier) ||
  builtinModules.includes(getPackageName(specifier));

/**
 * Files exempt from the kebab-case file-name rule: framework convention names (Expo Router `_layout`
 * and `+not-found` under `apps/native/app/`, TanStack Router `__root`, `_layout` and `$param` under
 * `apps/web/src/routes/`), dotted tool configuration, declarations, tests and generated output.
 */
export const isNamingExempt = (relativePath: string): boolean => {
  const name = basename(relativePath);
  const stem = name.slice(0, name.indexOf("."));
  const isExpoRouterFile =
    /^apps\/[^/]+\/app\//.test(relativePath) && (stem.startsWith("_") || stem.startsWith("+"));
  const isTanStackRouterFile =
    /^apps\/[^/]+\/src\/routes\//.test(relativePath) &&
    (stem.startsWith("_") || stem.startsWith("$"));
  const stemHasDot = name.slice(0, name.lastIndexOf(".")).includes(".");
  return (
    isGeneratedArtifact(relativePath) ||
    stemHasDot ||
    isExpoRouterFile ||
    isTanStackRouterFile ||
    isDeclarationFile(relativePath) ||
    stem === "index"
  );
};
