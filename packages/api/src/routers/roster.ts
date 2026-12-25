import type { Access } from "../access/access";
import { companyRoster } from "../live/company-roster";
import { activeBinding, BindingError } from "../company/bindings";
import { rosterReaders, type CompanySource } from "../company/installations";
import { conversationFor } from "../company/conversations";
import { rosterOperation } from "../company/filing";
import { RemoteHome } from "../company/remote";
import { readTopicIcons } from "../company/topic-looks";
import {
  ProfileWriteConflict,
  ProfileWritesUnavailable,
  type ChatSearchHit,
  type PassageWriter,
} from "@novogent/hermes";
import { choosePrimary } from "@novogent/auth/bot-access";
import { BOT_CHAT, readConversations } from "@novogent/auth/conversations";
import { labelName, NoSuchTopic, personParts, readLabel } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { personProcedure, protectedProcedure, superadminProcedure } from "../index";
import { withTimeout } from "../live/roster";
import { changeSections } from "../live/sections";
import { botIdSchema } from "../schemas/bots";
import {
  CHAT_PASSAGES_MAX,
  ROSTER_SEARCH_MAX,
  rosterSearchInputSchema,
  rosterSearchSchema,
  sectionNameSchema,
  sectionSchema,
  sectionUndoSchema,
  type ChatMatch,
  type RosterSearchInput,
  type SnippetPart,
  type TopicMatch,
} from "../schemas/roster";
import { sectionIdSchema } from "../schemas/section-id";

const okSchema = z.object({ ok: z.boolean() });
const botIdsSchema = z.array(botIdSchema).max(1000);

/** Hermes's refusals of a section write, as the client's translated errors know them. */
async function sectionWrite<T>(
  context: CompanySource,
  run: Parameters<typeof changeSections<T>>[1],
): Promise<T> {
  try {
    return await changeSections(context, run);
  } catch (error) {
    if (error instanceof ProfileWritesUnavailable) {
      throw new ORPCError("NOT_IMPLEMENTED", { message: "This Hermes does not take sections." });
    }
    if (error instanceof ProfileWriteConflict) {
      throw new ORPCError("CONFLICT", { message: "Hermes did not keep the change." });
    }
    throw error;
  }
}

