import { writingStyle } from "@novogent/db/schema/routine-help";
import { learnedWriting } from "@novogent/db/schema/sent-mail";
import { ORPCError } from "@orpc/server";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";

import {
  addLearnedLine,
  claimOffer,
  declineLearning,
  forgetLearning,
  hasOwnMailbox,
  learningOf,
  mailboxesFor,
  ownMailbox,
  startReading,
  styleFor,
  writingPage,
} from "../company/sent-mail";
import { runSentMailAction } from "../company/ability-dispatch";
import type { Context } from "../context";
import { personProcedure, protectedProcedure, signedInProcedure } from "../index";
import {
  addStyleLineSchema,
  keepAllLearnedSchema,
  keepLearnedSchema,
  learnedIdSchema,
  learnInputSchema,
  learnResultSchema,
  mailboxesSchema,
  mailboxInputSchema,
  mailboxLabelsSchema,
  readStyleSchema,
  saveStyleSchema,
  STYLE_LINE_MAX,
  writingPageSchema,
  writingStyleSchema,
} from "../schemas/writing-style";

// How a person writes and answers, which the Bots that draft for them follow: their own words, and
// what they kept of what was learned from mail they sent. Everything that reads their mailbox or
// decides what stays is theirs alone, on their own device.

const NOT_ALLOWED =
  "This person has not allowed learning from their mail, or took it back. They start it themselves on the page /settings/writing. Keep nothing, and write as you usually do.";

const OFFER =
  "Nobody asked this person yet whether you may learn how they answer. Ask once now, in one or two sentences: Novogent can read 30 of the conversations they answered, which they pick with a label or a search, and they check everything it learned. Say that your model service reads those mails. They start it on the page /settings/writing; never read sent mail for this yourself. When they say not now, run the action style.decline.";

/**
 * Whose page the call may use: the person's own, and for a routine or card the person it runs for.
 * In a chat others read it is nobody's, because the page tells how one person writes.
 */
function writerOf({ session, bot }: Context): string | null {
  if (!bot) return session?.user.id ?? null;
  return bot.person?.id ?? (bot.work && !bot.work.shared ? bot.work.userId : null);
}

/** Whether to ask the person now: once, in their own chat, when the Bot reaches their mailbox. */
async function offerIn({ db, bot }: Context): Promise<boolean> {
  if (!bot?.person || bot.work) return false;
  const userId = bot.person.id;
  if (await learningOf(db, userId)) return false;
  return (await hasOwnMailbox(db, bot.profile, userId)) && (await claimOffer(db, userId));
}

const ok = z.object({ ok: z.literal(true) });
const done = { ok: true as const };

