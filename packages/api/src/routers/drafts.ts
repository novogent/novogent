import { chatDraft } from "@novogent/db/schema/drafts";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { signedInProcedure } from "../index";
import { draftChatSchema, draftSchema, saveDraftSchema } from "../schemas/drafts";

/**
 * A person's unsent messages, so that one begun on a device is there on the next. Only their own
 * sign-in reads or writes them; a Bot never sees what was not sent.
 */
export const draftsRouter = {
  get: signedInProcedure
    .input(z.object({ chat: draftChatSchema }))
    .output(draftSchema.nullable())
    .handler(async ({ context, input }) => {
      const [row] = await context.db
        .select()
        .from(chatDraft)
        .where(and(eq(chatDraft.userId, context.session.user.id), eq(chatDraft.chat, input.chat)));
      if (!row) return null;
      const quotes = draftSchema.shape.quotes.parse(row.quotes);
      return { text: row.text, quotes, version: row.savedAt.getTime() };
    }),

  /** Keeps the text as it stands now and answers with its version, or null once it is empty. */
  save: signedInProcedure
    .input(saveDraftSchema)
    .output(z.object({ version: z.number().int().nullable() }))
    .handler(async ({ context, input: { chat, text, quotes } }) => {
      const userId = context.session.user.id;
      if (!text.trim() && !quotes.length) {
        await context.db
          .delete(chatDraft)
          .where(and(eq(chatDraft.userId, userId), eq(chatDraft.chat, chat)));
        return { version: null };
      }
      const [row] = await context.db
        .insert(chatDraft)
        .values({ userId, chat, text, quotes, savedAt: new Date() })
        .onConflictDoUpdate({
          target: [chatDraft.userId, chatDraft.chat],
          // Two saves within one millisecond still get two versions.
          set: { text, quotes, savedAt: sql`max(${chatDraft.savedAt} + 1, ${Date.now()})` },
        })
        .returning({ savedAt: chatDraft.savedAt });
      return { version: row?.savedAt.getTime() ?? null };
    }),
};
