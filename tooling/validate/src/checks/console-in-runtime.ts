import ts from "../compiler";
import { getLineAndColumn, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { isTestPath } from "../utils";

/**
 * Check: Console in runtime
 *
 * Library code under `packages/*\/src` does not write to the console: the composition root
 * decides where output goes. A package reports through a callback it is given, as `HermesHub`
 * and `BotConnection` take a `log` option that `apps/server` wires to its own output, or by
 * throwing. A console call in a package writes into the server log or every client's browser
 * console, and the caller cannot route or silence it. Apps, scripts, tooling and tests own their
 * output and are out of scope.
 *
 * `// @allow-console` on the line before a call, or as the first line of the file, marks an
 * intentional call.
 */

const CHECK_ID = "console-in-runtime";
const METHODS = new Set(["log", "info", "warn", "error", "debug", "trace"]);
const ALLOW = "@allow-console";

export const consoleInRuntime: CheckDefinition = {
  id: CHECK_ID,
  name: "Console in runtime",
  severity: "error",
  fileFilter: (relativePath) =>
    /^packages\/[^/]+\/src\//.test(relativePath) &&
    /\.(ts|tsx)$/.test(relativePath) &&
    !relativePath.includes("node_modules/") &&
    !isTestPath(relativePath),

  check: (ctx): Violation[] => {
    if (!ctx.content.includes("console.")) return [];
    if (ctx.content.startsWith(`// ${ALLOW}`)) return [];
    const lines = ctx.content.split("\n");
    const violations: Violation[] = [];
    walkAst(ctx.sourceFile, (node) => {
      if (
        !ts.isCallExpression(node) ||
        !ts.isPropertyAccessExpression(node.expression) ||
        !ts.isIdentifier(node.expression.expression) ||
        node.expression.expression.text !== "console" ||
        !METHODS.has(node.expression.name.text)
      ) {
        return;
      }
      const { line, column } = getLineAndColumn(ctx.sourceFile, node.getStart(ctx.sourceFile));
      if (lines[line - 2]?.includes(ALLOW)) return;
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        line,
        column,
        message: `console.${node.expression.name.text}() in package runtime code.`,
        suggestion: `Report through a log callback the caller passes in (as HermesHub's \`log\` option), or throw; mark an intentional call with // ${ALLOW} on the line before.`,
      });
    });
    return violations;
  },
};
