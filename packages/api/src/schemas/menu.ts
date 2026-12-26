import { z } from "zod";

import type { WorkspacePurpose } from "./setup.ts";

/** Stable page names shared by clients and Bots. Chats and the menu controls are always reachable. */
export const MENU_PAGES = [
  "waiting",
  "bots",
  "board",
  "routines",
  "files",
  "workspace",
  "decisions",
  "goals",
  "organization",
  "reports",
  "budget",
  "policy",
  "rules",
  "memory",
  "data",
  "views",
  "apps",
  "plan",
  "templates",
  "usage",
  "activity",
] as const;
export type MenuPage = (typeof MENU_PAGES)[number];
export const MENU_GROUP_TITLE_MAX = 48;
export const MENU_GROUPS_MAX = 32;

const group = z.strictObject({
  title: z.string().trim().min(1).max(MENU_GROUP_TITLE_MAX).nullable(),
  items: z.array(z.string().min(1).max(64)).max(500),
});

export const menuLayoutSchema = z
  .array(group)
  .min(1)
  .max(MENU_GROUPS_MAX)
  .superRefine((groups, ctx) => {
    const titles = new Set<string>();
    const items = new Set<string>();
    for (const [index, section] of groups.entries()) {
      const title = section.title?.normalize().toLowerCase() ?? "";
      if ((index === 0) !== (section.title === null) || titles.has(title))
        ctx.addIssue({
          code: "custom",
          path: [index, "title"],
          message: "Only the first group is untitled. Use distinct titles.",
        });
      titles.add(title);
      for (const entry of section.items) {
        if (items.has(entry) || items.size >= 500) {
          ctx.addIssue({
            code: "custom",
            path: [index, "items"],
            message: "List each item once, up to 500 items.",
          });
          return;
        }
        items.add(entry);
      }
    }
  });
export type MenuLayout = z.infer<typeof menuLayoutSchema>;

const revision = z.number().int().nonnegative();
export const menuSchema = z.object({
  revision,
  layout: menuLayoutSchema,
  canUndo: z.boolean(),
  pages: z.array(z.enum(MENU_PAGES)),
});
export type MenuState = z.infer<typeof menuSchema>;
export const changeMenuSchema = z.strictObject({
  revision,
  layout: menuLayoutSchema.nullable(),
});
export const undoMenuSchema = z.strictObject({ revision });

/** A starting point never restricts what can be pinned later. */
export function startingMenu(purpose: WorkspacePurpose = "custom"): MenuLayout {
  const common: MenuPage[] = ["waiting", "board", "routines", "files"];
  const pages: Record<WorkspacePurpose, MenuPage[]> = {
    personal: ["waiting", "routines", "board", "files"],
    study: ["waiting", "goals", "files", "board", "routines"],
    freelance: [...common, "reports", "budget"],
    company: ["waiting", "bots", "workspace", "board", "routines", "files", "decisions"],
    custom: common,
  };
  return [{ title: null, items: pages[purpose] }];
}
