import {
  ChatBusy,
  NoSuchMessage,
  NoSuchTopic,
  PERSON_CHAT_TITLE,
  TopicTitleTaken,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import { topicIdSchema, topicSchema, topicTitleSchema } from "../schemas/topics";

/** The verified profile selects the session store. A topic ID has meaning only within it. */
export const topicAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list"), archived: z.boolean() }),
  z.strictObject({ op: z.literal("create"), title: topicTitleSchema.optional() }),
  /** Finds or makes a person's own main conversation, which Hermes knows by its title. */
  z.strictObject({ op: z.literal("person"), title: z.string().regex(PERSON_CHAT_TITLE) }),
  z.strictObject({
    op: z.literal("branch"),
    topic: topicIdSchema.optional(),
    rowId: z.number().int().positive(),
  }),
  z.strictObject({ op: z.literal("rename"), topic: topicIdSchema, title: topicTitleSchema }),
  z.strictObject({ op: z.literal("archive"), topic: topicIdSchema, archived: z.boolean() }),
  z.strictObject({ op: z.literal("pin"), topic: topicIdSchema, pinned: z.boolean() }),
  z.strictObject({ op: z.literal("delete"), topic: topicIdSchema }),
]);

const topic = topicSchema.strict();
const changed = z.enum(["OK", "NO_SUCH_TOPIC"]);
export const topicResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list"), topics: z.array(topic) }),
  z.strictObject({ op: z.literal("create"), outcome: topic.or(z.literal("TITLE_TAKEN")) }),
  z.strictObject({ op: z.literal("person"), session: topicIdSchema }),
  z.strictObject({
    op: z.literal("branch"),
    outcome: topic.or(z.enum(["NO_SUCH_MESSAGE", "CHAT_BUSY", "NO_SUCH_TOPIC"])),
  }),
  z.strictObject({ op: z.literal("rename"), outcome: changed.or(z.literal("TITLE_TAKEN")) }),
  z.strictObject({ op: z.literal("archive"), outcome: changed }),
  z.strictObject({ op: z.literal("pin"), outcome: changed }),
  z.strictObject({ op: z.literal("delete"), outcome: changed.or(z.literal("CHAT_BUSY")) }),
]);

export async function executeTopic(
  hub: HermesHub,
  profile: string,
  action: z.infer<typeof topicAction>,
): Promise<z.infer<typeof topicResult>> {
  const bot = hub.bot(profile);
  const { op } = action;
  try {
    switch (op) {
      case "list": {
        const topics = await bot.listTopics({ archived: action.archived });
        topics.sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.at ?? 0) - (a.at ?? 0));
        return { op, topics };
      }
      case "create":
        return { op, outcome: await bot.createTopic(action.title) };
      case "person":
        return { op, session: await bot.personChat(action.title) };
      case "branch":
        return { op, outcome: await bot.branchTopic(action.topic ?? null, action.rowId) };
      case "rename":
        await bot.renameTopic(action.topic, action.title);
        return { op, outcome: "OK" };
      case "archive":
        await bot.archiveTopic(action.topic, action.archived);
        return { op, outcome: "OK" };
      case "pin":
        await bot.pinTopic(action.topic, action.pinned);
        return { op, outcome: "OK" };
      case "delete":
        await bot.deleteTopic(action.topic);
        return { op, outcome: "OK" };
    }
  } catch (error) {
    if (error instanceof TopicTitleTaken && (op === "create" || op === "rename"))
      return { op, outcome: "TITLE_TAKEN" };
    if (op === "branch" && error instanceof NoSuchMessage)
      return { op, outcome: "NO_SUCH_MESSAGE" };
    if ((op === "branch" || op === "delete") && error instanceof ChatBusy)
      return { op, outcome: "CHAT_BUSY" };
    if (error instanceof NoSuchTopic && op !== "list" && op !== "create" && op !== "person")
      return { op, outcome: "NO_SUCH_TOPIC" };
    throw error;
  }
}