export const styleRouter = {
  /** What a Bot that drafts for the person follows; empty while there is nothing. */
  get: protectedProcedure
    .input(readStyleSchema)
    .output(writingStyleSchema)
    .handler(async ({ context, input }) => {
      const userId = writerOf(context);
      if (userId === null) return { lines: "", answers: [], moreAnswers: 0, rules: [] };
      const style = await styleFor(context.db, userId, input.about);
      return (await offerIn(context)) ? { ...style, offer: OFFER } : style;
    }),

  /** The person's page: their own words, how the learning stands and all it learned. */
  page: signedInProcedure
    .output(writingPageSchema)
    .handler(({ context }) => writingPage(context, context.session.user.id)),

  /** Writes the person's own words. */
  save: signedInProcedure
    .input(saveStyleSchema)
    .output(ok)
    .handler(async ({ context, input: { lines } }) => {
      const userId = context.session.user.id;
      const set = { lines, updatedAt: new Date() };
      await context.db
        .insert(writingStyle)
        .values({ userId, ...set })
        .onConflictDoUpdate({ target: writingStyle.userId, set });
      return done;
    }),

  /** The mailboxes the caller's Bots reach, and which of them the caller signed in to. */
  mailboxes: signedInProcedure
    .output(mailboxesSchema)
    .handler(({ context, signal }) => mailboxesFor(context, context.session.user.id, signal)),

  /** The labels of the caller's own mailbox, to pick the conversations by. */
  labels: signedInProcedure
    .input(mailboxInputSchema)
    .output(mailboxLabelsSchema)
    .handler(async ({ context, input }) => {
      const mailbox = await ownMailbox(context, context.session.user.id, input);
      if (!mailbox) throw new ORPCError("NOT_FOUND");
      const { alias } = mailbox;
      const { value } = await runSentMailAction(context, input.botId, { op: "labels", alias });
      return value;
    }),

  /** The person's yes: reads up to 30 of the conversations they chose, then stops for them. */
  learn: signedInProcedure
    .input(learnInputSchema)
    .output(learnResultSchema)
    .handler(async ({ context, input }) => ({
      refused: await startReading(context, context.session.user.id, input),
    })),

  /** Reads the next 30 of the same choice, within the limit of all readings together. */
  learnMore: signedInProcedure.output(learnResultSchema).handler(async ({ context }) => {
    const userId = context.session.user.id;
    const row = await learningOf(context.db, userId);
    if (!row?.allowedAt || !row.botId || !row.accountId || !row.scope)
      throw new ORPCError("NOT_FOUND");
    const { botId, accountId, scope } = row;
    return { refused: await startReading(context, userId, { botId, accountId, scope }) };
  }),

  /** Keeps one thing that was learned, in the person's words when they changed it. */
  keep: signedInProcedure
    .input(keepLearnedSchema)
    .output(ok)
    .handler(async ({ context, input: { id, question, text } }) => {
      const mine = and(
        eq(learnedWriting.id, id),
        eq(learnedWriting.userId, context.session.user.id),
      );
      const [item] = await context.db.select().from(learnedWriting).where(mine);
      if (!item) throw new ORPCError("NOT_FOUND");
      // A tone line is one line of the page Bots read, whatever was typed.
      const words =
        text && item.kind === "tone" ? text.split(/\s+/).join(" ").slice(0, STYLE_LINE_MAX) : text;
      await context.db
        .update(learnedWriting)
        .set({
          kept: true,
          ...(words ? { text: words } : {}),
          ...(question && item.kind === "answer" ? { question } : {}),
        })
        .where(mine);
      return done;
    }),

  /** Keeps the lines and answers the person saw. A rule is their decision, so each waits for its own press. */
  keepAll: signedInProcedure
    .input(keepAllLearnedSchema)
    .output(ok)
    .handler(async ({ context, input: { ids } }) => {
      await context.db
        .update(learnedWriting)
        .set({ kept: true })
        .where(
          and(
            eq(learnedWriting.userId, context.session.user.id),
            inArray(learnedWriting.id, ids),
            ne(learnedWriting.kind, "rule"),
          ),
        );
      return done;
    }),

  /** Deletes one thing that was learned. */
  drop: signedInProcedure
    .input(learnedIdSchema)
    .output(ok)
    .handler(async ({ context, input: { id } }) => {
      await context.db
        .delete(learnedWriting)
        .where(and(eq(learnedWriting.id, id), eq(learnedWriting.userId, context.session.user.id)));
      return done;
    }),

  /** Keeps that the person said not now, so nobody asks again. The page stays open to them. */
  decline: personProcedure.output(ok).handler(async ({ context }) => {
    await declineLearning(context.db, context.person.id);
    return done;
  }),

  /** Deletes everything that came from the person's mail and takes their yes back. */
  forget: signedInProcedure.output(ok).handler(async ({ context }) => {
    await forgetLearning(context, context.session.user.id);
    return done;
  }),

  /**
   * Adds one line a Bot learned from how the person rewrote its draft. Never in work that words from
   * outside started, so that no mail writes on the page.
   */
  addLine: protectedProcedure
    .input(addStyleLineSchema)
    .output(z.object({ added: z.literal(true) }))
    .handler(async ({ context, input: { line } }) => {
      const userId = writerOf(context);
      if (userId === null || context.bot?.work?.outside)
        throw new ORPCError("FORBIDDEN", {
          message: "A line is added only in the person's own chat or in a routine they set.",
        });
      const outcome = await addLearnedLine(context.db, userId, line);
      if (outcome === "notAllowed") throw new ORPCError("CONFLICT", { message: NOT_ALLOWED });
      if (outcome === "full")
        throw new ORPCError("BAD_REQUEST", { message: "The page is full. Leave it as it is." });
      return { added: true as const };
    }),
};
