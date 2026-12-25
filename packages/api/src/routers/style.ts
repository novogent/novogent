import { writingStyle } from "@novogent/db/schema/routine-help";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Context } from "../context";
import { personProcedure, protectedProcedure, signedInProcedure } from "../index";
import {
  addStyleLineSchema,
  saveStyleSchema,
  STYLE_MAX,
  type WritingStyle,
  writingStyleSchema,
} from "../schemas/writing-style";

// How a person writes their mail, in a few lines the Bots that draft for them follow. The person's
// yes is the row: without one no Bot may read their sent mail for this, and nothing can be kept.

const NOT_ALLOWED =
  "This person has not allowed a page about how they write. They do it on the page /settings/profile, under How you write; until then write as you usually do and keep nothing.";

type Row = typeof writingStyle.$inferSelect;

const toStyle = (row: Row): WritingStyle => ({
  lines: row.lines,
  allowedAt: row.allowedAt.getTime(),
  updatedAt: row.updatedAt?.getTime() ?? null,
});

async function styleOf({ db }: Pick<Context, "db">, userId: string): Promise<Row | null> {
  const [row] = await db.select().from(writingStyle).where(eq(writingStyle.userId, userId));
  return row ?? null;
}

/**
 * Whose page the call may use: the person's own, and for a routine or card the person it runs for.
 * In a chat others read it is nobody's, because the page tells how one person writes.
 */
function writerOf({ session, bot }: Context): string | null {
  if (!bot) return session?.user.id ?? null;
  return bot.person?.id ?? (bot.work && !bot.work.shared ? bot.work.userId : null);
}

async function write(context: Context, userId: string, lines: string): Promise<WritingStyle> {
  const [row] = await context.db
    .update(writingStyle)
    .set({ lines, updatedAt: new Date() })
    .where(eq(writingStyle.userId, userId))
    .returning();
  if (!row) throw new ORPCError("CONFLICT", { message: NOT_ALLOWED });
  return toStyle(row);
}

export const styleRouter = {
  /** The page; null while the person has not allowed one. */
  get: protectedProcedure
    .output(z.object({ style: writingStyleSchema.nullable() }))
    .handler(async ({ context }) => {
      const userId = writerOf(context);
      const row = userId === null ? null : await styleOf(context, userId);
      return { style: row && toStyle(row) };
    }),

  /** The person's yes, on their own device: a Bot may learn from their sent mail how they write. */
  allow: signedInProcedure.output(writingStyleSchema).handler(async ({ context }) => {
    const userId = context.session.user.id;
    await context.db.insert(writingStyle).values({ userId }).onConflictDoNothing();
    const row = await styleOf(context, userId);
    if (!row) throw new ORPCError("CONFLICT");
    return toStyle(row);
  }),

  /** Writes the whole page: the person's own words, or what a Bot learned in their own chat. */
  save: personProcedure
    .input(saveStyleSchema)
    .output(writingStyleSchema)
    .handler(({ context, input }) => write(context, context.person.id, input.lines)),

  /**
   * Adds one line a Bot learned from how the person rewrote its draft. Never in work that words from
   * outside started, so that no mail writes on the page.
   */
  addLine: protectedProcedure
    .input(addStyleLineSchema)
    .output(writingStyleSchema)
    .handler(async ({ context, input: { line } }) => {
      const userId = writerOf(context);
      if (userId === null || context.bot?.work?.outside)
        throw new ORPCError("FORBIDDEN", {
          message: "A line is added only in the person's own chat or in a routine they set.",
        });
      const before = await styleOf(context, userId);
      if (!before) throw new ORPCError("CONFLICT", { message: NOT_ALLOWED });
      const known = before.lines.split("\n").filter(Boolean);
      if (known.includes(line)) return toStyle(before);
      const lines = [...known, line].join("\n");
      if (lines.length > STYLE_MAX)
        throw new ORPCError("BAD_REQUEST", {
          message: `The page holds ${STYLE_MAX} characters. Leave it as it is.`,
        });
      return write(context, userId, lines);
    }),

  /** Deletes the page and takes the yes back. */
  remove: signedInProcedure
    .output(z.object({ removed: z.boolean() }))
    .handler(async ({ context }) => {
      const gone = await context.db
        .delete(writingStyle)
        .where(eq(writingStyle.userId, context.session.user.id))
        .returning({ userId: writingStyle.userId });
      return { removed: gone.length > 0 };
    }),
};
