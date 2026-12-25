import { MAX_UPLOAD_BYTES, stageAttachment, transferBytes } from "../files/attachments";
import { chatPlace, FileSeal, refuseTypedFiles, stagedPath } from "../files/refs";
import { uploadName } from "../files/upload-names";
import { companyBot, profileName } from "../company/identity";
import { BindingError } from "../company/bindings";
import { recheckMain } from "../company/conversations";
import { carryOnDesk } from "../carry-on/start";
import { keepBackupReply } from "../company/backup-replies";
import { runChatAt, runMessage } from "../company/chat-dispatch";
import { missingPartsDesk } from "../company/missing-parts";
import { locateProfile } from "../company/profile-dispatch";
import { BotConnection, folder, NoSuchTopic, profiles, type HermesHub } from "@novogent/hermes";
import { ORPCError, eventIterator } from "@orpc/server";
import { z } from "zod";

import { readSharedOne } from "@novogent/auth/shared-conversations";
import { accessAfterRoster } from "../access/access";
import { askFor } from "../access/filters";
import { AUDIENCE_ERROR, sameAudience } from "../company/shared";
import { speechWordsOf } from "../company/speech-words";
import { firstWorkOf, readyStarters, startersOf } from "../company/starters";
import { visibleBots, type CompanySource } from "../company/installations";
import { NotKeptApart, requireApart } from "../company/apart";
import { budgetDesk, PAUSED_ERROR } from "../company/budget";
import { deviceDesk } from "../devices/desk";
import { chatHistoryRouter } from "./chat-history";
import { chatAnswersRouter } from "./chat-answers";
import { protectedProcedure, signedInProcedure } from "../index";
import { botLive, refreshBotInfo } from "../live/bot-live";
import { streamFrom } from "../live/stream";
import { lookoutDesk, NoSuchNote } from "../lookout/desk";
import { withNote } from "../lookout/mark";
import { suggestionDesk } from "../suggestions/desk";
import { memorySilence } from "../memory/silence";
import { botSchema, busyInputSchema } from "../schemas/bots";
import { speechLanguageSchema } from "../schemas/appearance";
import { budgetStopperSchema, type BudgetStopper } from "../schemas/budget";
import {
  chatEventSchema,
  leadingCommand,
  PREVIEW_PROMPT_MAX,
  UNAVAILABLE_COMMANDS,
  uploadSchema,
  type ChatEvent,
} from "../schemas/chat";
import { botFolder } from "../schemas/files";
import { splitNoteQuote } from "../schemas/lookout";
import { personId } from "../schemas/person";
import { firstWorkSchema } from "../schemas/setup";
import { startersSchema } from "../schemas/starters";
import { templateLanguageSchema } from "../schemas/template-format";
import { chatControlsRouter, refuseOwnerCommand } from "./chat-controls";
import {
  botInput,
  chatInput,
  stagedFiles,
  stagedRefs,
  outgoingInput,
  queuedInput,
  sendInput,
  requeuedSchema,
  sentSchema,
} from "../company/chat-input";
import { sentFromSchema } from "../schemas/devices";
import { RECORDING_TYPE } from "../voice-note";

/**
 * `typed`: the words of a person without the marks Hermes and the server put on theirs. `name`:
 * their name as their label shows it, so it names no file where the server writes it.
 */
const { opensCommand, typed, name: shownName } = BotConnection.words;

const commandUnavailable = () =>
  new ORPCError("BAD_REQUEST", { message: "This command is not available in a Bot Chat." });

/** Refuses a message that Hermes would run as a command a Bot Chat never runs. */
function refuseUnavailableCommand(text: string): void {
  const name = leadingCommand(text);
  if (name && UNAVAILABLE_COMMANDS.has(name)) throw commandUnavailable();
}

/**
 * The Bot Chat takes no new turn while the company is paused (`PAUSED`) or a budget stops the Bot
 * (`BUDGET_STOPPED`, `by` naming the budget). Hermes refuses the turn too, in its own English
 * words; this refusal tells the person why in their language.
 */
const stopped = {
  BUDGET_STOPPED: { status: 409, data: z.object({ by: budgetStopperSchema }) },
  ...PAUSED_ERROR,
  /** Several people work with the Bot, and its Hermes did not confirm it keeps them apart. */
  NOT_KEPT_APART: { status: 503 },
  ...AUDIENCE_ERROR,
} as const;

