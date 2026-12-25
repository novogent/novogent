import { digest } from "../files/attachments";
import { randomUUID } from "node:crypto";
import {
  authoredSubmission,
  profiles,
  submissionAuthor,
  type BotConnection,
  type HermesHub,
  type TranscriptRow,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import type { TurnComputer } from "../devices/desk";
import { connectionLive, endHelper, type BotLive } from "../live/bot-live";
import { BUSY, submitWhenFree } from "../live/submit";
import { topicIdSchema } from "../schemas/topics";
import {
  chatAuthor,
  sendInput,
  queuedInput,
  sentSchema,
  requeuedSchema,
  stagedFiles,
  type Sent,
} from "./chat-input";
import { rowSubmissions, runningAuthor } from "./turn";

const topic = topicIdSchema.nullish();
const queued = queuedInput
  .omit({ botId: true, from: true })
  .strict()
  .extend({ author: chatAuthor });
const delivery = sendInput
  .omit({ botId: true, note: true, from: true })
  .strict()
  .extend({ ...stagedFiles, author: chatAuthor });
type Delivery = z.infer<typeof delivery>;
export const messageAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("send"), input: delivery, body: z.string().max(200_000) }),
  queued.extend({
    op: z.literal("requeue"),
    how: z.enum(["queue", "steer"]),
    text: z.string().min(1).max(100_000).optional(),
  }),
  queued.extend({ op: z.literal("unqueue") }),
  delivery
    .pick({ topic: true, clientId: true, author: true, text: true })
    .extend({ op: z.literal("resend"), rowId: z.int().nonnegative() }),
  z.strictObject({ op: z.literal("stop"), topic, turnOnly: z.boolean().optional() }),
  z.strictObject({
    op: z.literal("withdraw"),
    topic,
    /** `person:<user id>`, as their messages name them. */
    author: chatAuthor.shape.id,
    /** Nobody else writes in this chat, so a message whose sender is unknown is theirs. */
    own: z.boolean(),
  }),
  z.strictObject({ op: z.literal("summarize"), topic }),
  z.strictObject({
    op: z.literal("background"),
    author: chatAuthor,
    topic,
    text: z.string().min(1).max(100_000),
    ...stagedFiles,
  }),
  z.strictObject({ op: z.literal("dismissBackground"), topic, id: z.string().min(1).max(200) }),
  z.strictObject({ op: z.literal("aside"), topic, text: z.string().min(1).max(10_000) }),
  z.strictObject({ op: z.literal("lookout"), topic, text: z.string().min(1).max(100_000) }),
]);
export type MessageAction = z.infer<typeof messageAction>;
export const messageResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("send"), sent: sentSchema }),
  z.strictObject({ op: z.literal("requeue"), result: requeuedSchema }),
  z.strictObject({ op: z.literal("unqueue"), removed: z.boolean() }),
  z.strictObject({ op: z.literal("resend"), accepted: z.boolean() }),
  z.strictObject({ op: z.literal("stop"), stopped: z.boolean() }),
  z.strictObject({ op: z.literal("withdraw"), taken: z.number().int().nonnegative() }),
  z.strictObject({ op: z.literal("summarize"), summarized: z.boolean() }),
  z.strictObject({ op: z.literal("background"), id: z.string() }),
  z.strictObject({ op: z.literal("dismissBackground"), dismissed: z.boolean() }),
  z.strictObject({ op: z.literal("aside"), id: z.string() }),
  z.strictObject({ op: z.literal("lookout"), text: z.string().nullable() }),
]);
export type MessageResult = z.infer<typeof messageResult>;

export function promptOf(input: MessageAction) {
  if (input.op === "send") return input.input;
  if (input.op === "resend" || input.op === "requeue") return input;
  return null;
}

/** The computers of messages that wait in Hermes's queue, by its admission ID. */
const waitingComputers = new Map<string, TurnComputer>();
function keepWaiting(admission: string, computer: TurnComputer): void {
  waitingComputers.set(admission, computer);
  const [oldest] = waitingComputers.size > 4096 ? waitingComputers.keys() : [];
  if (oldest !== undefined) waitingComputers.delete(oldest);
}
/** A message taken out of the queue has no turn, so its computer must not wait for one. */
function forgetWaiting(admission: string): void {
  waitingComputers.get(admission)?.drop();
  waitingComputers.delete(admission);
}

type Receipt = { hash: string; result: Promise<MessageResult> };
const submissions = new WeakMap<HermesHub, Map<string, Receipt>>();

/** A prompt can steer or cancel queued work before Hermes admits it. Keep the outcome
 * of the entire command, including an uncertain failure, across socket replacement. */
