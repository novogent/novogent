import { z } from "zod";

import { pageChecks } from "../company/page-checks";
import { pageProofs } from "../company/page-proofs";
import { signedInProcedure } from "../index";
import {
  pageDrawnInputSchema,
  pageProofIdSchema,
  pageProofSchema,
  pageProvedInputSchema,
} from "../schemas/pages";

export const pagesRouter = {
  /**
   * What the frame that drew a reply's page measured on this person's screen, kept for the Bot's
   * next turn: a Bot never sees its page drawn. Only a screen can measure one, so no Bot calls it.
   */
  drawn: signedInProcedure
    .input(pageDrawnInputSchema)
    .output(z.object({ ok: z.literal(true) }))
    .handler(({ context, input }) => {
      pageChecks(context.db).note(input.botId, input.page, input.findings);
      return { ok: true };
    }),

  /**
   * The page the live stream's `proof` event names, for this app to draw out of sight; null once
   * another app took it, and for anyone but the person who started the Bot's turn. Only an app has
   * the chat's frame, so no Bot calls it.
   */
  proof: signedInProcedure
    .input(z.object({ id: pageProofIdSchema }))
    .output(pageProofSchema.nullable())
    .handler(({ context, input }) =>
      pageProofs(context.db).take(context.session.user.id, input.id),
    ),

  /** What this app measured of the page it took, one finding per theme, for the Bot that waits. */
  proved: signedInProcedure
    .input(pageProvedInputSchema)
    .output(z.object({ ok: z.literal(true) }))
    .handler(({ context, input }) => {
      pageProofs(context.db).drawn(context.session.user.id, input.id, input.findings);
      return { ok: true };
    }),
};