interface TurnErrors {
  BUDGET_STOPPED: (options: { data: { by: BudgetStopper } }) => Error;
  PAUSED: () => Error;
  NOT_KEPT_APART: () => Error;
  AUDIENCE_CHANGED: () => Error;
}

type Sending = CompanySource & { session: { user: { id: string } } };

/** Refuses a message too when other people read the topic now than its writer saw (`audience`). */
async function refuseStopped(
  context: Sending,
  { botId, topic, audience }: { botId: string; topic?: string | null; audience?: string },
  errors: TurnErrors,
): Promise<void> {
  const desk = budgetDesk(context);
  if (await desk.isPaused(botId)) throw errors.PAUSED();
  const by = await desk.stoppedBy(botId);
  if (by) throw errors.BUDGET_STOPPED({ data: { by } });
  await requireApart(context, botId, { asker: context.session.user.id }).catch((error: unknown) => {
    throw error instanceof NotKeptApart ? errors.NOT_KEPT_APART() : error;
  });
  if (!(await sameAudience(context.db, topic, audience, context.session.user.id)))
    throw errors.AUDIENCE_CHANGED();
}

/** Everything that keeps a message a person wrote from starting or joining a turn. */
async function refuseMessage(
  context: Parameters<typeof refuseOwnerCommand>[0] & Sending,
  input: Parameters<typeof refuseOwnerCommand>[1] &
    Parameters<typeof refuseStopped>[1] & { text: string },
  text: string,
  errors: TurnErrors,
): Promise<void> {
  refuseTypedFiles(context.access, input.text);
  refuseUnavailableCommand(text);
  await refuseOwnerCommand(context, input, text);
  await refuseStopped(context, input, errors);
}

const withRefs = chatInput.extend(stagedRefs);
const named = z.object(stagedFiles);

/** The files staged for a message in this chat, as Hermes names them. */
const stagedIn = (
  context: Parameters<typeof stagedPath>[0],
  input: z.infer<typeof withRefs>,
): z.infer<typeof named> => ({
  ...(input.images
    ? {
        images: input.images.map((each) => ({
          ...each,
          path: stagedPath(context, input, each.path),
        })),
      }
    : {}),
  ...(input.files ? { files: input.files.map((each) => stagedPath(context, input, each)) } : {}),
});

/** The computer a message was sent from, when its desktop app proves it (ADR-031). */
const computerOf = (
  context: CompanySource & { session: { user: { id: string }; session: { id: string } } },
  { botId, topic, from }: Pick<z.infer<typeof sendInput>, "botId" | "topic" | "from">,
) =>
  from
    ? deviceDesk(context.db).sentFrom(
        { userId: context.session.user.id, sessionId: context.session.session.id },
        { botId, topic: topic ?? null },
        from,
        context.hermes,
      )
    : null;

/** How Hermes names the person writing a turn (ADR-026). */
const authorOf = (user: { id: string; name: string }) => ({
  id: personId(user.id),
  name: user.name,
});

/** A person's message comes before a reply that waits to go on in the chat, and replaces it. */
const replacesWait = (
  context: CompanySource,
  { botId, topic }: { botId: string; topic?: string | null | undefined },
  spoken?: { call: boolean },
) => carryOnDesk(context).wrote({ botId, topic: topic ?? null }, spoken);

/** What the person rewrote, once nothing refuses it: the text, who wrote it and from where. */
async function rewritten(
  context: Parameters<typeof refuseMessage>[0] &
    Parameters<typeof computerOf>[0] & { session: { user: { name: string } } },
  input: Parameters<typeof refuseMessage>[1] & Parameters<typeof computerOf>[1],
  errors: TurnErrors,
) {
  await refuseMessage(context, input, input.text, errors);
  return {
    computer: await computerOf(context, input),
    words: { text: typed(input.text), author: authorOf(context.session.user) },
  };
}

/**
 * Saves a file a person sends in the Bot's own folder of the working folder, under a free name, and
 * returns where it is on disk; null without a working folder or for a name it refuses. The same file
 * sent again is the one already there.
 */
