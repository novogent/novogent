import { ORPCError } from "@orpc/server";
import { z } from "zod";

import type { Access } from "../access/access";
import { runRoutineAction } from "../company/ability-dispatch";
import { companyZone } from "../company/clock";
import { ToolRefusal } from "../company/desk";
import { reviewOf } from "../company/reports";
import { offerDesk, type OfferRow } from "../company/routine-offers";
import type { Context } from "../context";
import { protectedProcedure, signedInProcedure } from "../index";
import {
  offerRoutineSchema,
  routineOfferIdSchema,
  routineOfferListSchema,
  routineOfferSchema,
  setUpOfferedSchema,
  type RoutineOffer,
} from "../schemas/routine-offers";
import { whenSchema } from "../schemas/routines";
import { change, removeRoutine } from "./routines";

// Routines Bots suggest (ADR-024): a Bot offers one, and only a person on their own device sets it
// up, with their own rights. Rung 1 keeps the routine, as a Hermes cron job.

/**
 * Who sees what a Bot suggests: the person whose chat or routine it came up in. Only the weekly
 * review, which reads finished cards, speaks to everyone who may give the Bot work.
 */
async function readerOf(context: Context): Promise<string | null> {
  const { bot } = context;
  if (!bot)
    throw new ORPCError("FORBIDDEN", { message: "Only a Bot suggests a routine; create yours." });
  if (bot.work?.outside)
    throw new ORPCError("FORBIDDEN", {
      message: "Words from outside started this work, so it suggests no routine.",
    });
  if (bot.run?.kind === "routine") {
    const found = await runRoutineAction(context, bot.profile, {
      op: "get",
      routineId: bot.run.id,
    });
    if (found.op === "get" && reviewOf(found.value.job) === "weekly_review") return null;
  }
  const reader = bot.person?.id ?? bot.work?.userId;
  if (!reader) throw new ORPCError("FORBIDDEN", { message: "Nobody is there to suggest it to." });
  return reader;
}

/** Whoever may give the Bot work sees its suggestions; one from a person's own chat only they do. */
const seesOffer = (access: Access, row: OfferRow, reader: string | null) =>
  access.may(row.botId, "assign") && (row.forUser === null || row.forUser === reader);

/** Whose own suggestions the call may read; in a chat others read, and in a run, nobody's. */
const ownOf = ({ session, bot }: Context): string | null =>
  bot ? (bot.person?.id ?? null) : (session?.user.id ?? null);

function toOffer(row: OfferRow): RoutineOffer | null {
  const when = whenSchema.safeParse(row.when);
  return when.success
    ? {
        id: row.id,
        botId: row.botId,
        name: row.name,
        why: row.why,
        instruction: row.instruction,
        schedule: when.data,
        timezone: row.timezone,
        accounts: row.accounts,
        sends: row.sends,
        own: row.forUser !== null,
        at: row.createdAt.getTime(),
      }
    : null;
}

const gone = () => new ORPCError("NOT_FOUND", { message: "No such suggestion." });

export const routineOffersRouter = {
  /** The suggestions that wait for the caller, and for a Bot the names people refused. */
  list: protectedProcedure.output(routineOfferListSchema).handler(async ({ context }) => {
    const own = ownOf(context);
    const rows = await offerDesk(context.db).all((row) => seesOffer(context.access, row, own));
    return {
      offers: rows.filter(({ state }) => state === "open").flatMap((row) => toOffer(row) ?? []),
      declined: rows.filter(({ state }) => state === "declined").map(({ name }) => name),
    };
  }),

  /** A Bot suggests a routine, as a card a person answers with one press. It sets up nothing. */
  offer: protectedProcedure
    .input(offerRoutineSchema)
    .output(routineOfferSchema.pick({ id: true, name: true }))
    .handler(async ({ context, input }) => {
      const forUser = await readerOf(context);
      const botId = input.botId ?? context.actor.id;
      context.access.require(botId, "assign");
      try {
        const { id, name } = await offerDesk(context.db).offer(botId, forUser, input);
        return { id, name };
      } catch (error) {
        if (error instanceof ToolRefusal)
          throw new ORPCError("CONFLICT", { message: error.message, cause: error });
        throw error;
      }
    }),

  /**
   * Sets up a suggested routine for the person who presses. One that writes to somebody is made
   * turned off, for its trial.
   */
  setUp: signedInProcedure
    .input(z.object({ id: routineOfferIdSchema }))
    .output(setUpOfferedSchema)
    .errors({ ROUTINE_REFUSED: { status: 422, data: z.object({ reason: z.string() }) } })
    .handler(async ({ context, input: { id }, signal }) => {
      const desk = offerDesk(context.db);
      const userId = context.session.user.id;
      const row = await desk.one(id);
      if (!row || !seesOffer(context.access, row, userId)) throw gone();
      const { botId, name, instruction, sends } = row;
      const when = whenSchema.parse(row.when);
      if (!(await desk.settle(id, "open", "set_up", userId))) throw gone();
      try {
        const timezone = row.timezone ?? (await companyZone(context.db));
        const made = await change(
          context,
          botId,
          {
            op: "create",
            name,
            from: { kind: "own", instruction },
            when,
            timezone,
            channels: [],
            result: "card",
          },
          signal,
        );
        const routine = { botId, routineId: made.id };
        if (sends)
          try {
            await change(context, botId, { op: "setOn", routineId: made.id, on: false }, signal);
          } catch (error) {
            // It must not send before anybody saw what it would write.
            await removeRoutine(context, routine).catch(() => undefined);
            throw error;
          }
        await desk.madeInto(id, made.id);
        return { ...routine, trial: sends };
      } catch (error) {
        await desk.settle(id, "set_up", "open", null);
        throw error;
      }
    }),

  /** Refuses a suggestion for good, or takes that back. */
  decline: signedInProcedure
    .input(z.object({ id: routineOfferIdSchema, declined: z.boolean().default(true) }))
    .output(z.object({ declined: z.boolean() }))
    .handler(async ({ context, input: { id, declined } }) => {
      const desk = offerDesk(context.db);
      const userId = context.session.user.id;
      const row = await desk.one(id);
      if (!row || !seesOffer(context.access, row, userId)) throw gone();
      const moved = declined
        ? await desk.settle(id, "open", "declined", userId)
        : await desk.settle(id, "declined", "open", null);
      if (!moved) throw gone();
      return { declined };
    }),
};
