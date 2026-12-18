import type * as TS from "typescript";

import ts from "../compiler";
import { moduleReferences } from "../imports";
import { getLineAndColumn, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { getPackageName, isNodeBuiltin, isTestFile, matchesPackage } from "../utils";

/**
 * Check: Core is platform-free
 *
 * AGENTS.md "One API for every client": client logic shared by web, native and desktop lives in
 * `packages/core`, which imports no platform code. Every client bundles it, so a React Native
 * import breaks the web build, a DOM import breaks native, and a Node or server import drags
 * server code into both. `react` itself is shared by every client and allowed.
 *
 * `@novogent/api` is allowed type-only (the router client type and the schema types), plus value
 * imports of `@novogent/api/schemas/*`, which hold only zod contracts. A value import of the API
 * root or routers would load `@orpc/server` and, through the routers, Hermes.
 *
 * Tests are exempt: they run under `node --test` and import `node:test` and `node:assert`.
 */

const CHECK_ID = "core-platform-free";

interface Refusal {
  matches: (specifier: string) => boolean;
  platform: string;
}

const packageIn =
  (...names: string[]) =>
  (specifier: string) =>
    names.some((name) => matchesPackage(specifier, name));

const REFUSALS: Refusal[] = [
  {
    platform: "React Native",
    matches: (specifier) => {
      const name = getPackageName(specifier);
      return (
        name === "react-native" ||
        name.startsWith("react-native-") ||
        name.startsWith("@react-native") ||
        name === "uniwind" ||
        name === "heroui-native" ||
        name.startsWith("@gorhom/")
      );
    },
  },
  {
    platform: "Expo",
    matches: (specifier) => {
      const name = getPackageName(specifier);
      return name === "expo" || name.startsWith("expo-") || name.startsWith("@expo/");
    },
  },
  {
    platform: "DOM",
    matches: packageIn(
      "react-dom",
      "@novogent/ui",
      "@tanstack/react-router",
      "@base-ui/react",
      "lucide-react",
      "next-themes",
      "sonner",
    ),
  },
  { platform: "Node", matches: isNodeBuiltin },
  {
    platform: "server",
    matches: packageIn(
      "@novogent/hermes",
      "@novogent/db",
      "@novogent/auth",
      "hono",
      "@hono/node-server",
      "@orpc/server",
      "better-auth",
      "drizzle-orm",
      "@libsql/client",
    ),
  },
];

const API_PACKAGE = "@novogent/api";
const API_CONTRACTS = "@novogent/api/schemas/";

/** Globals that exist only in a browser or only in Node. */
const PLATFORM_GLOBALS = new Map<string, string>([
  ["window", "DOM"],
  ["document", "DOM"],
  ["localStorage", "DOM"],
  ["sessionStorage", "DOM"],
  ["navigator", "DOM"],
  ["process", "Node"],
  ["Buffer", "Node"],
  ["__dirname", "Node"],
  ["__filename", "Node"],
]);

/** An identifier read as a value, not a property name, key or declaration of the same name. */
const isGlobalRead = (node: TS.Identifier): boolean => {
  const parent = node.parent;
  if (ts.isShorthandPropertyAssignment(parent)) return true;
  if (ts.isQualifiedName(parent) || ts.isTypeReferenceNode(parent) || ts.isTypeQueryNode(parent)) {
    return false;
  }
  // Property names, keys, declarations and attribute names all hold the identifier as `name`.
  return !("name" in parent && parent.name === node);
};

/** Names a file declares itself, which shadow a global of the same name. */
const declaredNames = (sourceFile: TS.SourceFile): Set<string> => {
  const names = new Set<string>();
  walkAst(sourceFile, (node) => {
    if (
      (ts.isVariableDeclaration(node) ||
        ts.isParameter(node) ||
        ts.isBindingElement(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isImportSpecifier(node) ||
        ts.isImportClause(node) ||
        ts.isNamespaceImport(node)) &&
      node.name &&
      ts.isIdentifier(node.name)
    ) {
      names.add(node.name.text);
    }
  });
  return names;
};

export const corePlatformFree: CheckDefinition = {
  id: CHECK_ID,
  name: "Core is platform-free",
  severity: "error",
  fileFilter: (relativePath) =>
    relativePath.startsWith("packages/core/") &&
    !relativePath.includes("node_modules/") &&
    !isTestFile(relativePath),

  check: (ctx): Violation[] => {
    const violations: Violation[] = [];
    const { sourceFile, relativePath } = ctx;
    const at = (node: TS.Node) => getLineAndColumn(sourceFile, node.getStart(sourceFile));

    for (const reference of moduleReferences(sourceFile)) {
      const { specifier } = reference;
      if (matchesPackage(specifier, API_PACKAGE)) {
        if (reference.typeOnly || specifier.startsWith(API_CONTRACTS)) continue;
        violations.push({
          checkId: CHECK_ID,
          severity: "error",
          file: relativePath,
          ...at(reference.node),
          message: `Value import of "${specifier}" loads the API server code into every client.`,
          suggestion:
            'Import the router client and schema types with `import type`; value imports may come only from "@novogent/api/schemas/*".',
        });
        continue;
      }
      // A type-only import of a platform package erases, but it still ties core's types to one
      // platform, so only the API contracts get the type-only exemption.
      const refusal = REFUSALS.find((candidate) => candidate.matches(specifier));
      if (!refusal) continue;
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file: relativePath,
        ...at(reference.node),
        message: `packages/core imports "${specifier}", which is ${refusal.platform} code; core runs unchanged on web, native and desktop.`,
        suggestion:
          "Keep the platform part in the client that needs it and pass it into core (as useBotChat takes the oRPC client).",
      });
    }

    const declared = declaredNames(sourceFile);
    walkAst(sourceFile, (node) => {
      if (!ts.isIdentifier(node)) return;
      const platform = PLATFORM_GLOBALS.get(node.text);
      if (!platform || declared.has(node.text) || !isGlobalRead(node)) return;
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file: relativePath,
        ...at(node),
        message: `packages/core reads the ${platform} global "${node.text}", which another client does not have.`,
        suggestion: "Take the value as a parameter from the client that owns the platform.",
      });
    });

    return violations;
  },
};
