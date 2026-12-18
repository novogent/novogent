/**
 * The templates' ids, apart from the templates. The signed-in frame shows a template's title on a
 * Bot's row and imports only this module: sharing templates.ts with the editor would merge the
 * editor's chunks into every signed-in route (ADR-043, "Grouping").
 */
export const BOT_TEMPLATE_IDS = [
  "researcher",
  "writer",
  "planner",
  "coder",
  "sales",
  "support",
  "coach",
  "chef",
] as const;

/** The main Bot's own template: the look and habits a new company's main Bot starts with, never offered for a new Bot. */
export const MAIN_BOT_TEMPLATE_ID = "main";

export type BotTemplateId = (typeof BOT_TEMPLATE_IDS)[number] | typeof MAIN_BOT_TEMPLATE_ID;

/** The template `id` names, so its title can be shown, or undefined for none or an unknown one. */
export function knownTemplateId(id: string | null | undefined): BotTemplateId | undefined {
  return id === MAIN_BOT_TEMPLATE_ID ? id : BOT_TEMPLATE_IDS.find((known) => known === id);
}
