import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { realpath } from "node:fs/promises";
import { promisify } from "node:util";

import { z } from "zod";

import {
  askFromPrompt,
  askFromRequest,
  requestResult,
  type Ask,
  type AskAnswer,
  type AskSource,
} from "./asks";
import {
  assertTopicId,
  BOT_CHAT_TITLE,
  branchTitle,
  ChatBusy,
  ChatNotExported,
  cleanTitle,
  isMainChatTitle,
  isTopicRow,
  NoSuchMessage,
  NoSuchTopic,
  PERSON_CHAT_TITLE,
  sessionListSchema,
  titlesMatch,
  toTopic,
  topicTitle,
  TopicTitleTaken,
  type ChatExportFormat,
  type SessionRow,
  type Topic,
} from "./chats";
import { AttachUnavailable, type AttachQueue } from "./attach-queue";
import {
  authoredSubmission,
  labelled,
  labelName,
  readLabel,
  signedSubmission,
  type Author,
} from "./authors";
import { readConnectionOperation, type ConnectionOperation } from "./connectors";
import { DeviceConnection, type DeviceConnectionOptions } from "./device-connection";
import {
  controlSchema,
  normalizeEvent,
  toControl,
  toTodoItems,
  type ControlState,
  type HermesEvent,
  type TodoItem,
} from "./events";
import {
  loadGatewayClient,
  type GatewayClient,
  type GatewayGrant,
  type RawServerRequest,
} from "./gateway-module";
import { isParked, profileDirectory } from "./discovery";
import { hermesProcessEnv, hermesRoot, type HermesInstall } from "./install";
import { assertProfileName } from "./profile-name";
import {
  relayReceiptSchema,
  relaySubmission,
  type RelayReceipt,
  type TeammateDelivery,
} from "./teammates";
import {
  keepsCommand,
  namesFolderFiles,
  opensCommand,
  personWords,
  quotedWords,
  relayedWords,
  typedWords,
  unsignedWords,
} from "./words";
import { draftedGoal } from "./goal";
import {
  admissionStatusSchema,
  attachedImageSchema,
  attachGrantSchema,
  chatInfoSchema,
  commandResultSchema,
  commandsCatalogSchema,
  correctionOf,
  fileAttachSchema,
  messageReactSchema,
  openedPlaceSchema,
  processListSchema,
  readPending,
  sessionOpenSchema,
  sessionPendingSchema,
  steerResultSchema,
  submitResultSchema,
  turnReceiptSchema,
  transcriptSchema,
  turnAdmission,
  turnInput,
  type ChatInfo,
  type CommandResult,
  type CommandsCatalog,
  type Correction,
  type HermesProcess,
  type LostPrompt,
  type PendingAdmissions,
  type StoredRow,
  type TranscriptPage,
} from "./schemas";

const run = promisify(execFile);

/** What a connection reports to its listeners: Hermes events plus the asks it holds open. */
export type BotEvent =
  | HermesEvent
  | { type: "ask.open"; ask: Ask }
  /** `settled`: Hermes closed it without this server's answer (answered elsewhere, or timed out). */
  | { type: "ask.close"; id: string; outcome: "answered" | "cancelled" | "settled" }
  /** The connection to Hermes came back; anything a listener kept may have moved meanwhile. */
  | { type: "resync" };

export interface BotChat {
  /** Runtime session id for submit, interrupt and events. */
  sessionId: string;
  storedSessionId: string | null;
  running: boolean;
  messages: StoredRow[];
  /** The plan the running turn keeps, when Hermes reported one. */
  todo: { items: TodoItem[]; revision: number } | null;
  /** The connection card open on the chat, when there is one. */
  connection: ConnectionOperation | null;
  /** Hermes's queue when the chat was opened, the admissions already running and any lost turn. */
  pending: PendingAdmissions;
}

/** A picture staged by `attachImage` (Hermes's image cache), named with its type. */
export interface StagedImage {
  path: string;
  mime: string;
}

/** What became of a message folded into a running reply (`steer`, `redirect`). */

export interface SubmitOptions {
  /** Pictures staged by `attachImage`. */
  attachments?: StagedImage[];
  /** A rewind: drop the person's stored message with this row id and everything after it first. */
  rewindToRowId?: number;
  /**
   * A turn the person said on a call: Hermes answers it briefly in plain spoken sentences.
   * `context` is model input only (the recent spoken conversation and how to end the call); the
   * stored message stays the person's words. `interrupted`: they talked over the last reply.
   */
  voice?: { context?: string; interrupted?: boolean };
  /**
   * The running turn's admission (`runningAdmission`) to stop for this message: Hermes stores the
   * message first, then stops that turn, and runs the message next. A turn that already ended is
   * not stopped and the message still runs next. Never with `queued`, which Hermes refuses.
   */
  interrupt?: string;
  /**
   * Run after the turn being written, never folded into it (Hermes's queue). Hermes runs the queued
   * messages of one person in a row as one turn; another person's message starts a turn of its own.
   */
  queued?: boolean;
  /** The topic to send to; the Bot Chat when absent or null. */
  topic?: string | null;
  /**
   * A prompt of the server's own (a live preview, a new company's setup): a real turn whose stored
   * row Hermes types `hidden`, so no message of a person shows for it. No person started such a
   * turn: Hermes leaves the row out of the transcript, where a turn's person is read.
   */
  hidden?: boolean;
  /**
   * The person who wrote the turn (`person:<user id>` and their name). The message reaches Hermes
   * as `[Name] text` with the author in its submission id, so the Bot and the stored row both know
   * who wrote it; the messages Hermes titles a topic from keep the name in that id alone. Hermes
   * hands the author to the memory provider, which keeps what each person says under that person
   * (ADR-026).
   */
  author?: Author;
  /** A company-issued operation ID on an authenticated companion connection. */
  operation?: string;
  /**
   * The person whose decision the message carries, when the words are the server's own: the stored
   * row is tied to them by its submission id, so the turn runs with their rights unless `hidden`
   * keeps the row out of the transcript; the message gets no label and the memory provider is not
   * told they said it.
   */
  onBehalfOf?: Author;
}

export interface BotConnectionOptions {
  install: HermesInstall;
  profile: string;
  /** Attribution label sent on session.create. */
  client?: { name: string; version?: string };
  /** Working folder of the sessions this connection creates and opens (the company's workspace). */
  cwd?: string;
  log?: (line: string) => void;
  /** Spaces out the attach runs of the company's Bots. */
  attaches: AttachQueue;
  /** Pin a first attach, then compare every reconnect with the last verified roster. */
  confirmProof: (proof: string) => boolean;
  /**
   * Whether Hermes still lists `profile`, asked once its attach failed: a folder Hermes left behind
   * (a cache written after a delete) is no profile, and only Hermes's own list says so.
   */
  listed: (profile: string) => Promise<boolean>;
}

interface OpenAsk {
  ask: Ask;
  source: AskSource;
  /** The approval's own `request_id`, which `approval.cancelled` names. */
  approvalRequestId?: string;
  responding?: boolean;
}

const approvalRequestId = z.object({ request_id: z.string().nullish() });
const sessionRevisionSchema = z.object({
  revision: z.number(),
  execution_generation: z.number().nullish(),
});
/** Hermes's refusal of a `session.mutate` whose expected revision or generation moved on. */
const revisionConflictSchema = z.object({
  data: z.object({ reason: z.enum(["revision_conflict", "stale_generation"]) }),
});
/** The `session.mutate` operations Hermes takes only at the chat's current execution generation. */
const GENERATION_FENCED = new Set([
  "branch",
  "compress",
  "delete",
  "model",
  "reset",
  "rewind",
  "workspace",
]);
const rowRefusedSchema = z.object({ data: z.object({ reason: z.literal("invalid_params") }) });
const exportSchema = z.object({ content: z.string() });
const exportRefusedSchema = z.object({
  data: z.object({ reason: z.enum(["export_too_large", "not_found"]) }),
});
/** Rendering a long chat as a file reads all of it; Hermes's own client gives it a minute. */
const EXPORT_TIMEOUT_MS = 120_000;
const busyRefusedSchema = z.object({
  data: z.object({ reason: z.enum(["session_busy", "unknown_execution"]) }),
});
/**
 * How long the server waits for a side answer of its own. Hermes gives the side call up to 180 s
 * when it falls back from the warm fork; an answer that late has nothing left to say.
 */
const SIDE_ANSWER_MS = 120_000;
const branchedSchema = z.object({ branched_session_id: z.string() });
/** How many numbered titles a branch tries before it gives up. */
const FREE_TITLE_TRIES = 20;
/** Hermes replaces a placeholder title until a chat's third message (`maybe_auto_title`). */
const TITLING_MESSAGES = 3;
/** The stored rows read to count them; a chat that holds more is past its title. */
const TITLING_PAGE = 50;
const promptsSchema = z.object({
  prompts: z
    .array(
      z.object({
        kind: z.enum(["approval", "clarify"]),
        prompt_id: z.string(),
        execution_generation: z.number(),
        choices: z.array(z.string()).nullish(),
        command: z.string().nullish(),
        description: z.string().nullish(),
        question: z.string().nullish(),
        multi_select: z.boolean().nullish(),
        timeout_s: z.number().nullish(),
      }),
    )
    .nullish(),
  todo_state: z.object({ todos: z.array(z.unknown()), revision: z.number() }).nullish(),
  pending_connection: z.unknown().optional(),
  execution_generation: z.number().nullish(),
});
/** The execution generation every event of a session carries in its payload. */
const generationStamp = z.object({ execution_generation: z.number() });
/** Hermes's refusal of a call naming a session it no longer has (its stored receipt is gone). */
const chatGoneSchema = z.object({
  data: z.object({ reason: z.enum(["not_found", "storage_unavailable"]) }),
});

