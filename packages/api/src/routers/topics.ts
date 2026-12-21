import { NoSuchTopic } from "@novogent/hermes";
import { z } from "zod";

import { BindingError } from "../company/bindings";
import { runChat } from "../company/chat-dispatch";
import { protectedProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import { topicIdSchema, topicSchema, topicTitleSchema } from "../schemas/topics";

const botInput = z.object({ botId: botIdSchema });
const topicInput = botInput.extend({ topic: topicIdSchema });
const ok = z.object({ ok: z.boolean() });
/** The title is the main chat's, or another topic of the Bot has it. */
const titleTaken = { TITLE_TAKEN: { status: 409 } } as const;

function changed(outcome: "OK" | "NO_SUCH_TOPIC") {
  if (outcome === "NO_SUCH_TOPIC") throw new NoSuchTopic();
  return { ok: true };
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
    .handler(async ({ context, input, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        { kind: "topic", action: { op: "list", archived: input.archived } },
        signal,
      );
      if (reply.kind !== "topic" || reply.result.op !== "list") throw new BindingError("mismatch");
      return reply.result.topics;
    }),

  /** Starts a topic; a title another topic has opens that topic instead. */
  create: protectedProcedure
    .input(botInput.extend({ title: topicTitleSchema.optional() }))
    .output(topicSchema)
    .errors(titleTaken)
    .handler(async ({ context, input, errors, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        { kind: "topic", action: { op: "create", title: input.title } },
        signal,
      );
      if (reply.kind !== "topic" || reply.result.op !== "create")
        throw new BindingError("mismatch");
      if (reply.result.outcome === "TITLE_TAKEN") throw errors.TITLE_TAKEN();
      return reply.result.outcome;
    }),

  /**
   * Continues the Bot Chat, or the topic `topic` names, in a new topic holding its messages up to
   * and including the stored row `rowId`; the chat keeps every message.
   */
  branch: protectedProcedure
    .input(botInput.extend({ topic: topicIdSchema.optional(), rowId: z.number().int().positive() }))
    .output(topicSchema)
    .errors({ NO_SUCH_MESSAGE: { status: 404 }, CHAT_BUSY: { status: 409 } })
    .handler(async ({ context, input, errors, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        { kind: "topic", action: { op: "branch", topic: input.topic, rowId: input.rowId } },
        signal,
      );
      if (reply.kind !== "topic" || reply.result.op !== "branch")
        throw new BindingError("mismatch");
      const { outcome } = reply.result;
      if (outcome === "NO_SUCH_MESSAGE") throw errors.NO_SUCH_MESSAGE();
      if (outcome === "CHAT_BUSY") throw errors.CHAT_BUSY();
      if (outcome === "NO_SUCH_TOPIC") throw new NoSuchTopic();
      return outcome;
    }),

  rename: protectedProcedure
    .input(topicInput.extend({ title: topicTitleSchema }))
    .output(ok)
    .errors(titleTaken)
    .handler(async ({ context, input, errors, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        { kind: "topic", action: { op: "rename", topic: input.topic, title: input.title } },
        signal,
      );
      if (reply.kind !== "topic" || reply.result.op !== "rename")
        throw new BindingError("mismatch");
      if (reply.result.outcome === "TITLE_TAKEN") throw errors.TITLE_TAKEN();
      return changed(reply.result.outcome);
    }),

  /** Archives a topic, or brings an archived one back; its history stays in Hermes either way. */
  archive: protectedProcedure
    .input(topicInput.extend({ archived: z.boolean() }))
    .output(ok)
    .handler(async ({ context, input, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        { kind: "topic", action: { op: "archive", topic: input.topic, archived: input.archived } },
        signal,
      );
      if (reply.kind !== "topic" || reply.result.op !== "archive")
        throw new BindingError("mismatch");
      return changed(reply.result.outcome);
    }),

  pin: protectedProcedure
    .input(topicInput.extend({ pinned: z.boolean() }))
    .output(ok)
    .handler(async ({ context, input, signal }) => {
      const reply = await runChat(
        context,
        input.botId,
        { kind: "topic", action: { op: "pin", topic: input.topic, pinned: input.pinned } },
        signal,
      );
      if (reply.kind !== "topic" || reply.result.op !== "pin") throw new BindingError("mismatch");
      return changed(reply.result.outcome);
    }),
};
