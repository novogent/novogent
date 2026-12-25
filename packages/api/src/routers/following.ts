import { z } from "zod";

import { following, matterHistory } from "../company/following";
import { protectedProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import { followingSchema, matterEntrySchema, matterRefSchema } from "../schemas/following";

// What a Bot looks after between chats (rung 4: Hermes holds the cards and the routines, each in a
// list of its own, and names no matter they share).

export const followingRouter = {
  /** The open matters, and those that ended in the last week; only what the caller may open. */
  list: protectedProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(followingSchema)
    .handler(({ context, input }) => following(context, input.botId, Date.now())),

  /** What happened in one matter, the newest first: its tasks, its routines' words and its waits. */
  history: protectedProcedure
    .input(matterRefSchema)
    .output(z.object({ entries: z.array(matterEntrySchema) }))
    .handler(async ({ context, input }) => ({
      entries: await matterHistory(context, input, Date.now()),
    })),
};
