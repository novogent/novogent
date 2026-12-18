import ts from "../compiler";
import { getLineAndColumn, lineAndColumnOfOffset, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { isConfigFile, isDeclarationFile, isTestPath } from "../utils";

/**
 * Check: Design token bypass
 *
 * AGENTS.md "Design comes from the tokens": colour comes from `packages/tokens` (`--ng-*` custom
 * properties) through the classes `packages/ui` maps onto them. Two shapes skip that and break
 * the light and dark themes at once: a raw colour literal (`#16a34a`,
 * `rgb(...)`, `hsl(...)`, `oklch(...)`) and a Tailwind palette utility (`bg-red-500`,
 * `text-zinc-900`, `bg-black/50`).
 *
 * The check reads string literals and template parts in client TypeScript, where class names and
 * React Native style values live, and the whole text of client CSS. The token owner,
 * `packages/tokens/**`, defines the colours and is exempt. There is no baseline.
 */

const CHECK_ID = "design-token-bypass";

const PALETTE =
  /\b(?:bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|inset-ring|fill|stroke|from|via|to|outline|decoration|divide|placeholder|caret|accent|shadow|inset-shadow|drop-shadow|text-shadow)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950)|white|black)\b/g;
const COLOUR_LITERAL =
  /(?<![\w&/])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/g;

const TOKEN_OWNERS = ["packages/tokens/"];

const isClientStyleSource = (relativePath: string): boolean =>
  /\.(ts|tsx|css)$/.test(relativePath) &&
  (relativePath.startsWith("apps/web/src/") ||
    relativePath.startsWith("packages/ui/src/") ||
    relativePath.startsWith("apps/native/")) &&
  !TOKEN_OWNERS.some((owner) => relativePath.startsWith(owner)) &&
  !relativePath.includes("node_modules/") &&
  !isTestPath(relativePath) &&
  !isConfigFile(relativePath) &&
  !isDeclarationFile(relativePath);

interface Occurrence {
  offset: number;
  text: string;
}

/** Matches in `text`; `at` maps a match index to the reported offset. */
const scan = (text: string, at: (index: number) => number, into: Occurrence[]) => {
  for (const pattern of [PALETTE, COLOUR_LITERAL]) {
    for (const match of text.matchAll(pattern)) {
      into.push({ offset: at(match.index ?? 0), text: match[0] });
    }
  }
};

/** CSS comments can quote a colour without applying it. */
const blankComments = (css: string): string =>
  css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));

export const designTokenBypass: CheckDefinition = {
  id: CHECK_ID,
  name: "Design token bypass",
  severity: "error",
  extensions: [".ts", ".tsx", ".css"],
  fileFilter: isClientStyleSource,

  check: (ctx): Violation[] => {
    const occurrences: Occurrence[] = [];
    const isCss = ctx.relativePath.endsWith(".css");
    if (isCss) {
      scan(blankComments(ctx.content), (index) => index, occurrences);
    } else {
      walkAst(ctx.sourceFile, (node) => {
        if (
          ts.isStringLiteral(node) ||
          ts.isNoSubstitutionTemplateLiteral(node) ||
          ts.isTemplateHead(node) ||
          ts.isTemplateMiddle(node) ||
          ts.isTemplateTail(node)
        ) {
          if (ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent)) return;
          // Report at the literal's start: its raw text and `.text` differ by quotes and escapes.
          const start = node.getStart(ctx.sourceFile);
          scan(node.text, () => start, occurrences);
        }
      });
    }
    occurrences.sort((a, b) => a.offset - b.offset);
    return occurrences.map((occurrence) => {
      const { line, column } = isCss
        ? lineAndColumnOfOffset(ctx.content, occurrence.offset)
        : getLineAndColumn(ctx.sourceFile, occurrence.offset);
      const palette = !occurrence.text.startsWith("#") && !occurrence.text.endsWith("(");
      return {
        checkId: CHECK_ID,
        severity: "error" as const,
        file: ctx.relativePath,
        line,
        column,
        message: palette
          ? `Palette utility "${occurrence.text}" bypasses the design tokens.`
          : `Raw colour "${occurrence.text}" bypasses the design tokens.`,
        suggestion:
          "Use the token classes packages/ui maps onto packages/tokens (--ng-* custom properties); add a token there when none fits.",
      };
    });
  },
};
