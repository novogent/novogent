import { z } from "zod";

import { holdsBotChat } from "../company/routine-results";
import { seenDesk } from "../company/seen";
import { noteOpening } from "../company/worth";
import { signedInProcedure } from "../index";
import { conversationPlace } from "../schemas/conversation";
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
      const reader = context.session.user.id;
      await seenDesk(context.db).read(reader, input.marks, input.met);
      // Reading a Bot's chat reads what its routines brought there; whose reading it was is not kept.
      if (!input.met)
        for (const { chat } of input.marks) {
          const place = conversationPlace(chat);
          if (place?.kind !== "chat" || place.topic !== null) continue;
          if (await holdsBotChat(context.db, place.botId, reader))
            await noteOpening(context.db, place.botId, null);
        }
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
