import { BindingError } from "../company/bindings";
import { MAX_UPLOAD_BYTES, stageAttachment } from "../files/attachments";
import { attributeHistory, companyBot, profileName } from "../company/identity";
import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { audio, ChatNotExported, folder, profiles, type HermesHub } from "@novogent/hermes";
import { ORPCError, eventIterator } from "@orpc/server";
import { z } from "zod";

import { companyBots } from "../company/installations";
import { AnswerNotUndoable, listAnswers, recordAnswer, undoAnswer } from "../company/answers";
import { budgetDesk, PAUSED_ERROR } from "../company/budget";
import { attachEscalations } from "../company/decisions";
import { protectedProcedure, signedInProcedure } from "../index";
import { botLive, refreshBotInfo } from "../live/bot-live";
import { toHistoryItems, withDeliverables } from "../live/mapping";
import { streamFrom } from "../live/stream";
import { BUSY, submitWhenFree } from "../live/submit";
import { lookoutDesk, NoSuchNote } from "../lookout/desk";
import { withNote } from "../lookout/mark";
import { botIdSchema, botSchema, busyInputSchema, type BusyInput } from "../schemas/bots";
import { speechLanguageSchema } from "../schemas/appearance";
import { budgetStopperSchema, type BudgetStopper } from "../schemas/budget";
import {
  answerViewSchema,
  askAnswerSchema,
  askFirstStateSchema,
  chatEventSchema,
  chatExportFormatSchema,
  commandResultSchema,
  commandSchema,
  controlTargetSchema,
  historyPageSchema,
  leadingCommand,
  PREVIEW_PROMPT_MAX,
  UNAVAILABLE_COMMANDS,
  uploadSchema,
  type ChatEvent,
} from "../schemas/chat";
import { botFolder } from "../schemas/files";
import { lookoutNoteIdSchema, splitNoteQuote } from "../schemas/lookout";
import { personId } from "../schemas/person";
import { topicIdSchema } from "../schemas/topics";
import { hermesLanguage } from "../schemas/voice";
import { RECORDING_TYPE, voiceNoteName, voiceNoteText } from "../voice-note";

const botInput = z.object({ botId: botIdSchema });
/** A chat of the Bot: its Bot Chat, or the topic `topic` names. */
const chatInput = botInput.extend({ topic: topicIdSchema.nullish() });
/**
 * What `bots.upload` staged for a message: `images` by their place in Hermes's image cache, and
 * `files` as their `@file:` references, which Hermes reads from the text.
 */
const stagedFiles = {
  images: z
    .array(z.object({ path: z.string().min(1).max(4096), mime: z.string().max(255) }))
    .max(10)
    .optional(),
  files: z
    .array(
      z
        .string()
        .regex(/^@file:\S/)
        .max(4096),
    )
    .max(10)
    .optional(),
};

/** Refuses a message that Hermes would run as a command a Bot Chat never runs. */
function refuseUnavailableCommand(text: string): void {
  const name = leadingCommand(text);
  if (name && UNAVAILABLE_COMMANDS.has(name)) {
    throw new ORPCError("BAD_REQUEST", { message: "This command is not available in a Bot Chat." });
  }
}

/**
 * The Bot Chat takes no new turn while the company is paused (`PAUSED`) or a budget stops the Bot
 * (`BUDGET_STOPPED`, `by` naming the budget). Hermes refuses the turn too, in its own English
 * words; this refusal tells the person why in their language.
 */
const stopped = {
  BUDGET_STOPPED: { status: 409, data: z.object({ by: budgetStopperSchema }) },
  ...PAUSED_ERROR,
} as const;

