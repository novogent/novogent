import type { Database } from "@novogent/db";
import { NoSuchBot, unlabelled } from "@novogent/hermes";
import {
  MemoryRefusal,
  MemoryUnavailable,
  memoryKey,
  parseMemoryKey,
  refOfPeer,
  type CallSession,
  type TurnAuthor,
} from "@novogent/memory";
import { z } from "zod";

import { ToolRefusal } from "../company/desk";
import { botIdOf } from "../company/identity";
import type { Context } from "../context";
import { readNote } from "../lookout/mark";
import { botSession, memoryOf, verifyMemoryTarget } from "./runtime";
import { recordMemoryWrite } from "./writes";

// What Novogent's memory provider and the Bots' memory tools ask the server (ADR-026). The provider
// calls `/plugin/memory/<op>` around each turn, and the tools arrive through the company channel's
// tool route; both carry the channel's token and the calling profile.

/** Where the provider calls; its token check is the tool channel's. */
export const MEMORY_ROUTE = "/plugin/memory/:op";

// A turn from a messaging platform may name its writer without an id; it is kept under the name.
const authorSchema = z
  .object({
    id: z.string().min(1).max(200).nullish(),
    name: z.string().max(200).nullish(),
    is_bot: z.boolean().nullish(),
  })
  .nullish()
  .transform((author): TurnAuthor | null => {
    const id = author?.id ?? (author?.name ? `name:${author.name}` : null);
    return id ? { id, name: author?.name ?? null, is_bot: author?.is_bot ?? null } : null;
  });
const titleSchema = z.string().max(300).nullish();

/** The provider's calls around a turn, each with its arguments. */
export const memoryOp = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("cards"),
    args: z.object({ session_title: titleSchema, platform: z.string().max(60).nullish() }),
  }),
  z.object({
    op: z.literal("recall"),
    args: z.object({
      query: z.string().max(20_000),
      session_title: titleSchema,
      author: authorSchema,
    }),
  }),
  z.object({
    op: z.literal("turn"),
    args: z.object({
      session_title: titleSchema,
      platform: z.string().max(60).nullish(),
      author: authorSchema,
      user: z.string().max(200_000),
      assistant: z.string().max(200_000),
    }),
  }),
  z.object({
    op: z.literal("mirror"),
    args: z.object({
      action: z.enum(["add", "replace", "remove"]),
      target: z.enum(["memory", "user"]),
      content: z.string().max(20_000),
      previous: z.string().max(20_000).nullish(),
    }),
  }),
]);
export type MemoryOp = z.infer<typeof memoryOp>;
export const MEMORY_OPS: ReadonlySet<string> = new Set(
  memoryOp.options.map((each) => each.shape.op.value),
);

const memoryName = z.string().min(1).max(200);

/** The Bots' memory tools, each with its arguments, as the company channel's tool route takes them. */
export const memoryToolCalls = [
  z.object({
    name: z.literal("memory_search"),
    args: z.object({ query: z.string().min(1).max(2000), memory: memoryName.default("all") }),
  }),
  z.object({
    name: z.literal("memory_save"),
    args: z.object({ fact: z.string().min(1).max(2000), memory: memoryName }),
  }),
  z.object({
    name: z.literal("memory_update"),
    args: z.object({ id: z.string().min(1).max(100), fact: z.string().min(1).max(2000) }),
  }),
  z.object({
    name: z.literal("memory_forget"),
    args: z.object({ id: z.string().min(1).max(100) }),
  }),
  z.object({
    name: z.literal("memory_ask"),
    args: z.object({ question: z.string().min(1).max(4000), memory: memoryName.default("all") }),
  }),
  z.object({
    name: z.literal("memory_sessions"),
    args: z.object({ since: z.iso.datetime({ offset: true }).optional() }),
  }),
  z.object({
    name: z.literal("memory_read_session"),
    args: z.object({
      session: z.string().min(1).max(600),
      page: z.number().int().min(1).max(1000).default(1),
    }),
  }),
  z.object({ name: z.literal("memory_consolidate"), args: z.object({ memory: memoryName }) }),
] as const;
type MemoryToolCall = z.infer<(typeof memoryToolCalls)[number]>;

/** How far back the memory Bot's review looks when it does not say. */
const REVIEW_DAYS = 1;

type Options = { db: Database; hermes: Context["hermes"] };

async function connected(options: Options) {
  const memory = await memoryOf(options);
  if (!memory)
    throw new ToolRefusal("Memory is not turned on at this company; carry on without it.");
  return memory;
}

