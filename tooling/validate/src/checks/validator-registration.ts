import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

import type * as TS from "typescript";

import ts from "../compiler";
import { exportedDeclarations, getLineAndColumn, literalText, parseFile, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";

/**
 * Check: Validator registration
 *
 * A check module under `tooling/validate/src/checks/` does nothing until the registry
 * (`checks/index.ts`) imports it and lists it in `checks`; until then every run reports a clean
 * result for a rule nobody enforces, and `pnpm agents:check` still accepts the id that AGENTS.md
 * names. Each module must also declare the id of its file name, so the id the contract cites,
 * the baseline file and the test file all name one thing, and it must have its own test file.
 */

const CHECK_ID = "validator-registration";
const CHECKS_DIR = "tooling/validate/src/checks";
const REGISTRY = `${CHECKS_DIR}/index.ts`;
const TESTS_DIR = "tooling/validate/tests/unit/checks";

interface Registry {
  /** Module specifier to the local names it binds. */
  imports: Map<string, string[]>;
  /** Identifiers listed in the `checks` array. */
  listed: Set<string>;
}

const readRegistry = (repoRoot: string): Registry | null => {
  const path = join(repoRoot, REGISTRY);
  if (!existsSync(path)) return null;
  const sourceFile = parseFile(path, readFileSync(path, "utf8"));
  const imports = new Map<string, string[]>();
  const listed = new Set<string>();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const specifier = literalText(statement.moduleSpecifier);
    const bindings = statement.importClause?.namedBindings;
    if (specifier === undefined || !bindings || !ts.isNamedImports(bindings)) continue;
    imports.set(
      specifier,
      bindings.elements.map((element) => element.name.text),
    );
  }
  walkAst(sourceFile, (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "checks" &&
      node.initializer &&
      ts.isArrayLiteralExpression(node.initializer)
    ) {
      for (const element of node.initializer.elements) {
        if (ts.isIdentifier(element)) listed.add(element.text);
      }
    }
  });
  return { imports, listed };
};

/** The string a top-level `const name = "..."` holds. */
const constantValue = (sourceFile: TS.SourceFile, name: string): string | undefined => {
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.name.text === name) {
        return literalText(declaration.initializer);
      }
    }
  }
  return undefined;
};

/** Exported `CheckDefinition` constants of a module, with the id literal each declares. */
const definitionsOf = (
  sourceFile: TS.SourceFile,
): { name: string; id?: string; node: TS.Node }[] => {
  const definitions: { name: string; id?: string; node: TS.Node }[] = [];
  for (const declaration of exportedDeclarations(sourceFile)) {
    if (!ts.isIdentifier(declaration.name)) continue;
    if (declaration.type?.getText(sourceFile) !== "CheckDefinition") continue;
    const init = declaration.initializer;
    let id: string | undefined;
    if (init && ts.isObjectLiteralExpression(init)) {
      for (const property of init.properties) {
        if (
          ts.isPropertyAssignment(property) &&
          ts.isIdentifier(property.name) &&
          property.name.text === "id"
        ) {
          // `id: CHECK_ID` reads the module constant.
          id = ts.isIdentifier(property.initializer)
            ? constantValue(sourceFile, property.initializer.text)
            : literalText(property.initializer);
        }
      }
    }
    definitions.push({ name: declaration.name.text, ...(id ? { id } : {}), node: declaration });
  }
  return definitions;
};

export const validatorRegistration: CheckDefinition = {
  id: CHECK_ID,
  name: "Validator registration",
  severity: "error",
  fileFilter: (relativePath) =>
    relativePath.startsWith(`${CHECKS_DIR}/`) &&
    relativePath.endsWith(".ts") &&
    relativePath !== REGISTRY &&
    !relativePath.slice(CHECKS_DIR.length + 1).includes("/"),

  check: (ctx): Violation[] => {
    const violations: Violation[] = [];
    const stem = basename(ctx.relativePath, ".ts");
    const report = (node: TS.Node | null, message: string, suggestion: string) => {
      const { line, column } = node
        ? getLineAndColumn(ctx.sourceFile, node.getStart(ctx.sourceFile))
        : { line: 1, column: 1 };
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        line,
        column,
        message,
        suggestion,
      });
    };

    const definitions = definitionsOf(ctx.sourceFile);
    const own = definitions.find((definition) => definition.id === stem);
    if (!own) {
      report(
        definitions[0]?.node ?? null,
        `No exported CheckDefinition in this module declares the id "${stem}".`,
        `Export \`const x: CheckDefinition = { id: "${stem}", ... }\`; the id equals the file name.`,
      );
      return violations;
    }

    const registry = readRegistry(ctx.repoRoot);
    if (registry) {
      const bound = registry.imports.get(`./${stem}`) ?? [];
      if (!bound.includes(own.name)) {
        report(
          own.node,
          `${REGISTRY} does not import ${own.name} from "./${stem}"; the check never runs.`,
          `Import it in ${REGISTRY} and add it to the \`checks\` array.`,
        );
      } else if (!registry.listed.has(own.name)) {
        report(
          own.node,
          `${REGISTRY} imports ${own.name} but does not list it in \`checks\`; the check never runs.`,
          "Add it to the `checks` array.",
        );
      }
    }

    if (!existsSync(join(ctx.repoRoot, TESTS_DIR, `${stem}.test.ts`))) {
      report(
        own.node,
        `The check has no test file at ${TESTS_DIR}/${stem}.test.ts.`,
        "Add tests with at least one allowed and one refused case.",
      );
    }
    return violations;
  },
};
