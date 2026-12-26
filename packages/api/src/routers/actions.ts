import { readConversationsWith } from "@novogent/auth/conversations";
import { z } from "zod";

import type { Access } from "../access/access";
import { standingOf } from "../access/authority";
import { runRoutineAction, runTeammateAction } from "../company/ability-dispatch";
import { listActions, listObstacles } from "../company/actions";
import { betweenBots } from "../company/between-bots";
import { BindingError } from "../company/bindings";
import { companyCard, moveCard } from "../company/company-board";
import { conversationFor, ownSessions } from "../company/conversations";
import { othersLooksAmong } from "../company/others-looks";
import { runMessage } from "../company/chat-dispatch";
import { whoWorked } from "../company/who-worked";
import { repeatDesk } from "../company/repeats";
import { namesOfWork } from "../company/work-cost";
import type { ServerContext } from "../context";
import { protectedProcedure, signature } from "../index";
import { betweenBotsInputSchema, betweenBotsSchema } from "../schemas/between-bots";
import { whoWorkedSchema, workedInputSchema } from "../schemas/worked";
import {
  actionsInputSchema,
  actionsPageSchema,
  obstaclesInputSchema,
  obstaclesSchema,
  repeatRefSchema,
  repeatSchema,
  type Repeat,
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

type Caller = ServerContext & { access: Access };

/** The topic a session is as its person opens it; null for their main chat with the Bot. */
async function topicOf(context: Caller, botId: string, session: string): Promise<string | null> {
  const { id } = context.access.requirePerson();
  const { main, topics, shared } = await readConversationsWith(context.db, id, botId);
  if (main === session) return null;
  if (topics.has(session) || shared.has(session)) return session;
  // Hermes names the Bot Chat's session by an id of its own.
  const chat = await runTeammateAction(context, botId, { op: "canonical", session }).catch(
    () => null,
  );
  return chat?.op === "canonical" && chat.main ? null : session;
}

const openRepeats = async (context: Caller): Promise<Repeat[]> =>
  repeatDesk(context.db).list(
    context.access,
    await namesOfWork(context),
    readableBy(context),
    (botId, session) => topicOf(context, botId, session),
  );

async function stopWork(
  context: Caller & Parameters<typeof signature>[0] & Parameters<typeof standingOf>[0],
  { botId, turn, topic }: Repeat,
): Promise<boolean> {
  const work = await repeatDesk(context.db).workOf(botId, turn);
  if (work?.kind === "routine") {
    const reply = await runRoutineAction(context, botId, { op: "stop", routineId: work.id });
    if (reply.op !== "stop") throw new BindingError("mismatch");
    return reply.value.stopped;
  }
  if (work?.kind === "card") {
    const { id } = await (await namesOfWork(context))({ botId, kind: "card", workId: work.id });
    if (!id || (await companyCard(context, id)).status !== "running") return false;
    // Hermes ends the worker of a card that is taken back, and starts none from the first column.
    await moveCard(context, { id, to: "triage" }, signature(context), standingOf(context));
    return true;
  }
  const { id } = context.access.requirePerson();
  const session = topic ?? (await conversationFor(context, botId, id, null));
  const reply = await runMessage(context, botId, { op: "stop", topic: session });
  if (reply.op !== "stop") throw new BindingError("mismatch");
  return reply.stopped;
}

/** What each Bot did: the tool calls Novogent's plugin recorded, kept for BOT_ACTION_DAYS. */
export const actionsRouter = {
  list: protectedProcedure
    .input(actionsInputSchema)
    .output(actionsPageSchema)
    .handler(({ context, input }) =>
      listActions(
        context.db,
        input,
        (sessions) => readableBy(context)(input.botId, sessions),
        (rows) => othersLooksAmong(context, rows),
      ),
    ),

  /** What stopped the Bots the caller manages, counted by reason, for a review to remove. */
  obstacles: protectedProcedure
    .input(obstaclesInputSchema)
    .output(obstaclesSchema)
    .handler(({ context, input: { botId, days } }) => {
      const { access } = context;
      if (botId) access.require(botId, "manage");
      const bots = botId ? [botId] : [...access.bots("manage")];
      return listObstacles(context.db, { bots, days }, readableBy(context), (rows) =>
        othersLooksAmong(context, rows),
      );
    }),

  /**
   * What Bots asked each other and what came back: on one card, or in the last days in every card,
   * routine and chat the caller may open. A Bot they may not know of leaves its questions out.
   */
  betweenBots: protectedProcedure
    .input(betweenBotsInputSchema)
    .output(betweenBotsSchema)
    .handler(({ context, input }) => betweenBots(context, input)),

  /**
   * When each Bot the caller sees worked in the last day or week, and on what: work they may not
   * open is "busy" without a name.
   */
  worked: protectedProcedure
    .input(workedInputSchema)
    .output(whoWorkedSchema)
    .handler(({ context, input }) => whoWorked(context, input.days)),

  /**
   * The Bots that went on making the same call within the last day: in the caller's own chats, and in
   * the routines and tasks of Bots they may give work.
   */
  repeats: protectedProcedure
    .output(z.array(repeatSchema))
    .handler(({ context }) => openRepeats(context)),

  /**
   * Stops what a repeat happens in: the reply, the routine's run, or the task, which then waits in
   * the board's first column. `stopped` is false when it had already ended. The item goes away.
   */
  stopRepeat: protectedProcedure
    .input(repeatRefSchema)
    .output(z.object({ stopped: z.boolean() }))
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const item = (await openRepeats(context)).find(
        ({ botId, turn }) => botId === input.botId && turn === input.turn,
      );
      if (!item) throw errors.NOT_FOUND();
      const stopped = await stopWork(context, item);
      await repeatDesk(context.db).close(input.botId, input.turn);
      return { stopped };
    }),

  /** Takes a repeat off For you and lets the Bot go on. */
  closeRepeat: protectedProcedure
    .input(repeatRefSchema)
    .output(z.object({ closed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const known = (await openRepeats(context)).some(
        ({ botId, turn }) => botId === input.botId && turn === input.turn,
      );
      if (known) await repeatDesk(context.db).close(input.botId, input.turn);
      return { closed: known };
    }),
};
