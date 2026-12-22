import ts from "../compiler";
import { getLineAndColumn, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { isConfigFile, isDeclarationFile, isTestPath } from "../utils";

/**
 * Check: Physical direction
 *
 * AGENTS.md "Done means every platform": Novogent is read in languages written from the right, so
 * a class that names the left or right side leaves its element on the wrong side there. The check
 * refuses, in client TypeScript, the margin, padding, inset, border, radius and alignment classes
 * of one physical side, and a per-icon flip (`rtl:-scale-x-100`), which `packages/ui`'s
 * `globals.css` does for every arrow and would be undone by a second one.
 *
 * Allowed: a centre (`left-1/2`), a device inset (`pl-[env(safe-area-inset-left)]`), and a class
 * list that states the other direction itself (`left-0.5 rtl:right-0.5 rtl:left-auto`).
 */

const CHECK_ID = "physical-direction";

const LOGICAL: Record<string, string> = {
  ml: "ms",
  mr: "me",
  pl: "ps",
  pr: "pe",
  left: "start",
  right: "end",
  "border-l": "border-s",
  "border-r": "border-e",
  "rounded-l": "rounded-s",
  "rounded-r": "rounded-e",
  "rounded-tl": "rounded-ss",
  "rounded-tr": "rounded-se",
  "rounded-bl": "rounded-es",
  "rounded-br": "rounded-ee",
  "text-left": "text-start",
  "text-right": "text-end",
};

const SIDE =
  /^-?(ml|mr|pl|pr|left|right|border-[lr]|rounded-(?:[lr]|[tb][lr]))-(?:\d|\[|\(|px$|auto$|sm$|md$|lg$|xl$|2xl$|3xl$|full$|none$|line)/;
const ALIGNED = /^text-(?:left|right)$/;
const CENTRE = /-1\/2$/;
const DEVICE = /env\(/;

const isClientSource = (relativePath: string): boolean =>
  /\.(ts|tsx)$/.test(relativePath) &&
  (relativePath.startsWith("apps/web/src/") || relativePath.startsWith("packages/ui/src/")) &&
  !relativePath.includes("node_modules/") &&
  !isTestPath(relativePath) &&
  !isConfigFile(relativePath) &&
  !isDeclarationFile(relativePath);

/** The class without its variants: `min-[900px]:pl-9` is `pl-9`. */
const bare = (name: string): string =>
  name.replace(/^(?:(?:\[[^\]]*\]|[^:[\]]|\[)+?:)+(?=[-a-z])/, "");

export const physicalDirection: CheckDefinition = {
  id: CHECK_ID,
  name: "Physical direction",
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
      const names = node.text.split(/\s+/);
      const report = (message: string, suggestion: string) =>
        violations.push({
          checkId: CHECK_ID,
          severity: "error",
          file: ctx.relativePath,
          ...getLineAndColumn(ctx.sourceFile, node.getStart(ctx.sourceFile)),
          message,
          suggestion,
        });
      const statesBoth = names.some((name) => /(?:^|:)rtl:/.test(name));
      for (const name of names) {
        if (/(?:^|:)rtl:(?:.*:)?(?:-scale-x-100|rotate-180)$/.test(name)) {
          report(
            `"${name}" flips an arrow the shared rule already flips.`,
            "Drop it: packages/ui/src/styles/globals.css mirrors the chevrons and arrows along a line.",
          );
          continue;
        }
        const own = bare(name);
        const side = SIDE.exec(own)?.[1] ?? (ALIGNED.test(own) ? own : undefined);
        if (!side || statesBoth || CENTRE.test(own) || DEVICE.test(own)) continue;
        report(
          `"${name}" names a physical side, which is the wrong one in a language written from the right.`,
          `Use ${LOGICAL[side] ?? "the logical side"}, which follows the language.`,
        );
      }
    });
    return violations;
  },
};
