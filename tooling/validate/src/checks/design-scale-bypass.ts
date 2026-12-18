import ts from "../compiler";
import { getLineAndColumn, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { isConfigFile, isDeclarationFile, isTestPath } from "../utils";

/**
 * Check: Design scale bypass
 *
 * AGENTS.md "Design comes from the tokens": type, radius and elevation come from the scales in
 * `packages/tokens` as much as colour does. A one-off value drifts from every screen beside it, so
 * the check refuses, in client TypeScript, a class that steps off those scales:
 *
 * - an arbitrary radius (`rounded-[18px]`): the scale is `sm` 6, `md` 8, `lg` 12, `xl` 16, `2xl`
 *   20, `3xl` 24, `full` and `face`, and a nested surface takes the step its inset lands on;
 * - an arbitrary text size in px or rem (`text-[13px]`), or Tailwind's own sizes (`text-sm`): the
 *   roles are `caption`, `footnote`, `subhead`, `body`, `title`, `headline` and `large`, each with its line
 *   height and tracking (an `em` size relative to the text around it stays allowed);
 * - an arbitrary letter spacing (`tracking-[-0.02em]`): each text role carries its own, and
 *   `tracking-code` spaces a code read letter by letter;
 * - Tailwind's palette shadows (`shadow-md`) and arbitrary shadows: elevation is `shadow-card`,
 *   `shadow-field`, `shadow-float` or `shadow-sheet`, a hairline is `hairline-t`/`hairline-b` or a
 *   `ring`;
 * - the colour names of the component scaffold Novogent replaced (`bg-muted`,
 *   `text-muted-foreground`, `bg-primary`, `ring-ring`): the tokens name every colour. `accent` is
 *   Novogent's own token (the ink that fills a primary control), so it is not among them.
 *
 * There is no baseline; the token owners define the scales and are not read.
 */

const CHECK_ID = "design-scale-bypass";

const VARIANT = String.raw`(?<![\w\-\[])(?:[\w\-\[\]&>+.=:"'()*]*:)?`;

const RULES: { pattern: RegExp; message: (found: string) => string; suggestion: string }[] = [
  {
    pattern: new RegExp(
      VARIANT +
        String.raw`rounded(?:-(?:t|r|b|l|s|e|x|y|tl|tr|br|bl|ss|se|es|ee))?-\[(?!inherit\])[^\]\s]+\]`,
      "g",
    ),
    message: (found) => `Arbitrary radius "${found}" steps off the radius scale.`,
    suggestion:
      "Use rounded-sm, -md, -lg, -xl, -2xl, -3xl, -full or -face; a nested surface takes the step its inset lands on (outer = inner + padding).",
  },
  {
    pattern: new RegExp(
      VARIANT +
        String.raw`text-(?:\[(?:length:)?[\d.]+(?:px|rem)\]|(?:xs|sm|base|lg|xl|[2-9]xl)(?![\w-]))`,
      "g",
    ),
    message: (found) => `Text size "${found}" steps off the type scale.`,
    suggestion:
      "Use text-caption, -footnote, -subhead, -body, -title, -headline or -large; each carries its line height and tracking.",
  },
  {
    pattern: new RegExp(VARIANT + String.raw`tracking-\[[^\]\s]+\]`, "g"),
    message: (found) => `Arbitrary letter spacing "${found}" overrides the type scale's tracking.`,
    suggestion:
      "Drop it: each text role carries its own tracking. A code read letter by letter takes tracking-code.",
  },
  {
    pattern: new RegExp(
      VARIANT + String.raw`shadow-(?:\[[^\]\s]+\]|(?:2xs|xs|sm|md|lg|xl|2xl)(?![\w-]))`,
      "g",
    ),
    message: (found) => `Shadow "${found}" is not one of Novogent's elevations.`,
    suggestion:
      "Use shadow-card, shadow-field, shadow-float or shadow-sheet for elevation (or the card utility), hairline-t or hairline-b for a separator, and ring-* (ring-inset inside) for an outline.",
  },
  {
    pattern: new RegExp(
      VARIANT +
        String.raw`(?:bg|text|border(?:-[trblxyse])?|ring|outline|fill|stroke|divide|placeholder|caret|decoration|from|via|to)-(?:muted-foreground|muted|accent-foreground|popover-foreground|popover|card-foreground|card|primary-foreground|primary|secondary-foreground|secondary|destructive|foreground|background|input|border|ring|sidebar(?:-[a-z]+)*|chart-[1-5])(?![\w-])`,
      "g",
    ),
    message: (found) => `"${found}" uses a colour name of the replaced component scaffold.`,
    suggestion:
      "Use the token classes: bg-fill-1/2/3, bg-elevated, text-ink/-2/-3, bg-accent and text-accent-ink, text-danger, border-line, ring-focus-ring.",
  },
];

const TOKEN_OWNERS = ["packages/tokens/"];

const isClientSource = (relativePath: string): boolean =>
  /\.(ts|tsx)$/.test(relativePath) &&
  (relativePath.startsWith("apps/web/src/") ||
    relativePath.startsWith("packages/ui/src/") ||
    relativePath.startsWith("apps/desktop/src/renderer/")) &&
  !TOKEN_OWNERS.some((owner) => relativePath.startsWith(owner)) &&
  !relativePath.includes("node_modules/") &&
  !isTestPath(relativePath) &&
  !isConfigFile(relativePath) &&
  !isDeclarationFile(relativePath);

export const designScaleBypass: CheckDefinition = {
  id: CHECK_ID,
  name: "Design scale bypass",
  severity: "error",
  extensions: [".ts", ".tsx"],
  fileFilter: isClientSource,

  check: (ctx): Violation[] => {
    const violations: Violation[] = [];
    walkAst(ctx.sourceFile, (node) => {
      if (
        !ts.isStringLiteral(node) &&
        !ts.isNoSubstitutionTemplateLiteral(node) &&
        !ts.isTemplateHead(node) &&
        !ts.isTemplateMiddle(node) &&
        !ts.isTemplateTail(node)
      )
        return;
      if (ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent)) return;
      const start = node.getStart(ctx.sourceFile);
      for (const rule of RULES) {
        for (const match of node.text.matchAll(rule.pattern)) {
          const { line, column } = getLineAndColumn(ctx.sourceFile, start);
          violations.push({
            checkId: CHECK_ID,
            severity: "error",
            file: ctx.relativePath,
            line,
            column,
            message: rule.message(match[0]),
            suggestion: rule.suggestion,
          });
        }
      }
    });
    return violations;
  },
};
