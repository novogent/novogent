import { ORPCError } from "@orpc/client";

import { botNameFromFile } from "./names.ts";

/** Why a template link was refused, as its words (`botEditor.fromLink.<name>`). */
const PROBLEMS = {
  NOT_A_TEMPLATE: "botEditor.fromLink.notTemplate",
  TEMPLATE_TOO_BIG: "botEditor.fromLink.tooBig",
  TEMPLATE_UNREACHABLE: "botEditor.fromLink.unreachable",
  TEMPLATE_GONE: "botEditor.fromLink.gone",
  TEMPLATE_CHANGED: "botEditor.fromLink.changed",
  CONFLICT: "botEditor.fromLink.taken",
} as const;

/** The words for a refused read or install; anything unexpected reads as a plain failure. */
export function templateProblem(error: unknown) {
  const code = error instanceof ORPCError ? error.code : null;
  return code && Object.hasOwn(PROBLEMS, code)
    ? PROBLEMS[code as keyof typeof PROBLEMS]
    : "botEditor.fromLink.failed";
}

/** The most characters a name from a template takes. */
export const TEMPLATE_NAME_MAX = 40;

/** A template's name as a Bot's: "research-bot" reads "Research bot". */
export function templateBotName(raw: string): string {
  const words = botNameFromFile(raw).replace(/[-_]+/g, " ").trim();
  return (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, TEMPLATE_NAME_MAX);
}

/** The address another Novogent reads a shared template at, on the server at `origin`. */
export const templateLink = (origin: string, token: string): string =>
  `${origin}/api/templates/${token}`;
