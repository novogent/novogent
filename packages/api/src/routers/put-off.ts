import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { putOffDesk, PutOffTimeRefused } from "../company/put-off";
import { signedInProcedure } from "../index";
import { putOffItemSchema, putOffSchema, setPutOffSchema } from "../schemas/put-off";

/**
 * What waits for a person and they put off for themselves (rung 5: Hermes keeps the questions and
 * the blocked cards, but nothing of who set one aside). It is theirs alone: nobody else's list
 * changes, and a Bot is never told.
 */
export const putOffRouter = {
  /** Everything the person put off, what is back already included; the client knows what still waits. */
  list: signedInProcedure
    .output(z.object({ items: z.array(putOffSchema) }))
    .handler(async ({ context }) => ({
      items: await putOffDesk(context.db).list(context.session.user.id),
    })),

  set: signedInProcedure
    .input(setPutOffSchema)
    .output(putOffSchema)
    .handler(({ context, input }) =>
      putOffDesk(context.db)
        .set(context.session.user.id, input)
        .catch((error: unknown) => {
          if (error instanceof PutOffTimeRefused)
            throw new ORPCError("BAD_REQUEST", {
              message: "Put it off to a time within the next month.",
            });
          throw error;
        }),
    ),

  /** Brings an item back now. */
  remove: signedInProcedure
    .input(z.object({ item: putOffItemSchema }))
    .output(z.object({ item: putOffItemSchema }))
    .handler(async ({ context, input: { item } }) => {
      await putOffDesk(context.db).remove(context.session.user.id, item);
      return { item };
    }),
};