export async function executeMessage(
  hub: HermesHub,
  profile: string,
  input: MessageAction,
  operation: string,
  computer?: TurnComputer | null,
): Promise<MessageResult> {
  const prompt = promptOf(input);
  if (!prompt?.clientId) return performMessage(hub, profile, input, operation, computer);
  const key = JSON.stringify([profile, operation]);
  const hash = digest(Buffer.from(JSON.stringify(input)));
  let receipts = submissions.get(hub);
  if (!receipts) {
    receipts = new Map();
    submissions.set(hub, receipts);
  }
  const existing = receipts.get(key);
  if (existing) {
    if (existing.hash !== hash) throw new ORPCError("CONFLICT");
    return existing.result;
  }
  const result = performMessage(hub, profile, input, operation, computer);
  receipts.set(key, { hash, result });
  if (receipts.size > 4096) {
    const oldest = receipts.keys().next();
    if (!oldest.done) receipts.delete(oldest.value);
  }
  return result;
}

/**
 * Whether the running turn answers another person than `author`. This server's view does not know
 * who started a turn that began before it, so Hermes is asked; without its answer the turn counts
 * as somebody else's.
 */
async function answersSomeoneElse(
  bot: BotConnection,
  live: BotLive,
  topic: string | null,
  author: string,
): Promise<boolean> {
  if (!live.running) return false;
  if (live.turnAuthor) return live.turnAuthor !== author;
  return runningAuthor(bot, topic).then(
    (running) => running !== null && running !== author,
    () => true,
  );
}

/**
 * Refuses to edit a stored message that is not `author`'s, or that another person's message
 * follows: Hermes drops the message and everything after it. A row Hermes kept no author for
 * predates authors or is the server's own.
 */
