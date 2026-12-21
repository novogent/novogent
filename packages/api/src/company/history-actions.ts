import { ChatNotExported, NoSuchTopic, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { toHistoryItems, withDeliverables } from "../live/mapping";
import { profileNameSchema } from "../schemas/bots";
import {
  boardEventSchema,
  chatExportFormatSchema,
  historyItemSchema,
  historyPageSchema,
} from "../schemas/chat";
import { topicIdSchema } from "../schemas/topics";

export const historyFields = {
  history: {
    limit: z.number().int().min(1).max(500).default(100),
    cursor: z.string().max(4096).optional(),
  },
  export: { format: chatExportFormatSchema, redact: z.boolean() },
};

const topic = topicIdSchema.nullable();
export const historyAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("history"), topic, ...historyFields.history }),
  z.strictObject({ op: z.literal("export"), topic, ...historyFields.export }),
]);

// Only the company can resolve historical profile names and match steps to its decisions.
const [message, step, compaction] = historyItemSchema.options;
const boardEvent = boardEventSchema.strict().extend({ bot: profileNameSchema.optional() });
const storedItem = z.discriminatedUnion("kind", [
  message.strict().extend({
    teammate: profileNameSchema.optional(),
    board: z.array(boardEvent).optional(),
  }),
  step.strict().omit({ decision: true }),
  compaction.strict(),
]);
export const historyResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("history"),
    items: z.array(storedItem),
    cursor: historyPageSchema.shape.cursor,
    error: z.literal("NO_SUCH_TOPIC").optional(),
  }),
  z.strictObject({
    op: z.literal("export"),
    outcome: z
      .strictObject({ content: z.string() })
      .or(z.enum(["TOO_LARGE", "EMPTY", "NO_SUCH_TOPIC"])),
  }),
]);

export async function executeHistory(
  hub: HermesHub,
  profile: string,
  action: z.infer<typeof historyAction>,
): Promise<z.infer<typeof historyResult>> {
  const { op, topic } = action;
  const bot = hub.bot(profile);
  if (op === "history") {
    // The open chat attaches before the rest of the chat list.
    hub.prefer(profile);
    try {
      const page = await bot.history({
        limit: action.limit,
        topic,
        ...(action.cursor ? { cursor: action.cursor } : {}),
      });
      const items = await Promise.all(
        page.rows.flatMap(toHistoryItems).map((item) => withDeliverables(item, hub.install, bot)),
      );
      return { op, items, cursor: page.nextCursor };
    } catch (error) {
      if (error instanceof NoSuchTopic)
        return { op, items: [], cursor: null, error: "NO_SUCH_TOPIC" };
      throw error;
    }
  }
  try {
    const content = await bot.exportChat(topic, action.format, action.redact);
    return { op, outcome: { content } };
  } catch (error) {
    if (error instanceof NoSuchTopic) return { op, outcome: "NO_SUCH_TOPIC" };
    if (error instanceof ChatNotExported)
      return { op, outcome: error.reason === "too_large" ? "TOO_LARGE" : "EMPTY" };
    throw error;
  }
}
