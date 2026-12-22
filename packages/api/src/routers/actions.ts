import { listActions } from "../company/actions";
import { ownSessions } from "../company/conversations";
import { protectedProcedure } from "../index";
import { actionsInputSchema, actionsPageSchema } from "../schemas/actions";

/** What each Bot did: the tool calls Novogent's plugin recorded, kept for BOT_ACTION_DAYS. */
export const actionsRouter = {
  list: protectedProcedure
    .input(actionsInputSchema)
    .output(actionsPageSchema)
    .handler(({ context, input }) =>
      listActions(context.db, input, async (sessions) => {
        const { access } = context;
        return access.person && access.may(input.botId, "message")
          ? ownSessions(context, input.botId, access.person.id, sessions)
          : new Set();
      }),
    ),
};
