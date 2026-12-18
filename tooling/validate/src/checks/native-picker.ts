import type * as TS from "typescript";

import ts from "../compiler";
import { violationAt, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { isTestPath } from "../utils";

/**
 * Check: Native picker
 *
 * ng-web-ui "Use Novogent's own controls": a choice, a date or a time is picked through Novogent's
 * components, never through a control whose list or calendar the browser and the system draw.
 * Those popups ignore the theme, the tokens and the type scale (a white list with near-white
 * options in dark mode) and look different in every browser. In web markup (`apps/web/src`,
 * `packages/ui/src`) the check refuses the intrinsic elements `<select>`, `<option>` and
 * `<datalist>`, and an `<input>` whose literal `type` is `date`, `time`, `datetime-local`, `month`
 * or `week`. A computed `type` is not read. The file chooser and the colour picker open system
 * dialogs that have no in-page counterpart and stay allowed.
 */

const CHECK_ID = "native-picker";

const ELEMENTS: Record<string, string> = {
  select:
    "Use Select from @novogent/ui/components/select, or a DropdownMenu when the choice runs an action.",
  option: "Give the choices to Select from @novogent/ui/components/select as its options.",
  datalist:
    "Use Select from @novogent/ui/components/select, or a Base UI Combobox in packages/ui when free text is allowed.",
};

const INPUT_TYPES: Record<string, string> = {
  date: "Use DateField from @/components/date-field.",
  time: "Use TimeField from @/components/time-field.",
  "datetime-local": "Use DateField and TimeField from @/components side by side.",
  month: "Use Select from @novogent/ui/components/select for the month and the year.",
  week: "Use DateField from @/components/date-field.",
};

const isWebMarkup = (relativePath: string): boolean =>
  relativePath.endsWith(".tsx") &&
  (relativePath.startsWith("apps/web/src/") || relativePath.startsWith("packages/ui/src/")) &&
  !relativePath.includes("node_modules/") &&
  !isTestPath(relativePath);

const literalType = (attributes: TS.JsxAttributes): string | undefined => {
  for (const property of attributes.properties) {
    if (!ts.isJsxAttribute(property) || property.name.getText() !== "type") continue;
    const initializer = property.initializer;
    if (initializer && ts.isStringLiteral(initializer)) return initializer.text;
    if (
      initializer &&
      ts.isJsxExpression(initializer) &&
      initializer.expression &&
      ts.isStringLiteralLike(initializer.expression)
    ) {
      return initializer.expression.text;
    }
  }
  return undefined;
};

export const nativePicker: CheckDefinition = {
  id: CHECK_ID,
  name: "Native picker",
  severity: "error",
  extensions: [".tsx"],
  fileFilter: isWebMarkup,

  check: (ctx): Violation[] => {
    const violations: Violation[] = [];
    const report = (node: TS.Node, message: string, suggestion: string) =>
      violations.push(violationAt(ctx, CHECK_ID, node, message, suggestion));
    walkAst(ctx.sourceFile, (node) => {
      if (!ts.isJsxOpeningElement(node) && !ts.isJsxSelfClosingElement(node)) return;
      if (!ts.isIdentifier(node.tagName)) return;
      const tag = node.tagName.text;
      const element = ELEMENTS[tag];
      if (element) {
        report(node, `<${tag}> opens a list the browser draws, outside the theme.`, element);
        return;
      }
      if (tag !== "input") return;
      const type = literalType(node.attributes);
      const replacement = type === undefined ? undefined : INPUT_TYPES[type];
      if (type !== undefined && replacement) {
        report(
          node,
          `<input type="${type}"> opens a picker the browser draws, outside the theme.`,
          replacement,
        );
      }
    });
    return violations;
  },
};
