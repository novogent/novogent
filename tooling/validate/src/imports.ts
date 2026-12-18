import type * as TS from "typescript";

import ts from "./compiler";
import { walkAst } from "./parser";

export interface ModuleReference {
  specifier: string;
  /** The specifier literal, for the report position. */
  node: TS.Node;
  /** Erased at compile time: `import type`, all-type named bindings, `typeof import("x")`. */
  typeOnly: boolean;
  kind: "import" | "export" | "require" | "dynamic" | "type";
}

const allElementsTypeOnly = (elements: readonly { isTypeOnly: boolean }[]): boolean =>
  elements.length > 0 && elements.every((element) => element.isTypeOnly);

const importIsTypeOnly = (declaration: TS.ImportDeclaration): boolean => {
  const clause = declaration.importClause;
  // A bare `import "./side-effect"` has no clause and executes.
  if (!clause) return false;
  if (clause.isTypeOnly) return true;
  if (clause.name) return false;
  const bindings = clause.namedBindings;
  return (
    bindings !== undefined && ts.isNamedImports(bindings) && allElementsTypeOnly(bindings.elements)
  );
};

const exportIsTypeOnly = (declaration: TS.ExportDeclaration): boolean => {
  if (declaration.isTypeOnly) return true;
  const clause = declaration.exportClause;
  return clause !== undefined && ts.isNamedExports(clause) && allElementsTypeOnly(clause.elements);
};

/**
 * Every module a file names with a literal specifier: static imports and re-exports, `require`,
 * dynamic `import()` and import types. A computed specifier is invisible to every check.
 */
export const moduleReferences = (sourceFile: TS.SourceFile): ModuleReference[] => {
  const references: ModuleReference[] = [];
  walkAst(sourceFile, (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      references.push({
        specifier: node.moduleSpecifier.text,
        node: node.moduleSpecifier,
        typeOnly: importIsTypeOnly(node),
        kind: "import",
      });
      return;
    }
    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      references.push({
        specifier: node.moduleSpecifier.text,
        node: node.moduleSpecifier,
        typeOnly: exportIsTypeOnly(node),
        kind: "export",
      });
      return;
    }
    if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteral(node.moduleReference.expression)
    ) {
      references.push({
        specifier: node.moduleReference.expression.text,
        node: node.moduleReference.expression,
        typeOnly: node.isTypeOnly,
        kind: "require",
      });
      return;
    }
    if (ts.isImportTypeNode(node)) {
      const argument = node.argument;
      if (ts.isLiteralTypeNode(argument) && ts.isStringLiteral(argument.literal)) {
        references.push({
          specifier: argument.literal.text,
          node: argument.literal,
          typeOnly: true,
          kind: "type",
        });
      }
      return;
    }
    if (ts.isCallExpression(node)) {
      const [first] = node.arguments;
      if (!first || !ts.isStringLiteralLike(first)) return;
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        references.push({ specifier: first.text, node: first, typeOnly: false, kind: "dynamic" });
      } else if (ts.isIdentifier(node.expression) && node.expression.text === "require") {
        references.push({ specifier: first.text, node: first, typeOnly: false, kind: "require" });
      }
    }
  });
  return references;
};
