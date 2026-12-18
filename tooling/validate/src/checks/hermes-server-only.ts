import { moduleReferences } from "../imports";
import { getLineAndColumn } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { SCRIPT_EXTENSIONS, isScriptFile, matchesPackage, resolveRelative } from "../utils";
import { isManifest, manifestDependencies } from "../workspace";

/**
 * Check: Hermes is server-only
 *
 * AGENTS.md "Only the server talks to Hermes": `packages/hermes` is imported only by the server
 * (`apps/server`), the API routers it hosts (`packages/api`), the installer (`packages/installer`)
 * and the `novogent` command (`apps/cli`), which run on the server's machine to find, set up and run
 * the company's Hermes; clients talk only to the Novogent API. Any other import of `@novogent/hermes`, including a type-only one and a relative path into
 * `packages/hermes`, is refused. A client that needs a Hermes shape takes it from the API's zod
 * schemas, which are the contract clients see.
 *
 * Manifests are read too: a `@novogent/hermes` dependency outside the owners is the same leak
 * waiting for its first import.
 */

const CHECK_ID = "hermes-server-only";
const HERMES_PACKAGE = "@novogent/hermes";
const HERMES_DIR = "packages/hermes";
const OWNERS = [
  "apps/server/",
  "packages/api/",
  "packages/installer/",
  "apps/cli/",
  `${HERMES_DIR}/`,
];
const isOwner = (relativePath: string): boolean =>
  OWNERS.some((owner) => relativePath.startsWith(owner));

const SUGGESTION =
  "Call the Novogent API (packages/api) instead, and take shared shapes from its zod schemas; only apps/server, packages/api, the installer (packages/installer, apps/cli) and packages/hermes import Hermes.";

export const hermesServerOnly: CheckDefinition = {
  id: CHECK_ID,
  name: "Hermes is server-only",
  severity: "error",
  extensions: [...SCRIPT_EXTENSIONS, ".json"],
  fileFilter: (relativePath) =>
    !relativePath.includes("node_modules/") &&
    !isOwner(relativePath) &&
    (isManifest(relativePath) || isScriptFile(relativePath)),

  check: (ctx): Violation[] => {
    if (ctx.relativePath.endsWith(".json")) {
      return manifestDependencies(ctx.content)
        .filter((dependency) => dependency.name === HERMES_PACKAGE)
        .map((dependency) => ({
          checkId: CHECK_ID,
          severity: "error" as const,
          file: ctx.relativePath,
          line: dependency.line,
          column: 1,
          message: `${dependency.field} declares ${HERMES_PACKAGE}; only the server, the API routers and the installer depend on Hermes.`,
          suggestion: SUGGESTION,
        }));
    }

    const violations: Violation[] = [];
    for (const reference of moduleReferences(ctx.sourceFile)) {
      const { specifier } = reference;
      const intoHermes =
        matchesPackage(specifier, HERMES_PACKAGE) ||
        (specifier.startsWith(".") &&
          (resolveRelative(ctx.relativePath, specifier) === HERMES_DIR ||
            resolveRelative(ctx.relativePath, specifier).startsWith(`${HERMES_DIR}/`)));
      if (!intoHermes) continue;
      const { line, column } = getLineAndColumn(
        ctx.sourceFile,
        reference.node.getStart(ctx.sourceFile),
      );
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        line,
        column,
        message: `${reference.typeOnly ? "Type import" : "Import"} of "${specifier}" outside the server; Hermes is reached only through the Novogent API.`,
        suggestion: SUGGESTION,
      });
    }
    return violations;
  },
};
