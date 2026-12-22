import { NoSuchTopic, titlesMatch } from "@novogent/hermes";
import { titleTopic } from "@novogent/auth/conversations";
import { z } from "zod";

import { BindingError } from "../company/bindings";
import { runChat } from "../company/chat-dispatch";
import {
  keepNewTopic,
  keepTopic,
  listTopicRows,
  ownTopics,
  requireTopic,
} from "../company/conversations";
import { protectedProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import { topicIdSchema, topicSchema, topicTitleSchema } from "../schemas/topics";

const botInput = z.object({ botId: botIdSchema });
const topicInput = botInput.extend({ topic: topicIdSchema });
const ok = z.object({ ok: z.boolean() });
/** The title is one a main chat is found by, or another of the person's topics has it. */
const titleTaken = { TITLE_TAKEN: { status: 409 } } as const;

function changed(outcome: "OK" | "NO_SUCH_TOPIC") {
  if (outcome === "NO_SUCH_TOPIC") throw new NoSuchTopic();
  return { ok: true };
}

/** Tries at a title Hermes gives a session for, when it keeps naming somebody else's. */
const CREATE_TRIES = 3;

/**
 * The caller's topics with a Bot: their conversations besides the main one, each a Hermes session of
 * the Bot's profile. Nobody else's is listed or named. The chat procedures of `bots` take a `topic` to act in one of them.
 */
export const topicsRouter = {
  /** The caller's topics, pinned ones first, then the most recent; `archived` lists the archived ones. */
  list: protectedProcedure
    .input(botInput.extend({ archived: z.boolean().default(false) }))
    .output(z.array(topicSchema))
    .handler(async ({ context, input, signal }) => {
      const { person } = context.access;
      if (!person) return [];
      const rows = await listTopicRows(context, input.botId, input.archived, signal);
      return ownTopics(context, input.botId, person.id, rows);
    }),

  /** Starts a topic; a title another of the caller's topics has opens that topic instead. */
  create: protectedProcedure
    .input(botInput.extend({ title: topicTitleSchema.optional() }))
    .output(topicSchema)
    .errors(titleTaken)
    .handler(async ({ context, input, errors, signal }) => {
      const { botId, title } = input;
      const { id: userId } = context.access.requirePerson();
      if (title !== undefined) {
        const rows = await listTopicRows(context, botId, false, signal);
        const same = (await ownTopics(context, botId, userId, rows)).find(
          (topic) => topic.title !== null && titlesMatch(topic.title, title),
        );
        if (same) return same;
      }
      for (let attempt = 0; attempt < CREATE_TRIES; attempt += 1) {
        const reply = await runChat(
          context,
          botId,
          { kind: "topic", action: { op: "create", title } },
          signal,
        );
        if (reply.kind !== "topic" || reply.result.op !== "create")
          throw new BindingError("mismatch");
        const { outcome } = reply.result;
        if (outcome === "TITLE_TAKEN") throw errors.TITLE_TAKEN();
        if (await keepTopic(context, { botId, userId }, outcome, title ?? null))
          return { ...outcome, title: title ?? outcome.title };
      }
      throw new BindingError("changed");
    }),

  /**
   * Continues the caller's main chat, or the topic `topic` names, in a new topic holding its messages up to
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
      const { id: userId } = context.access.requirePerson();
      await keepNewTopic(context, { botId: input.botId, userId }, outcome);
      return outcome;
    }),

  rename: protectedProcedure
    .input(topicInput.extend({ title: topicTitleSchema }))
    .output(ok)
    .errors(titleTaken)
    .handler(async ({ context, input, errors, signal }) => {
      const { botId, topic, title } = input;
      const { id: userId } = context.access.requirePerson();
      await requireTopic(context, botId, userId, topic);
      for (const archived of [false, true]) {
        const rows = await listTopicRows(context, botId, archived, signal);
        const own = await ownTopics(context, botId, userId, rows);
        if (own.some((row) => row.id !== topic && row.title && titlesMatch(row.title, title)))
          throw errors.TITLE_TAKEN();
      }
      const reply = await runChat(
        context,
        input.botId,
        { kind: "topic", action: { op: "rename", topic: input.topic, title: input.title } },
        signal,
      );
      if (reply.kind !== "topic" || reply.result.op !== "rename")
        throw new BindingError("mismatch");
      if (reply.result.outcome === "TITLE_TAKEN") throw errors.TITLE_TAKEN();
      const renamed = changed(reply.result.outcome);
      await titleTopic(context.db, { botId, session: topic }, title);
      return renamed;
    }),

  /** Archives a topic, or brings an archived one back; its history stays in Hermes either way. */
  archive: protectedProcedure
    .input(topicInput.extend({ archived: z.boolean() }))
    .output(ok)
    .handler(async ({ context, input, signal }) => {
      await requireTopic(context, input.botId, context.access.requirePerson().id, input.topic);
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
      await requireTopic(context, input.botId, context.access.requirePerson().id, input.topic);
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
