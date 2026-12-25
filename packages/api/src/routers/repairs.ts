import { z } from "zod";

import { superadminProcedure } from "../index";
import { repairCheckSchema, repairIdSchema, repairSchema } from "../schemas/repairs";
import { repairDesk } from "../waiting/start";

// What only a person can put right before Bots work on: an AI account without credit, a refused key,
// an ended sign-in. An owner fixes it; whoever may give a Bot work sees on the routine why it waits.

const input = z.object({ id: repairIdSchema });

export const repairsRouter = {
  /**
   * What waits for this owner, oldest first: every account that is out, and the connections they
   * connected themselves or nobody who is still an owner did. One that works again stays a day while
   * routines that failed over it can be run.
   */
  list: superadminProcedure
    .output(z.array(repairSchema))
    .handler(({ context }) => repairDesk(context).list(context.person.id)),

  /**
   * Asks the account or the connection itself with one small call. When it works, everything that
   * waited goes on by itself.
   */
  checkAgain: superadminProcedure
    .input(input)
    .output(repairCheckSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input: { id }, errors }) => {
      const state = await repairDesk(context).checkAgain(id);
      if (!state) throw errors.NOT_FOUND();
      return { state };
    }),

  /** Takes away the offer to run what failed over something that works again. */
  dismiss: superadminProcedure
    .input(input)
    .output(z.object({ dismissed: z.boolean() }))
    .handler(async ({ context, input: { id } }) => ({
      dismissed: await repairDesk(context).dismiss(id),
    })),
};