/** Runs a memory tool for a Bot; a refusal or an unavailable memory is a message the Bot reads. */
export async function runMemoryTool(
  options: Options,
  botId: string,
  call: MemoryToolCall,
  session: CallSession,
): Promise<Record<string, unknown>> {
  const memory = await connected(options);
  const actor = { kind: "bot" as const, id: botId };
  try {
    if ("memory" in call.args) {
      const explicit = parseMemoryKey(call.args.memory);
      if (explicit) await verifyMemoryTarget(options.hermes, explicit);
    }
    switch (call.name) {
      case "memory_search": {
        const facts = await memory.search(botId, session, call.args.query, call.args.memory);
        return {
          facts: facts.map(({ id, memory: key, text, source }) => ({
            id,
            memory: key,
            text,
            ...(source ? { source } : {}),
          })),
        };
      }
      case "memory_save": {
        const ref = await memory.writeTarget(botId, session, call.args.memory);
        const write = await memory.save(ref, call.args.fact);
        await recordMemoryWrite(options.db, actor, write);
        return { saved: true, id: write.id, memory: write.memory };
      }
      case "memory_update": {
        const write = await memory.update(botId, session, call.args.id, call.args.fact);
        await recordMemoryWrite(options.db, actor, write);
        return { updated: true, id: write.id, memory: write.memory };
      }
      case "memory_forget": {
        const write = await memory.forget(botId, session, call.args.id);
        await recordMemoryWrite(options.db, actor, write);
        return { forgotten: true, memory: write.memory };
      }
      case "memory_ask":
        return { answer: await memory.ask(botId, session, call.args.question, call.args.memory) };
      case "memory_sessions": {
        const since = call.args.since
          ? new Date(call.args.since)
          : new Date(Date.now() - REVIEW_DAYS * 86_400_000);
        const sessions = await memory.sessionsSince(botId, since);
        return {
          sessions: sessions.map((each) => ({
            session: each.session,
            bot: each.profile,
            title: each.title,
            last_active: each.lastActive.toISOString(),
            messages: each.messages,
            teams: each.teams,
          })),
        };
      }
      case "memory_read_session": {
        const read = await memory.readSession(botId, call.args.session, call.args.page);
        return {
          summary: read.summary,
          page: call.args.page,
          pages: read.messages.pages,
          messages: read.messages.items.map((each) => ({
            from: writerKey(each.peer_id),
            at: each.created_at,
            text: each.content,
          })),
        };
      }
      case "memory_consolidate":
        return { consolidating: await memory.consolidate(botId, session, call.args.memory) };
    }
  } catch (error) {
    if (error instanceof NoSuchBot) throw new ToolRefusal("No active Bot owns that memory.");
    if (error instanceof MemoryRefusal) throw new ToolRefusal(error.message);
    if (error instanceof MemoryUnavailable)
      throw new ToolRefusal("Memory cannot be reached right now; carry on and try again later.");
    throw error;
  }
}

/**
 * Answers the provider around a turn. Memory that is off or cannot be reached answers with nothing
 * to add, so the turn runs on without it.
 */
/**
 * A person's message as memory takes it: without the `[Name]` label a shared chat puts on it, since
 * the writer reaches memory as the turn's author and the label would only blur what is searched,
 * and without a lookout note sent with it, which the person did not write.
 */
function ownWords(text: string, author: TurnAuthor | null | undefined): string {
  const said = author?.name ? unlabelled(text, author.name) : text;
  return readNote(said)?.rest ?? said;
}

function writerKey(peer: string): string {
  const ref = refOfPeer(peer);
  return ref ? memoryKey(ref) : peer;
}

/** Hermes relays teammates as local profiles. Only the sending installation can identify them. */
async function turnAuthor(
  hermes: Context["hermes"],
  botId: string,
  author: TurnAuthor | null,
): Promise<TurnAuthor | null> {
  if (!author?.id.startsWith("bot:")) return author;
  if (author.is_bot) {
    const hub = await hermes(botId);
    try {
      return { ...author, id: `bot:${botIdOf(hub, author.id.slice(4))}` };
    } catch (error) {
      if (!(error instanceof NoSuchBot)) throw error;
    }
  }
  return { ...author, id: `guest:${author.id}` };
}

export async function runMemoryOp(
  options: Options,
  botId: string,
  call: MemoryOp,
  sessionId: string | null,
): Promise<Record<string, unknown>> {
  const memory = await memoryOf(options);
  if (!memory) return { context: "" };
  try {
    const session = {
      id: sessionId ? botSession(botId, sessionId) : null,
      title: "session_title" in call.args ? (call.args.session_title ?? null) : null,
    };
    const author =
      "author" in call.args
        ? await turnAuthor(options.hermes, botId, call.args.author ?? null)
        : null;
    switch (call.op) {
      case "cards":
        return {
          context: await memory.cards(botId, session),
        };
      case "recall":
        return {
          context: await memory.recall(
            botId,
            session,
            ownWords(call.args.query, call.args.author),
            author,
          ),
        };
      case "turn":
        await memory.syncTurn({
          profile: botId,
          session,
          author,
          user: ownWords(call.args.user, call.args.author),
          assistant: call.args.assistant,
        });
        return {};
      case "mirror":
        // A note the Bot added to Hermes's built-in memory also becomes a fact of its own memory,
        // so other Bots' searches and the memory Bot see it. The note itself stays Hermes's, edited
        // on the built-in memory screen, so neither a record nor a replace or remove follows here.
        if (call.args.action === "add" && call.args.content.trim())
          await memory.save({ kind: "bot", profile: botId }, call.args.content);
        return {};
    }
  } catch (error) {
    if (error instanceof MemoryUnavailable || error instanceof MemoryRefusal)
      return { context: "" };
    throw error;
  }
}
