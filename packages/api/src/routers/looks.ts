import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { askerId, standingOf } from "../access/authority";
import { seesRaised } from "../access/filters";
import { runRoutineAction } from "../company/ability-dispatch";
import { cardDesk, raiseCardArgs } from "../company/cards";
import { LOOK_PROMPT, lookDesk, lookerOf, lookOf, recordLook } from "../company/looks";
import { reviewOf } from "../company/reports";
import type { Context } from "../context";
import { protectedProcedure, signedInProcedure } from "../index";
import {
  leaveOutSchema,
  leftOutIdSchema,
  lookListSchema,
  lookSchema,
  startLookSchema,
} from "../schemas/looks";
import { change, removeRoutine, routinesRouter } from "./routines";

// Looks (ADR-024): a Bot that looks through a person's connected accounts by their yes, and what it
// and the morning brief left out. Rung 1 runs it, as a Hermes cron job; rung 3 keeps it from acting.

/** What a look may write about: its own person's, or everyone's in the morning brief. */
async function readerOf(context: Context): Promise<string | null> {
  const { bot } = context;
  if (bot?.run?.kind === "routine") {
    const { id } = bot.run;
    const looker = await lookerOf(context.db, bot.profile, id);
    if (looker !== null) return looker;
    const found = await runRoutineAction(context, bot.profile, { op: "get", routineId: id });
    if (found.op === "get" && reviewOf(found.value.job) === "morning_brief") return null;
  }
  throw new ORPCError("FORBIDDEN", {
    message: "Only the morning brief and a person's own look keep what they left out.",
  });
}

/**
 * Whose own lines the call may read: the person's on their device or in their own chat with the Bot,
 * and those of the look that runs. In a chat others read, and in any other work, nobody's.
 */
async function ownOf(context: Context): Promise<string | null> {
  const { bot } = context;
  if (!bot) return context.session?.user.id ?? null;
  if (bot.run?.kind === "routine") return lookerOf(context.db, bot.profile, bot.run.id);
  return bot.person?.id ?? null;
}

export const looksRouter = {
  /** The caller's look, what it and the morning brief left out, and how they took its cards. */
  list: protectedProcedure.output(lookListSchema).handler(async ({ context }) => {
    const { db, access } = context;
    const own = await ownOf(context);
    const look = own === null ? null : await lookOf(db, own);
    const desk = lookDesk(db);
    return {
      look,
      leftOut: await desk.lines((line) =>
        line.forUser === null
          ? seesRaised(access, { ...line, taskId: null }, own)
          : line.forUser === own,
      ),
      rated: look && own !== null ? await desk.rated(look.botId, own) : [],
    };
  }),

  /**
   * The person's yes: the Bot looks through its connected accounts at these hours of every day, and
   * once now. A look they had before ends. Only on their own device, because it reads their mail.
   */
  start: signedInProcedure
    .input(startLookSchema)
    .output(lookSchema)
    .errors({ ROUTINE_REFUSED: { status: 422, data: z.object({ reason: z.string() }) } })
    .handler(async ({ context, input, signal }) => {
      const { db } = context;
      const { botId, name, hours, timezone } = input;
      const userId = context.session.user.id;
      const before = await lookOf(db, userId);
      if (before) await endLook(context, before);
      const made = await change(
        context,
        botId,
        {
          op: "create",
          name,
          from: { kind: "own", instruction: LOOK_PROMPT },
          job: "look",
          when: { kind: "times", hours, minute: 0, days: [0, 1, 2, 3, 4, 5, 6] },
          timezone,
          channels: [],
          // Its card tells the person; the run itself has nothing for a chat.
          result: "list",
        },
        signal,
      );
      const routine = { botId, routineId: made.id };
      try {
        // It runs often and only sorts, so it thinks as little as its model allows.
        const lighter = { op: "update", routineId: made.id, thinking: "quick" } as const;
        await change(context, botId, lighter, signal);
        if (!(await recordLook(db, userId, routine))) {
          // Two devices started one at the same moment: the first stands, and this one goes.
          await endLook(context, routine);
          const standing = await lookOf(db, userId);
          if (!standing) throw new ORPCError("CONFLICT");
          return standing;
        }
        await call(routinesRouter.runNow, routine, { context });
      } catch (error) {
        await endLook(context, routine).catch(() => undefined);
        throw error;
      }
      return { ...routine, startedAt: Date.now() };
    }),

  /** Ends the person's look: its routine and what it left out are deleted. */
  stop: signedInProcedure
    .output(z.object({ stopped: z.boolean() }))
    .handler(async ({ context }) => {
      const look = await lookOf(context.db, context.session.user.id);
      if (look) await endLook(context, look);
      return { stopped: look !== null };
    }),

  /** Keeps what the look or the morning brief that makes this call saw and did not raise. */
  leaveOut: protectedProcedure
    .input(leaveOutSchema)
    .output(z.object({ kept: z.number() }))
    .handler(async ({ context, input }) => {
      const forUser = await readerOf(context);
      const botId = context.actor.id;
      await lookDesk(context.db).leaveOut({ botId, forUser }, input);
      return { kept: input.lines.length };
    }),

  /** Raises a line after all, as a card for the same readers; the next look learns from it. */
  raise: signedInProcedure
    .input(z.object({ id: leftOutIdSchema }))
    .output(z.object({ raised: z.boolean() }))
    .handler(async ({ context, input: { id } }) => {
      const desk = lookDesk(context.db);
      const line = await desk.line(id);
      const seen =
        line &&
        (line.forUser === null
          ? seesRaised(context.access, { ...line, taskId: null }, null)
          : line.forUser === askerId(standingOf(context)));
      if (!line || !seen) throw new ORPCError("NOT_FOUND");
      const args = raiseCardArgs.parse({
        kind: "follow_up",
        title: line.title,
        why: line.reason,
        ...(line.source ? { sources: [line.source] } : {}),
      });
      await cardDesk(context).raise(line.botId, args, line.forUser);
      await desk.markRaised(id);
      return { raised: true };
    }),
};

/**
 * Deletes a look's routine; one that is gone already leaves only its record to forget. It is the
 * person's own, so they end it even when they may give its Bot no work any more.
 */
async function endLook(context: Context, look: { botId: string; routineId: string }) {
  const { botId, routineId } = look;
  try {
    await removeRoutine(context, look);
  } catch (error) {
    if (!(error instanceof ORPCError && (error.code === "NOT_FOUND" || error.code === "GONE")))
      throw error;
    await lookDesk(context.db).forget(botId, routineId);
  }
}