async function keepInFolder(
  hub: HermesHub,
  botId: string,
  name: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<string | null> {
  if (!hub.workspace) return null;
  try {
    const entry = await folder.saveOnce(hub.api, `${botFolder(botId)}/uploads/${name}`, bytes);
    return await folder.locate(hub.api, entry.path);
  } catch (error) {
    if (error instanceof folder.FolderUnavailable) return null;
    if (error instanceof folder.FolderRefused && error.reason === "name") return null;
    throw error;
  }
}

/**
 * The message as the Bot receives it: with the lookout note quote it opens with marked as the
 * lookout's, or as it is, counting one more message the sender wrote past a note showing in the
 * chat. A note whose quote the sender took out of the message goes as a message without one.
 */
async function carryNote(
  source: CompanySource,
  sender: { id: string; name: string },
  botId: string,
  topic: string | null,
  noteId: string | undefined,
  text: string,
): Promise<string> {
  const lookout = lookoutDesk(source);
  const quoted = noteId ? splitNoteQuote(text) : null;
  if (!noteId || !quoted) {
    void lookout.passed(sender.id, botId, topic).catch(() => undefined);
    return text;
  }
  try {
    await lookout.carry(sender.id, noteId, botId, topic);
    return withNote({ id: noteId, name: shownName(sender.name) }, quoted.note, quoted.rest);
  } catch (error) {
    if (error instanceof NoSuchNote)
      throw new ORPCError("BAD_REQUEST", { message: "No such note in this chat." });
    throw error;
  }
}

export const botsRouter = {
  /** All active homes, primary first. Never substitute one roster for a missing home. */
  list: protectedProcedure.output(z.array(botSchema)).handler(async ({ context }) => {
    const bots = await visibleBots(context);
    const access = await accessAfterRoster(context);
    return bots.filter(({ id }) => access.sees(id));
  }),

  /**
   * The ways to start a chat with the Bot that work now, in `language` where they are its template's.
   * None: the client shows the general ones. `firstWork` is set for an owner whose setup with this Bot
   * still waits for a first piece of work, which goes before the Bot's own.
   */
  starters: protectedProcedure
    .input(botInput.extend({ language: templateLanguageSchema }))
    .output(z.object({ starters: startersSchema, firstWork: firstWorkSchema.nullable() }))
    .handler(async ({ context, input, signal }) => {
      const { bot } = await locateProfile(context, input.botId);
      const starters = startersOf(context, bot, input.language);
      const owner = context.person?.superadmin === true;
      const [ready, firstWork] = await Promise.all([
        readyStarters(context, input.botId, starters, signal),
        owner ? firstWorkOf(context, input.botId, signal) : null,
      ]);
      return { starters: ready, firstWork };
    }),

  ...chatHistoryRouter,
  ...chatAnswersRouter,
  /**
   * Live events of the Bot Chat until the client disconnects. The stream opens with the state as it
   * stands (settings, goal, open asks, the running turn so far and helpers still out), then carries
   * every change.
   */
  events: protectedProcedure
    .input(chatInput)
    .output(eventIterator(chatEventSchema))
    .handler(async function* ({ context, input, signal }) {
      const { botId } = input;
      const target = await locateProfile(context, botId);
      const topic = input.topic ?? null;
      const userId = context.session?.user.id ?? null;
      const lookout = lookoutDesk(context);
      const note = userId ? await lookout.current(userId, botId, topic).catch(() => null) : null;
      const carryOn = carryOnDesk(context);
      const parts = missingPartsDesk(context);
      const silence = memorySilence(context.db);
      const shared = topic !== null && (await readSharedOne(context.db, topic)) !== null;
      const suggestions = suggestionDesk(context);
      // What the server keeps beside the chat; no Hermes stream carries it.
      const subscribeBeside = (listener: (event: ChatEvent) => void) => {
        const releases = [
          carryOn.subscribe({ botId, topic }, (carry) => listener({ type: "carry", carry })),
          parts.subscribe(botId, topic, (reply) => listener({ type: "without", ...reply })),
          silence.subscribe(botId, (standing) => listener({ type: "memory", ...standing })),
          ...(userId && !shared
            ? [
                suggestions.subscribe(botId, topic, userId, (text) =>
                  listener({ type: "suggestion", text }),
                ),
              ]
            : []),
          ...(userId
            ? [
                lookout.subscribe(botId, topic, userId, (shown) =>
                  listener({ type: "lookout", note: shown }),
                ),
              ]
            : []),
        ];
        return () => {
          for (const release of releases) release();
        };
      };
      const carry = carryOn.current({ botId, topic });
      const next = userId && !shared ? suggestions.current(botId, topic, userId) : null;
      const initial: ChatEvent[] = [
        { type: "memory", ...silence.standing(botId) },
        ...(note ? [{ type: "lookout", note } as const] : []),
        ...(carry ? [{ type: "carry", carry } as const] : []),
        ...(next ? [{ type: "suggestion", text: next } as const] : []),
      ];
      const keep = (event: ChatEvent) =>
        void keepBackupReply(context.db, { botId, topic }, event).catch(() => undefined);
      const seal = await FileSeal.of(context, botId, chatPlace(topic));
      const shown = (event: ChatEvent): ChatEvent =>
        event.type === "ask.open"
          ? { ...event, ask: askFor(context.access, input.botId, event.ask, shared) }
          : seal.event(event);
      if (target.kind === "remote") {
        const done = new AbortController();
        const active = signal ? AbortSignal.any([signal, done.signal]) : done.signal;
        const hearing = [lookout, parts, suggestions].map((desk) => desk.observeTurn(botId, topic));
        let failure: unknown;
        yield* streamFrom<ChatEvent>(
          (listener) => {
            const releaseBeside = subscribeBeside(listener);
            const follow = async () => {
              for await (const event of target.home.followChat(target.bot, topic, active)) {
                if (active.aborted) return;
                for (const hear of hearing) hear(event);
                keep(event);
                listener(shown(event));
              }
            };
            void follow()
              .catch((error: unknown) => {
                failure = error;
              })
              .finally(() => done.abort());
            return () => {
              done.abort();
              releaseBeside();
            };
          },
          active,
          initial,
        );
        if (failure && !signal?.aborted) throw new BindingError("unreachable");
        return;
      }
      const hub = target.hub;
      hub.prefer(target.bot.profile.name);
      const { retired } = companyBot(hub, botId);
      const live = botLive(hub, botId, topic);
      await live.start().catch((error: unknown) => {
        // The stream is already open, past the check that looks for a lost chat again.
        if (error instanceof NoSuchTopic && userId) recheckMain(context, botId, userId);
        throw error;
      });
      lookout.follow(botId, topic, live);
      parts.follow(botId, topic, live);
      suggestions.follow(botId, topic, live);
      yield* streamFrom<ChatEvent>(
        (listener) => {
          const release = live.subscribe((event) => {
            keep(event);
            listener(shown(event));
          });
          const releaseBeside = subscribeBeside(listener);
          void live.refreshInfo();
          return () => {
            release();
            releaseBeside();
          };
        },
        // A renamed Bot goes on under another connection: the stream ends and the client opens it again.
        signal ? AbortSignal.any([signal, retired]) : retired,
        [...live.snapshot().map(shown), ...initial],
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
   * and `files` are what `bots.upload` answered in this chat; a file goes into the text as the
   * reference Hermes reads. `NOT_TAKEN` when the reply ended just before a message meant to change or join it: it was not
   * sent, and the person sends it again. `from` names the desktop app it was sent from; one that
   * nothing proves is left out, and the message goes as from a browser.
   */
  send: signedInProcedure
    .input(sendInput)
    .output(sentSchema)
    .errors(stopped)
    .handler(async ({ context, input: given, errors }) => {
      const input = { ...given, text: typed(given.text) };
      const staged = stagedIn(context, input);
      const files = staged.files ?? [];
      const text = [input.text, ...files].filter(Boolean).join("\n\n");
      if (!text && !input.images?.length) {
        throw new ORPCError("BAD_REQUEST", { message: "Nothing to send." });
      }
      if (
        input.hidden &&
        (text.length > PREVIEW_PROMPT_MAX || input.images?.length || files.length || input.note)
      )
        throw new ORPCError("BAD_REQUEST", { message: "A preview sends a short prompt only." });
      // A page writes this one, so not even an owner's rights make it a command.
      if (input.hidden && opensCommand(text)) throw commandUnavailable();
      await refuseMessage(context, input, text, errors);
      const { botId, note, from: _from, audience: _, ...fields } = input;
      const sender = context.session.user;
      const body = input.hidden
        ? text
        : await carryNote(context, sender, botId, input.topic ?? null, note, text);
      const computer = await computerOf(context, input);
      await replacesWait(context, input, { call: input.voice !== undefined });
      const result = await runMessage(
        context,
        botId,
        { op: "send", input: { ...fields, ...staged, author: authorOf(sender) }, body },
        computer,
      );
      if (result.op !== "send") throw new BindingError("mismatch");
      return result.sent;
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
      await refuseStopped(context, input, errors);
      const { botId, language } = input;
      const topic = input.topic ?? null;
      const author = authorOf(context.session.user);
      const target = await locateProfile(context, botId);
      const bytes = new Uint8Array(await input.audio.arrayBuffer());
      const words = await speechWordsOf(context.db, context.session.user.id);
      const answer = await transferBytes(
        bytes,
        { mime: input.audio.type, language, words },
        async (part) => {
          const reply = await runChatAt(target, {
            kind: "voice",
            action: { op: "recording", author, topic, part },
          });
          if (reply.kind !== "voice") throw new BindingError("mismatch");
          return reply.result;
        },
      );
      if (typeof answer === "string") throw errors[answer]();
      await replacesWait(context, input);
      void lookoutDesk(context)
        .passed(context.session.user.id, botId, topic)
        .catch(() => undefined);
      return answer;
    }),

  /**
   * Takes back a message waiting in the queue; false when its turn already started. Only its sender
   * takes it back, when this server saw who sent it.
   */
  unqueue: signedInProcedure
    .input(chatInput.extend({ id: z.string().min(1).max(200) }))
    .output(z.object({ removed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const { botId, ...fields } = input;
      const reply = await runMessage(context, botId, {
        op: "unqueue",
        ...fields,
        author: authorOf(context.session.user),
      });
      if (reply.op !== "unqueue") throw new BindingError("mismatch");
      return { removed: reply.removed };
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
      const seal = await FileSeal.of(context, botId, chatPlace(input.topic));
      const fields = {
        name: uploadName(file.name.replace(/[\\/\0]/g, "_").slice(0, 200) || "file"),
        topic: input.topic ?? null,
        mime: file.type,
      };
      const bytes = new Uint8Array(await file.arrayBuffer());
      signal?.throwIfAborted();
      const remote = await context.installations?.remoteBinding(botId);
      const primary = await context.hermes();
      if (remote) {
        const upload = await remote.home.upload(remote.bot, bytes, fields, signal);
        await remote.verify();
        signal?.throwIfAborted();
        await keepInFolder(primary, botId, fields.name, bytes);
        return seal.upload(upload);
      }
      const hub = await context.hermes(botId);
      const bot = companyBot(hub, botId);
      if (hub === primary) {
        const kept = await keepInFolder(primary, botId, fields.name, bytes);
        return seal.upload(await stageAttachment(bot, bytes, fields, kept));
      }
      const upload = await stageAttachment(bot, bytes, fields, null);
      signal?.throwIfAborted();
      await keepInFolder(primary, botId, fields.name, bytes);
      return seal.upload(upload);
    }),

  /** Edits a stored message of the person and runs the turn again from there. */
  resend: signedInProcedure
    .input(
      outgoingInput.extend({
        rowId: z.number().int().nonnegative(),
        text: z.string().trim().min(1).max(100_000),
        /** The app's own id for the new message, which the chat's `said` event carries back. */
        clientId: z.string().min(1).max(100).optional(),
        /** As with `send`. */
        from: sentFromSchema.optional(),
      }),
    )
    .output(z.object({ accepted: z.boolean() }))
    .errors(stopped)
    .handler(async ({ context, input, errors }) => {
      const { computer, words } = await rewritten(context, input, errors);
      const { botId, audience: _, from: _from, ...fields } = input;
      const work = { op: "resend", ...fields, ...words } as const;
      await replacesWait(context, input);
      const reply = await runMessage(context, botId, work, computer);
      if (reply.op !== "resend") throw new BindingError("mismatch");
      return { accepted: reply.accepted };
    }),

  stop: protectedProcedure
    // With no reply running a stop ends the helpers still out; `turnOnly` leaves them at work.
    .input(chatInput.extend({ turnOnly: z.boolean().optional() }))
    .output(z.object({ stopped: z.boolean() }))
    .handler(async ({ context, input }) => {
      const { botId, ...fields } = input;
      const reply = await runMessage(context, botId, { op: "stop", ...fields });
      if (reply.op !== "stop") throw new BindingError("mismatch");
      return { stopped: reply.stopped };
    }),

  /**
   * Summarizes the Bot Chat's earlier messages now, to make room; the chat's own compaction lines
   * show it. `false` when Hermes refused, for one while a reply is running.
   */
  summarize: protectedProcedure
    .input(chatInput)
    .output(z.object({ summarized: z.boolean() }))
    .handler(async ({ context, input }) => {
      const { botId, ...fields } = input;
      const reply = await runMessage(context, botId, { op: "summarize", ...fields });
      if (reply.op !== "summarize") throw new BindingError("mismatch");
      return { summarized: reply.summarized };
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
      const { computer, words } = await rewritten(context, input, errors);
      const { botId, audience: _, from: _from, ...fields } = input;
      const work = { op: "requeue", ...fields, ...words, how: "queue" } as const;
      await replacesWait(context, input);
      const reply = await runMessage(context, botId, work, computer);
      if (reply.op !== "requeue") throw new BindingError("mismatch");
      return reply.result;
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
      await refuseStopped(context, input, errors);
      const { botId, audience: _, from: _from, ...fields } = input;
      const computer = await computerOf(context, input);
      const author = authorOf(context.session.user);
      await replacesWait(context, input);
      const reply = await runMessage(
        context,
        botId,
        { op: "requeue", ...fields, author, how: "steer" },
        computer,
      );
      if (reply.op !== "requeue") throw new BindingError("mismatch");
      return reply.result;
    }),

  /**
   * Asks the Bot to do something in the background: a fresh agent of the Bot works on it in its own
   * session beside the chat, which stays free. Every app following the chat shows it running, and
   * its result or failure as a `background` event. Files staged by `bots.upload` go with it.
   */
  background: signedInProcedure
    .input(chatInput.extend({ text: z.string().trim().min(1).max(100_000), ...stagedRefs }))
    .output(z.object({ id: z.string() }))
    .errors(stopped)
    .handler(async ({ context, input, errors }) => {
      refuseTypedFiles(context.access, input.text);
      await refuseStopped(context, input, errors);
      const { botId, ...fields } = input;
      const reply = await runMessage(context, botId, {
        op: "background",
        ...fields,
        text: typed(input.text),
        ...stagedIn(context, input),
        author: authorOf(context.session.user),
      });
      if (reply.op !== "background") throw new BindingError("mismatch");
      return { id: reply.id };
    }),

  /** Takes a background request's card away on every app; its session keeps the work. */
  dismissBackground: signedInProcedure
    .input(chatInput.extend({ id: z.string().min(1).max(200) }))
    .output(z.object({ dismissed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const { botId, ...fields } = input;
      const reply = await runMessage(context, botId, { op: "dismissBackground", ...fields });
      if (reply.op !== "dismissBackground") throw new BindingError("mismatch");
      return { dismissed: reply.dismissed };
    }),

  /** A quick side question that does not interrupt the running work; the answer arrives as `aside`. */
  aside: signedInProcedure
    .input(chatInput.extend({ text: z.string().trim().min(1).max(10_000) }))
    .output(z.object({ id: z.string() }))
    .handler(async ({ context, input }) => {
      refuseTypedFiles(context.access, input.text);
      const { botId, ...fields } = input;
      const text = typed(input.text);
      const reply = await runMessage(context, botId, { op: "aside", ...fields, text });
      if (reply.op !== "aside") throw new BindingError("mismatch");
      return { id: reply.id };
    }),

  ...chatControlsRouter,
  /** Saves what a message sent while this Bot writes a reply does, for every chat with it. */
  setBusyInput: protectedProcedure
    .input(botInput.extend({ mode: busyInputSchema }))
    .output(z.object({ ok: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      if (await context.installations?.setRemoteBusyInput(input.botId, input.mode, signal))
        return { ok: true };
      const hub = await context.hermes(input.botId);
      await profiles.setBusyInput(hub, profileName(hub, input.botId), input.mode);
      await refreshBotInfo(companyBot(hub, input.botId));
      return { ok: true };
    }),
};
