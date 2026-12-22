import type { Database } from "@novogent/db";
import { userAppearance } from "@novogent/db/schema/appearance";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { appDesk } from "./apps/desk";
import { viewDesk } from "./company/views";
import type { CallerActor } from "./index";
import {
  MENU_PAGES,
  menuLayoutSchema,
  startingMenu,
  type MenuLayout,
  type MenuState,
} from "./schemas/menu";

const record = z.object({
  revision: z.number().int().positive(),
  layout: menuLayoutSchema,
  previous: menuLayoutSchema,
  actor: z.object({ kind: z.enum(["person", "bot"]), id: z.string() }),
});

const watchers = new Set<{ db: Database; userId: string; notify: () => void }>();

/** Only this account's open clients need to refresh after a person or their Bot saves a menu. */
export function watchMenu(db: Database, userId: string, notify: () => void): () => void {
  const listener = { db, userId, notify };
  watchers.add(listener);
  return () => watchers.delete(listener);
}

async function saved(db: Pick<Database, "select">, userId: string) {
  const [row] = await db
    .select({ menu: userAppearance.menu })
    .from(userAppearance)
    .where(eq(userAppearance.userId, userId));
  return record.nullish().parse(row?.menu);
}

/** The current layout and the built-in page names a Bot can use without knowing client routes. */
export async function readMenu(db: Database, userId: string): Promise<MenuState> {
  const stored = await saved(db, userId);
  return {
    layout: stored?.layout ?? startingMenu(),
    revision: stored?.revision ?? 0,
    canUndo: Boolean(stored),
    pages: [...MENU_PAGES],
  };
}

async function verifyItems(db: Database, userId: string, layout: MenuLayout) {
  const ids = layout.flatMap((group) => group.items);
  const available = new Set<string>(MENU_PAGES);
  if (ids.some((id) => id.startsWith("app:")))
    for (const app of await appDesk(db).list({ userId, owner: false, shared: false }))
      available.add(`app:${app.name}`);
  if (ids.some((id) => id.startsWith("view:")))
    for (const view of await viewDesk(db).list()) available.add(`view:${view.name}`);
  if (ids.some((id) => !available.has(id)))
    throw new ORPCError("BAD_REQUEST", {
      message: "Use a listed page, published app or registered view.",
    });
}

/** Save against the layout the caller read. An undo swaps the last two layouts. */
export async function changeMenu(
  db: Database,
  userId: string,
  actor: CallerActor,
  input: { revision: number; layout?: MenuLayout | null },
): Promise<MenuState> {
  if (input.layout) await verifyItems(db, userId, input.layout);
  const next = await db.transaction(
    async (tx) => {
      const stored = await saved(tx, userId);
      if (input.revision !== (stored?.revision ?? 0) || (input.layout === undefined && !stored))
        throw new ORPCError("CONFLICT", {
          message: "Read settings.menu again before changing it.",
        });
      const menu = {
        revision: input.revision + 1,
        layout: (input.layout === undefined ? stored?.previous : input.layout) ?? startingMenu(),
        previous: stored?.layout ?? startingMenu(),
        actor,
      };
      await tx
        .insert(userAppearance)
        .values({ userId, menu })
        .onConflictDoUpdate({ target: userAppearance.userId, set: { menu } });
      return menu;
    },
    { behavior: "immediate" },
  );
  for (const watcher of watchers)
    if (watcher.db === db && watcher.userId === userId) watcher.notify();
  return { revision: next.revision, layout: next.layout, canUndo: true, pages: [...MENU_PAGES] };
}