const FILE_REFERENCE = /@file:(?:`([^`]*)`?|"([^"]*)"?|'([^']*)'?|(\S+))/g;

/**
 * A found message without what Hermes wrote into it for the Bot: the text of its attached files goes
 * unless the find is in there, and a file's reference reads as its name.
 */
function withoutFileNotes(raw: string): string {
  const [words = "", ...files] = raw.split("--- Attached Context ---");
  const shown = files.length === 0 || words.includes(">>>") ? words : files.join(" ");
  return shown.replace(FILE_REFERENCE, (_match, ...values: (string | undefined)[]) => {
    const path = values.slice(0, 4).find((value) => value !== undefined) ?? "";
    return path.split("/").pop() ?? path;
  });
}

/** ">>>pine<<<apple…" as pieces, the searched words marked; Hermes's "..." edges read as "…". */
export function snippetParts(raw: string): SnippetPart[] {
  const flat = withoutFileNotes(raw)
    .replace(/\s+/g, " ")
    .replace(/^\.\.\.\s*/, "…")
    .replace(/\s*\.\.\.$/, "…")
    .trim();
  const parts: SnippetPart[] = [];
  const marks = />>>(.*?)<<</g;
  let at = 0;
  for (let match = marks.exec(flat); match; match = marks.exec(flat)) {
    if (match.index > at) parts.push({ text: flat.slice(at, match.index), match: false });
    if (match[1]) parts.push({ text: match[1], match: true });
    at = match.index + match[0].length;
  }
  if (at < flat.length) parts.push({ text: flat.slice(at).replace(/>>>|<<</g, ""), match: false });
  return parts;
}

const toMs = (seconds: number | null) => (seconds === null ? null : Math.round(seconds * 1000));

interface Reader {
  id: string;
  name: string;
}

/**
 * Whether the reader wrote it: by the person its submissions name, whatever they are called now,
 * and by its label when no submission names one. A note Hermes itself wrote into the chat has
 * neither, and is nobody's.
 */
function wroteIt(writer: PassageWriter | null, reader: Reader): boolean {
  if (!writer) return false;
  return writer.ids.length > 0
    ? writer.ids.every((id) => id === `person:${reader.id}`)
    : writer.name === labelName(reader.name);
}

/**
 * Who wrote a found message, and its words without the name label a person's message is stored
 * with. Somebody else's, in a chat several people share, starts with their name.
 */
export function foundWords(
  hit: Pick<ChatSearchHit, "role" | "snippet" | "writer">,
  reader: Reader,
): Pick<ChatMatch, "from" | "parts"> {
  if (hit.role === "assistant") return { from: "bot", parts: snippetParts(hit.snippet) };
  const name = hit.writer?.name;
  const said = personParts(hit.snippet);
  // The passage starts with the label only when it starts where the message does.
  const label = readLabel(said);
  const words = label && label.name.replace(/>>>|<<</g, "") === name ? label.text : said;
  if (wroteIt(hit.writer, reader)) return { from: "you", parts: snippetParts(words) };
  return { from: "unknown", parts: snippetParts(name ? `${name}: ${words}` : words) };
}

/**
 * The newest three of each chat. The plugin keeps three of every writer, so a filter by writer
 * still has its own to choose from.
 */
export function chatPassages(matches: readonly ChatMatch[]): ChatMatch[] {
  const kept = new Map<string, number>();
  return matches
    .toSorted((a, b) => (b.at ?? 0) - (a.at ?? 0))
    .filter(({ botId, topic }) => {
      const chat = `${botId}/${topic?.id ?? ""}`;
      const count = kept.get(chat) ?? 0;
      kept.set(chat, count + 1);
      return count < CHAT_PASSAGES_MAX;
    });
}

function toChatMatch(botId: string, hit: ChatSearchHit, reader: Reader): ChatMatch {
  return {
    botId,
    topic: hit.topic,
    ...foundWords(hit, reader),
    at: toMs(hit.at),
  };
}

/**
 * The finds from the person's own chats, each named as they know the chat. A topic nobody is
 * recorded for is looked at once more, because it can be from before anyone else came.
 */
async function ownHits<Hit extends { topic: ChatSearchHit["topic"] }>(
  source: CompanySource,
  botId: string,
  userId: string,
  mayAlone: boolean,
  hits: readonly Hit[],
): Promise<(Omit<Hit, "topic"> & Pick<ChatSearchHit, "topic">)[]> {
  const held = (await readConversations(source.db, userId)).get(botId);
  const own: (Omit<Hit, "topic"> & Pick<ChatSearchHit, "topic">)[] = [];
  for (const hit of hits) {
    const { topic } = hit;
    if (!topic) {
      if (mayAlone && held?.main === BOT_CHAT) own.push(hit);
    } else if (topic.id === held?.main) own.push({ ...hit, topic: null });
    else if (held?.shared.has(topic.id)) own.push(hit);
    else if (!mayAlone) continue;
    else if (held?.topics.has(topic.id))
      own.push({ ...hit, topic: { ...topic, title: held.topics.get(topic.id) ?? topic.title } });
    else {
      const known = await conversationFor(source, botId, userId, topic.id).catch(
        (error: unknown) => {
          if (error instanceof NoSuchTopic) return null;
          throw error;
        },
      );
      if (known) own.push(hit);
    }
  }
  return own;
}

async function searchRoster(
  context: CompanySource & { access: Access },
  { query, by, botId: only, after, before }: RosterSearchInput,
  signal?: AbortSignal,
) {
  const { person } = context.access;
  if (!person) return { topics: [], matches: [], partial: false };
  const { id: userId, name } = person;
  const action = {
    op: "search",
    query,
    ...(by ? { role: by === "me" ? ("user" as const) : ("assistant" as const) } : {}),
    ...(after === undefined ? {} : { after: after / 1000 }),
    ...(before === undefined ? {} : { before: before / 1000 }),
  } as const;
  const sources = await rosterReaders(context);
  const hits: ChatMatch[] = [];
  const topics: TopicMatch[] = [];
  let partial = false;
  const controller = new AbortController();
  const running = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  async function search(reader: (typeof sources)[number]) {
    const { home, bots } = await reader.read();
    const queue = bots
      .filter(({ botId }) => (!only || botId === only) && context.access.may(botId, "talk"))
      .values();
    const scan = async () => {
      for (const bot of queue) {
        running.throwIfAborted();
        try {
          const result =
            home instanceof RemoteHome
              ? await home.filing(bot, action, running)
              : await rosterOperation(home, bot.profile.name, action);
          if (
            result.op !== "search" ||
            (await activeBinding(context.db, bot.botId)).bindingId !== bot.bindingId
          )
            throw new BindingError("changed");
          const mayAlone = context.access.may(bot.botId, "message");
          const own = await ownHits(context, bot.botId, userId, mayAlone, result.hits);
          const titled = await ownHits(context, bot.botId, userId, mayAlone, result.topics);
          const icons = await readTopicIcons(
            context.db,
            bot.botId,
            titled.flatMap(({ topic }) => (topic ? [topic.id] : [])),
          );
          if (running.aborted) return;
          hits.push(
            ...own
              .map((hit) => toChatMatch(bot.botId, hit, { id: userId, name }))
              .filter(({ from }) => by !== "me" || from === "you"),
          );
          for (const { topic, archived, at } of titled) {
            const icon = topic && icons.get(topic.id);
            if (topic?.title)
              topics.push({
                botId: bot.botId,
                topic: { id: topic.id, title: topic.title, ...(icon ? { icon } : {}) },
                archived,
                at: toMs(at),
              });
          }
        } catch {
          partial = true;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, bots.length) }, scan));
  }
  const queue = sources.values();
  const worker = async () => {
    for (const reader of queue) {
      if (running.aborted) return;
      try {
        await search(reader);
      } catch {
        partial = true;
      }
    }
  };
  try {
    await withTimeout(
      Promise.all(Array.from({ length: Math.min(sources.length, 5) }, worker)),
      3500,
    );
  } catch {
    partial = true;
  } finally {
    controller.abort();
  }
  signal?.throwIfAborted();
  const latest = <Found extends { at: number | null }>(found: Found[]) =>
    found.sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, ROSTER_SEARCH_MAX);
  return { topics: latest(topics), matches: latest(chatPassages(hits)), partial };
}

export const rosterRouter = {
  /** Reads the Bots again now (after a Bot was made, or when the app comes back to the front). */
  refresh: protectedProcedure.output(okSchema).handler(async ({ context }) => {
    await companyRoster(context).refresh();
    return { ok: true };
  }),

  /**
   * Chooses the Bot the caller's own home opens on, among the Bots they may talk to; null leaves none
   * chosen. It changes nobody else's home and not the company's main Bot.
   */
  setPrimary: personProcedure
    .input(z.object({ botId: botIdSchema.nullable() }))
    .output(okSchema)
    .handler(async ({ context, input }) => {
      if (input.botId) context.access.require(input.botId, "message");
      await choosePrimary(context.db, context.person.id, input.botId);
      return { ok: true };
    }),

  /** Searches the caller's own chats with the Bots they may talk to; Bots are matched by name and role on the client. */
  search: protectedProcedure
    .input(rosterSearchInputSchema)
    .output(rosterSearchSchema)
    .handler(({ context, input, signal }) => searchRoster(context, input, signal)),

  sections: {
    /** A new section at the end of the list, with these Bots in it. */
    create: superadminProcedure
      .input(z.object({ name: sectionNameSchema, botIds: botIdsSchema.default([]) }))
      .output(sectionSchema)
      .handler(async ({ context, input }) => {
        return sectionWrite(context, (sections) =>
          sections.createSection(input.name, input.botIds),
        );
      }),

    rename: superadminProcedure
      .input(z.object({ id: sectionIdSchema, name: sectionNameSchema }))
      .output(okSchema)
      .handler(async ({ context, input }) => {
        await sectionWrite(context, (sections) => sections.renameSection(input.id, input.name));
        return { ok: true };
      }),

    /** Deletes a section without asking: its Bots go back to the top, and the answer undoes it. */
    remove: superadminProcedure
      .input(z.object({ id: sectionIdSchema }))
      .output(z.object({ undo: sectionUndoSchema.nullable() }))
      .handler(async ({ context, input }) => {
        return {
          undo: await sectionWrite(context, (sections) => sections.deleteSection(input.id)),
        };
      }),

    restore: superadminProcedure
      .input(sectionUndoSchema)
      .output(okSchema)
      .handler(async ({ context, input }) => {
        await sectionWrite(context, (sections) => sections.restoreSection(input));
        return { ok: true };
      }),

    /** Files Bots on a section, or takes them off any with `sectionId: null`. */
    file: superadminProcedure
      .input(z.object({ botIds: botIdsSchema.min(1), sectionId: sectionIdSchema.nullable() }))
      .output(okSchema)
      .handler(async ({ context, input }) => {
        const known = await sectionWrite(context, (sections) =>
          sections.fileBots(input.botIds, input.sectionId),
        );
        if (!known) throw new ORPCError("NOT_FOUND", { message: "No such section." });
        return { ok: true };
      }),
  },
};
