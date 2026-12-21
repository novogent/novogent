import { companyBot } from "../company/identity";
import { ChatBusy, NoSuchMessage, TopicTitleTaken } from "@novogent/hermes";
import { z } from "zod";

import { protectedProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import { topicIdSchema, topicSchema, topicTitleSchema } from "../schemas/topics";

const botInput = z.object({ botId: botIdSchema });
const topicInput = botInput.extend({ topic: topicIdSchema });
const ok = z.object({ ok: z.boolean() });
/** The title is the main chat's, or another topic of the Bot has it. */
const titleTaken = { TITLE_TAKEN: { status: 409 } } as const;

async function named<T>(write: () => Promise<T>, taken: () => Error): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof TopicTitleTaken) throw taken();
    throw error;
  }
}

/**
 * A Bot's topics: its conversations besides the Bot Chat, each a Hermes session of the Bot's
 * profile. The chat procedures of `bots` take a `topic` to act in one of them.
 */
export const topicsRouter = {
  /** The Bot's topics, pinned ones first, then the most recent; `archived` lists the archived ones. */
  list: protectedProcedure
    .input(botInput.extend({ archived: z.boolean().default(false) }))
    .output(z.array(topicSchema))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const topics = await companyBot(hub, input.botId).listTopics({ archived: input.archived });
      return topics.sort(
        (a, b) => Number(b.pinned) - Number(a.pinned) || (b.at ?? 0) - (a.at ?? 0),
      );
    }),

  /** Starts a topic; a title another topic has opens that topic instead. */
  create: protectedProcedure
    .input(botInput.extend({ title: topicTitleSchema.optional() }))
    .output(topicSchema)
    .errors(titleTaken)
    .handler(async ({ context, input, errors }) => {
      const bot = companyBot(await context.hermes(input.botId), input.botId);
      return named(
        () => bot.createTopic(input.title),
        () => errors.TITLE_TAKEN(),
      );
    }),

  /**
   * Continues the Bot Chat, or the topic `topic` names, in a new topic holding its messages up to
   * and including the stored row `rowId`; the chat keeps every message.
   */
  branch: protectedProcedure
    .input(botInput.extend({ topic: topicIdSchema.optional(), rowId: z.number().int().positive() }))
    .output(topicSchema)
    .errors({ NO_SUCH_MESSAGE: { status: 404 }, CHAT_BUSY: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const bot = companyBot(await context.hermes(input.botId), input.botId);
      try {
        return await bot.branchTopic(input.topic ?? null, input.rowId);
      } catch (error) {
        if (error instanceof NoSuchMessage) throw errors.NO_SUCH_MESSAGE();
        if (error instanceof ChatBusy) throw errors.CHAT_BUSY();
        throw error;
      }
    }),

  rename: protectedProcedure
    .input(topicInput.extend({ title: topicTitleSchema }))
    .output(ok)
    .errors(titleTaken)
    .handler(async ({ context, input, errors }) => {
      const bot = companyBot(await context.hermes(input.botId), input.botId);
      await named(
        () => bot.renameTopic(input.topic, input.title),
        () => errors.TITLE_TAKEN(),
      );
      return { ok: true };
    }),

  /** Archives a topic, or brings an archived one back; its history stays in Hermes either way. */
  archive: protectedProcedure
    .input(topicInput.extend({ archived: z.boolean() }))
    .output(ok)
    .handler(async ({ context, input }) => {
      await companyBot(await context.hermes(input.botId), input.botId).archiveTopic(
        input.topic,
        input.archived,
      );
      return { ok: true };
    }),

  pin: protectedProcedure
    .input(topicInput.extend({ pinned: z.boolean() }))
    .output(ok)
    .handler(async ({ context, input }) => {
      await companyBot(await context.hermes(input.botId), input.botId).pinTopic(
        input.topic,
        input.pinned,
      );
      return { ok: true };
    }),
};
