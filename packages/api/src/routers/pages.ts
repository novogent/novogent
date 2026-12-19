import { z } from "zod";

import { pageChecks } from "../company/page-checks";
import { signedInProcedure } from "../index";
import { pageDrawnInputSchema } from "../schemas/pages";

export const pagesRouter = {
  /**
   * What the frame that drew a reply's page measured on this person's screen, kept for the Bot's
   * next turn: a Bot never sees its page drawn. Only a screen can measure one, so no Bot calls it.
   */
  drawn: signedInProcedure
    .input(pageDrawnInputSchema)
    .output(z.object({ ok: z.literal(true) }))
    .handler(({ input }) => {
      pageChecks.note(input.botId, input.page, input.findings);
      return { ok: true };
    }),
};
