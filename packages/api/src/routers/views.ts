import { ORPCError } from "@orpc/server";
import { z } from "zod";

import type { Access } from "../access/access";
import { viewStyles } from "../company/page-styles";
import { ViewNotFound, viewDesk } from "../company/views";
import { protectedProcedure, signedInProcedure } from "../index";
import {
  drawnViewSchema,
  saveViewInputSchema,
  viewHistorySchema,
  viewNameSchema,
  viewSummarySchema,
  viewVersionSchema,
} from "../schemas/views";

// Views (ADR-025): the pages a Bot registers to draw a reply's data. A view runs its script beside
// everyone's replies and its words reach every Bot that looks for one, so only an owner, or a Bot in
// work an owner set, saves and removes one; every change has its undo, and a removal keeps the
// replies already drawn.

function requireOwnersWork(access: Access): void {
  if (access.ownersWork) return;
  throw new ORPCError("FORBIDDEN", {
    message:
      "Every Bot uses a view, so only an owner, or a routine or card an owner set, changes one.",
  });
}

export const viewsRouter = {
  /** Every registered view with its data's JSON Schema; its page is read with `views.version`. */
  list: protectedProcedure
    .output(z.array(viewSummarySchema))
    .handler(({ context }) => viewDesk(context.db).list()),

  /** When each version of a view took over, oldest first, so a reply draws with the one of its time. */
  history: protectedProcedure
    .input(z.object({ name: viewNameSchema }))
    .output(viewHistorySchema)
    .handler(({ context, input }) => viewDesk(context.db).history(input.name)),

  /** One version of a view with its HTML page, its data's JSON Schema and sample data. */
  version: protectedProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(viewVersionSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const version = await viewDesk(context.db).version(input.id);
      if (!version) throw errors.NOT_FOUND();
      return version;
    }),

  /**
   * A version as a screen draws it, with its page's styles compiled. No Bot calls it: a compiled
   * stylesheet would only fill its turn, and `views.version` gives it the page it wrote.
   */
  drawn: signedInProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(drawnViewSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const version = await viewDesk(context.db).version(input.id);
      if (!version) throw errors.NOT_FOUND();
      return { ...version, css: await viewStyles(version) };
    }),

  /**
   * Registers a view every Bot can draw a reply's data with, or changes the one with its name. The
   * page reads the data from `window.novogent.data`; the sample must meet the schema. Replies
   * already drawn keep the version they were written with. The page loads nothing from the web.
   */
  save: protectedProcedure
    .input(saveViewInputSchema)
    .output(viewSummarySchema)
    .handler(({ context, input }) => {
      requireOwnersWork(context.access);
      return viewDesk(context.db).save(context.actor, input);
    }),

  /** Takes a view away from new replies; the replies drawn with it keep their page. */
  remove: protectedProcedure
    .input(z.object({ name: viewNameSchema }))
    .output(z.array(viewSummarySchema))
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      requireOwnersWork(context.access);
      const desk = viewDesk(context.db);
      try {
        await desk.remove(context.actor, input.name);
      } catch (error) {
        if (error instanceof ViewNotFound) throw errors.NOT_FOUND();
        throw error;
      }
      return desk.list();
    }),
};
