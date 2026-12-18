import { moduleReferences } from "../imports";
import { getLineAndColumn } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { SCRIPT_EXTENSIONS, getPackageName, isScriptFile } from "../utils";
import { isManifest, manifestDependencies } from "../workspace";

/**
 * Check: Banned imports
 *
 * Refuses three kinds of module reference, in source and in manifests:
 *
 *   - packages known to be compromised or malicious;
 *   - a path into a Hermes Agent checkout or Hermes home (`~/.hermes/...`, `.../hermes-agent/...`)
 *     anywhere but `packages/hermes`: AGENTS.md "The protocol comes from the installed Hermes" makes
 *     `packages/hermes` the one place that loads Hermes code, at runtime, from the installed version;
 *   - the Hermes dashboard's own frontend or web server, everywhere: AGENTS.md "The interface is
 *     Novogent" forbids using or embedding the dashboard as an interface.
 */

const CHECK_ID = "banned-imports";

/** Compromised or malicious packages; add an entry when one is identified. */
const BANNED_PACKAGES: Record<string, string> = {
  axios:
    "a supply-chain attack published a release that installs malware (axios pulling plain-crypto-js); use the platform fetch or the oRPC client",
  "plain-crypto-js": "confirmed malware: an obfuscated loader that runs shell commands",
};

const HERMES_OWNER = "packages/hermes/";

const segmentsOf = (specifier: string): string[] => specifier.split(/[\\/]/);

/** A specifier that points into a Hermes Agent checkout or a Hermes home directory. */
const isHermesPath = (specifier: string): boolean => {
  const segments = segmentsOf(specifier);
  return segments.includes(".hermes") || segments.includes("hermes-agent");
};

/** The dashboard's frontend and web server inside a Hermes Agent checkout. */
const isHermesDashboard = (specifier: string): boolean => {
  if (!isHermesPath(specifier)) return false;
  const segments = segmentsOf(specifier);
  const checkout = segments.indexOf("hermes-agent");
  const inCheckout = checkout === -1 ? [] : segments.slice(checkout + 1);
  return (
    inCheckout[0] === "web" ||
    inCheckout[0] === "dashboard" ||
    segments.some((segment) => /^web_server(\.py)?$/.test(segment))
  );
};

interface Finding {
  message: string;
  suggestion: string;
}

const judge = (specifier: string, relativePath: string): Finding | null => {
  const name = getPackageName(specifier);
  const reason = BANNED_PACKAGES[name];
  if (reason !== undefined) {
    return {
      message: `Banned package "${name}": ${reason}.`,
      suggestion: "Remove the import and the dependency.",
    };
  }
  if (isHermesDashboard(specifier)) {
    return {
      message: `"${specifier}" is the Hermes dashboard's interface; Novogent never uses or embeds it.`,
      suggestion:
        "Build the screen in Novogent (packages/ui, apps/web, apps/native); the dashboard is only an API host behind the server.",
    };
  }
  if (isHermesPath(specifier) && !relativePath.startsWith(HERMES_OWNER)) {
    return {
      message: `"${specifier}" reaches into a Hermes install; only packages/hermes loads Hermes code.`,
      suggestion:
        "Use the Novogent API on a client, or @novogent/hermes on the server, which loads the installed Hermes at runtime.",
    };
  }
  return null;
};

export const bannedImports: CheckDefinition = {
  id: CHECK_ID,
  name: "Banned imports",
  severity: "error",
  extensions: [...SCRIPT_EXTENSIONS, ".json"],
  fileFilter: (relativePath) =>
    !relativePath.includes("node_modules/") &&
    (isManifest(relativePath) || isScriptFile(relativePath)),

  check: (ctx): Violation[] => {
    const violations: Violation[] = [];
    const push = (finding: Finding, line: number, column: number) =>
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        line,
        column,
        ...finding,
      });

    if (ctx.relativePath.endsWith(".json")) {
      for (const dependency of manifestDependencies(ctx.content)) {
        const finding = judge(dependency.name, ctx.relativePath);
        if (finding) push(finding, dependency.line, 1);
      }
      return violations;
    }

    for (const reference of moduleReferences(ctx.sourceFile)) {
      const finding = judge(reference.specifier, ctx.relativePath);
      if (!finding) continue;
      const { line, column } = getLineAndColumn(
        ctx.sourceFile,
        reference.node.getStart(ctx.sourceFile),
      );
      push(finding, line, column);
    }
    return violations;
  },
};
