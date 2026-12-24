import type * as TS from "typescript";

import ts from "../compiler";
import { getLineAndColumn, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { isConfigFile, isDeclarationFile, isTestPath } from "../utils";

/**
 * Check: Reader clock bypass
 *
 * AGENTS.md "Times are on the reader's clock": a person may read on another zone than their
 * device's, so client code that asks JavaScript for the local time shows them the wrong hour or
 * day. The check refuses a date format that names no `timeZone` and the local getters, setters and
 * strings of `Date` in client TypeScript, outside the clock itself.
 *
 * Not covered: `toLocaleString`, which numbers share, and options passed as a variable.
 */

const CHECK_ID = "reader-clock-bypass";

const OWNER = "packages/core/src/reader-clock.ts";
const LOCAL_FIELD = /^(?:get|set)(?:FullYear|Month|Date|Day|Hours|Minutes|Seconds)$/;
const LOCAL_TEXT = new Set(["toDateString", "toTimeString"]);
const LOCALE_TEXT = new Set(["toLocaleDateString", "toLocaleTimeString"]);

const isClientSource = (relativePath: string): boolean =>
  /\.(ts|tsx)$/.test(relativePath) &&
  (relativePath.startsWith("apps/web/src/") ||
    relativePath.startsWith("packages/core/src/") ||
    relativePath.startsWith("packages/ui/src/") ||
    relativePath.startsWith("packages/ui-native/src/") ||
    relativePath.startsWith("apps/native/")) &&
  relativePath !== OWNER &&
  !relativePath.includes("node_modules/") &&
  !isTestPath(relativePath) &&
  !isConfigFile(relativePath) &&
  !isDeclarationFile(relativePath);

/** Whether the format's options leave its zone to the device. */
function leavesZone(options: TS.Expression | undefined): boolean {
  if (!options) return true;
  if (!ts.isObjectLiteralExpression(options)) return false;
  return !options.properties.some(
    (property) => property.name !== undefined && property.name.getText() === "timeZone",
  );
}

const isDateTimeFormat = (callee: TS.Expression): boolean =>
  ts.isPropertyAccessExpression(callee) &&
  callee.name.text === "DateTimeFormat" &&
  ts.isIdentifier(callee.expression) &&
  callee.expression.text === "Intl";

/** The name of what reads the device's clock in this call, or null. */
function deviceClock(node: TS.CallExpression | TS.NewExpression): string | null {
  const callee = node.expression;
  const options = node.arguments?.[1];
  if (isDateTimeFormat(callee)) return leavesZone(options) ? "Intl.DateTimeFormat" : null;
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(callee)) return null;
  const name = callee.name.text;
  if (LOCAL_FIELD.test(name) || LOCAL_TEXT.has(name)) return name;
  return LOCALE_TEXT.has(name) && leavesZone(options) ? name : null;
}

export const readerClockBypass: CheckDefinition = {
  id: CHECK_ID,
  name: "Reader clock bypass",
  severity: "error",
  extensions: [".ts", ".tsx"],
  fileFilter: isClientSource,

  check: (ctx): Violation[] => {
    const violations: Violation[] = [];
    walkAst(ctx.sourceFile, (node) => {
      if (!ts.isCallExpression(node) && !ts.isNewExpression(node)) return;
      const name = deviceClock(node);
      if (!name) return;
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        ...getLineAndColumn(ctx.sourceFile, node.getStart(ctx.sourceFile)),
        message: `"${name}" reads the device's clock, which can differ from the one the person reads by.`,
        suggestion:
          'Use dateFormat, wallClock, dayKey or dayStart of @novogent/core, or name the zone (timeZone: "UTC" for a date without a time).',
      });
    });
    return violations;
  },
};
