import type { Access } from "../access/access";
import { listActions, listObstacles } from "../company/actions";
import { ownSessions } from "../company/conversations";
import type { ServerContext } from "../context";
import { protectedProcedure } from "../index";
import {
  actionsInputSchema,
  actionsPageSchema,
  obstaclesInputSchema,
  obstaclesSchema,
} from "../schemas/actions";

/** The sessions whose words the caller may read: their own ones with the Bot. */
const readableBy =
  (context: ServerContext & { access: Access }) =>
  async (botId: string, sessions: ReadonlySet<string>): Promise<ReadonlySet<string>> => {
    const { access } = context;
    return access.person && access.may(botId, "message")
      ? ownSessions(context, botId, access.person.id, sessions)
      : new Set();
  };

/** What each Bot did: the tool calls Novogent's plugin recorded, kept for BOT_ACTION_DAYS. */
export const actionsRouter = {
  list: protectedProcedure
    .input(actionsInputSchema)
    .output(actionsPageSchema)
    .handler(({ context, input }) =>
      listActions(context.db, input, (sessions) => readableBy(context)(input.botId, sessions)),
    ),

  /** What stopped the Bots the caller manages, counted by reason, for a review to remove. */
  obstacles: protectedProcedure
    .input(obstaclesInputSchema)
    .output(obstaclesSchema)
    .handler(({ context, input: { botId, days } }) => {
      const { access } = context;
      if (botId) access.require(botId, "manage");
      const bots = botId ? [botId] : [...access.bots("manage")];
      return listObstacles(context.db, { bots, days }, readableBy(context));
    }),
};
