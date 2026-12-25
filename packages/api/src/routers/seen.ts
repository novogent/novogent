import { z } from "zod";

import { seenDesk } from "../company/seen";
import { signedInProcedure } from "../index";
import { markUnreadSchema, readMarksSchema } from "../schemas/seen";

const done = z.object({ ok: z.literal(true) });

/**
 * What a person has read (rung 5: Hermes's sessions know no reader). The marks themselves come with
 * the live stream (`live.watch`), which every open app follows.
 */
export const seenRouter = {
  /** The person looked at these conversations as they stood at `at`. */
  read: signedInProcedure
    .input(readMarksSchema)
    .output(done)
    .handler(async ({ context, input }) => {
      await seenDesk(context.db).read(context.session.user.id, input.marks, input.met);
      return { ok: true };
    }),

  /** Sets a conversation back to unread, on every device, until the person opens it again. */
  unread: signedInProcedure
    .input(markUnreadSchema)
    .output(done)
    .handler(async ({ context, input }) => {
      await seenDesk(context.db).unread(context.session.user.id, input.chat);
      return { ok: true };
    }),
};
