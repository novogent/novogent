import { readFileSync } from "node:fs";
import { relative } from "node:path";

import { moduleReferences } from "../imports";
import { getLineAndColumn, parseFile } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import {
  isConfigFile,
  isDeclarationFile,
  isNodeBuiltin,
  isScriptFile,
  isTestPath,
  matchesPackage,
} from "../utils";
import { resolveSpecifier } from "../workspace";

/**
 * Check: Client bundle purity
 *
 * AGENTS.md "One API for every client": clients reach the server only through the oRPC API, so no
 * client module may load server-only code. Bundlers follow imports, not calls: one value import of
 * a module that reaches `@novogent/db` puts the libSQL driver, and through it Node built-ins, into
 * the web or native bundle, where it fails at load. Type checks and Node tests pass meanwhile.
 *
 * For every client file the check walks the static import graph through relative paths, tsconfig
 * aliases and `@novogent/*` exports maps, and reports the first path that ends at a server-only
 * module. Type-only imports erase and are skipped, so `import type { AppRouterClient } from
 * "@novogent/api/routers/index"` is allowed while a value import of the same module is not.
 *
 * Limits: the server-only list is a denylist; traversal stops at node_modules; a dynamic `import()`
 * is not followed (it loads on call, not at module load); a leak reachable only through an import
 * cycle can be missed.
 */

const CHECK_ID = "client-bundle-purity";

/** Workspace packages whose every entry is server code. */
const SERVER_PACKAGES = [
  "@novogent/hermes",
  "@novogent/db",
  "@hono/node-server",
  "@better-auth/drizzle-adapter",
  "drizzle-orm/libsql",
  "libsql",
];

/** `@novogent/auth` exports the better-auth server instance; its root is server code. */
const SERVER_ENTRIES = ["@novogent/auth", "@novogent/auth/index", "better-auth"];

const isServerOnly = (specifier: string): boolean =>
  isNodeBuiltin(specifier) ||
  SERVER_ENTRIES.includes(specifier) ||
  SERVER_PACKAGES.some((name) => matchesPackage(specifier, name));

/** Code that runs in a browser, a phone or a desktop renderer. */
const CLIENT_SURFACES = [
  /^apps\/web\/src\//,
  /^apps\/native\//,
  /^packages\/ui\//,
  /^packages\/i18n\//,
  /^packages\/tokens\//,
  /^packages\/core\//,
  // The desktop shell's own page and what it shares with the main process.
  /^apps\/desktop\/src\/(setup|shared)\//,
];

export const isClientSurface = (relativePath: string): boolean =>
  CLIENT_SURFACES.some((pattern) => pattern.test(relativePath)) &&
  isScriptFile(relativePath) &&
  !isDeclarationFile(relativePath) &&
  !isTestPath(relativePath) &&
  // Build configuration, Babel plugins and the scripts a developer runs (such as the one that writes
  // the app icons) run in Node, not in the bundle; Metro bundles only what the entry imports.
  !isConfigFile(relativePath) &&
  !relativePath.startsWith("apps/native/babel-plugins/") &&
  !/^(?:apps|packages)\/[^/]+\/scripts\//.test(relativePath);

interface Leak {
  specifier: string;
  /** Absolute files from the imported module down to the one that imports the server module. */
  chain: string[];
}

/** Memoized per absolute file; null means it reaches nothing server-only. */
const reachCache = new Map<string, Leak | null>();
const inProgress = new Set<string>();

const findServerReach = (file: string, repoRoot: string): Leak | null => {
  const cached = reachCache.get(file);
  if (cached !== undefined) return cached;
  // Back edge of a cycle: any leak on it is still found through the member that reaches it.
  if (inProgress.has(file)) return null;
  inProgress.add(file);
  let result: Leak | null = null;
  try {
    const sourceFile = parseFile(file, readFileSync(file, "utf8"));
    for (const reference of moduleReferences(sourceFile)) {
      if (reference.typeOnly || reference.kind === "dynamic") continue;
      if (isServerOnly(reference.specifier)) {
        result = { specifier: reference.specifier, chain: [file] };
        break;
      }
      const target = resolveSpecifier(reference.specifier, file, repoRoot);
      if (!target || !isScriptFile(target)) continue;
      const deeper = findServerReach(target, repoRoot);
      if (deeper) {
        result = { specifier: deeper.specifier, chain: [file, ...deeper.chain] };
        break;
      }
    }
  } catch {
    result = null;
  }
  inProgress.delete(file);
  reachCache.set(file, result);
  return result;
};

export const clientBundlePurity: CheckDefinition = {
  id: CHECK_ID,
  name: "Client bundle purity",
  severity: "error",
  extensions: [".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs"],
  fileFilter: isClientSurface,

  check: (ctx): Violation[] => {
    const violations: Violation[] = [];
    for (const reference of moduleReferences(ctx.sourceFile)) {
      if (reference.typeOnly || reference.kind === "dynamic") continue;
      let leak: Leak | null;
      if (isServerOnly(reference.specifier)) {
        leak = { specifier: reference.specifier, chain: [] };
      } else {
        const target = resolveSpecifier(reference.specifier, ctx.filePath, ctx.repoRoot);
        if (!target || !isScriptFile(target)) continue;
        // A leak inside another client file is reported there, at the import that crosses over.
        if (isClientSurface(relative(ctx.repoRoot, target).split("\\").join("/"))) continue;
        leak = findServerReach(target, ctx.repoRoot);
      }
      if (!leak) continue;
      const { line, column } = getLineAndColumn(
        ctx.sourceFile,
        reference.node.getStart(ctx.sourceFile),
      );
      const chain = [...leak.chain.map((file) => relative(ctx.repoRoot, file)), leak.specifier];
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        line,
        column,
        message:
          leak.chain.length === 0
            ? `Client code imports the server-only module "${reference.specifier}".`
            : `Client code reaches the server-only module "${leak.specifier}" through "${reference.specifier}": ${chain.join(" -> ")}.`,
        suggestion:
          leak.chain.length === 0
            ? "Move the work behind a Novogent API procedure; import shapes with `import type`."
            : "Import only what the client needs: types with `import type`, values from a module that imports no server code (such as @novogent/api/schemas/*).",
      });
    }
    return violations;
  },
};
