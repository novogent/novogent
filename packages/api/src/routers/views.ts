import { z } from "zod";

import { pageStyles } from "../company/page-styles";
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

// Views (ADR-025): the pages a Bot registers to draw a reply's data. Every person and Bot of the
// company may register, change and remove one, since each change is an audit entry an owner can
// undo; a removal keeps the replies already drawn with it.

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
      // An icon may come from the data: the schema names its choices, the sample one of each.
      const words = JSON.stringify([version.schema, version.sample]);
      return { ...version, css: await pageStyles(version.template, words) };
    }),

  /**
   * Registers a view every Bot can draw a reply's data with, or changes the one with its name. The
   * page reads the data from `window.novogent.data`; the sample must meet the schema. Replies
   * already drawn keep the version they were written with.
   */
  save: protectedProcedure
    .input(saveViewInputSchema)
    .output(viewSummarySchema)
    .handler(({ context, input }) => viewDesk(context.db).save(context.actor, input)),

  /** Takes a view away from new replies; the replies drawn with it keep their page. */
  remove: protectedProcedure
    .input(z.object({ name: viewNameSchema }))
    .output(z.array(viewSummarySchema))
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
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
