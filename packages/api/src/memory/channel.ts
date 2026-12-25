import { createHash } from "node:crypto";
import { memoryReceipt } from "@novogent/db/schema/memory";
import { teammateReceipt } from "@novogent/db/schema/installations";
import { eq } from "drizzle-orm";
import { activeBinding, BindingError } from "../company/bindings";
import { directoryParts, type CompanySource as Options } from "../company/installations";
import { relayDigest, teammateMessage } from "../company/teammate-message";
import { turnMoment, type TurnMoment } from "../company/turn";
import { seatBotId } from "../live/group-live";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import { fromMessagingApp, groups, NoSuchBot, ROOM_SOURCE, unlabelled } from "@novogent/hermes";
import {
  groupOfTitle,
  isHealthFact,
  MemoryRefusal,
  MemoryUnavailable,
  memoryKey,
  parseMemoryKey,
  refOfPeer,
  type Behind,
  type CallSession,
  type TurnAuthor,
} from "@novogent/memory";
import { z } from "zod";

import { ToolRefusal } from "../company/desk";

import type { Run } from "../company/callbacks";
import type { BotCaller } from "../context";
import { companyDay, type FactEnd } from "./ends";
import { isMemoryReview } from "./review";
import { refuseReviewForget } from "./review-limit";
import { accessOf, currentPerson } from "../access/access";
import { readNote } from "../lookout/mark";
import { runMemoryAction } from "../company/ability-dispatch";
import { botSession, memoryOf, verifyMemoryTarget } from "./runtime";
import { memorySilence } from "./silence";
import { memoryShareArgs } from "../schemas/memory-shares";
import { askToShare } from "./sharing";
import { keepTrace } from "./traces";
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
      event_id: z.uuidv4(),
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
      event_id: z.uuidv4(),
      action: z.enum(["add", "replace", "remove"]),
      target: z.enum(["memory", "user"]),
      content: z.string().max(20_000),
      previous: z.string().max(20_000).nullish(),
    }),
  }),
]);
export type MemoryOp = z.infer<typeof memoryOp>;

/**
 * The moment of the turn the provider makes each call at. Hermes recalls and reads the cards before
 * it stores the turn's message, and reports the turn once it has ended.
 */
export function memoryMoment(call: MemoryOp): TurnMoment {
  if (call.op === "mirror") return "running";
  if (call.op !== "turn") return "starting";
  const by = turnMoment.safeParse({ by: call.args.author?.id });
  return by.success && !call.args.author?.is_bot ? by.data : "running";
}

export const MEMORY_OPS: ReadonlySet<string> = new Set(
  memoryOp.options.map((each) => each.shape.op.value),
);

const memoryName = z.string().min(1).max(200);
const untilSchema = z.union([z.iso.date(), z.literal("")]);

