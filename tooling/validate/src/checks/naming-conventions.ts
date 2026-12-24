import { basename } from "node:path";

import type { CheckDefinition, Violation } from "../types";
import {
  KEBAB_CASE_REGEX,
  SCRIPT_EXTENSIONS,
  extensionOf,
  isNamingExempt,
  isScriptFile,
} from "../utils";

/**
 * Check: Naming conventions
 *
 * Source file names are kebab-case (`bot-face.tsx`, `use-bot-chat.ts`), so a name reads the same
 * in every import, on case-insensitive file systems and in `pnpm ctx` output. Framework
 * convention names are exempt: Expo Router `_layout`, `+not-found` and `[param]` under `apps/native/app/`,
 * TanStack Router `__root`, pathless `_layout` and `$param` files under `apps/web/src/routes/`, as
 * are dotted tool files (`vite.config.ts`, `chat.test.ts`), declarations, `index` and generated
 * output.
 */

const CHECK_ID = "naming-conventions";

const toKebabCase = (name: string): string =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[_\s]+/g, "-")
    .toLowerCase();

export const namingConventions: CheckDefinition = {
  id: CHECK_ID,
  name: "Naming conventions",
  severity: "error",
  extensions: SCRIPT_EXTENSIONS,
  fileFilter: (relativePath) =>
    /^(apps|packages|tooling|scripts)\//.test(relativePath) &&
    isScriptFile(relativePath) &&
    !isNamingExempt(relativePath),

  check: (ctx): Violation[] => {
    const fileName = basename(ctx.relativePath);
    const extension = extensionOf(fileName);
    const stem = fileName.slice(0, -extension.length);
    if (KEBAB_CASE_REGEX.test(stem)) return [];
    return [
      {
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        line: 1,
        column: 1,
        message: `File name "${fileName}" is not kebab-case.`,
        suggestion: `Rename it to "${toKebabCase(stem)}${extension}" and update its importers.`,
      },
    ];
  },
};