/** The Bot's Hermes profile does not exist, so no attach can reach it: it was deleted, or never made. */
export class NoSuchBot extends Error {}

/**
 * A `/loop` of another command or a `/goal gate add`, which Hermes would run by itself later with
 * nobody's rights. A shell line is nothing a person types into Novogent, whoever they are.
 */
export class CommandRefused extends Error {}

/** What Hermes puts between corrections it takes into a turn at once (`_redirect_text`). */
const NEXT_CORRECTION = "\n\n[Additional user correction]\n";

/** Hermes's names for the command that joins a message to the running turn. */
const STEERS: ReadonlySet<string> = new Set(["steer", "s"]);

/** One Bot (Hermes profile): its gateway connection, its Bot Chat, its live events and its asks. */
export class BotConnection {
  readonly profile: string;
  private readonly options: BotConnectionOptions;
  private readonly lifetime = new AbortController();
  private client: GatewayClient | null = null;
  private starting: Promise<GatewayClient> | null = null;
  private summaries: { connection: BotConnection; pending: Map<string, Promise<unknown>> } | null =
    null;
  private botChat: Promise<BotChat> | null = null;
  private chatSessionId: string | null = null;
  private chatStoredId: string | null = null;
  /** The topics this connection attached to, by topic id (which is also their runtime id). */
  private readonly topics = new Map<string, Promise<BotChat>>();
  /** Each open chat's newest execution generation, from resume snapshots and event stamps. */
  private readonly generations = new Map<string, number>();
  /**
   * The words people changed each chat's running turn with (`redirect`). Hermes stores them in a row
   * that names nobody, so whose they are is known here alone, and for that turn alone.
   */
  private readonly corrections = new Map<
    string,
    { generation: number; said: { author: string; text: string }[] }
  >();
  private readyCount = 0;
  /** Chats whose turn kept the old settings through a `reattach`; reattached when that turn ends. */
  private readonly unsettled = new Set<string>();
  /** Topics past the messages Hermes titles a chat from (`namesTopic`). */
  private readonly titled = new Set<string>();
  private readonly listeners = new Set<(event: BotEvent) => void>();
  private readonly asks = new Map<string, OpenAsk>();
  /** Side answers the server waits on, by the question text Hermes sends back with the answer. */
  private readonly sideWaits = new Map<string, (answer: string | null) => void>();

  /**
   * What Hermes would read in words that are not the server's own, for the doors that take them:
   * `typed` cleans a person's message, `quoted` words the server puts inside a text of its own,
   * `relayed` a teammate's signed message and `name` a person's name anywhere in a message.
   */
  static readonly words = {
    namesFolderFiles,
    opensCommand,
    typed: typedWords,
    quoted: quotedWords,
    relayed: relayedWords,
    name: labelName,
  };

  constructor(options: BotConnectionOptions) {
    assertProfileName(options.profile);
    this.profile = options.profile;
    this.options = options;
  }

  /** The company's working folder this connection opens sessions in, when one is set. */
  get workspace(): string | undefined {
    return this.options.cwd;
  }