/** The Bots' memory tools, each with its arguments, as the company channel's tool route takes them. */
export const memoryToolCalls = [
  z.object({
    name: z.literal("memory_search"),
    args: z.object({ query: z.string().min(1).max(2000), memory: memoryName.default("all") }),
  }),
  z.object({
    name: z.literal("memory_save"),
    args: z.object({
      fact: z.string().min(1).max(2000),
      memory: memoryName,
      until: untilSchema.optional(),
      guessed: z.boolean().default(false),
    }),
  }),
  z.object({ name: z.literal("memory_share"), args: memoryShareArgs }),
  z.object({
    name: z.literal("memory_update"),
    args: z.object({
      id: z.string().min(1).max(100),
      fact: z.string().min(1).max(2000),
      /** Left out keeps the last day; "" takes it away. */
      until: untilSchema.optional(),
      guessed: z.boolean().default(false),
    }),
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

/** Where the Bot's session comes from, as Hermes holds it; null for one it does not hold. */
async function sourceOf(options: Options, botId: string, session: string): Promise<string | null> {
  const found = await runMemoryAction(options, botId, { op: "sessionSource", session });
  return found.op === "sessionSource" ? found.source : null;
}

/**
 * Whose words the turn carries, as the server knows it: `caller` is never what the model wrote. Only
 * a turn of an owner's own is an owner's, which work that runs without them is not and neither is
 * one on another computer. `sessionId` is Hermes's id of the conversation when what the turn may
 * read or save hangs on it.
 */
async function behindOf(
  options: Options,
  botId: string,
  { caller: read, run }: TurnBehind,
  sessionId: string | null,
): Promise<Behind> {
  if (await isMemoryReview(options, botId, run)) return { kind: "review" };
  // A turn whose person cannot be read is nobody's.
  const caller = await read().catch(() => null);
  // What one participant told the Bot alone stays out of a conversation others read, both ways.
  if (caller?.work?.shared) return { kind: "shared" };
  // Work whose words somebody outside may have written reads and saves as nobody's does.
  if (caller?.work?.outside) return { kind: "nobody" };
  const person =
    caller?.person ?? (caller?.work ? await currentPerson(options, caller.work.userId) : null);
  // A card's worker writes what every Bot recalls, so somebody who may give work stands behind it.
  if (person && !caller?.person && run?.kind === "card") return { kind: "work" };
  if (caller && person) {
    const access = await accessOf({ db: options.db, session: null, bot: caller }).catch(() => null);
    return { kind: "person", userId: person.id, owner: access?.owner === true };
  }
  if (run || !sessionId) return { kind: "nobody" };
  // A conversation Hermes cannot name now may be a guest's.
  const guest = await sourceOf(options, botId, sessionId).then(
    (source) => source === null || fromMessagingApp(source),
    () => true,
  );
  return { kind: guest ? "guest" : "nobody" };
}

/** How the server learns whom the turn is for, and the routine or card Hermes started it for. */
export interface TurnBehind {
  caller: () => Promise<BotCaller>;
  run?: Run | null | undefined;
}

/**
 * A session title is not proof of membership in the owner's room, nor of being the Bot's seat there:
 * a person or Hermes itself can give a topic the same title, and a guest sits in no room.
 */
async function checkedSession(
  options: Options,
  botId: string,
  sessionId: string | null,
  title: string | null | undefined,
  behind: Behind,
): Promise<CallSession> {
  const id = sessionId ? botSession(botId, sessionId) : null;
  const session = { id, title: title ?? null, behind };
  const roomId = groupOfTitle(title);
  if (!roomId) return session;
  if (!sessionId || behind.kind === "guest") return { ...session, title: null };
  const source = await sourceOf(options, botId, sessionId).catch(() => {
    throw new ToolRefusal(
      "Novogent could not check this conversation with Hermes, so carry on without memory.",
    );
  });
  if (source !== ROOM_SOURCE) return { ...session, title: null };
  const { installationId, primary } = await activeBinding(options.db, botId);
  const state = await groups.roomState(await options.hermes(), roomId).catch(() => null);
  if (
    state &&
    state.room.room_id === roomId &&
    state.room.disbanded_at == null &&
    state.room.members.some(
      (seat) =>
        seatBotId(seat) === botId &&
        (primary
          ? seat.target?.kind !== "peer"
          : seat.target?.kind === "peer" && seat.target.peer_id === installationId),
    )
  )
    return session;
  return { ...session, title: null };
}

/**
 * The last day a Bot gives a fact; undefined when it gives none. One about somebody's health waits
 * for a person once that day has passed.
 */
async function endByBot(
  options: Options,
  { fact, until, guessed }: { fact: string; until?: string | undefined; guessed: boolean },
): Promise<FactEnd | null | undefined> {
  if (!until) return until === "" ? null : undefined;
  if (until < (await companyDay(options.db)))
    throw new ToolRefusal(
      `${until} has passed. Forget a fact that no longer holds, or give the last day it still does.`,
    );
  return { until, guessed, asks: isHealthFact(fact) };
}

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
  raw: Pick<CallSession, "id" | "title">,
  turn: TurnBehind,
): Promise<Record<string, unknown>> {
  const memory = await connected(options);
  const behind = await behindOf(options, botId, turn, raw.id);
  const session = await checkedSession(options, botId, raw.id, raw.title, behind);
  const actor = { kind: "bot" as const, id: botId };
  const at = new Date();
  /** The change shows under the reply it was made in; a run's own page tells what a run did. */
  const traced = (wrote: string) => {
    if (turn.run) return;
    void keepTrace(options, botId, { ...session, id: raw.id }, { wrote }, at).catch(() => {});
  };
  try {
    if ("memory" in call.args) {
      const explicit = parseMemoryKey(call.args.memory);
      if (explicit) await verifyMemoryTarget(options, explicit);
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
        const end = await endByBot(options, call.args);
        const ref = await memory.writeTarget(botId, session, call.args.memory);
        const write = await memory.save(ref, call.args.fact, session);
        traced(await recordMemoryWrite(options.db, actor, write, { end }));
        return { saved: true, id: write.id, memory: write.memory };
      }
      case "memory_share": {
        const end = await endByBot(options, call.args);
        const { change, answer } = await askToShare(
          options,
          memory,
          {
            caller: await turn.caller().catch(() => null),
            session,
            hermesSession: raw.id,
            run: Boolean(turn.run),
          },
          call.args,
          end,
        );
        if (change) traced(change);
        return answer;
      }
      case "memory_update": {
        const end = await endByBot(options, call.args);
        const write = await memory.update(botId, session, call.args.id, call.args.fact);
        traced(await recordMemoryWrite(options.db, actor, write, { end }));
        return { updated: true, id: write.id, memory: write.memory };
      }
      case "memory_forget": {
        if (behind.kind === "review")
          await refuseReviewForget(options.db, memory, botId, call.args.id);
        const write = await memory.forget(botId, session, call.args.id);
        traced(await recordMemoryWrite(options.db, actor, write));
        return { forgotten: true, memory: write.memory };
      }
      case "memory_ask":
        return { answer: await memory.ask(botId, session, call.args.question, call.args.memory) };
      case "memory_sessions": {
        const since = call.args.since
          ? new Date(call.args.since)
          : new Date(Date.now() - REVIEW_DAYS * 86_400_000);
        const sessions = await memory.sessionsSince(botId, session, since);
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
        const read = await memory.readSession(botId, session, call.args.session, call.args.page);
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
    if (error instanceof NoSuchBot || error instanceof BindingError)
      throw new ToolRefusal("No active Bot owns that memory.");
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

async function turnAuthor(
  options: Options,
  botId: string,
  author: TurnAuthor | null,
  words: string,
  caller?: () => Promise<{ id: string } | null>,
): Promise<TurnAuthor | null> {
  if (!author) return null;
  const { installationId } = await activeBinding(options.db, botId);
  if (author.is_bot && author.id.startsWith("bot:")) {
    const profile = author.id.slice(4);
    if (COMPANY_BOT_ID.test(profile)) {
      const message = teammateMessage(words);
      if (message?.bot === profile) {
        const [proof] = await options.db
          .select()
          .from(teammateReceipt)
          .where(eq(teammateReceipt.digest, relayDigest(profile, botId, words)));
        if (proof) return author;
      }
    } else {
      const home = (await directoryParts(options)).find(
        (part) => part.current && part.id === installationId,
      );
      const sender = home?.bots.find((bot) => bot.profileName === profile);
      if (sender) return { ...author, id: `bot:${sender.id}` };
    }
  }
  if (author.id.startsWith("person:") && !author.is_bot && caller) {
    const person = await caller().catch(() => null);
    if (person && author.id === `person:${person.id}`) return author;
  }
  return { ...author, id: `guest:${installationId}:${author.id}` };
}

async function once(options: Options, bot: string, event: string, write: () => Promise<void>) {
  const digest = createHash("sha256")
    .update(JSON.stringify([bot, event]))
    .digest("hex");
  const [claim] = await options.db
    .insert(memoryReceipt)
    .values({ digest, applied: false })
    .onConflictDoNothing()
    .returning();
  if (!claim) {
    const [receipt] = await options.db
      .select()
      .from(memoryReceipt)
      .where(eq(memoryReceipt.digest, digest));
    if (!receipt?.applied) throw new ToolRefusal("Memory has not confirmed this event.");
    return;
  }
  try {
    await write();
  } catch (error) {
    // Nothing was kept, so the same event may come again.
    if (error instanceof MemoryUnavailable && !error.unsure)
      await options.db.delete(memoryReceipt).where(eq(memoryReceipt.digest, digest));
    throw error;
  }
  await options.db
    .update(memoryReceipt)
    .set({ applied: true })
    .where(eq(memoryReceipt.digest, digest));
}

export async function runMemoryOp(
  options: Options,
  botId: string,
  call: MemoryOp,
  sessionId: string | null,
  turn: TurnBehind,
): Promise<Record<string, unknown>> {
  const memory = await memoryOf(options);
  if (!memory) return { context: "" };
  const silence = memorySilence(options.db);
  try {
    // Neither the cards nor what Honcho learns from a turn depends on a guest being told apart.
    const asks = call.op === "recall" || call.op === "mirror";
    const behind = await behindOf(options, botId, turn, asks ? sessionId : null);
    const title = "session_title" in call.args ? call.args.session_title : null;
    const session = await checkedSession(options, botId, sessionId, title, behind);
    const from = await turn.caller().catch(() => null);
    if ((from?.work?.shared || from?.work?.outside) && call.op !== "cards") return { context: "" };
    const caller = async () => (await turn.caller()).person;
    const named =
      "author" in call.args
        ? await turnAuthor(
            options,
            botId,
            call.args.author ?? null,
            "user" in call.args ? call.args.user : call.args.query,
            caller,
          )
        : null;
    // Work recalls for the person it runs for: a routine's turn names no writer, and a messaging
    // app's names them as a guest.
    const author =
      call.op === "recall" && behind.kind === "person" && (from?.work || !named)
        ? { id: `person:${behind.userId}` }
        : named;
    switch (call.op) {
      case "cards":
        return {
          context: await memory.cards(botId, session),
        };
      case "recall": {
        const at = new Date();
        const { context, used, silent } = await memory.recall(
          botId,
          session,
          ownWords(call.args.query, call.args.author),
          author,
        );
        // A message with no words asks memory nothing, so it says nothing of whether memory answers.
        if (silent !== null) silence.recalled(botId, !silent);
        // The turn waits for its recall and for nothing else.
        if (!turn.run && !from?.work)
          void keepTrace(options, botId, { ...session, id: sessionId }, { used }, at).catch(
            () => {},
          );
        return { context };
      }
      case "turn":
        await once(options, botId, call.args.event_id, () =>
          memory.syncTurn({
            profile: botId,
            session,
            author,
            user: ownWords(call.args.user, call.args.author),
            assistant: call.args.assistant,
          }),
        );
        silence.brought(botId, call.args.event_id, true);
        return {};
      case "mirror":
        // A note the Bot added to Hermes's built-in memory also becomes a fact of its own memory,
        // so the memory service holds it too, kept about the person the turn is for. The note itself
        // stays Hermes's, edited on the built-in memory screen, so neither a record nor a replace or
        // remove follows here.
        if (call.args.action === "add" && call.args.content.trim())
          await once(options, botId, call.args.event_id, async () => {
            const own = await memory.writeTarget(botId, session, "own");
            await memory.save(own, call.args.content, session);
          });
        return {};
    }
  } catch (error) {
    if (error instanceof MemoryUnavailable || error instanceof MemoryRefusal) {
      if (call.op === "turn" || call.op === "mirror") {
        // The provider brings an event that was not kept again.
        if (error instanceof MemoryUnavailable && !error.unsure) {
          if (call.op === "turn") silence.brought(botId, call.args.event_id, false);
          return { kept: false };
        }
        throw new ToolRefusal("Memory could not confirm the write.");
      }
      if (call.op === "recall" && error instanceof MemoryUnavailable)
        silence.recalled(botId, false);
      return { context: "" };
    }
    throw error;
  }
}