async function refuseStopped(
  context: { db: Database; hermes: () => Promise<HermesHub> },
  botId: string,
  errors: {
    BUDGET_STOPPED: (options: { data: { by: BudgetStopper } }) => Error;
    PAUSED: () => Error;
  },
): Promise<void> {
  const desk = budgetDesk(context);
  if (await desk.isPaused(botId)) throw errors.PAUSED();
  const by = await desk.stoppedBy(botId);
  if (by) throw errors.BUDGET_STOPPED({ data: { by } });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const sentSchema = z.object({
  mode: z.enum(["sent", "redirected", "steered", "instead", "queued"]),
  id: z.string().optional(),
});
type Sent = z.infer<typeof sentSchema>;

interface Delivery {
  botId: string;
  topic?: string | null | undefined;
  /** What the person typed, without the file references `files` adds. */
  text: string;
  /** The sending app's own id for the message, echoed in the chat's `said` event. */
  clientId?: string | undefined;
  images?: { path: string; mime: string }[] | undefined;
  files?: string[] | undefined;
  voice?: { context?: string | undefined; interrupted?: boolean | undefined } | undefined;
  how?: BusyInput | undefined;
  hidden?: boolean | undefined;
  /** The person writing; Bots keep what each person says under that person. */
  author?: { id: string; name: string } | undefined;
}

/** How Hermes names the person writing a turn (ADR-026). */
const authorOf = (user: { id: string; name: string }) => ({
  id: personId(user.id),
  name: user.name,
});

/**
 * Saves a file a person sends in the Bot's own folder of the working folder, under a free name, and
 * returns where it is on disk; null without a working folder or for a name it refuses.
 */
async function keepInFolder(
  hub: HermesHub,
  botId: string,
  name: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<string | null> {
  if (!hub.workspace) return null;
  try {
    const entry = await folder.save(hub.api, `${botFolder(botId)}/uploads/${name}`, bytes);
    return await folder.locate(hub.api, entry.path);
  } catch (error) {
    if (error instanceof folder.FolderUnavailable) return null;
    if (error instanceof folder.FolderRefused && error.reason === "name") return null;
    throw error;
  }
}

/** The name a file reference or a staged picture shows under, from its path. */
const fileName = (path: string) =>
  path
    .replace(/^@file:/, "")
    .split(/[\\/]/)
    .pop() || path;

/**
 * The message as the Bot receives it: with the lookout note quote it opens with marked as the
 * lookout's, or as it is, counting one more message the sender wrote past a note showing in the
 * chat. A note whose quote the sender took out of the message goes as a message without one.
 */
async function carryNote(
  hub: HermesHub,
  db: Database,
  sender: { id: string; name: string },
  botId: string,
  topic: string | null,
  noteId: string | undefined,
  text: string,
): Promise<string> {
  const lookout = lookoutDesk(db, hub);
  const quoted = noteId ? splitNoteQuote(text) : null;
  if (!noteId || !quoted) {
    void lookout.passed(sender.id, botId, topic).catch(() => undefined);
    return text;
  }
  try {
    await lookout.carry(sender.id, noteId, botId, topic);
    return withNote({ id: noteId, name: sender.name }, quoted.note, quoted.rest);
  } catch (error) {
    if (error instanceof NoSuchNote)
      throw new ORPCError("BAD_REQUEST", { message: "No such note in this chat." });
    throw error;
  }
}

/**
 * Hands a message to the chat in the way `bots.send` describes, and shows it on every app that
 * follows the chat. A message never changes the course of a reply another person waits for: while
 * the Bot answers someone else, it waits in the queue as its own turn.
 */
async function deliver(hub: HermesHub, input: Delivery, text: string): Promise<Sent> {
  const files = input.files ?? [];
  const topic = input.topic ?? null;
  const live = botLive(hub, input.botId, topic);
  const bot = companyBot(hub, input.botId);
  const author = input.author;
  const at = Date.now();
  const options = {
    topic,
    ...(input.images?.length ? { attachments: input.images } : {}),
    ...(input.voice ? { voice: input.voice } : {}),
    ...(author ? { author } : {}),
  };
  // A preview's prompt is no message of the person: it waits behind a running reply, out of sight,
  // and its turn runs with no person's rights.
  if (input.hidden) {
    await bot.send(text, { topic, hidden: true, ...(live.running ? { queued: true } : {}) });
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
  // The next turn is this person's when nothing runs; a failed send leaves it to no one.
  const send = async (queued: boolean) => {
    const idle = !live.running;
    if (idle) live.expectTurn(author ?? null);
    try {
      return await bot.send(text, queued ? { ...options, queued: true } : options);
    } catch (error) {
      if (idle) live.expectTurn(null);
      throw error;
    }
  };
  // In place of the running turn: Hermes stores the message, then stops that turn by its admission
  // and runs the message next, so nothing waits on the stop and nothing is lost if it already ended.
  const sendInstead = async () => {
    const running = live.running ? await bot.runningAdmission(topic) : null;
    if (!running) return submitWhenFree(() => send(false));
    const sent = await bot.send(text, { ...options, interrupt: running });
    if (sent.admissionId) live.runsNext(sent.admissionId, author ?? null);
  };
  // Another person's turn keeps its reply and its question; this message waits for its own turn.
  const someoneElse =
    author !== undefined && live.turnAuthor !== null && live.turnAuthor !== author.id;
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
      if (live.addQueued(item)) return { mode: "queued" as const, id: sent.admissionId };
    }
    return shown("sent");
  };
  if (live.running) {
    const how = someoneElse
      ? "queue"
      : (input.how ??
        (await profiles
          .readBusyInput(hub, profileName(hub, input.botId))
          .catch(() => "redirect" as const)));
    // Files join the running work only folded in (Hermes's redirect takes words alone).
    const withFiles = Boolean(input.images?.length || files.length);
    if (how === "queue" || (how === "redirect" && withFiles)) return delivered(await send(true));
    // A correction refused outright reached no agent (the turn was ending): it goes as a message.
    const taken = await (
      how === "redirect"
        ? bot.redirect(text, topic, author)
        : bot.steer(text, topic, author, input.images ?? [])
    ).catch(() => "refused" as const);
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
 * Commands the chat runs itself, with Hermes's alias of `background`; `UNAVAILABLE_COMMANDS` are
 * the Hermes ones a Bot Chat never runs.
 */
const OWN_COMMANDS = new Set(["goal", "btw", "background", "bg", "stop", "model"]);

/** A queued message of the person's (`id`, Hermes's admission id) and the sending app's own id. */
const queuedInput = chatInput.extend({
  id: z.string().min(1).max(200),
  clientId: z.string().min(1).max(100).optional(),
});
/** `taken` is false when the message already began its turn, and stands as it was sent. */
const requeuedSchema = z.object({ taken: z.boolean(), sent: sentSchema.optional() });

/**
 * Takes the person's own queued message out of Hermes's queue and sends it again `how` says, with
 * `text` in place of its own when given. Hermes's own `prompt.replace_queued` and
 * `prompt.steer_queued` refuse every Novogent chat (`unsupported_control`, Hermes 1.0.7): it serves
 * them only to chats whose stored source is a local app's, and its gateway labels a chat `local`
 * after its first turn. The take-back comes first, so the message never runs twice.
 */
async function sendAgain(
  hub: HermesHub,
  input: z.infer<typeof queuedInput>,
  person: { id: string; name: string },
  how: "queue" | "steer",
  text?: string,
): Promise<z.infer<typeof requeuedSchema>> {
  const topic = input.topic ?? null;
  const live = botLive(hub, input.botId, topic);
  const author = authorOf(person);
  const sender = live.queuedAuthor(input.id);
  if (sender !== undefined && sender !== author.id)
    throw new ORPCError("FORBIDDEN", { message: "Only the person who sent it changes it." });
  const item = live.queuedItem(input.id);
  if (!item || !(await companyBot(hub, input.botId).cancelQueued(input.id, topic)))
    return { taken: false };
  live.forgetQueued(input.id);
  const words = text ?? item.text;
  const delivery = {
    botId: input.botId,
    topic,
    text: words,
    clientId: input.clientId,
    how,
    author,
  };
  return { taken: true, sent: await deliver(hub, delivery, words) };
}

export const botsRouter = {
  /** All active homes, primary first. Never substitute one roster for a missing home. */
  list: protectedProcedure.output(z.array(botSchema)).handler(async ({ context }) => {
    return companyBots(context);
  }),

  /** A page of the chat's stored history, oldest first; `cursor` reads the page before it. */
  history: protectedProcedure
    .input(
      chatInput.extend({
        limit: z.number().int().min(1).max(500).default(100),
        cursor: z.string().max(4096).optional(),
      }),
    )
    .output(historyPageSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      // A chat opens with this and `events`; its Bot attaches before the rest of the chat list.
      hub.prefer(profileName(hub, input.botId));
      const bot = companyBot(hub, input.botId);
      const page = await bot.history({
        limit: input.limit,
        topic: input.topic ?? null,
        ...(input.cursor ? { cursor: input.cursor } : {}),
      });
      const items = await attachEscalations(
        context.db,
        input.botId,
        await attributeHistory(hub, page.rows.flatMap(toHistoryItems)),
      );
      return {
        items: await Promise.all(
          items.map((item) => withDeliverables(item, hub.install, bot.workspace)),
        ),
        cursor: page.nextCursor,
      };
    }),

  /**
   * Live events of the Bot Chat until the client disconnects. The stream opens with the state as it
   * stands (settings, goal, open asks, the running turn so far and helpers still out), then carries
   * every change.
   */
  events: protectedProcedure
    .input(chatInput)
    .output(eventIterator(chatEventSchema))
    .handler(async function* ({ context, input, signal }) {
      const hub = await context.hermes(input.botId);
      hub.prefer(profileName(hub, input.botId));
      const topic = input.topic ?? null;
      const live = botLive(hub, input.botId, topic);
      await live.start();
      // A person's stream also carries their own lookout note; a Bot reading the chat gets none.
      const userId = context.session?.user.id ?? null;
      const lookout = lookoutDesk(context.db, hub);
      lookout.follow(input.botId, topic, live);
      const note = userId
        ? await lookout.current(userId, input.botId, topic).catch(() => null)
        : null;
      yield* streamFrom<ChatEvent>(
        (listener) => {
          const release = live.subscribe(listener);
          const releaseNote = userId
            ? lookout.subscribe(input.botId, topic, userId, (shown) =>
                listener({ type: "lookout", note: shown }),
              )
            : null;
          // Hermes sends no event when a model or setting changes outside a turn, so each open reads them.
          void live.refreshInfo();
          return () => {
            release();
            releaseNote?.();
          };
        },
        signal,
        note ? [...live.snapshot(), { type: "lookout", note }] : live.snapshot(),
      );
    }),

  /**
   * Sends a message. While a reply is being written, `how` (else the Bot's own choice) decides: the
   * reply changes course at once (`redirected`), the message joins the work at its next step
   * (`steered`), or it waits in Hermes's queue to run as its own turn once the reply ends (`queued`,
   * with the id `unqueue` takes back). A message with files joins the work only at its next step,
   * so it waits when the reply would change course; one sent while the Bot answers another person
   * always waits, because that reply is never cut short. While the Bot waits on a
   * question, the message takes the question's place: the question is withdrawn, the reply stopped,
   * and the message sent as the next turn (`instead`). Otherwise it starts the next turn. `images`
   * come from `bots.upload`; `files` are its `@file:` references, which Hermes reads from the text.
   * `NOT_TAKEN` when the reply ended just before a message meant to change or join it: it was not
   * sent, and the person sends it again.
   */
  send: signedInProcedure
    .input(
      chatInput.extend({
        text: z.string().trim().max(100_000),
        ...stagedFiles,
        /** Said on a call: a spoken turn, never folded into a running reply (see `SubmitOptions`). */
        voice: z
          .object({
            context: z.string().max(6000).optional(),
            interrupted: z.boolean().optional(),
          })
          .optional(),
        /** What the message does while a reply is written; without it, the Bot's own choice. */
        how: busyInputSchema.optional(),
        /** The app's own id for the message, which the chat's `said` event carries back. */
        clientId: z.string().min(1).max(100).optional(),
        /**
         * Sent by a live preview in a reply (Hermes's widget prompt): a real turn with no message
         * of the person shown, at most 500 characters as Hermes caps it.
         */
        hidden: z.boolean().optional(),
        /** A lookout note of the sender's in this chat, which the Bot reads as background. */
        note: lookoutNoteIdSchema.optional(),
      }),
    )
    .output(sentSchema)
    .errors(stopped)
    .handler(async ({ context, input, errors }) => {
      const files = input.files ?? [];
      const text = [input.text, ...files].filter(Boolean).join("\n\n");
      if (!text && !input.images?.length) {
        throw new ORPCError("BAD_REQUEST", { message: "Nothing to send." });
      }
      if (
        input.hidden &&
        (text.length > PREVIEW_PROMPT_MAX || input.images?.length || files.length || input.note)
      )
        throw new ORPCError("BAD_REQUEST", { message: "A preview sends a short prompt only." });
      refuseUnavailableCommand(text);
      await refuseStopped(context, input.botId, errors);
      const hub = await context.hermes(input.botId);
      const sender = context.session.user;
      const sent = input.hidden
        ? text
        : await carryNote(
            hub,
            context.db,
            sender,
            input.botId,
            input.topic ?? null,
            input.note,
            text,
          );
      return deliver(hub, { ...input, author: authorOf(sender) }, sent);
    }),

  /**
   * Sends a voice note. Hermes's own speech-to-text hears the recording first, so nothing is staged
   * when it cannot; then the recording is staged where the Bot Chat reads files and the message
   * carries both as Hermes writes a voice note (`voiceNoteText`). Like a message with files, it
   * waits for its own turn while a reply is written.
   */
  sendVoice: signedInProcedure
    .input(
      chatInput.extend({ audio: z.file().max(MAX_UPLOAD_BYTES), language: speechLanguageSchema }),
    )
    .output(sentSchema.extend({ words: z.string() }))
    .errors({
      VOICE_NOT_SET_UP: { status: 409 },
      RECORDING_TOO_LARGE: { status: 413 },
      NOTHING_HEARD: { status: 422 },
      ...stopped,
    })
    .handler(async ({ context, input, errors }) => {
      if (input.audio.size === 0)
        throw new ORPCError("BAD_REQUEST", { message: "The recording is empty." });
      if (!RECORDING_TYPE.test(input.audio.type))
        throw new ORPCError("BAD_REQUEST", { message: "Not a recording." });
      await refuseStopped(context, input.botId, errors);
      const hub = await context.hermes(input.botId);
      const bytes = new Uint8Array(await input.audio.arrayBuffer());
      let words: string;
      try {
        words = await audio.transcribe(
          hub,
          profileName(hub, input.botId),
          bytes,
          input.audio.type,
          hermesLanguage(input.language),
        );
      } catch (error) {
        if (error instanceof audio.VoiceNotSetUp) throw errors.VOICE_NOT_SET_UP();
        if (error instanceof audio.RecordingTooLarge) throw errors.RECORDING_TOO_LARGE();
        throw error;
      }
      if (!words) throw errors.NOTHING_HEARD();
      const type = input.audio.type.split(";")[0]?.trim().toLowerCase() || "audio/webm";
      const topic = input.topic ?? null;
      const staged = await companyBot(hub, input.botId).attachFile(
        bytes,
        voiceNoteName(type),
        type,
        topic,
      );
      const text = await carryNote(
        hub,
        context.db,
        context.session.user,
        input.botId,
        topic,
        undefined,
        voiceNoteText(words, staged.path),
      );
      const author = authorOf(context.session.user);
      return {
        ...(await deliver(
          hub,
          { botId: input.botId, topic, text: words, how: "queue", author },
          text,
        )),
        words,
      };
    }),

  /**
   * Takes back a message waiting in the queue; false when its turn already started. Only its sender
   * takes it back, when this server saw who sent it.
   */
  unqueue: signedInProcedure
    .input(chatInput.extend({ id: z.string().min(1).max(200) }))
    .output(z.object({ removed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const topic = input.topic ?? null;
      const sender = botLive(hub, input.botId, topic).queuedAuthor(input.id);
      if (sender !== undefined && sender !== authorOf(context.session.user).id)
        throw new ORPCError("FORBIDDEN", { message: "Only the person who sent it takes it back." });
      const removed = await companyBot(hub, input.botId).cancelQueued(input.id, topic);
      if (removed) botLive(hub, input.botId, topic).forgetQueued(input.id);
      return { removed };
    }),

  /**
   * Stages a file for the next message. With a working folder it is kept in the Bot's own folder
   * there (`bots/<bot>/uploads/`), where Files lists it and nothing clears it, and Hermes refers to
   * it in place: its reference goes into the message text. A picture is also handed to Hermes's
   * image cache and named in the message's `images`, so the Bot sees it in that turn; Hermes keeps
   * that copy for a day only. Without a working folder, or for a name the folder refuses (an env
   * file), Hermes stages the file itself, where the Bot Chat reads files.
   */
  upload: signedInProcedure
    .input(chatInput.extend({ file: z.file().max(MAX_UPLOAD_BYTES) }))
    .output(uploadSchema)
    .handler(async ({ context, input, signal }) => {
      if (input.file.size === 0)
        throw new ORPCError("BAD_REQUEST", { message: "The file is empty." });
      const { botId, file } = input;
      const fields = {
        name: file.name.replace(/[\\/\0]/g, "_").slice(0, 200) || "file",
        topic: input.topic ?? null,
        mime: file.type,
      };
      const bytes = new Uint8Array(await file.arrayBuffer());
      signal?.throwIfAborted();
      const remote = await context.installations?.remoteBinding(botId);
      const primary = await context.hermes();
      if (remote) {
        const upload = await remote.home.upload(remote.bot, bytes, fields, signal);
        const current = await context.installations?.remoteBinding(botId);
        if (current?.home !== remote.home || current.bot.bindingId !== remote.bot.bindingId)
          throw new BindingError("changed");
        signal?.throwIfAborted();
        await keepInFolder(primary, botId, fields.name, bytes);
        return upload;
      }
      const hub = await context.hermes(botId);
      const bot = companyBot(hub, botId);
      if (hub === primary) {
        const kept = await keepInFolder(primary, botId, fields.name, bytes);
        return stageAttachment(bot, bytes, fields, kept);
      }
      const upload = await stageAttachment(bot, bytes, fields, null);
      signal?.throwIfAborted();
      await keepInFolder(primary, botId, fields.name, bytes);
      return upload;
    }),

  /** Edits a stored message of the person and runs the turn again from there. */
  resend: signedInProcedure
    .input(
      chatInput.extend({
        rowId: z.number().int().nonnegative(),
        text: z.string().trim().min(1).max(100_000),
        /** The app's own id for the new message, which the chat's `said` event carries back. */
        clientId: z.string().min(1).max(100).optional(),
      }),
    )
    .output(z.object({ accepted: z.boolean() }))
    .errors(stopped)
    .handler(async ({ context, input, errors }) => {
      refuseUnavailableCommand(input.text);
      await refuseStopped(context, input.botId, errors);
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const topic = input.topic ?? null;
      const live = botLive(hub, input.botId, topic);
      const author = authorOf(context.session.user);
      const at = Date.now();
      for (let attempt = 0; ; attempt += 1) {
        try {
          live.expectTurn(author);
          await bot.send(input.text, { rewindToRowId: input.rowId, topic, author });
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
          return { accepted: true };
        } catch (error) {
          if (!BUSY.test(String((error as Error)?.message)) || attempt >= 10) throw error;
          if (attempt === 0) await bot.interrupt(input.topic ?? null).catch(() => undefined);
          await wait(500);
        }
      }
    }),

  stop: protectedProcedure
    .input(chatInput)
    .output(z.object({ stopped: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const topic = input.topic ?? null;
      // Hermes keeps a turn that waits on the person until the ask is answered: stopping declines it.
      for (const ask of botLive(hub, input.botId, topic).openAsks()) {
        await bot.respond(ask.id, { kind: "dismiss" }).catch(() => false);
      }
      await bot.interrupt(topic);
      return { stopped: true };
    }),

  /**
   * Answers an approval, a question or a request for a value the Bot is waiting on, and keeps the
   * answer (never a value's words) under `answer`, its id for taking it back; a "not now" is not kept.
   */
  respond: signedInProcedure
    .input(botInput.extend({ askId: z.string().min(1).max(512), answer: askAnswerSchema }))
    .output(z.object({ answered: z.boolean(), answer: z.string().nullable() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const ask = bot.openAsks().find((each) => each.id === input.askId);
      const inChat = bot.openAsks(null).some((each) => each.id === input.askId);
      const kept =
        ask && input.answer.kind !== "dismiss"
          ? await recordAnswer(context.db, context.session.user.id, {
              botId: input.botId,
              topic: inChat ? null : ask.sessionId,
              approvalId: bot.approvalId(ask.id),
              ask,
              answer: input.answer,
            })
          : null;
      const answered = await bot
        .respond(input.askId, input.answer)
        .catch(async (error: unknown) => {
          await kept?.forget();
          throw error;
        });
      if (!answered) await kept?.forget();
      return { answered, answer: answered ? (kept?.id ?? null) : null };
    }),

  /** The answers the person gave to Bots' asks since `since` (ms), newest first. */
  answers: signedInProcedure
    .input(z.object({ since: z.number().int().nonnegative() }))
    .output(z.object({ answers: z.array(answerViewSchema) }))
    .handler(async ({ context, input }) => ({
      answers: await listAnswers(context.db, context.session.user.id, input.since),
    })),

  /**
   * Takes back one of the person's own answers as its kind allows: the Bot hears it, or an `always`
   * approval leaves the Bot's allowlist. Refused once it is back, ran already or is someone else's.
   */
  unanswer: signedInProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(answerViewSchema)
    .errors({ NOT_UNDOABLE: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const { id, name } = context.session.user;
      return undoAnswer(context.db, await context.hermes(), { id, name }, input.id).catch(
        (error: unknown) => {
          if (error instanceof AnswerNotUndoable) throw errors.NOT_UNDOABLE();
          throw error;
        },
      );
    }),

  /**
   * Summarizes the Bot Chat's earlier messages now, to make room; the chat's own compaction lines
   * show it. `false` when Hermes refused, for one while a reply is running.
   */
  summarize: protectedProcedure
    .input(chatInput)
    .output(z.object({ summarized: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const summarized = await companyBot(hub, input.botId)
        .compress(input.topic ?? null)
        .then(() => true)
        .catch(() => false);
      return { summarized };
    }),

  /**
   * The chat as a file in Markdown, HTML or JSON, as Hermes renders it for saving, the secrets Hermes
   * recognizes hidden unless `redact` is off. A chat larger than Hermes exports, or with nothing in
   * it, is refused rather than answered empty.
   */
  export: protectedProcedure
    .input(chatInput.extend({ format: chatExportFormatSchema, redact: z.boolean() }))
    .output(z.object({ content: z.string() }))
    .errors({ TOO_LARGE: { status: 413 }, EMPTY: { status: 404 } })
    .handler(async ({ context, input, errors }) => {
      const hub = await context.hermes(input.botId);
      try {
        const content = await companyBot(hub, input.botId).exportChat(
          input.topic ?? null,
          input.format,
          input.redact,
        );
        return { content };
      } catch (error) {
        if (error instanceof ChatNotExported)
          throw error.reason === "too_large" ? errors.TOO_LARGE() : errors.EMPTY();
        throw error;
      }
    }),

  /**
   * Edits the person's own message waiting in the queue: the edit waits at the back of the queue in
   * its place, or starts the next turn when the reply ended meanwhile. `taken` is false when the
   * message already began its turn, and stands as it was sent.
   */
  editQueued: signedInProcedure
    .input(queuedInput.extend({ text: z.string().trim().min(1).max(100_000) }))
    .output(requeuedSchema)
    .errors(stopped)
    .handler(async ({ context, input, errors }) => {
      refuseUnavailableCommand(input.text);
      await refuseStopped(context, input.botId, errors);
      return sendAgain(
        await context.hermes(input.botId),
        input,
        context.session.user,
        "queue",
        input.text,
      );
    }),

  /**
   * Sends the person's own message waiting in the queue into the running reply now, as a message
   * the Bot reads at its next step. When no reply takes it any more, it goes as the next message.
   * `taken` is false when it already began its own turn. `NOT_TAKEN` as with `send`: it has left the
   * queue and was not sent.
   */
  sendQueuedNow: signedInProcedure
    .input(queuedInput)
    .output(requeuedSchema)
    .errors(stopped)
    .handler(async ({ context, input, errors }) => {
      await refuseStopped(context, input.botId, errors);
      return sendAgain(await context.hermes(input.botId), input, context.session.user, "steer");
    }),

  /**
   * Asks the Bot to do something in the background: a fresh agent of the Bot works on it in its own
   * session beside the chat, which stays free. Every app following the chat shows it running, and
   * its result or failure as a `background` event. Files staged by `bots.upload` go with it.
   */
  background: signedInProcedure
    .input(chatInput.extend({ text: z.string().trim().min(1).max(100_000), ...stagedFiles }))
    .output(z.object({ id: z.string() }))
    .errors(stopped)
    .handler(async ({ context, input, errors }) => {
      await refuseStopped(context, input.botId, errors);
      const hub = await context.hermes(input.botId);
      const topic = input.topic ?? null;
      const at = Date.now();
      const text = [input.text, ...(input.files ?? [])].join("\n\n");
      const id = await companyBot(hub, input.botId).background(text, topic, input.images ?? []);
      const by = authorOf(context.session.user);
      botLive(hub, input.botId, topic).backgroundAsked({ id, request: input.text, at, by });
      return { id };
    }),

  /** Takes a background request's card away on every app; its session keeps the work. */
  dismissBackground: signedInProcedure
    .input(chatInput.extend({ id: z.string().min(1).max(200) }))
    .output(z.object({ dismissed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return {
        dismissed: botLive(hub, input.botId, input.topic ?? null).dismissBackground(input.id),
      };
    }),

  /** A quick side question that does not interrupt the running work; the answer arrives as `aside`. */
  aside: signedInProcedure
    .input(chatInput.extend({ text: z.string().trim().min(1).max(10_000) }))
    .output(z.object({ id: z.string() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return { id: await companyBot(hub, input.botId).aside(input.text, input.topic ?? null) };
    }),

  /**
   * Reacts to a stored message, or to the Bot's newest reply when no row is given; null takes the
   * person's reaction off. A reaction is one emoji, and a person has one per message (a new one
   * replaces it); the Bot reads it as written. Returns the row's reactions now, and every other app
   * following the chat gets them as a `reaction` event.
   */
  react: signedInProcedure
    .input(
      chatInput.extend({
        rowId: z.number().int().nonnegative().optional(),
        emoji: z.string().min(1).max(16).nullable(),
      }),
    )
    .output(
      z.object({
        ok: z.boolean(),
        rowId: z.number().int(),
        reactions: z.array(z.object({ emoji: z.string(), author: z.string() })),
      }),
    )
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const topic = input.topic ?? null;
      const { rowId, reactions } = await companyBot(hub, input.botId).react(
        input.rowId !== undefined ? { rowId: input.rowId } : { newestRole: "assistant" },
        input.emoji,
        topic,
      );
      botLive(hub, input.botId, topic).reacted({ type: "reaction", rowId, reactions });
      return { ok: true, rowId, reactions };
    }),

  /** Stops one helper the Bot sent off; the rest of the turn keeps going. */
  stopHelper: protectedProcedure
    .input(chatInput.extend({ helperId: z.string().min(1).max(256) }))
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      await companyBot(hub, input.botId).interruptHelper(input.helperId, input.topic ?? null);
      return { ok: true };
    }),

  /** Commands the Bot left running in the background. */
  processes: protectedProcedure
    .input(chatInput)
    .output(z.array(z.object({ id: z.string(), command: z.string().nullable() })))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const processes = await companyBot(hub, input.botId).runningProcesses(input.topic ?? null);
      return processes.map((p) => ({ id: p.session_id, command: p.command ?? null }));
    }),

  stopProcess: protectedProcedure
    .input(chatInput.extend({ processId: z.string().min(1).max(256) }))
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const topic = input.topic ?? null;
      const known = await bot.runningProcesses(topic);
      if (!known.some((p) => p.session_id === input.processId)) {
        throw new ORPCError("NOT_FOUND", { message: "No such background command." });
      }
      await bot.killProcess(input.processId, topic);
      return { ok: true };
    }),

  /** Slash commands the Bot's Hermes offers in the chat, besides the chat's own. */
  commands: protectedProcedure
    .input(chatInput)
    .output(z.array(commandSchema))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const catalog = await companyBot(hub, input.botId).commands(input.topic ?? null);
      const seen = new Set<string>();
      const out: z.infer<typeof commandSchema>[] = [];
      for (const [slashed, description] of catalog.pairs ?? []) {
        const name = slashed.replace(/^\//, "");
        const meta = catalog.commands?.[slashed];
        // Terminal-only commands have no meaning in an app.
        if (!name || seen.has(name) || OWN_COMMANDS.has(name) || UNAVAILABLE_COMMANDS.has(name))
          continue;
        if (meta?.desktop === "terminal") continue;
        seen.add(name);
        out.push({
          name,
          description: description.replace(/\s*\(usage:[^)]*\)\s*$/, ""),
          takesArgument: meta?.argument_mode != null || /\(usage:/.test(description),
        });
      }
      return out;
    }),

  /** Runs a Hermes slash command; the client sends, shows or prefills what comes back. */
  command: signedInProcedure
    .input(
      chatInput.extend({
        name: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/i),
        arg: z.string().max(10_000).default(""),
      }),
    )
    .output(commandResultSchema)
    .handler(async ({ context, input }) => {
      if (UNAVAILABLE_COMMANDS.has(input.name.toLowerCase())) {
        throw new ORPCError("BAD_REQUEST", {
          message: "This command is not available in a Bot Chat.",
        });
      }
      const hub = await context.hermes(input.botId);
      const result = await companyBot(hub, input.botId).dispatchCommand(
        input.name,
        input.arg.trim(),
        input.topic ?? null,
      );
      const notice = result.notice?.trim();
      if (result.type === "send" && result.message) {
        return { action: "send" as const, text: result.message, ...(notice ? { notice } : {}) };
      }
      if (result.type === "prefill" && result.message) {
        return { action: "prefill" as const, text: result.message };
      }
      return {
        action: "show" as const,
        text: (result.output ?? notice ?? result.message ?? "").trim(),
      };
    }),

  /** Pauses, resumes or clears the goal the Bot works toward, or stops its loop. */
  control: protectedProcedure
    .input(
      chatInput.extend({
        target: controlTargetSchema,
        action: z.enum(["pause", "resume", "clear"]),
      }),
    )
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      await companyBot(hub, input.botId).control(input.target, input.action, input.topic ?? null);
      return { ok: true };
    }),

  /** Whether the Bot asks before risky steps in this chat, and whether that is off everywhere. */
  askFirst: protectedProcedure
    .input(chatInput)
    .output(askFirstStateSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const sessionId = (await bot.open(input.topic ?? null)).sessionId;
      const [mode, yolo] = await Promise.all([
        bot.call(
          "config.get",
          { key: "approvals.mode", session_id: sessionId },
          z.object({ value: z.unknown() }),
        ),
        bot.call(
          "config.get",
          { key: "yolo", session_id: sessionId },
          z.object({ value: z.unknown() }),
        ),
      ]);
      if (mode.value === "off") return "everywhere-off";
      return yolo.value === "1" || yolo.value === true || yolo.value === "on" ? "off" : "on";
    }),

  /** Switches "ask first" on or off for this chat only; the Bot's own setting stays as it is. */
  setAskFirst: protectedProcedure
    .input(chatInput.extend({ on: z.boolean() }))
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const topic = input.topic ?? null;
      await companyBot(hub, input.botId).setAskFirst(input.on, topic);
      await botLive(hub, input.botId, topic).refreshInfo();
      return { ok: true };
    }),

  /** Saves what a message sent while this Bot writes a reply does, for every chat with it. */
  setBusyInput: protectedProcedure
    .input(botInput.extend({ mode: busyInputSchema }))
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      if (await context.installations?.setRemoteBusyInput(input.botId, input.mode, signal))
        return { ok: true };
      const hub = await context.hermes(input.botId);
      await profiles.setBusyInput(hub, profileName(hub, input.botId), input.mode);
      await refreshBotInfo(hub, input.botId);
      return { ok: true };
    }),
};