  /** Receives this Bot's events from now on. Returns an unsubscribe function. */
  subscribe(listener: (event: BotEvent) => void): () => void {
    this.listeners.add(listener);
    void this.gateway().catch((error: unknown) => this.log(`connect failed: ${String(error)}`));
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Opens the Bot Chat, creating it on first use. Concurrent callers share one open. */
  openBotChat(): Promise<BotChat> {
    this.botChat ??= this.resolveBotChat().then(
      (chat) => {
        this.chatSessionId = chat.sessionId;
        this.chatStoredId = chat.storedSessionId;
        return chat;
      },
      (error: unknown) => {
        this.botChat = null;
        throw error;
      },
    );
    return this.botChat;
  }

  /**
   * Opens a chat of this Bot: its Bot Chat for `null`, otherwise one of its topics, attaching this
   * connection to the chat's events. Concurrent callers share one open.
   */
  open(topic: string | null = null): Promise<BotChat> {
    if (topic === null) return this.openBotChat();
    assertTopicId(topic);
    let opened = this.topics.get(topic);
    if (!opened) {
      opened = this.resumeTopic(topic).catch((error: unknown) => {
        this.topics.delete(topic);
        throw error;
      });
      this.topics.set(topic, opened);
    }
    return opened;
  }

  /**
   * True when an event belongs to that chat (the Bot Chat for `null`) rather than to another
   * conversation of the same profile. An event of no conversation belongs to every chat.
   */
  belongsTo(event: BotEvent, topic: string | null = null): boolean {
    const id = topic ?? this.chatSessionId;
    if (event.type === "ask.open") return event.ask.sessionId === id;
    return !("sessionId" in event) || !event.sessionId || event.sessionId === id;
  }

  /** The Bot's most recent topics; `archived` lists the archived ones instead. */
  async listTopics(options: { archived?: boolean } = {}): Promise<Topic[]> {
    if (!options.archived) return (await this.topicRows(false)).map((row) => toTopic(row, false));
    // The plain listing leaves archived conversations out and the hidden-inclusive one keeps them.
    const [shown, all] = await Promise.all([this.topicRows(false), this.topicRows(true)]);
    const live = new Set(shown.map((row) => row.id));
    return all.filter((row) => !live.has(row.id)).map((row) => toTopic(row, true));
  }

  /**
   * Topic rows from both of Hermes's listings: the live one holds the conversations someone has
   * open, and the stored one those closed by their last viewer or left unrestored by a restart.
   * `query` searches the stored listing for an id or title past its first page; `live` reads the
   * live one too.
   */
  private async topicRows(hidden: boolean, query?: string, live = !query): Promise<SessionRow[]> {
    const base = { picker: true, limit: 200, ...(hidden ? { include_hidden: true } : {}) };
    const [open, stored] = await Promise.all([
      live ? this.request("session.list", base, sessionListSchema) : { sessions: [] },
      this.request(
        "session.list",
        { ...base, scope: "stored", ...(query ? { query } : {}) },
        sessionListSchema,
      ),
    ]);
    const seen = new Set<string>();
    return [...open.sessions, ...stored.sessions].filter((row) => {
      if (seen.has(row.id) || !isTopicRow(row)) return false;
      seen.add(row.id);
      return true;
    });
  }

  /**
   * The session of a person's own main conversation, by its title ({@link PERSON_CHAT_TITLE}).
   * Hermes resolves or makes it under one lock, as it does the Bot Chat.
   */
  async personChat(title: string): Promise<string> {
    if (!PERSON_CHAT_TITLE.test(title)) throw new Error("Not a person's chat title");
    const raw = await this.request(
      "session.create",
      {
        title,
        follow_profile_config: true,
        ...(this.options.cwd ? { cwd: this.options.cwd } : {}),
      },
      z.unknown(),
    );
    const opened = sessionOpenSchema.parse(raw);
    const id = opened.stored_session_id ?? opened.session_id;
    await this.keepInWorkspace(id, raw);
    return id;
  }

  /**
   * The topic a session belongs to, or null. A Hermes set to open a new session when it shortens a
   * long chat lists that one beside the topic it continues.
   */
  async topicOf(session: string): Promise<string | null> {
    const rows = await this.topicRows(true);
    return rows.find((row) => row.id === session || row.resolved_id === session)?.id ?? null;
  }

  /** The people's own main conversations with this Bot, as Hermes lists them. */
  async personChats(): Promise<Topic[]> {
    return (await this.topicRows(true, "Private chat ", true))
      .filter((row) => PERSON_CHAT_TITLE.test(row.title ?? ""))
      .map((row) => toTopic(row, false));
  }

  /**
   * Starts a topic, named or not (Hermes names an unnamed one after its first exchange). A title
   * another conversation has is numbered, so nobody is handed that one; a main chat's is refused.
   */
  async createTopic(title?: string): Promise<Topic> {
    const name = title === undefined ? undefined : await this.freeTitle(topicTitle(title));
    const raw = await this.request(
      "session.create",
      {
        ...(name ? { title: name } : {}),
        follow_profile_config: true,
        ...(this.options.cwd ? { cwd: this.options.cwd } : {}),
      },
      z.unknown(),
    );
    const opened = sessionOpenSchema.parse(raw);
    const id = opened.stored_session_id ?? opened.session_id;
    await this.keepInWorkspace(id, raw);
    return this.keptTopic(id);
  }

  /**
   * Renames a topic. Hermes gives a taken title to its newest writer, so one another conversation
   * has is numbered instead of taken from it.
   */
  async renameTopic(topic: string, title: string): Promise<void> {
    const name = topicTitle(title);
    const { title: before } = await this.requireTopic(topic, true);
    await this.mutateSession(topic, "rename", { title: await this.freeTitle(name, topic) });
    await this.keptTopic(topic, before);
  }

  /** Archives a topic, or brings an archived one back. */
  async archiveTopic(topic: string, archived: boolean): Promise<void> {
    await this.requireTopic(topic, !archived);
    await this.mutateSession(topic, "archive", { archived });
    if (archived) {
      this.topics.delete(topic);
      this.generations.delete(topic);
    }
  }

  /**
   * Deletes a topic, archived or not, with every message in it. Hermes refuses one at work, queued
   * messages included, and leaves the Bot's memory as it is.
   */
  async deleteTopic(topic: string): Promise<void> {
    const row = await this.requireTopic(topic, true);
    // A person's main chat is listed like a topic and is never deleted as one.
    if (isMainChatTitle(row.title ?? "")) throw new NoSuchTopic(topic);
    await this.mutateSession(topic, "delete", {}).catch((error: unknown) => {
      if (busyRefusedSchema.safeParse(error).success) throw new ChatBusy(topic);
      throw error;
    });
    this.topics.delete(topic);
    this.generations.delete(topic);
  }

  /** Pins a topic to the top of the Bot's topics, or unpins it. */
  async pinTopic(topic: string, pinned: boolean): Promise<void> {
    await this.requireTopic(topic, false);
    await this.mutateSession(topic, "sidebar", { pinned });
  }

  /**
   * Continues a chat (the Bot Chat for `null`) in a new topic with Hermes's branch: the topic holds
   * the chat's stored rows up to and including row `rowId`, and the chat keeps all of them. The
   * topic is named after that message, numbered apart from every title the Bot's chats have.
   */
  async branchTopic(topic: string | null, rowId: number): Promise<Topic> {
    const chat = await this.open(topic);
    const sessionId = chat.storedSessionId ?? chat.sessionId;
    const text = await this.messageText(sessionId, rowId);
    const base = cleanTitle(branchTitle(readLabel(text)?.text ?? text));
    // Without a title Hermes numbers the branch after its chat, and a person's main chat is found
    // by its own title with a number behind it too.
    const name = await this.freeTitle(base && !isMainChatTitle(base) ? base : `#${rowId}`);
    // The shared gateway serves Hermes's branch as a session mutation, not as `session.branch`.
    const branched = await this.mutateSession(sessionId, "branch", {
      through_message_id: rowId,
      title: name,
    }).catch((error: unknown) => {
      // Hermes refuses a row the chat no longer holds, such as one a summary replaced.
      if (rowRefusedSchema.safeParse(error).success) throw new NoSuchMessage(String(rowId));
      if (busyRefusedSchema.safeParse(error).success) throw new ChatBusy(sessionId);
      throw error;
    });
    const id = branchedSchema.parse(branched).branched_session_id;
    // Held open like a created topic: a branch no client opened drops out of Hermes's listings.
    await this.open(id);
    return this.keptTopic(id);
  }

  /**
   * `base`, else the next `base #n` no session of the profile holds, as Hermes numbers its own
   * branches. Hermes keeps titles unique and refuses a branch that takes a held one, and only its
   * title lookup sees every holder: a branch nobody opened drops out of both listings. A title
   * `own` holds is free for it.
   */
  private async freeTitle(base: string, own?: string): Promise<string> {
    let name = topicTitle(base);
    let number = 1;
    for (let attempt = 0; attempt < FREE_TITLE_TRIES; attempt += 1) {
      const { sessions } = await this.request(
        "session.list",
        { title: name, include_hidden: true },
        sessionListSchema,
      );
      // Hermes answers a title with its holder, or with the newest `title #n` when one exists.
      const [holder] = sessions;
      if (!holder || (holder.id === own && titlesMatch(holder.title ?? "", name))) return name;
      const numbered = /^(.*) #(\d+)$/.exec(holder.title ?? "");
      number =
        Math.max(
          number,
          numbered && titlesMatch(numbered[1] ?? "", base) ? Number(numbered[2]) : 0,
        ) + 1;
      name = topicTitle(`${base} #${number}`);
    }
    throw new Error(`no free title after ${base}`);
  }

  /** The text of a stored chat's message at row `rowId`, the person's or the Bot's. */
  private async messageText(sessionId: string, rowId: number): Promise<string> {
    let cursor: string | undefined;
    for (;;) {
      const page = await this.request(
        "session.transcript",
        { session_id: sessionId, limit: 500, order: "oldest", ...(cursor ? { cursor } : {}) },
        transcriptSchema,
      );
      const row = page.rows.find((each) => each.row_id === rowId);
      if (row) {
        const said = row.role === "user" || row.role === "assistant";
        if (!said || !row.text?.trim()) throw new NoSuchMessage(String(rowId));
        return row.text;
      }
      if (!page.rows.length || !page.next_cursor) throw new NoSuchMessage(String(rowId));
      cursor = page.next_cursor;
    }
  }

  /** A page of a chat's stored rows (the Bot Chat's by default), oldest first within the page. */
  async history(
    options: { limit?: number; cursor?: string; topic?: string | null } = {},
  ): Promise<TranscriptPage> {
    return this.onChat(options.topic ?? null, (chat) =>
      this.transcript(chat.storedSessionId ?? chat.sessionId, options, chat.messages.length),
    );
  }

  /** A page of any stored session of this profile (a routine run, a messaging chat). */
  async transcript(
    sessionId: string,
    options: { limit?: number; cursor?: string } = {},
    knownRows = 1,
  ): Promise<TranscriptPage> {
    try {
      const page = await this.request(
        "session.transcript",
        {
          session_id: sessionId,
          limit: options.limit ?? 100,
          order: "latest",
          ...(options.cursor ? { cursor: options.cursor } : {}),
        },
        transcriptSchema,
      );
      return { rows: page.rows, nextCursor: page.next_cursor ?? null };
    } catch (error) {
      // A Bot Chat that has never had a message has no stored rows yet.
      if (knownRows === 0) return { rows: [], nextCursor: null };
      throw error;
    }
  }

  /** Sends a user message to the Bot Chat, or to the topic `options.topic` names. */
  async send(
    text: string,
    options: SubmitOptions = {},
  ): Promise<{ sessionId: string; admissionId: string | null; queued: boolean }> {
    const topic = options.topic ?? null;
    const chat = await this.open(topic);
    // One id for the whole send, so a retry of a submit that was admitted but not acknowledged is
    // the same submission rather than a second prompt.
    const signed = await this.namesTopic(text, options);
    const submissionId =
      signed && options.author
        ? signedSubmission(options.author, options.operation)
        : authoredSubmission(options.author ?? options.onBehalfOf, options.operation);
    const message =
      options.author && !options.hidden
        ? labelled(options.author, text)
        : unsignedWords(text, options.hidden);
    if (options.rewindToRowId !== undefined)
      await this.rewindTo(chat.sessionId, options.rewindToRowId);
    try {
      return await this.submit(
        chat.sessionId,
        message,
        submissionId,
        options,
        signed ? personWords(text) : message,
      );
    } catch (error) {
      if (options.rewindToRowId !== undefined || topic !== null) throw error;
      // The runtime session may be gone after a gateway restart: reopen by title once.
      this.botChat = null;
      const fresh = await this.openBotChat();
      if (fresh.sessionId === chat.sessionId) throw error;
      return this.submit(fresh.sessionId, message, submissionId, options);
    }
  }

  /**
   * Whether Hermes may title the topic from this message. It titles from the stored text, where a
   * label would put the writer's name in the title, so such a message is stored without one and the
   * model alone reads it labelled (`api_text`). A summary Hermes makes of a long chat reads stored
   * text, so every later message keeps its label there, and so does one that opens a command.
   */
  private async namesTopic(text: string, options: SubmitOptions): Promise<boolean> {
    const { topic, author, hidden, queued, interrupt } = options;
    if (!topic || !author || hidden || queued || interrupt || this.titled.has(topic)) return false;
    if (!text.trim() || opensCommand(text)) return false;
    const { rows, nextCursor } = await this.history({ topic, limit: TITLING_PAGE });
    const asked = rows.filter((row) => row.role === "user" && !row.display_kind).length;
    if (!nextCursor && asked < TITLING_MESSAGES) return true;
    this.titled.add(topic);
    return false;
  }

  /**
   * Makes the chats this connection holds take up the profile's settings again, such as where its
   * commands run: the gateway re-reads them only for a client attaching to a chat, so each one is
   * detached and opened anew, and clients resync. A chat with a turn running or queued keeps the
   * settings that turn was admitted under, and is reattached once its turn completes. A chat
   * deleted outside this server is forgotten by then and holds nobody else's back.
   */
  async reattach(): Promise<void> {
    const chats = [...(this.botChat ? [null] : []), ...this.topics.keys()];
    await Promise.all(
      chats.map((topic) =>
        this.reattachChat(topic).catch((error: unknown) => {
          if (!chatGoneSchema.safeParse(error).success) throw error;
        }),
      ),
    );
  }

  private async reattachChat(topic: string | null): Promise<void> {
    const { sessionId } = await this.open(topic);
    const held = await this.request(
      "session.resume",
      { session_id: sessionId, omit_messages: true },
      z.object({ subscription_id: z.string().min(1) }),
    );
    await this.request(
      "session.detach",
      { session_id: sessionId, subscription_id: held.subscription_id },
      z.unknown(),
    );
    this.forgetChat(sessionId);
    const opened = await this.open(topic);
    const busy =
      opened.running || opened.pending.queued.length > 0 || opened.pending.started.length > 0;
    if (busy) this.unsettled.add(opened.sessionId);
    else this.unsettled.delete(opened.sessionId);
    this.emit({ type: "resync" });
  }

  /** Whether a turn runs on the chat now, and Hermes's queue behind it. */
  async queueState(topic: string | null = null): Promise<{ running: boolean } & PendingAdmissions> {
    const state = await this.onChat(topic, (chat) =>
      this.request(
        "session.resume",
        { session_id: chat.sessionId, omit_messages: true },
        sessionPendingSchema,
      ),
    );
    return { running: state.running ?? false, ...readPending(state.pending ?? []) };
  }

  /** The admission the chat's running turn runs for (`turnAdmission`); null when none runs. */
  async runningAdmission(topic: string | null = null): Promise<string | null> {
    const state = await this.onChat(topic, (chat) =>
      this.request(
        "session.resume",
        { session_id: chat.sessionId, omit_messages: true },
        sessionPendingSchema,
      ),
    );
    return turnAdmission(state.pending ?? []);
  }

  /**
   * The submission id of the message whose turn runs on `sessionId` now (`turnInput`), as Hermes's
   * own list of the session's admissions names it. Null for any session but a chat this connection
   * holds (its Bot Chat, a topic it opened): asking about another would attach to it.
   */
  async runningSubmission(sessionId: string): Promise<string | null> {
    const held = await this.heldSession(sessionId);
    if (!held) return null;
    const state = await this.request(
      "session.resume",
      { session_id: held, omit_messages: true },
      sessionPendingSchema,
    );
    return turnInput(state.pending ?? []);
  }

  /** The runtime id of a chat this connection holds, by that id, its stored one or its topic's. */
  private async heldSession(sessionId: string): Promise<string | null> {
    if (sessionId === this.chatSessionId || sessionId === this.chatStoredId)
      return this.chatSessionId;
    return (await this.topics.get(sessionId))?.sessionId ?? null;
  }

  /**
   * Runs `use` on a chat, and once more on the chat opened again when Hermes refused it as gone:
   * the Bot Chat then reopens by its title, and a deleted topic fails as no such topic.
   */
  private async onChat<T>(topic: string | null, use: (chat: BotChat) => Promise<T>): Promise<T> {
    const chat = await this.open(topic);
    try {
      return await use(chat);
    } catch (error) {
      const again = await this.open(topic);
      if (again.sessionId === chat.sessionId) throw error;
      return use(again);
    }
  }

  /**
   * Takes a queued message back before its turn starts. False when it already started or ended, so
   * the message stands.
   */
  async cancelQueued(admissionId: string, topic: string | null = null): Promise<boolean> {
    const chat = await this.open(topic);
    const receipt = await this.request(
      "prompt.cancel",
      { session_id: chat.sessionId, admission_id: admissionId },
      admissionStatusSchema,
    );
    return receipt.outcome === "cancelled";
  }

  /**
   * Runs a request on a fresh agent of the Bot beside the chat, in a session of its own, so the
   * chat stays free. Its id; the result arrives on the chat as a `background` event. Hermes reads
   * the `@file:` references in `text` for it and hands it the pictures in `attachments`.
   */
  async background(
    text: string,
    topic: string | null = null,
    attachments: StagedImage[] = [],
  ): Promise<string> {
    const chat = await this.open(topic);
    const result = await this.request(
      "prompt.background",
      {
        session_id: chat.sessionId,
        text: personWords(text),
        ...(attachments.length ? { attachments } : {}),
      },
      z.object({ task_id: z.string() }),
    );
    return result.task_id;
  }

  /**
   * Lets the Bot Chat go on past a turn its gateway lost in an unclean restart. Hermes closes the
   * lost message in the transcript with its notice, leaving it there to send again, never runs it,
   * and runs the messages queued behind it. Hermes refuses a turn already resolved.
   */
  async resolveLost(lost: LostPrompt, topic: string | null = null): Promise<void> {
    const chat = await this.open(topic);
    await this.request(
      "prompt.resolve_unknown",
      { session_id: chat.sessionId, admission_id: lost.id, execution_generation: lost.generation },
      admissionStatusSchema,
    );
  }

  /**
   * Folds a message into the reply being written, instead of queueing a new turn. `refused` only
   * when no agent saw it, so it can be sent as the next message. `declined` when the running agent
   * did not take it (most often its reply had just ended): that may follow delivery, so Hermes says
   * it is never sent again on its own, and the person decides. `attachments` are pictures staged
   * by `attachImage`: Hermes tells the agent where each is kept, and it looks at them itself.
   */
  steer(
    text: string,
    topic: string | null = null,
    author?: Author,
    attachments: StagedImage[] = [],
  ): Promise<Correction> {
    const words = author ? labelled(author, text) : unsignedWords(text);
    return this.correct("session.steer", words, topic, attachments);
  }

  /**
   * Changes the course of the reply being written: Hermes cancels only the model request in flight,
   * keeps the work done so far and answers again with the text as the person's newest message.
   * While a tool runs it joins at the next step instead. `refused` and `declined` as with `steer`.
   * Hermes takes no pictures here (`invalid_params`); a message with files is steered or queued.
   */
  redirect(text: string, topic: string | null = null, author?: Author): Promise<Correction> {
    const words = author ? labelled(author, text) : unsignedWords(text);
    return this.correct("session.redirect", words, topic, [], author);
  }

  /**
   * The author id (`person:<user id>`) of a row the running turn was redirected with, by its text.
   * Null when this connection did not send every part of it in this turn, or several people did.
   */
  async redirectedBy(sessionId: string, text: string): Promise<string | null> {
    const held = await this.heldSession(sessionId);
    const noted = held && this.corrections.get(held);
    if (!noted) return null;
    if ((await this.sessionState(held)).execution_generation !== noted.generation) return null;
    const parts = text
      .split(NEXT_CORRECTION)
      .map((part) =>
        noted.said.filter((each) => each.text === part.trim()).map((each) => each.author),
      );
    const [author, ...others] = new Set(parts.flat());
    return author && others.length === 0 && parts.every((by) => by.length > 0) ? author : null;
  }

  private async correct(
    method: "session.steer" | "session.redirect",
    text: string,
    topic: string | null,
    attachments: StagedImage[] = [],
    author?: Author,
  ) {
    const chat = await this.open(topic);
    const result = await this.fenced(chat.sessionId, (generation) => {
      // Noted first: the Bot can answer the words with a tool before Hermes answers this request.
      if (author) {
        const noted = this.corrections.get(chat.sessionId);
        const said = noted?.generation === generation ? noted.said : [];
        const own = { author: author.id, text: text.trim() };
        this.corrections.set(chat.sessionId, { generation, said: [...said, own] });
      }
      return this.request(
        method,
        {
          session_id: chat.sessionId,
          text,
          execution_generation: generation,
          ...(attachments.length ? { attachments } : {}),
        },
        steerResultSchema,
      );
    });
    // Hermes checks the turn before it hands the words on, so a turn that ended first saw none.
    return correctionOf(result);
  }

  /** Asks a side question that does not interrupt the running work; the answer arrives as an aside. */
  async aside(text: string, topic: string | null = null): Promise<string> {
    const chat = await this.open(topic);
    const result = await this.request(
      "prompt.btw",
      { session_id: chat.sessionId, text: personWords(text) },
      z.object({ task_id: z.string() }),
    );
    return result.task_id;
  }

  /**
   * Asks the chat's own agent a question for the server itself, over the same side call as
   * `aside`: the chat's model, prompt and conversation on its warm cache, with tools denied and
   * nothing written to the chat. The answer never reaches the chat's listeners. Null when Hermes
   * answered with an error, refused the call, or took longer than `ms`; one question text is asked
   * once at a time, because the answer is matched to it by that text.
   */
  async sideAnswer(
    question: string,
    topic: string | null = null,
    ms = SIDE_ANSWER_MS,
  ): Promise<string | null> {
    const text = unsignedWords(question);
    if (this.sideWaits.has(text)) return null;
    const answered = new Promise<string | null>((resolve) => {
      const settle = (answer: string | null) => {
        clearTimeout(timer);
        if (this.sideWaits.get(text) === settle) this.sideWaits.delete(text);
        resolve(answer);
      };
      const timer = setTimeout(() => settle(null), ms);
      this.sideWaits.set(text, settle);
    });
    try {
      const chat = await this.open(topic);
      await this.request(
        "prompt.btw",
        { session_id: chat.sessionId, text },
        z.object({ task_id: z.string() }),
      );
    } catch {
      this.sideWaits.get(text)?.(null);
    }
    return answered;
  }

  /**
   * A chat (the Bot Chat for `null`) as a file in `format`, as Hermes renders it for saving, with the
   * secrets Hermes recognizes hidden when `redact` is set. Hermes writes nothing on its machine.
   */
  async exportChat(
    topic: string | null,
    format: ChatExportFormat,
    redact: boolean,
  ): Promise<string> {
    const chat = await this.open(topic);
    const exported = await this.request(
      "session.export",
      { session_id: chat.sessionId, format, redact },
      exportSchema,
      EXPORT_TIMEOUT_MS,
    ).catch((error: unknown) => {
      const refused = exportRefusedSchema.safeParse(error);
      if (refused.success)
        throw new ChatNotExported(
          refused.data.data.reason === "export_too_large" ? "too_large" : "empty",
        );
      throw error;
    });
    if (!exported.content.trim()) throw new ChatNotExported("empty");
    return exported.content;
  }

  /**
   * Summarizes the Bot Chat's earlier messages now, through the owner's revision-fenced `compress`
   * mutation (the shared gateway refuses `session.compress`). The summary is a model call, so it
   * gets Hermes's own manual-compress allowance rather than the default request timeout.
   */
  async compress(topic: string | null = null): Promise<void> {
    const { sessionId } = await this.open(topic);
    this.requireActive();
    // Hermes processes mutations in socket order. A slow summary on the default Bot would
    // hold profiles.list and every Bot waiting for it. Keep one extra socket only while needed.
    const summaries = (this.summaries ??= {
      connection: new BotConnection(this.options),
      pending: new Map<string, Promise<unknown>>(),
    });
    const current = summaries.pending.get(sessionId);
    if (current) {
      await current;
      return;
    }
    const result = summaries.connection.mutateSession(
      sessionId,
      "compress",
      { focus: "" },
      660_000,
    );
    summaries.pending.set(sessionId, result);
    try {
      await result;
    } finally {
      summaries.pending.delete(sessionId);
      if (!summaries.pending.size && this.summaries === summaries) this.closeSummaries();
    }
  }

  /**
   * Hands a teammate's message to this Bot's Bot Chat as a turn that Bot wrote (Hermes's canonical
   * `bot_relay.deliver`), and answers with the delivery's receipt; the same id and message answer
   * with the same delivery's receipt, its reply once the turn settled.
   */
  async relayDelivery(delivery: TeammateDelivery): Promise<RelayReceipt> {
    // The relay reuses the stored folder. Open the recipient as a chat first so Hermes
    // moves a local session that still points to a previous installation's workspace.
    if (this.options.cwd) await this.openBotChat();
    return this.request(
      "bot_relay.deliver",
      {
        id: delivery.id,
        profile: this.profile,
        message: relayedWords(delivery.message),
        author: { id: `bot:${delivery.from.profile}`, name: delivery.from.handle, is_bot: true },
      },
      relayReceiptSchema,
      60_000,
    );
  }

  /**
   * Hands a teammate's message to one person's own conversation with this Bot, as a turn that Bot
   * wrote, and answers with its receipt as {@link relayDelivery} does: Hermes's relay reaches only
   * the Bot Chat. The delivery's id is the submission's, so asking again reads the same turn.
   */
  async relayTo(topic: string, delivery: TeammateDelivery): Promise<RelayReceipt> {
    const { sessionId } = await this.open(topic);
    const { admission_id } = await this.request(
      "prompt.submit",
      {
        session_id: sessionId,
        text: relayedWords(delivery.message),
        submission_id: relaySubmission(delivery.id),
        queued: true,
        turn_author: {
          id: `bot:${delivery.from.profile}`,
          name: delivery.from.handle,
          is_bot: true,
        },
      },
      submitResultSchema,
    );
    if (!admission_id) return { status: "refused" };
    const { status, outcome, result } = await this.request(
      "prompt.receipt",
      { session_id: sessionId, admission_id, include_result: true },
      turnReceiptSchema,
    );
    // A turn the gateway lost in a restart never runs again.
    if (status === "unknown") return { status: "failed", reason: "lost" };
    if (status !== "terminal") return { status };
    if (outcome !== "completed") return { status: "failed", error: result?.error, reason: outcome };
    return { status: "settled", reply: result?.final_response };
  }

  /** Stops the running turn; one that ended meanwhile needs no stop. */
  async interrupt(topic: string | null = null): Promise<void> {
    const chat = await this.open(topic);
    await this.fenced(chat.sessionId, (generation) =>
      this.request(
        "session.interrupt",
        { session_id: chat.sessionId, execution_generation: generation },
        z.unknown(),
      ),
    );
  }

  /**
   * Runs a control the shared gateway fences by the turn's execution generation (a stop, a
   * steer); a generation that moved on is read again and the control tried once more. Null when
   * Hermes refuses the current one too: no turn runs, and the control did nothing.
   */
  private async fenced<T>(
    sessionId: string,
    control: (generation: number) => Promise<T>,
  ): Promise<T | null> {
    const attempt = async (generation: number) => {
      try {
        return { answer: await control(generation) };
      } catch (error) {
        if (/stale_generation/.test(error instanceof Error ? error.message : String(error)))
          return null;
        throw error;
      }
    };
    const current = async () => (await this.sessionState(sessionId)).execution_generation ?? 0;
    const first = await attempt(this.generations.get(sessionId) ?? (await current()));
    return (first ?? (await attempt(await current())))?.answer ?? null;
  }

  /** Stops one helper the Bot sent off, leaving the rest of the turn running. */
  async interruptHelper(helperId: string, topic: string | null = null): Promise<void> {
    const chat = await this.open(topic);
    await this.request(
      "subagent.interrupt",
      { session_id: chat.sessionId, subagent_id: helperId },
      z.unknown(),
    );
  }

  /**
   * Says something to a helper at work, which reads it after the tools it runs now. False when Hermes
   * took nothing: the helper has ended or belongs to another chat.
   */
  async steerHelper(helperId: string, text: string, topic: string | null = null): Promise<boolean> {
    const chat = await this.open(topic);
    const { status } = await this.request(
      "subagent.steer",
      { session_id: chat.sessionId, subagent_id: helperId, text },
      z.object({ status: z.enum(["queued", "rejected"]) }),
    );
    return status === "queued";
  }

  /**
   * The newest stored rows of a helper this chat sent off, at work or finished; null when Hermes
   * keeps none for it here. Hermes proves that the helper descends from the chat.
   */
  async helperTranscript(
    helperId: string,
    topic: string | null = null,
    limit = 200,
  ): Promise<{ rows: TranscriptPage["rows"]; running: boolean; more: boolean } | null> {
    const chat = await this.open(topic);
    const page = await this.request(
      "session.transcript",
      { session_id: chat.sessionId, subagent_id: helperId, limit, order: "latest" },
      transcriptSchema.extend({ available: z.boolean(), running: z.boolean() }),
    );
    if (!page.available) return null;
    return { rows: page.rows, running: page.running, more: Boolean(page.next_cursor) };
  }

  /** The ids of the helpers Hermes runs for this chat now. */
  async runningHelpers(topic: string | null = null): Promise<string[]> {
    const chat = await this.open(topic);
    const { subagents } = await this.request(
      "subagent.list",
      { session_id: chat.sessionId },
      z.object({ subagents: z.array(z.object({ subagent_id: z.string() })) }),
    );
    return subagents.map((helper) => helper.subagent_id);
  }

  /**
   * Puts a reaction on a stored message (or on the newest message of a role); null takes it off.
   * Returns the row and every reaction on it now; Hermes tells no other client of the change.
   */
  async react(
    target: { rowId: number } | { newestRole: "assistant" | "user" },
    emoji: string | null,
    topic: string | null = null,
  ): Promise<{ rowId: number; reactions: { emoji: string; author: string }[] }> {
    const chat = await this.open(topic);
    const result = await this.request(
      "message.react",
      {
        session_id: chat.sessionId,
        ...("rowId" in target ? { row_id: target.rowId } : { newest_role: target.newestRole }),
        emoji,
      },
      messageReactSchema,
    );
    return { rowId: result.row_id, reactions: result.reactions };
  }

  /** Background commands the Bot Chat's turns left running. */
  /** The background commands the Bot Chat's turns left that are still running. */
  async runningProcesses(topic: string | null = null): Promise<HermesProcess[]> {
    const chat = await this.open(topic);
    const result = await this.request(
      "process.list",
      { session_id: chat.sessionId },
      processListSchema,
    );
    return (result.processes ?? []).filter((process) => process.status === "running");
  }

  async killProcess(processId: string, topic: string | null = null): Promise<void> {
    const chat = await this.open(topic);
    await this.request(
      "process.kill",
      { session_id: chat.sessionId, process_id: processId },
      z.unknown(),
    );
  }

  /** Reads a config value as this Bot's profile sees it. */
  async getConfig<T>(key: string, schema: z.ZodType<T>): Promise<T> {
    return this.request("config.get", { key }, schema);
  }

  /** Writes a config value for the Bot Chat (`scope: "session"`) or the whole profile. */
  async setConfig(key: string, value: unknown, scope: "session" | "global" = "global") {
    // The shared gateway refuses some keys (`reasoning`) without a session even when the write is
    // global; the session only names whose profile it is, and `scope` still decides the reach.
    const chat = await this.openBotChat();
    await this.request(
      "config.set",
      { key, value, scope, session_id: chat.sessionId },
      z.unknown(),
    );
  }

  /**
   * Stages an image for the Bot Chat's next message in the profile's image cache; the message
   * then names it in `attachments`.
   */
  async attachImage(
    bytes: Uint8Array,
    filename: string,
    topic: string | null = null,
  ): Promise<{ path: string; mime: string; name: string }> {
    const chat = await this.open(topic);
    const result = await this.request(
      "image.attach_bytes",
      {
        session_id: chat.sessionId,
        content_base64: Buffer.from(bytes).toString("base64"),
        filename,
      },
      attachedImageSchema,
    );
    if (!result.attached || !result.path || !result.mime) {
      throw new Error(result.message ?? "Hermes did not attach the image");
    }
    return { path: result.path, mime: result.mime, name: result.name ?? filename };
  }

  /**
   * Stages any other file where the Bot Chat reads it (the chat's folder); the message then
   * carries the returned `@file:` reference in its text.
   */
  async attachFile(
    bytes: Uint8Array,
    filename: string,
    mime: string,
    topic: string | null = null,
  ): Promise<{ refText: string; name: string; path: string }> {
    const chat = await this.open(topic);
    const result = await this.request(
      "file.attach",
      {
        session_id: chat.sessionId,
        name: filename,
        data_url: `data:${mime || "application/octet-stream"};base64,${Buffer.from(bytes).toString("base64")}`,
      },
      fileAttachSchema,
    );
    if (!result.attached) throw new Error("Hermes did not attach the file");
    return { refText: result.ref_text, name: result.name, path: result.path };
  }

  /**
   * Names a file of the working folder for the Bot Chat's next message where it is: Hermes refers
   * to a file inside the folder in place, by a reference relative to it, and copies nothing.
   */
  async attachInPlace(
    path: string,
    topic: string | null = null,
  ): Promise<{ refText: string; name: string; path: string }> {
    const chat = await this.open(topic);
    // Another client can move an already open chat. Hermes copies a file outside the
    // current workspace to its attachment cache, losing the company's Files link.
    if (this.options.cwd) {
      const sessionId = chat.storedSessionId ?? chat.sessionId;
      const place = await this.request(
        "session.resume",
        { session_id: sessionId, omit_messages: true },
        openedPlaceSchema,
      );
      if (!(await this.keepInWorkspace(sessionId, place))) this.unsettled.add(chat.sessionId);
    }
    const result = await this.request(
      "file.attach",
      { session_id: chat.sessionId, path },
      fileAttachSchema,
    );
    if (!result.attached) throw new Error("Hermes did not attach the file");
    return { refText: result.ref_text, name: result.name, path: result.path };
  }

  /** The Bot Chat's model, effort, ask-first state and usage, as Hermes reports them now. */
  async chatInfo(topic: string | null = null): Promise<ChatInfo> {
    const chat = await this.open(topic);
    return this.request("session.info", { session_id: chat.sessionId }, chatInfoSchema);
  }

  /** Slash commands this Bot's Hermes knows, with their descriptions and where they run. */
  async commands(topic: string | null = null): Promise<CommandsCatalog> {
    const chat = await this.open(topic);
    return this.request("commands.catalog", { session_id: chat.sessionId }, commandsCatalogSchema);
  }

  /**
   * Runs a slash command in the Bot Chat; the result says whether to send, show or prefill text.
   * Hermes stores a steer of its own under nobody's name, so one comes back as the message to send,
   * which carries its writer's label. `CommandRefused` for one that leaves a command to run later.
   */
  async dispatchCommand(
    name: string,
    arg: string,
    topic: string | null = null,
  ): Promise<CommandResult> {
    const words = typedWords(arg);
    if (keepsCommand(name, words)) throw new CommandRefused(name);
    const sent = name.toLowerCase() === "goal" ? draftedGoal(words) : words;
    if (words.trim() && STEERS.has(name.toLowerCase())) return { type: "send", message: words };
    const chat = await this.open(topic);
    return this.request(
      "command.dispatch",
      { session_id: chat.sessionId, name, ...(sent ? { arg: sent } : {}) },
      commandResultSchema,
    );
  }

  /**
   * Whether the Bot Chat asks before risky steps: `false` turns Hermes's session-only approval
   * bypass (`yolo`) on. The shared gateway takes this key without a `scope`, and refuses one.
   */
  async setAskFirst(on: boolean, topic: string | null = null): Promise<void> {
    const chat = await this.open(topic);
    await this.request(
      "config.set",
      { session_id: chat.sessionId, key: "yolo", value: on ? "off" : "on" },
      z.unknown(),
    );
  }

  /** Pauses, resumes or clears the Bot Chat's goal or loop. */
  async control(
    target: "goal" | "loop",
    action: "pause" | "resume" | "clear",
    topic: string | null = null,
  ): Promise<void> {
    const chat = await this.open(topic);
    // Hermes clears a goal but stops a loop.
    const verb = target === "loop" && action === "clear" ? "stop" : action;
    await this.request(
      "session.control",
      { session_id: chat.sessionId, action: `${target}.${verb}` },
      z.unknown(),
    );
  }

  /** The Bot Chat's goal and loop as Hermes stores them now. */
  async readControl(topic: string | null = null): Promise<ControlState> {
    const chat = await this.open(topic);
    const { control } = await this.request(
      "session.control.read",
      { session_id: chat.sessionId },
      z.object({ control: controlSchema }),
    );
    return toControl(control);
  }

  /** The asks this Bot holds open right now, oldest first; those of one chat when `topic` is given. */
  openAsks(topic?: string | null): Ask[] {
    const asks = [...this.asks.values()].map((entry) => entry.ask);
    if (topic === undefined) return asks;
    const id = topic ?? this.chatSessionId;
    return asks.filter((ask) => ask.sessionId === id);
  }

  /** Hermes names the same approval by prompt ID or by request_id, never by the RPC envelope ID. */
  approvalId(askId: string): string | null {
    const entry = this.asks.get(askId);
    if (entry?.ask.kind !== "approval") return null;
    return entry.source.via === "prompt"
      ? entry.source.promptId
      : (entry.approvalRequestId ?? null);
  }

  /** Answers an open ask. Returns false when it was already settled elsewhere. */
  async respond(askId: string, answer: AskAnswer): Promise<boolean> {
    const entry = this.asks.get(askId);
    if (!entry || entry.responding) return false;
    entry.responding = true;
    try {
      await this.answer(entry, answer);
      this.closeAsk(askId, "answered");
      return true;
    } finally {
      entry.responding = false;
    }
  }

  private async answer({ ask, source }: OpenAsk, answer: AskAnswer) {
    if (source.via === "request") {
      source.request.respond(requestResult(ask, answer));
    } else if (source.kind === "approval") {
      const choice =
        answer.kind === "approval" ? answer.choice : answer.kind === "dismiss" ? "deny" : null;
      if (!choice) throw new Error(`An answer of kind ${answer.kind} does not fit an approval`);
      await this.request(
        "approval.respond",
        {
          session_id: ask.sessionId,
          execution_generation: source.generation,
          prompt_id: source.promptId,
          choice,
        },
        z.unknown(),
      );
    } else {
      const text =
        answer.kind === "question"
          ? Object.values(answer.answers).join(", ")
          : answer.kind === "value"
            ? answer.value
            : "";
      await this.request(
        "clarify.respond",
        {
          session_id: ask.sessionId,
          execution_generation: source.generation,
          prompt_id: source.promptId,
          answer: text,
        },
        z.unknown(),
      );
    }
  }

  /**
   * Puts a person's own computer on one chat, on a connection of its own (ADR-031); this shared one
   * never declares a computer. A turn works on the last one opened before it began, and keeps it when
   * another is opened for the turn after it; so the caller closes each, and decides on every request.
   */
  async openComputer(
    computer: DeviceConnectionOptions["computer"],
    topic: string | null,
    answer: DeviceConnectionOptions["answer"],
  ): Promise<DeviceConnection> {
    const { sessionId } = await this.open(topic);
    this.requireActive();
    return DeviceConnection.open({
      agentDir: this.options.install.agentDir,
      profile: this.profile,
      session: sessionId,
      computer,
      // The chat was just opened, so the gateway runs already.
      connect: () => this.attach(false, false),
      client: this.options.client,
      answer,
      log: (line) => this.log(line),
      signal: this.lifetime.signal,
    });
  }

  /**
   * Calls a gateway method served at the installed version and validates its result. Feature
   * modules use this; the method must be confirmed as served (the
   * Novogent skill's hermes/gateway-methods.md).
   */
  call<T>(
    method: string,
    params: Record<string, unknown>,
    schema: z.ZodType<T>,
    timeoutMs?: number,
  ): Promise<T> {
    return this.request(method, params, schema, timeoutMs);
  }

  /** The Bot Chat's runtime session id, opening the chat first; for calls that name the session. */
  async botChatSessionId(): Promise<string> {
    return (await this.openBotChat()).sessionId;
  }

  /** A profile CLI read can outlive deletion even if its process reports success. */
  async readProfile<T>(read: () => Promise<T>): Promise<T> {
    await this.verifyProfile();
    try {
      return await read();
    } finally {
      await this.verifyProfile();
    }
  }

  /** A closed socket can reconnect. A removed Bot must never attach to a namesake. */
  retire(): void {
    this.lifetime.abort();
    this.close();
    for (const settle of this.sideWaits.values()) settle(null);
    this.listeners.clear();
  }

  /** Aborts once the profile's name no longer leads to this Bot, so a stream of it can end. */
  get retired(): AbortSignal {
    return this.lifetime.signal;
  }

  private requireActive(): void {
    if (this.lifetime.signal.aborted) throw new NoSuchBot("The profile binding was removed");
  }

  private closeSummaries(): void {
    this.summaries?.connection.retire();
    this.summaries = null;
  }

  close(): void {
    this.closeSummaries();
    const client = this.client;
    this.client = null;
    client?.kill("novogent: connection closed");
    this.starting = null;
    this.botChat = null;
    this.chatSessionId = null;
    this.chatStoredId = null;
    this.topics.clear();
    this.generations.clear();
    this.corrections.clear();
    this.unsettled.clear();
    this.readyCount = 0;
    for (const id of this.asks.keys()) this.closeAsk(id, "cancelled");
  }

  private async submit(
    sessionId: string,
    text: string,
    submissionId: string,
    options: SubmitOptions,
    /** The text Hermes stores and titles the chat from, when the model reads another. */
    stored = text,
  ) {
    const result = await this.request(
      "prompt.submit",
      {
        session_id: sessionId,
        text: stored,
        ...(stored === text ? {} : { api_text: text }),
        submission_id: submissionId,
        ...(options.attachments?.length ? { attachments: options.attachments } : {}),
        ...(options.voice
          ? {
              voice_turn: true,
              // Hermes reads `voice_context` only on this surface; its note asks for spoken prose.
              surface: "voice-live",
              ...(options.voice.context ? { voice_context: options.voice.context } : {}),
              ...(options.voice.interrupted ? { interrupted: true } : {}),
            }
          : {}),
        ...(options.queued ? { queued: true } : {}),
        ...(options.interrupt ? { interrupt_admission_id: options.interrupt } : {}),
        ...(options.hidden ? { display_kind: "hidden" } : {}),
        ...(options.author
          ? {
              turn_author: {
                id: options.author.id,
                name: labelName(options.author.name),
                is_bot: false,
              },
            }
          : {}),
      },
      submitResultSchema,
    );
    return {
      sessionId,
      admissionId: result.admission_id ?? null,
      queued: result.status === "queued",
    };
  }

  /**
   * Drops a stored message of the person and everything after it, through the owner's
   * revision-fenced `rewind` mutation; the revision and generation are read fresh first.
   */
  private async rewindTo(sessionId: string, rowId: number): Promise<void> {
    await this.mutateSession(sessionId, "rewind", { target_message_id: rowId });
  }

  /** The Bot Chat's revision and execution generation as the gateway holds them now. */
  private async sessionState(sessionId: string) {
    const state = await this.request(
      "session.resume",
      { session_id: sessionId, omit_messages: true },
      sessionRevisionSchema,
    );
    if (state.execution_generation != null)
      this.generations.set(sessionId, state.execution_generation);
    return state;
  }

  private async resolveBotChat(): Promise<BotChat> {
    const existing = await this.findBotChat();
    const raw: unknown = existing
      ? await this.request("session.resume", { session_id: existing }, z.unknown())
      : await this.createBotChat();
    return this.readOpenedInWorkspace(raw);
  }

  /** Attaches to a topic, after making sure it is one of this Bot's topics, archived ones included. */
  private async resumeTopic(topic: string): Promise<BotChat> {
    await this.requireTopic(topic, true);
    return this.readOpenedInWorkspace(
      await this.request("session.resume", { session_id: topic }, z.unknown()),
    );
  }

  /** Reads an opened chat; one a running turn kept from moving is opened again once it ends. */
  private async readOpenedInWorkspace(raw: unknown): Promise<BotChat> {
    const chat = this.readOpened(raw);
    if (!(await this.keepInWorkspace(chat.storedSessionId ?? chat.sessionId, raw)))
      this.unsettled.add(chat.sessionId);
    return chat;
  }

  /**
   * Moves an opened chat into the company's working folder when it runs in another one: Hermes
   * keeps a stored chat's folder, a chat another client started (a Hermes app, a terminal) runs
   * where that client was, and the Bot's commands and the `@file:` references Hermes writes are
   * relative to that folder. Only a local command place has a folder of this machine to move to.
   * Returns false when a running turn refused the move.
   */
  private async keepInWorkspace(sessionId: string, raw: unknown): Promise<boolean> {
    const workspace = this.options.cwd;
    const { info } = openedPlaceSchema.parse(raw);
    if (!workspace || info?.terminal_backend !== "local") return true;
    const real = (path: string) => realpath(path).catch(() => path);
    if ((await real(info.cwd ?? "")) === (await real(workspace))) return true;
    try {
      await this.mutateSession(sessionId, "workspace", { cwd: workspace });
    } catch (error) {
      if (busyRefusedSchema.safeParse(error).success) return false;
      this.log(`moving a chat into the workspace failed: ${String(error)}`);
    }
    return true;
  }

  /**
   * Refuses an id that is not one of this Bot's topics, so neither its Bot Chat, a routine run nor
   * a group seat is ever opened, renamed or archived as a topic.
   */
  private async requireTopic(topic: string, archivedToo: boolean): Promise<SessionRow> {
    assertTopicId(topic);
    const [recent, searched] = await Promise.all([
      this.topicRows(archivedToo),
      this.topicRows(archivedToo, topic),
    ]);
    const row = [...recent, ...searched].find(({ id }) => id === topic);
    if (!row) throw new NoSuchTopic(topic);
    return row;
  }

  /**
   * A topic just made or renamed, as Hermes keeps it. Hermes cleans a title before it stores one, so
   * the stored one is read back: a title a main chat is found by gives way (to `before`, else to a
   * plain one) and is refused. A session that is no topic of this Bot's is refused too.
   */
  private async keptTopic(id: string, before?: string | null): Promise<Topic> {
    const row = await this.requireTopic(id, true);
    if (!isMainChatTitle(row.title ?? "")) return toTopic(row, false);
    const plain = before && !isMainChatTitle(before) ? before : "#1";
    await this.mutateSession(id, "rename", { title: await this.freeTitle(plain, id) });
    throw new TopicTitleTaken(row.title ?? "");
  }

  /**
   * Changes a chat through Hermes's `session.mutate` at the revision read just before, and at the
   * execution generation for an operation Hermes fences by it, and returns Hermes's receipt. A turn
   * that ends in between moves them on, so a refused change reads them again and retries.
   */
  private async mutateSession(
    session: string,
    operation: string,
    payload: Record<string, unknown>,
    timeout?: number,
  ): Promise<unknown> {
    for (let attempt = 1; ; attempt += 1) {
      const state = await this.sessionState(session);
      try {
        return await this.request(
          "session.mutate",
          {
            session_id: session,
            request_id: randomUUID(),
            expected_revision: state.revision,
            ...(GENERATION_FENCED.has(operation)
              ? { expected_generation: state.execution_generation ?? 0 }
              : {}),
            operation,
            payload,
          },
          z.unknown(),
          timeout,
        );
      } catch (error) {
        if (attempt >= 3 || !revisionConflictSchema.safeParse(error).success) throw error;
      }
    }
  }

  /** The chat a `session.resume` or `session.create` answer describes, with its open asks taken in. */
  private readOpened(raw: unknown): BotChat {
    const opened = sessionOpenSchema.parse(raw);
    const extra = promptsSchema.safeParse(raw);
    if (extra.success) {
      for (const prompt of extra.data.prompts ?? []) {
        this.openAsk(
          askFromPrompt(opened.session_id, {
            kind: prompt.kind,
            promptId: prompt.prompt_id,
            generation: prompt.execution_generation,
            choices: prompt.choices ?? [],
            ...(prompt.command ? { command: prompt.command } : {}),
            ...(prompt.description ? { description: prompt.description } : {}),
            ...(prompt.question ? { question: prompt.question } : {}),
            ...(prompt.multi_select != null ? { multiSelect: prompt.multi_select } : {}),
            ...(prompt.timeout_s != null ? { timeoutS: prompt.timeout_s } : {}),
          }),
          {
            via: "prompt",
            kind: prompt.kind,
            promptId: prompt.prompt_id,
            generation: prompt.execution_generation,
          },
        );
      }
    }
    const todo = extra.success ? extra.data.todo_state : null;
    const pending = sessionPendingSchema.safeParse(raw);
    if (extra.success && extra.data.execution_generation != null) {
      this.generations.set(opened.session_id, extra.data.execution_generation);
    }
    const connection =
      extra.success && extra.data.pending_connection
        ? readConnectionOperation(extra.data.pending_connection)
        : null;
    return {
      sessionId: opened.session_id,
      storedSessionId: opened.stored_session_id ?? null,
      running: opened.running ?? false,
      messages: opened.messages ?? [],
      todo: todo ? { items: toTodoItems(todo.todos), revision: todo.revision } : null,
      connection,
      pending: readPending(pending.success ? (pending.data.pending ?? []) : []),
    };
  }

  private async findBotChat(): Promise<string | null> {
    const { sessions } = await this.request(
      "session.list",
      { title: BOT_CHAT_TITLE, include_hidden: true, limit: 20 },
      sessionListSchema,
    );
    const row = sessions.find((s) => s.title === BOT_CHAT_TITLE);
    return row ? (row.resolved_id ?? row.id) : null;
  }

  /**
   * The shared gateway resolves, creates and titles a titled `session.create` as one step under the
   * profile owner's lock, so concurrent opens (another Novogent server, Hermes's own apps) all get
   * the one Bot Chat, which `session.list` finds by title before its first message.
   */
  private createBotChat(): Promise<unknown> {
    return this.request(
      "session.create",
      {
        title: BOT_CHAT_TITLE,
        follow_profile_config: true,
        ...(this.options.cwd ? { cwd: this.options.cwd } : {}),
      },
      z.unknown(),
    );
  }

  private request<T>(
    method: string,
    params: Record<string, unknown>,
    schema: z.ZodType<T>,
    timeoutMs?: number,
  ): Promise<T> {
    return this.gateway()
      .then((gw) => {
        this.requireActive();
        return gw.request(method, params, timeoutMs);
      })
      .then((result) => {
        this.requireActive();
        return schema.parse(result);
      })
      .catch((error: unknown) => {
        // A chat deleted outside this server (Hermes's own apps, its retention, its command line)
        // ends with no event, only with calls that name it refused.
        if (chatGoneSchema.safeParse(error).success && typeof params.session_id === "string")
          this.forgetChat(params.session_id);
        throw error;
      });
  }

  /** Drops a chat this connection holds, so its next use opens it again: the Bot Chat by title. */
  private forgetChat(sessionId: string): void {
    if (sessionId === this.chatSessionId || sessionId === this.chatStoredId) {
      this.botChat = null;
      this.chatSessionId = null;
      this.chatStoredId = null;
    }
    this.topics.delete(sessionId);
    this.corrections.delete(sessionId);
  }

  private async gateway(): Promise<GatewayClient> {
    this.requireActive();
    if (this.client) return this.client;
    this.starting ??= this.startClient().catch((error: unknown) => {
      this.starting = null;
      throw error;
    });
    return this.starting;
  }

  private emit(event: BotEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private openAsk(ask: Ask, source: AskSource, approvalRequestIdValue?: string): void {
    // The same prompt can appear in both the live stream and the resume snapshot. Its
    // gateway ID is local to that source. Only the random handle is accepted from a client.
    const current =
      source.via === "prompt"
        ? this.promptAsk(ask.sessionId, source.promptId)
        : this.requestAsk(source.request.id);
    if (current) {
      if (
        source.via === "request" ||
        (current.source.via === "prompt" && source.generation <= current.source.generation)
      )
        return;
      this.closeAsk(current.ask.id, "cancelled");
    }
    this.asks.set(ask.id, {
      ask,
      source,
      ...(approvalRequestIdValue ? { approvalRequestId: approvalRequestIdValue } : {}),
    });
    this.emit({ type: "ask.open", ask });
  }

  private promptAsk(sessionId: string, promptId: string) {
    return [...this.asks.values()].find(
      ({ ask, source }) =>
        source.via === "prompt" && ask.sessionId === sessionId && source.promptId === promptId,
    );
  }

  private requestAsk(requestId: string) {
    return [...this.asks.values()].find(
      ({ source }) => source.via === "request" && source.request.id === requestId,
    );
  }

  private closeAsk(id: string, outcome: "answered" | "cancelled" | "settled"): void {
    if (!this.asks.delete(id)) return;
    this.emit({ type: "ask.close", id, outcome });
  }

  private onEvent(event: HermesEvent): void {
    // Hermes sends a side answer to the chat's own event stream; one the server asked for itself
    // goes to its waiter and never to a chat. Hermes words a failed side call as `error: <reason>`.
    if (event.type === "aside" && event.question !== undefined) {
      const wait = this.sideWaits.get(event.question);
      if (wait) {
        wait(event.text.startsWith("error: ") ? null : event.text);
        return;
      }
    }
    if (event.type === "turn.complete" && this.unsettled.delete(event.sessionId)) {
      const topic = event.sessionId === this.chatSessionId ? null : event.sessionId;
      void this.reattachChat(topic).catch((error: unknown) =>
        this.log(`reattach after the turn failed: ${String(error)}`),
      );
    }
    switch (event.type) {
      case "prompt.open":
        this.openAsk(askFromPrompt(event.sessionId, event), {
          via: "prompt",
          kind: event.kind,
          promptId: event.promptId,
          generation: event.generation,
        });
        return;
      case "prompt.settled": {
        // An answer given here closed it already; one still open was answered elsewhere or timed out.
        const prompt = this.promptAsk(event.sessionId, event.promptId);
        if (prompt) this.closeAsk(prompt.ask.id, "settled");
        return;
      }
      case "request.cancel": {
        const request = this.requestAsk(event.requestId);
        if (request) this.closeAsk(request.ask.id, "cancelled");
        break;
      }
      case "approvals.cancelled":
        for (const [id, entry] of this.asks) {
          if (entry.approvalRequestId && event.requestIds.includes(entry.approvalRequestId)) {
            this.closeAsk(id, "cancelled");
          }
        }
        break;
      case "session.reclaimed":
        for (const [id, { ask }] of this.asks)
          if (ask.sessionId === event.sessionId) this.closeAsk(id, "cancelled");
        this.forgetChat(event.sessionId);
        break;
      default:
        break;
    }
    this.emit(event);
  }

  private onRequest(request: RawServerRequest): void {
    const ask = askFromRequest(request);
    if (!ask) {
      this.log(`server request not answered: ${request.method}`);
      request.fail(-32601, `Novogent does not answer ${request.method}`);
      return;
    }
    const approval =
      request.method === "approval" ? approvalRequestId.safeParse(request.params) : null;
    this.openAsk(
      ask,
      { via: "request", request },
      approval?.success ? (approval.data.request_id ?? undefined) : undefined,
    );
  }

  private async verifyProfile(): Promise<string> {
    this.requireActive();
    const root = await realpath(hermesRoot(this.options.install));
    const directory = await profileDirectory(root, this.profile).catch((error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === "ENOENT")
        throw new NoSuchBot("The profile directory is missing", { cause: error });
      throw error;
    });
    this.requireActive();
    if (!directory) throw new NoSuchBot("The profile was deleted");
    const { path, proof } = directory;
    if (!this.options.confirmProof(proof)) throw new NoSuchBot("The profile directory changed");
    return path;
  }

  private async startClient(): Promise<GatewayClient> {
    await this.verifyProfile();
    const GatewayClientClass = await loadGatewayClient(this.options.install.agentDir);
    this.requireActive();
    const gw = new GatewayClientClass({
      connect: (start, recover) => this.attach(start, recover),
      terminalConnectFailure: (error) => {
        const line =
          error instanceof NoSuchBot
            ? error.message
            : (error.cause as NodeJS.ErrnoException | undefined)?.code === "ENOENT"
              ? `Hermes executable not found: ${this.options.install.bin}`
              : undefined;
        // A client that stopped retrying fails every later call, so the next call starts afresh:
        // a Bot made again under the same name, or a Hermes installed later, then attaches.
        if (line !== undefined) {
          queueMicrotask(() => {
            if (this.client === gw) this.close();
          });
        }
        return line;
      },
      client: this.options.client,
      onLifecycle: (line) => this.log(line),
    });
    gw.on("event", (raw) => {
      if (this.client !== gw) return;
      if (raw.session_id) {
        const stamp = generationStamp.safeParse(raw.payload);
        const held = this.generations.get(raw.session_id) ?? 0;
        if (stamp.success && stamp.data.execution_generation >= held) {
          this.generations.set(raw.session_id, stamp.data.execution_generation);
        }
      }
      if (raw.type === "gateway.ready") {
        this.readyCount += 1;
        if (this.readyCount > 1) for (const id of this.asks.keys()) this.closeAsk(id, "cancelled");
        // A reconnect drops every chat's subscription: reopen them so events flow again.
        const topics = [...this.topics.keys()];
        if (this.readyCount > 1 && (this.botChat || topics.length > 0)) {
          const main = this.botChat !== null;
          this.botChat = null;
          this.topics.clear();
          void Promise.allSettled([
            ...(main ? [this.openBotChat()] : []),
            ...topics.map((topic) => this.open(topic)),
          ]).then((results) => {
            for (const result of results)
              if (result.status === "rejected")
                this.log(`reopen after reconnect failed: ${String(result.reason)}`);
            this.emit({ type: "resync" });
          });
        }
        return;
      }
      const event = normalizeEvent(raw);
      if (event) this.onEvent(event);
    });
    gw.on("request", (request) => {
      if (this.client === gw) this.onRequest(request);
    });
    this.client = gw;
    gw.start();
    gw.drain();
    return gw;
  }

  /** Runs `hermes gateway attach --json` for this profile and returns its single-use grant. */
  private async attach(start: boolean, recover: boolean): Promise<GatewayGrant> {
    try {
      // Hermes waits a minute for a gateway that never serves a parked profile. Refused here, such an
      // attach takes no place in the queue from the Bots people wait for.
      if (await isParked(await this.verifyProfile()))
        throw new AttachUnavailable(`Hermes does not serve the stopped profile ${this.profile}`);
      return await this.options.attaches.run(
        this.profile,
        () => this.runAttach(start, recover),
        this.lifetime.signal,
      );
    } catch (error) {
      this.requireActive();
      if (error instanceof AttachUnavailable) throw error;
      // Asked outside the queue: the main Bot's own attach may be waiting in it.
      const gone =
        this.profile !== "default" && !(await this.options.listed(this.profile).catch(() => true));
      if (gone) throw new NoSuchBot(`Hermes has no profile ${this.profile}`, { cause: error });
      throw error;
    }
  }

  private async runAttach(start: boolean, recover: boolean): Promise<GatewayGrant> {
    // A replacement may take the same path while this attach waits in the queue or in Hermes.
    await this.verifyProfile();
    const flags = start ? ["--start"] : recover ? ["--recover"] : [];
    const { install } = this.options;
    let stdout: string;
    try {
      ({ stdout } = await run(
        install.bin,
        ["-p", this.profile, "gateway", "attach", "--json", ...flags],
        {
          env: hermesProcessEnv(install),
          timeout: 120_000,
          maxBuffer: 1 << 20,
          signal: this.lifetime.signal,
        },
      ));
    } catch (error) {
      // A refusal prints its verdict on stdout; it never carries a ticket.
      const verdict = readVerdict((error as { stdout?: string }).stdout);
      throw new Error(verdict ?? `hermes gateway attach failed for profile ${this.profile}`, {
        cause: error,
      });
    }
    const grant = attachGrantSchema.parse(JSON.parse(stdout));
    const expected = await this.verifyProfile();
    this.requireActive();
    if (grant.endpoint.profile_id !== expected)
      throw new NoSuchBot("Hermes returned a grant for another profile");
    return {
      url: grant.url,
      protocols: grant.protocols,
      profile_id: grant.endpoint.profile_id,
      instance_id: grant.endpoint.instance_id,
    };
  }

  private log(line: string): void {
    this.options.log?.(`[hermes:${this.profile}] ${line}`);
  }
}

function readVerdict(stdout: string | undefined): string | undefined {
  if (!stdout) return undefined;
  try {
    const parsed = JSON.parse(stdout) as { message?: unknown };
    return typeof parsed.message === "string" ? parsed.message : undefined;
  } catch {
    return undefined;
  }
}
