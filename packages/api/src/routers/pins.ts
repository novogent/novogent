import { activeBinding } from "../company/bindings";
import { user } from "@novogent/db/schema/auth";
import { chatPin } from "@novogent/db/schema/pins";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { personProcedure, protectedProcedure } from "../index";

import { chatPinSchema, PIN_TEXT_MAX, pinChatSchema, pinInputSchema } from "../schemas/pins";

/**
 * Messages pinned in a Bot's chats, each listed in its own chat (the Bot Chat or a topic). Hermes
 * keeps no pins, so they are Novogent's records, shared by every account as the chat itself is; the
 * newest pin comes first.
 */
const inChat = (input: z.infer<typeof pinChatSchema>) =>
  and(
    eq(chatPin.botId, input.botId),
    input.topic ? eq(chatPin.topic, input.topic) : isNull(chatPin.topic),
  );
export const pinsRouter = {
  list: protectedProcedure
    .input(pinChatSchema)
    .output(z.array(chatPinSchema))
    .handler(async ({ context, input }) => {
      const rows = await context.db
        .select({ pin: chatPin, name: user.name })
        .from(chatPin)
        .leftJoin(user, eq(user.id, chatPin.pinnedBy))
        .where(inChat(input))
        .orderBy(desc(chatPin.createdAt));
      return rows.map(({ pin, name }) => ({
        rowId: pin.rowId,
        role: pin.role,
        text: pin.text,
        at: pin.at?.getTime() ?? null,
        pinnedBy: name ?? null,
        pinnedAt: pin.createdAt.getTime(),
      }));
    }),

  /** Pins a message without asking; pinning one already pinned keeps the first pin. */
  add: personProcedure
    .input(pinInputSchema)
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context, input }) => {
      await activeBinding(context.db, input.botId);
      await context.db
        .insert(chatPin)
        .values({
          botId: input.botId,
          topic: input.topic ?? null,
          rowId: input.rowId,
          role: input.role,
          text: input.text.slice(0, PIN_TEXT_MAX),
          at: input.at === null ? null : new Date(input.at),
          pinnedBy: context.person.id,
        })
        .onConflictDoNothing();
      return { ok: true };
    }),

  remove: protectedProcedure
    .input(pinChatSchema.extend({ rowId: pinInputSchema.shape.rowId }))
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context, input }) => {
      await activeBinding(context.db, input.botId);
      await context.db.delete(chatPin).where(and(inChat(input), eq(chatPin.rowId, input.rowId)));
      return { ok: true };
    }),
};
