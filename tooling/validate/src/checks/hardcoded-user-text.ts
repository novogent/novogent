import type * as TS from "typescript";

import ts from "../compiler";
import { getLineAndColumn, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { isTestPath } from "../utils";

/**
 * Check: Hardcoded user text
 *
 * AGENTS.md "No literal UI text": every string a person reads comes from `packages/i18n`, with a
 * Turkish and an English entry. In client markup this check refuses a literal that holds a letter
 * in any of these places:
 *
 *   - JSX text and rendered literals, including both branches of a conditional and the fallback
 *     of `??`, `||` or `&&`: `<p>Welcome</p>`, `{"Welcome"}`, `{bot.description ?? "None"}`;
 *   - user-facing attributes (`title`, `placeholder`, `aria-label`, `alt`, `label`, React Native's
 *     `accessibilityLabel`, and any prop named like `emptyMessage` or `searchPlaceholder`), with
 *     the same branches and fallbacks;
 *   - user-facing keys of an object written inside an attribute, such as Expo Router's
 *     `options={{ title: "Home" }}`;
 *   - the message of a `toast(...)` call;
 *   - the default value of a text-named prop or parameter (`placeholder = "Search"`).
 *
 * Whitespace, punctuation, symbols and numbers carry no language and pass; so does every value of
 * an attribute that is not user-facing (`className`, `id`, `type`, `variant`). A call such as
 * `t("chat.send")` is not a literal and passes. Findings that predate the check are in the
 * baseline, which only shrinks.
 */

const CHECK_ID = "hardcoded-user-text";

/** Attributes and object keys a person reads or hears. */
const USER_TEXT_NAMES = new Set([
  "title",
  "label",
  "placeholder",
  "description",
  "subtitle",
  "caption",
  "tooltip",
  "helperText",
  "alt",
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
  "accessibilityLabel",
  "accessibilityHint",
  "headerTitle",
  "headerBackTitle",
  "tabBarLabel",
  "drawerLabel",
]);

/** Prop and binding names that hold text by suffix: `searchPlaceholder`, `emptyMessage`. */
const USER_TEXT_SUFFIX = /(?:Placeholder|Label|Title|Description|Message|Text)$/;

const isUserTextName = (name: string): boolean =>
  USER_TEXT_NAMES.has(name) || USER_TEXT_SUFFIX.test(name);

const TOAST_METHODS = new Set(["success", "error", "warning", "info", "message", "loading"]);

/** HTML character references in JSX text (`&nbsp;`) are markup, not words. */
const CHARACTER_REFERENCE = /&(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);/g;

/** True when the text holds a letter in any script; whitespace, punctuation and digits do not. */
export const hasWords = (text: string): boolean =>
  /\p{L}/u.test(text.replace(CHARACTER_REFERENCE, ""));

const truncate = (text: string, max = 50): string =>
  text.length > max ? `${text.slice(0, max)}...` : text;

const isClientMarkup = (relativePath: string): boolean =>
  relativePath.endsWith(".tsx") &&
  (relativePath.startsWith("apps/web/src/") ||
    relativePath.startsWith("apps/native/") ||
    relativePath.startsWith("packages/ui-native/src/") ||
    relativePath.startsWith("packages/ui/src/")) &&
  !relativePath.includes("node_modules/") &&
  !isTestPath(relativePath);

/** Static text of a literal-like expression: a string, or the fixed parts of a template. */
const staticText = (node: TS.Expression): string | undefined => {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" ");
  }
  return undefined;
};

/**
 * The literal-like expressions an expression renders: itself, both branches of a conditional,
 * the right side of a fallback and the inside of parentheses or `as` casts.
 */
const renderedLiterals = (node: TS.Expression): TS.Expression[] => {
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) {
    return renderedLiterals(node.expression);
  }
  if (ts.isConditionalExpression(node)) {
    return [...renderedLiterals(node.whenTrue), ...renderedLiterals(node.whenFalse)];
  }
  if (
    ts.isBinaryExpression(node) &&
    (node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken ||
      node.operatorToken.kind === ts.SyntaxKind.BarBarToken)
  ) {
    return [...renderedLiterals(node.left), ...renderedLiterals(node.right)];
  }
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
  ) {
    return renderedLiterals(node.right);
  }
  return staticText(node) === undefined ? [] : [node];
};

