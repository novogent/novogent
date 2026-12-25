import { NoSuchTopic, titlesMatch } from "@novogent/hermes";
import { languages } from "@novogent/i18n/catalog";
import { ORPCError } from "@orpc/server";
import { holderOf, readConversationsWith, titleTopic } from "@novogent/auth/conversations";
import { readSharedOne } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { z } from "zod";

import { onOwnDevice } from "../access/own-device";
import { carryOnDesk } from "../carry-on/start";
import { BindingError } from "../company/bindings";
import { runChat } from "../company/chat-dispatch";
import {
  keepNewTopic,
  keepTopic,
  listTopicRows,
  requireTopic,
  topicsFor,
} from "../company/conversations";
import { openShared, PersonNotAllowed, toAudience } from "../company/shared";
import { iconList } from "../company/icon-list";
import { iconMask } from "../company/page-styles";
import { markBack, withQuiet } from "../company/quiet-marks";
import { withLooks, writeTopicIcon, writeTopicOrder } from "../company/topic-looks";
import { deleteTopic, TopicAtWork } from "../company/trash";
import { protectedProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import { iconListSchema, iconNameSchema } from "../schemas/icons";
import { pickedPeopleSchema } from "../schemas/shared";
import { topicIdSchema, topicSchema, topicTitleSchema, type Topic } from "../schemas/topics";

const botInput = z.object({ botId: botIdSchema });
const topicInput = botInput.extend({ topic: topicIdSchema });
const ok = z.object({ ok: z.boolean() });
/** The title is one a main chat is found by, or another of the person's topics has it. */
const titleTaken = { TITLE_TAKEN: { status: 409 } } as const;

function changed(outcome: "OK" | "NO_SUCH_TOPIC") {
  if (outcome === "NO_SUCH_TOPIC") throw new NoSuchTopic();
  return { ok: true };
}

/** Whether nothing was ever said in the topic and it is nobody's, so it can be anybody's new one. */
const isUnused = async (db: Database, botId: string, topic: Topic): Promise<boolean> =>
  topic.messages === 0 &&
  (await holderOf(db, botId, topic.id)) === null &&
  (await readSharedOne(db, topic.id)) === null;

/** Tries at a title Hermes gives a session for, when it keeps naming somebody else's. */
const CREATE_TRIES = 3;

/**
 * The caller's topics with a Bot: their conversations besides the main one, and those they take part
 * in with others, each a Hermes session of the Bot's profile. Nobody else's is listed or named. The chat procedures of `bots` take a `topic` to act in one of them.
 */
export const topicsRouter = {
  /** The caller's topics, pinned ones first in their own order, then the most recent; `archived` lists the archived ones. */
  list: protectedProcedure
    .input(botInput.extend({ archived: z.boolean().default(false) }))
    .output(z.array(topicSchema))
    .handler(async ({ context, input, signal }) => {
      const { person } = context.access;
      if (!person) return [];
      const { botId, archived } = input;
      const rows = await listTopicRows(context, botId, archived, signal);
      const own = await topicsFor(context, botId, rows);
      const told = archived ? await withQuiet(context.db, botId, own) : own;
      return withLooks(context.db, { userId: person.id, botId }, told);
    }),

  /**
   * Starts a topic; a title another of the caller's own topics has opens that topic instead. With
   * `people` it is a new conversation they all read, and with `everyone` one that whoever may share
   * the Bot reads, now or later. A person's own topic never gets readers.
   */
  create: protectedProcedure
    .input(
      botInput.extend({
        title: topicTitleSchema.optional(),
        people: pickedPeopleSchema.min(1).optional(),
        everyone: z.literal(true).optional(),
      }),
    )
    .output(topicSchema)
    .errors({ ...titleTaken, PERSON_NOT_ALLOWED: { status: 409 } })
    .handler(async ({ context, input, errors, signal }) => {
      const { botId, title } = input;
      const people = input.everyone ? "everyone" : input.people;
      const { id: userId } = context.access.requirePerson();
      context.access.require(botId, people ? "share" : "message");
      if (title !== undefined && !people) {
        const rows = await listTopicRows(context, botId, false, signal);
        const same = (await topicsFor(context, botId, rows)).find(
          (topic) => !topic.audience && topic.title !== null && titlesMatch(topic.title, title),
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
        if (people) {
          // A titled create opens a session that holds the title already, whoever made that one.
          if (!(await isUnused(context.db, botId, outcome))) continue;
          await openShared(context.db, context.actor, {
            id: outcome.id,
            kind: "topic",
            createdBy: userId,
            botIds: [botId],
            people,
          }).catch((error: unknown) => {
            throw error instanceof PersonNotAllowed ? errors.PERSON_NOT_ALLOWED() : error;
          });
          const opened = await readSharedOne(context.db, outcome.id);
          return { ...outcome, ...(opened ? { audience: toAudience(opened) } : {}) };
        }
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
      // The branch is the caller's own conversation, whoever read the one it comes from.
      context.access.require(input.botId, "message");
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
      await requireTopic(context, botId, topic);
      for (const archived of [false, true]) {
        const rows = await listTopicRows(context, botId, archived, signal);
        const own = await topicsFor(context, botId, rows);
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
      await requireTopic(context, input.botId, input.topic);
      const reply = await runChat(
        context,
        input.botId,
        { kind: "topic", action: { op: "archive", topic: input.topic, archived: input.archived } },
        signal,
      );
      if (reply.kind !== "topic" || reply.result.op !== "archive")
        throw new BindingError("mismatch");
      const done = changed(reply.result.outcome);
      if (!input.archived) await markBack(context.db, { botId: input.botId, topic: input.topic });
      return done;
    }),

  /**
   * Deletes a topic, archived or not, for everyone who reads it. For 30 days `trash.restore` brings
   * it back; `trash` is null for one nothing was said in, which goes for good at once. A Bot never
   * deletes a person's conversation for them. One the Bot works in is refused, and a main chat is no
   * topic.
   */
  remove: protectedProcedure
    .use(onOwnDevice("/bots/$botId", { also: "You can archive the topic instead." }))
    .input(topicInput)
    .output(ok.extend({ trash: z.uuid().nullable() }))
    .errors({ CHAT_BUSY: { status: 409 } })
    .handler(async ({ context, input, errors, signal }) => {
      const { botId, topic } = input;
      const { id: userId } = context.access.requirePerson();
      await requireTopic(context, botId, topic);
      const rows = [
        ...(await listTopicRows(context, botId, false, signal)),
        ...(await listTopicRows(context, botId, true, signal)),
      ].filter(({ id }) => id === topic);
      const [row] = await topicsFor(context, botId, rows);
      if (!row) throw new NoSuchTopic(topic);
      const id = await deleteTopic(context, userId, botId, row).catch((error: unknown) => {
        throw error instanceof TopicAtWork ? errors.CHAT_BUSY() : error;
      });
      await carryOnDesk(context).removed({ botId, topic });
      return { ok: true, trash: id };
    }),

  pin: protectedProcedure
    .input(topicInput.extend({ pinned: z.boolean() }))
    .output(ok)
    .handler(async ({ context, input, signal }) => {
      await requireTopic(context, input.botId, input.topic);
      const reply = await runChat(
        context,
        input.botId,
        { kind: "topic", action: { op: "pin", topic: input.topic, pinned: input.pinned } },
        signal,
      );
      if (reply.kind !== "topic" || reply.result.op !== "pin") throw new BindingError("mismatch");
      return changed(reply.result.outcome);
    }),

  /** The icons a topic can wear, by category, each with its words in `language`. */
  icons: protectedProcedure
    .input(z.object({ language: z.enum(languages) }))
    .output(iconListSchema)
    .handler(({ input }) => iconList(input.language)),

  /** Gives a topic an icon everyone who reads it sees; null takes it away. */
  setIcon: protectedProcedure
    .input(topicInput.extend({ icon: iconNameSchema.nullable() }))
    .output(ok)
    .handler(async ({ context, input }) => {
      const { botId, topic, icon } = input;
      if (icon !== null && !iconMask(icon))
        throw new ORPCError("BAD_REQUEST", { message: "No icon has this name." });
      await requireTopic(context, botId, topic);
      await writeTopicIcon(context.db, { botId, topic }, icon);
      return { ok: true };
    }),

  /** Keeps the caller's own order of the Bot's pinned topics; what is not theirs is left out. */
  order: protectedProcedure
    .input(botInput.extend({ topics: z.array(topicIdSchema).max(500) }))
    .output(ok)
    .handler(async ({ context, input }) => {
      const { id: userId } = context.access.requirePerson();
      const held = await readConversationsWith(context.db, userId, input.botId);
      const own = [...new Set(input.topics)].filter(
        (topic) => held.topics.has(topic) || held.shared.has(topic),
      );
      await writeTopicOrder(context.db, { userId, botId: input.botId }, own);
      return { ok: true };
    }),
};
