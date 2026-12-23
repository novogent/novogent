import { readFileSync } from "node:fs";

import type * as TS from "typescript";

import ts from "./compiler";
import type { CheckContext, Violation } from "./types";

const scriptKind = (filePath: string): TS.ScriptKind => {
  if (filePath.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (filePath.endsWith(".jsx")) return ts.ScriptKind.JSX;
  if (/\.[cm]?js$/.test(filePath)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
};

/**
 * Parse one file into an AST with parent links. Single-file parsing needs no program, which keeps
 * a one-file run (the edit hook) well under a second.
 */
export const parseFile = (filePath: string, content?: string): TS.SourceFile =>
  ts.createSourceFile(
    filePath,
    content ?? readFileSync(filePath, "utf8"),
    ts.ScriptTarget.Latest,
    /* setParentNodes */ true,
    scriptKind(filePath),
  );

/** 1-based line and column of a position. */
export const getLineAndColumn = (
  sourceFile: TS.SourceFile,
  pos: number,
): { line: number; column: number } => {
  const { line, character } = sourceFile.getLineAndCharacterOfPosition(pos);
  return { line: line + 1, column: character + 1 };
};

/** An error of `checkId` at the first token of `node` in the file `ctx` checks. */
export const violationAt = (
  ctx: CheckContext,
  checkId: string,
  node: TS.Node,
  message: string,
  suggestion: string,
): Violation => ({
  checkId,
  severity: "error",
  file: ctx.relativePath,
  ...getLineAndColumn(ctx.sourceFile, node.getStart(ctx.sourceFile)),
  message,
  suggestion,
});

/** 1-based line and column of a character offset in plain text. */
export const lineAndColumnOfOffset = (
  text: string,
  offset: number,
): { line: number; column: number } => {
  const before = text.slice(0, offset);
  const line = before.split("\n").length;
  return { line, column: offset - before.lastIndexOf("\n") };
};

/** The declarations of every top-level `export const`/`let`, in source order. */
export const exportedDeclarations = (sourceFile: TS.SourceFile): TS.VariableDeclaration[] =>
  sourceFile.statements.flatMap((statement) =>
    ts.isVariableStatement(statement) &&
    (ts.getModifiers(statement) ?? []).some(
      (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
    )
      ? [...statement.declarationList.declarations]
      : [],
  );

/**
 * Visit every descendant of `root` depth-first. The root itself is not visited, so a caller can
 * walk a subtree (an initializer, a call's arguments) as well as a whole file.
 */
export const walkAst = (root: TS.Node, callback: (node: TS.Node) => void): void => {
  const visit = (node: TS.Node) => {
    callback(node);
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(root, visit);
};

/**
 * Visit every string literal and template part of a file, where class names and style values live.
 * The specifier of an import or export is a path, so it is not visited.
 */
export const walkText = (
  sourceFile: TS.SourceFile,
  callback: (node: TS.LiteralLikeNode) => void,
): void =>
  walkAst(sourceFile, (node) => {
    if (
      !ts.isStringLiteral(node) &&
      !ts.isNoSubstitutionTemplateLiteral(node) &&
      !ts.isTemplateHead(node) &&
      !ts.isTemplateMiddle(node) &&
      !ts.isTemplateTail(node)
    )
      return;
    if (ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent)) return;
    callback(node);
  });

/** The text of a string literal or a template without substitutions; undefined otherwise. */
export const literalText = (node: TS.Node | undefined): string | undefined =>
  node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    ? node.text
    : undefined;