/** True when `node` sits inside a JSX attribute's value, outside any callback. */
const isInsideAttribute = (node: TS.Node): boolean => {
  for (let current = node.parent; current; current = current.parent) {
    if (ts.isJsxAttribute(current)) return true;
    if (ts.isFunctionLike(current) || ts.isSourceFile(current)) return false;
  }
  return false;
};

const propertyNameText = (name: TS.PropertyName): string | undefined =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : undefined;

export const hardcodedUserText: CheckDefinition = {
  id: CHECK_ID,
  name: "Hardcoded user text",
  severity: "error",
  baseline: true,
  extensions: [".tsx"],
  fileFilter: isClientMarkup,

  check: (ctx): Violation[] => {
    const violations: Violation[] = [];
    const { sourceFile, relativePath } = ctx;
    const reported = new Set<TS.Node>();

    const flag = (node: TS.Node, text: string, where: string) => {
      if (reported.has(node)) return;
      reported.add(node);
      const { line, column } = getLineAndColumn(sourceFile, node.getStart(sourceFile));
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file: relativePath,
        line,
        column,
        message: `Literal text "${truncate(text.trim())}" in ${where}.`,
        suggestion:
          'Add the string to its group file in packages/i18n/src/locales/en/ and tr/ and render it with t("<group>.<key>").',
      });
    };
    const flagRendered = (expression: TS.Expression, where: string) => {
      for (const literal of renderedLiterals(expression)) {
        const text = staticText(literal);
        if (text !== undefined && hasWords(text)) flag(literal, text, where);
      }
    };

    walkAst(sourceFile, (node) => {
      if (ts.isJsxText(node)) {
        if (hasWords(node.text)) flag(node, node.text, "JSX text");
        return;
      }

      if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) {
        flagRendered(node.expression, "rendered JSX");
        return;
      }

      if (ts.isJsxAttribute(node) && node.initializer) {
        const name = ts.isIdentifier(node.name) ? node.name.text : undefined;
        if (name === undefined || !isUserTextName(name)) return;
        if (ts.isStringLiteral(node.initializer)) {
          if (hasWords(node.initializer.text)) {
            flag(node.initializer, node.initializer.text, `the "${name}" attribute`);
          }
        } else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
          flagRendered(node.initializer.expression, `the "${name}" attribute`);
        }
        return;
      }

      if (ts.isPropertyAssignment(node) && isInsideAttribute(node)) {
        const name = propertyNameText(node.name);
        if (name !== undefined && isUserTextName(name))
          flagRendered(node.initializer, `the "${name}" option`);
        return;
      }

      if (ts.isCallExpression(node)) {
        const callee = node.expression;
        const isToast =
          (ts.isIdentifier(callee) && callee.text === "toast") ||
          (ts.isPropertyAccessExpression(callee) &&
            ts.isIdentifier(callee.expression) &&
            callee.expression.text === "toast" &&
            TOAST_METHODS.has(callee.name.text));
        const [message] = node.arguments;
        if (isToast && message) flagRendered(message, "a toast message");
        return;
      }

      // `({ placeholder = "Search" })` and `(emptyMessage = "Nothing here")`.
      if ((ts.isBindingElement(node) || ts.isParameter(node)) && node.initializer) {
        const bindingName =
          ts.isBindingElement(node) && node.propertyName && ts.isIdentifier(node.propertyName)
            ? node.propertyName.text
            : ts.isIdentifier(node.name)
              ? node.name.text
              : undefined;
        if (bindingName !== undefined && isUserTextName(bindingName)) {
          flagRendered(node.initializer, `the default of "${bindingName}"`);
        }
        return;
      }
    });

    return violations;
  },
};
