import { z } from "zod";

import { standingOf } from "../access/authority";
import { onOwnDevice } from "../access/own-device";
import { BotFirst, listTrash, purgeTrash, restoreTrash } from "../company/trash";
import { personProcedure } from "../index";
import { trashItemSchema } from "../schemas/trash";

const entry = z.object({ id: z.uuid() });
/** The topic's Bot is deleted too and is restored first. */
const botFirst = { BOT_FIRST: { status: 409 } } as const;

/**
 * What was deleted in the last 30 days: Bots, for the owners, and topics, for whoever could read
 * them. The server deletes each for good when its time is over.
 */
export const trashRouter = {
  list: personProcedure
    .output(z.array(trashItemSchema))
    .handler(({ context }) => listTrash(context)),

  /**
   * Brings one back. A Bot returns with its chats, memory, skills and rights and with its routines
   * paused; work another Bot took over stays there.
   */
  restore: personProcedure
    .input(entry)
    .output(z.object({ ok: z.literal(true) }))
    .errors(botFirst)
    .handler(async ({ context, input, errors }) => {
      await restoreTrash(context, input.id, standingOf(context)).catch((error: unknown) => {
        throw error instanceof BotFirst ? errors.BOT_FIRST() : error;
      });
      return { ok: true as const };
    }),

  /**
   * Deletes one for good now, which nothing brings back. `gone` is false when that failed: the entry
   * then says why, and the server tries again.
   */
  purge: personProcedure
    .use(onOwnDevice("/settings/deleted"))
    .input(entry)
    .output(z.object({ gone: z.boolean() }))
    .errors(botFirst)
    .handler(async ({ context, input, errors }) => ({
      gone: await purgeTrash(context, input.id).catch((error: unknown) => {
        throw error instanceof BotFirst ? errors.BOT_FIRST() : error;
      }),
    })),
};
