import { join } from "node:path";

import type * as TS from "typescript";

import { moduleReferences } from "../imports";
import { violationAt } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import {
  SCRIPT_EXTENSIONS,
  crossesUnitBoundary,
  getUnitDir,
  isScriptFile,
  resolveRelative,
} from "../utils";
import { isRecord, readJson } from "../workspace";

/**
 * Check: Import conventions
 *
 *   1. A relative import never reaches into another workspace package: a package is imported by
 *      its `@novogent/*` name through its exports map, so the dependency is declared in the
 *      manifest, resolved the same way by every bundler and visible to `pnpm deadcode` and
 *      `pnpm ctx consumers`.
 *   2. Only tooling reaches into an app. An app has no package name to import, and its code is
 *      not a library: shared code moves to a package. Test harnesses under `tooling/` drive the
 *      apps and may load their configuration.
 *   3. Package code never uses an app alias such as `@/`: the alias resolves only inside the app
 *      whose tsconfig declares it, so the package breaks for every other consumer.
 */

const CHECK_ID = "import-conventions";

const packageNameCache = new Map<string, string | null>();

const packageNameOf = (repoRoot: string, unitDir: string): string | null => {
  const path = join(repoRoot, unitDir, "package.json");
  if (!packageNameCache.has(path)) {
    const manifest = readJson(path);
    const name = isRecord(manifest) ? manifest.name : undefined;
    packageNameCache.set(
      path,
      typeof name === "string" && name.startsWith("@novogent/") ? name : null,
    );
  }
  return packageNameCache.get(path) ?? null;
};

export const importConventions: CheckDefinition = {
  id: CHECK_ID,
  name: "Import conventions",
  severity: "error",
  extensions: SCRIPT_EXTENSIONS,
  fileFilter: (relativePath) =>
    /^(apps|packages|tooling)\/[^/]+\//.test(relativePath) && isScriptFile(relativePath),

  check: (ctx): Violation[] => {
    const violations: Violation[] = [];
    const isPackage = ctx.relativePath.startsWith("packages/");
    const isTooling = ctx.relativePath.startsWith("tooling/");
    const push = (node: TS.Node, message: string, suggestion: string) =>
      violations.push(violationAt(ctx, CHECK_ID, node, message, suggestion));

    for (const reference of moduleReferences(ctx.sourceFile)) {
      const { specifier, node } = reference;
      if (crossesUnitBoundary(ctx.relativePath, specifier)) {
        const targetUnit = getUnitDir(`${resolveRelative(ctx.relativePath, specifier)}/`);
        if (!targetUnit) continue;
        const name = packageNameOf(ctx.repoRoot, targetUnit);
        if (name) {
          push(
            node,
            `Relative import "${specifier}" reaches into ${name}.`,
            `Import "${name}" (or one of its exports subpaths) and declare it in package.json.`,
          );
        } else if (targetUnit.startsWith("apps/") && !isTooling) {
          push(
            node,
            `Relative import "${specifier}" reaches into the app ${targetUnit}.`,
            "Move the shared code into a package and import it by its @novogent/* name.",
          );
        }
      } else if (
        isPackage &&
        (specifier === "@" || specifier.startsWith("@/") || specifier.startsWith("~/"))
      ) {
        push(
          node,
          `App alias "${specifier}" in package code resolves only inside one app.`,
          "Use a relative import within the package, or the package's own @novogent/* name.",
        );
      }
    }
    return violations;
  },
};