async function requireOwnTail(
  bot: BotConnection,
  topic: string | null,
  rowId: number,
  author: string,
): Promise<void> {
  const others = (row: TranscriptRow) =>
    rowSubmissions(row).some((each) => (submissionAuthor(each) ?? author) !== author);
  let cursor: string | undefined;
  do {
    const page = await bot.history({ topic, ...(cursor ? { cursor } : {}) });
    const tail = page.rows.filter((row) => row.role === "user" && (row.row_id ?? rowId) >= rowId);
    if (tail.some(others))
      throw new ORPCError("FORBIDDEN", {
        message: "Another person's message is there or follows it, so it cannot be edited.",
      });
    if (page.rows.some((row) => (row.row_id ?? rowId) < rowId)) return;
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** The name a file reference or a staged picture shows under, from its path. */
const fileName = (path: string) =>
  path
    .replace(/^@file:/, "")
    .split(/[\\/]/)
    .pop() || path;

/**
 * Hands a message to the chat in the way `bots.send` describes, and shows it on every app that
 * follows the chat. A message never changes the course of a reply another person waits for: while
 * the Bot answers someone else, it waits in the queue as its own turn.
 */
async function deliver(
  hub: HermesHub,
  profile: string,
  input: Delivery,
  text: string,
  operation: string,
  computer?: TurnComputer | null,
): Promise<Sent> {
  const files = input.files ?? [];
  const topic = input.topic ?? null;
  const live = connectionLive(hub, hub.bot(profile), topic);
  const bot = hub.bot(profile);
  const author = input.author;
  const at = Date.now();
  const options = {
    operation,
    topic,
    ...(input.images?.length ? { attachments: input.images } : {}),
    ...(input.voice ? { voice: input.voice } : {}),
    ...(author ? { author } : {}),
  };
  // A preview's prompt is no message of the person: it waits behind a running reply, out of sight,
  // and its turn runs with no person's rights.
  if (input.hidden) {
    await bot.send(text, {
      operation,
      topic,
      hidden: true,
      ...(live.running ? { queued: true } : {}),
    });
    return { mode: "sent" as const };
  }
  const attachments = [
    ...(input.images ?? []).map((image) => ({
      kind: "image" as const,
      name: fileName(image.path),
    })),
    ...files.map((ref) => ({ kind: "file" as const, name: fileName(ref) })),
  ];
  const shown = (mode: "sent" | "redirected" | "steered" | "instead"): Sent => {
    if (author)
      live.said({
        type: "said",
        id: randomUUID(),
        ...(input.clientId ? { clientId: input.clientId } : {}),
        text: input.text,
        author: { name: author.name, id: author.id },
        at,
        mode,
        ...(attachments.length ? { attachments } : {}),
      });
    return { mode };
  };
  // Words said on a call come from a call, wherever it was started, so they bring no computer.
  const own = input.voice ? null : computer;
  // The next turn is this person's when nothing runs; a failed send leaves it to no one.
  const send = async (queued: boolean) => {
    await own?.attach(bot, authoredSubmission(author, operation));
    const idle = !live.running;
    if (idle) live.expectTurn(author ?? null);
    try {
      return await bot.send(text, queued ? { ...options, queued: true } : options);
    } catch (error) {
      if (idle) live.expectTurn(null);
      own?.drop();
      throw error;
    }
  };
  // In place of the running turn: Hermes stores the message, then stops that turn by its admission
  // and runs the message next, so nothing waits on the stop and nothing is lost if it already ended.
  const sendInstead = async () => {
    const running = live.running ? await bot.runningAdmission(topic) : null;
    if (!running) return submitWhenFree(() => send(false));
    await own?.attach(bot, authoredSubmission(author, operation));
    const sent = await bot.send(text, { ...options, interrupt: running });
    if (sent.admissionId) live.runsNext(sent.admissionId, author ?? null);
  };
  // Another person's turn keeps its reply and its question; this message waits for its own turn.
  const someoneElse =
    author !== undefined && (await answersSomeoneElse(bot, live, topic, author.id));
  const question = someoneElse ? undefined : live.openAsks().find((ask) => ask.kind === "question");
  if (question) {
    await bot.respond(question.id, { kind: "dismiss" }).catch(() => false);
    await sendInstead();
    return shown("instead");
  }
  if (input.voice && live.running && !someoneElse) {
    await sendInstead();
    return shown("sent");
  }
  // Hermes queues some messages sent while a turn runs on its own (one with files, or by its
  // busy setting): those read as queued, so they can be taken back and show once.
  const delivered = (sent: { queued: boolean; admissionId: string | null }): Sent => {
    if (sent.queued && sent.admissionId) {
      const item = {
        id: sent.admissionId,
        text,
        ...(author ? { author: { name: author.name, id: author.id } } : {}),
      };
      if (author) live.queuedBy(sent.admissionId, author);
      if (own) keepWaiting(sent.admissionId, own);
      if (live.addQueued(item)) return { mode: "queued" as const, id: sent.admissionId };
    }
    return shown("sent");
  };
  if (live.running) {
    const how = someoneElse
      ? "queue"
      : (input.how ??
        (await profiles.readBusyInput(hub, profile).catch(() => "redirect" as const)));
    // Files join the running work only folded in (Hermes's redirect takes words alone).
    const withFiles = Boolean(input.images?.length || files.length);
    if (how === "queue" || (how === "redirect" && withFiles)) return delivered(await send(true));
    // A correction refused outright reached no agent (the turn was ending): it goes as a message.
    const taken = await (how === "redirect"
      ? bot.redirect(text, topic, author)
      : bot.steer(text, topic, author, input.images ?? []));
    if (taken === "taken") return shown(how === "redirect" ? "redirected" : "steered");
    // The reply had just ended and went on without it. Hermes may have seen it, so only the person
    // sends it again.
    if (taken === "declined")
      throw new ORPCError("NOT_TAKEN", {
        status: 409,
        message: "The reply ended before the message reached it. It was not sent.",
      });
  }
  return delivered(await send(false));
}

/**
 * Takes the person's own queued message out of Hermes's queue and sends it again `how` says, with
 * `text` in place of its own when given. Hermes's own `prompt.replace_queued` and
 * `prompt.steer_queued` refuse a person's message (`unsupported_control`, Hermes 1.1.0): they serve
 * only a row of plain text, and this one also carries its author. The take-back comes first, so the
 * message never runs twice.
 */
async function sendAgain(
  hub: HermesHub,
  profile: string,
  operation: string,
  input: Extract<MessageAction, { op: "requeue" }>,
  how: "queue" | "steer",
  text?: string,
  computer?: TurnComputer | null,
): Promise<z.infer<typeof requeuedSchema>> {
  const topic = input.topic ?? null;
  const live = connectionLive(hub, hub.bot(profile), topic);
  const author = input.author;
  const sender = live.queuedAuthor(input.id);
  if (sender !== undefined && sender !== author.id)
    throw new ORPCError("FORBIDDEN", { message: "Only the person who sent it changes it." });
  const item = live.queuedItem(input.id);
  if (!item || !(await hub.bot(profile).cancelQueued(input.id, topic))) return { taken: false };
  live.forgetQueued(input.id);
  forgetWaiting(input.id);
  const words = text ?? item.text;
  const delivery = {
    topic,
    text: words,
    clientId: input.clientId,
    how,
    author,
  };
  return { taken: true, sent: await deliver(hub, profile, delivery, words, operation, computer) };
}

async function performMessage(
  hub: HermesHub,
  profile: string,
  input: MessageAction,
  operation: string,
  computer?: TurnComputer | null,
): Promise<MessageResult> {
  const { op } = input;
  if (op === "send")
    return { op, sent: await deliver(hub, profile, input.input, input.body, operation, computer) };
  const topic = input.topic ?? null;
  const bot = hub.bot(profile);
  const live = connectionLive(hub, bot, topic);
  switch (op) {
    case "requeue":
      return {
        op,
        result: await sendAgain(hub, profile, operation, input, input.how, input.text, computer),
      };
    case "unqueue": {
      const sender = live.queuedAuthor(input.id);
      if (sender !== undefined && sender !== input.author.id) throw new ORPCError("FORBIDDEN");
      const removed = await bot.cancelQueued(input.id, topic);
      if (removed) {
        live.forgetQueued(input.id);
        forgetWaiting(input.id);
      }
      return { op, removed };
    }
    case "resend": {
      const { author } = input;
      const at = Date.now();
      await requireOwnTail(bot, topic, input.rowId, author.id);
      for (let attempt = 0; ; attempt += 1) {
        try {
          await computer?.attach(bot, authoredSubmission(author, operation));
          live.expectTurn(author);
          await bot.send(input.text, { rewindToRowId: input.rowId, topic, author, operation });
          // Hermes stores the message only as its turn ends: every app shows it until then, and
          // reads the history again, which no longer holds what the message replaced.
          live.said({
            type: "said",
            id: randomUUID(),
            ...(input.clientId ? { clientId: input.clientId } : {}),
            text: input.text,
            author: { name: author.name, id: author.id },
            at,
            mode: "sent",
          });
          live.refreshed();
          return { op, accepted: true };
        } catch (error) {
          if (!BUSY.test(error instanceof Error ? error.message : String(error)) || attempt >= 10) {
            computer?.drop();
            throw error;
          }
          if (await answersSomeoneElse(bot, live, topic, author.id)) {
            live.expectTurn(null);
            computer?.drop();
            throw new ORPCError("CONFLICT", {
              message: "The Bot is answering someone else. Edit the message once it is done.",
            });
          }
          if (attempt === 0) await bot.interrupt(topic).catch(() => undefined);
          await wait(500);
        }
      }
    }
    case "stop": {
      // Hermes's interrupt ends a turn; helpers that outlived theirs are stopped one by one.
      const helpers = live.running || input.turnOnly ? [] : live.helpersOut();
      for (const ask of live.openAsks())
        await bot.respond(ask.id, { kind: "dismiss" }).catch(() => false);
      await bot.interrupt(topic);
      if (helpers.length > 0) live.helpersStopped(() => bot.interrupt(topic));
      for (const id of helpers) await endHelper(hub, bot, id, topic).catch(() => undefined);
      if (helpers.length > 0) await live.settleHelpers();
      return { op, stopped: true };
    }
    case "withdraw": {
      await live.start();
      let taken = 0;
      // Hermes starts these turns itself, from the person's stored prompt, and names no author.
      if (input.own) {
        await bot.control("loop", "clear", topic);
        await bot.control("goal", "clear", topic);
      }
      // The waiting messages first, or the next would start as the reply before it stops.
      for (const { id } of live.waiting()) {
        const sender = live.queuedAuthor(id);
        if (sender === undefined ? !input.own : sender !== input.author) continue;
        if (!(await bot.cancelQueued(id, topic))) continue;
        live.forgetQueued(id);
        forgetWaiting(id);
        taken += 1;
      }
      if (input.own || (await runningAuthor(bot, topic)) === input.author) {
        for (const ask of live.openAsks())
          await bot.respond(ask.id, { kind: "dismiss" }).catch(() => false);
        await bot.interrupt(topic);
      }
      // What a turn left at work goes on without it.
      if (input.own) {
        for (const id of live.helpersOut())
          await endHelper(hub, bot, id, topic).catch(() => undefined);
        for (const { session_id } of await bot.runningProcesses(topic))
          await bot.killProcess(session_id, topic);
      }
      return { op, taken };
    }
    case "summarize":
      return {
        op,
        summarized: await bot
          .compress(topic)
          .then(() => true)
          .catch(() => false),
      };
    case "background": {
      const at = Date.now();
      const text = [input.text, ...(input.files ?? [])].join("\n\n");
      const id = await bot.background(text, topic, input.images ?? []);
      live.backgroundAsked({ id, request: input.text, at, by: input.author });
      return { op, id };
    }
    case "dismissBackground":
      return { op, dismissed: live.dismissBackground(input.id) };
    case "aside":
      return { op, id: await bot.aside(input.text, topic) };
    case "lookout":
      return { op, text: await bot.sideAnswer(input.text, topic) };
  }
}
