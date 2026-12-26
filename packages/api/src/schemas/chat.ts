import { z } from "zod";

import { backupReplySchema } from "./backup-replies.ts";
import { botIdSchema, busyInputSchema } from "./bots.ts";
import { carryOnSchema } from "./carry-on.ts";
import { connectionOperationSchema } from "./connections.ts";
import { previewRefSchema } from "./file-ref.ts";
import { heldVersionsSchema } from "./file-versions.ts";
import { cardIdSchema } from "./hub.ts";
import { lookoutNoteSchema } from "./lookout.ts";
import { memoryStandingSchema, missingPartSchema } from "./missing-parts.ts";
import { thinkingSchema } from "./models.ts";
import { scanEndSchema } from "./scan-requests.ts";
import { offerAnswerSchema } from "./settings-offers.ts";
import { waitEndSchema } from "./wait-end.ts";
import { planEndSchema } from "./plan-end.ts";
import { mailCameSchema } from "./mail-came.ts";
import { turnFailureSchema } from "./turn-failure.ts";

/** A tool call's arguments as the step shows them: scalar values only, cut to a readable length. */
export const toolArgsSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);

export const planItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  status: z.enum(["pending", "in_progress", "completed", "cancelled"]),
});
export type PlanItem = z.infer<typeof planItemSchema>;

export const goalSchema = z.object({
  title: z.string(),
  status: z.string(),
  turnsUsed: z.number(),
  maxTurns: z.number(),
  pausedReason: z.string().optional(),
  /** What the check after each turn goes by, each empty when nothing was said. */
  terms: z.object({
    done: z.string(),
    doNot: z.string(),
    within: z.string(),
    stopIf: z.string(),
  }),
  /** What the last check said: whether the goal is met, and why or what is missing. */
  check: z.object({ met: z.boolean(), reason: z.string() }).optional(),
});
export type Goal = z.infer<typeof goalSchema>;

/** A task the Bot runs again and again in the chat (`/loop`): on an interval, or at its own pace. */
export const loopSchema = z.object({
  prompt: z.string(),
  /** `active`, `paused` or `done`. */
  status: z.string(),
  /** Seconds between runs; null when the Bot sets its own pace. */
  intervalSeconds: z.number().nullable(),
  runs: z.number(),
  /** The runs it stops after; 0 when the person set none. */
  times: z.number(),
  /** A condition it stops on once met; empty for none. */
  until: z.string(),
  /** Unix seconds of the next run; null when none is due. */
  nextRunAt: z.number().nullable(),
  /** Due, but held while the chat's goal is working. */
  heldByGoal: z.boolean(),
});
export type Loop = z.infer<typeof loopSchema>;

/** What the Bot Chat keeps doing by itself: its goal and its loop. */
export const controlTargetSchema = z.enum(["goal", "loop"]);

/** The files a chat exports as: Markdown, a web page or JSON, as Hermes renders them. */
export const chatExportFormatSchema = z.enum(["md", "html", "json"]);
export type ChatExportFormat = z.infer<typeof chatExportFormatSchema>;
export type ControlTarget = z.infer<typeof controlTargetSchema>;

export const approvalChoiceSchema = z.enum(["once", "session", "always", "deny"]);
export type ApprovalChoice = z.infer<typeof approvalChoiceSchema>;

export const askQuestionSchema = z.object({
  id: z.string(),
  text: z.string(),
  choices: z.array(z.string()),
  multiple: z.boolean(),
  /** The choice the Bot suggests, by index. */
  recommended: z.number().optional(),
});
export type AskQuestion = z.infer<typeof askQuestionSchema>;

/** Something a Bot waits on the person for. Answered through `bots.respond`. */
export const askSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("approval"),
    id: z.string(),
    choices: z.array(approvalChoiceSchema),
    /**
     * What the step touches; `screen`: an action on the Bot's own computer, held in `command`;
     * `schedule` and `schedule_edit`: a routine to save or change, held in `description`.
     */
    target: z.enum(["command", "access", "network", "screen", "schedule", "schedule_edit"]),
    command: z.string().optional(),
    description: z.string().optional(),
    toolName: z.string().optional(),
    path: z.string().optional(),
    readWrite: z.boolean().optional(),
    host: z.string().optional(),
    label: z.string().optional(),
    risk: z.string().optional(),
    /** When the Bot stops waiting, in epoch milliseconds. */
    expiresAt: z.number().optional(),
  }),
  z.object({
    kind: z.literal("question"),
    id: z.string(),
    questions: z.array(askQuestionSchema),
    expiresAt: z.number().optional(),
  }),
  z.object({
    kind: z.literal("secret"),
    id: z.string(),
    name: z.string(),
    prompt: z.string(),
    /** Only whoever manages the Bot answers it, and whoever reads it does not. */
    forManager: z.literal(true).optional(),
  }),
  z.object({
    kind: z.literal("password"),
    id: z.string(),
    purpose: z.enum(["sudo", "unlock"]),
    detail: z.string().optional(),
  }),
  z.object({
    kind: z.literal("code"),
    id: z.string(),
    site: z.string().optional(),
    hint: z.string().optional(),
  }),
  z.object({
    kind: z.literal("login"),
    id: z.string(),
    site: z.string(),
    origin: z.string(),
    /** Only whoever manages the Bot answers it, and whoever reads it does not. */
    forManager: z.literal(true).optional(),
  }),
]);
export type Ask = z.infer<typeof askSchema>;

export const askAnswerSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("approval"),
    choice: approvalChoiceSchema,
    reason: z.string().max(2000).optional(),
  }),
  z.object({
    kind: z.literal("question"),
    answers: z.record(z.string(), z.string().max(10_000)),
  }),
  // A value only the person has (a secret, a password, a code). It goes to Hermes and is never kept.
  z.object({ kind: z.literal("value"), value: z.string().max(10_000) }),
  z.object({ kind: z.literal("dismiss") }),
]);
export type AskAnswer = z.infer<typeof askAnswerSchema>;

/**
 * A person's answer to a Bot's ask, as For you lists today's: what was asked and said (a value is
 * never kept), and how it can be taken back. `undo`: `tell` tells the Bot (a question's answer, a
 * refusal), `forget` takes an `always` approval off the Bot's allowlist; null once it ran or is back.
 */
export const answerViewSchema = z.object({
  id: z.string(),
  at: z.number(),
  botId: botIdSchema,
  kind: z.enum(["approval", "question", "value"]),
  choice: approvalChoiceSchema.nullable(),
  asked: z.string().nullable(),
  said: z.string().nullable(),
  undone: z.boolean(),
  undo: z.enum(["tell", "forget"]).nullable(),
});
export type AnswerView = z.infer<typeof answerViewSchema>;

export const helperStatusSchema = z.enum(["queued", "running", "done", "failed", "stopped"]);
/** How one helper ended, as the message that brings the helpers back tells it. */
export const helperReportSchema = z.object({
  goal: z.string(),
  status: helperStatusSchema.extract(["done", "failed", "stopped"]),
  /** What it found, or why it did not finish. */
  summary: z.string().optional(),
  /** What it was told while it worked and ended too soon to read. */
  unread: z.string().optional(),
  seconds: z.number().optional(),
  /** The batch it was sent off with and its place in it, by which `bots.helperSteps` finds it. */
  batch: z.string().optional(),
  index: z.number().int().nonnegative().optional(),
});
export type HelperReport = z.infer<typeof helperReportSchema>;

/** One file an edit changed, with the lines it added and removed. */
export const fileChangeSchema = z.object({
  path: z.string().max(1000),
  added: z.number().int().nonnegative(),
  removed: z.number().int().nonnegative(),
});
export type FileChange = z.infer<typeof fileChangeSchema>;

/** The files a file edit changed. */
export const fileChangesSchema = z.object({
  files: z.array(fileChangeSchema).max(50),
  /** Hermes's preview was cut short, so a count can be higher than shown. */
  more: z.boolean(),
});
export type FileChanges = z.infer<typeof fileChangesSchema>;

/** What became of a question the Bot asked, read from its step. */
export const askedSchema = z.object({
  /** `missed`: nobody answered in time; `cancelled`: it was withdrawn or declined. */
  outcome: z.enum(["answered", "missed", "cancelled"]),
  answers: z.array(z.object({ question: z.string(), answer: z.string().nullable() })),
});
export type Asked = z.infer<typeof askedSchema>;

/** The Bot's settings for this chat, and how full the chat is, as far as Hermes reported them. */
export const chatInfoSchema = z.object({
  model: z.string().optional(),
  thinking: thinkingSchema.optional(),
  /** False when the person switched off "ask first" for this chat. */
  askFirst: z.boolean().optional(),
  contextPercent: z.number().optional(),
  contextUsed: z.number().optional(),
  contextMax: z.number().optional(),
  /** What the chat cost so far, when the model's service reports it. */
  costUsd: z.number().optional(),
  /** The plan its model runs on includes the chat, which Hermes bills at nothing. */
  costIncluded: z.boolean().optional(),
  /** How fast the model writes replies in this chat, in output tokens a second. */
  tokensPerSecond: z.number().nonnegative().optional(),
  /** The share of the prompt the model read from its cache in this chat. */
  cacheHitPercent: z.number().min(0).max(100).optional(),
  /** When the cached prompt goes cold, epoch milliseconds; a past moment means it is cold now. */
  cacheWarmUntil: z.number().nonnegative().optional(),
  /**
   * What the Bot's model costs to read the chat, in US dollars per million tokens: at the full price,
   * and while its cache is warm. Null when its service lists none.
   */
  readPrice: z
    .object({ input: z.number().nonnegative(), cached: z.number().nonnegative() })
    .nullable()
    .optional(),
  /** The Bot's choice for a message sent while it writes a reply; the composer's Enter does this. */
  busyInput: busyInputSchema.optional(),
});
export type ChatInfo = z.infer<typeof chatInfoSchema>;

/**
 * Who wrote a person's message in a chat several people share: the name the Bot saw, and their
 * `person:<user id>` when it is known.
 */
export const authorSchema = z.object({ name: z.string(), id: z.string().optional() });
export type Author = z.infer<typeof authorSchema>;

/** A message a person sent to run after the current turn, held in Hermes's queue. */
export const queuedMessageSchema = z.object({
  id: z.string(),
  text: z.string(),
  author: authorSchema.optional(),
});
export type QueuedMessage = z.infer<typeof queuedMessageSchema>;

/** Live events of a Bot Chat. A new subscriber first receives the running turn's events so far. */
export const chatEventSchema = z.discriminatedUnion("type", [
  /**
   * Opens every stream, before the state as it stands. A client that reconnects drops what it showed
   * live (open asks, helpers out, connections in progress, and the turn unless `running`): the
   * events after this one bring back what still holds, and the stored history holds what ended.
   */
  z.object({ type: z.literal("sync"), running: z.boolean() }),
  /**
   * `origin` names a turn the Bot started itself: helpers came back, a command finished. `by` is
   * the person whose message the turn answers, when the server saw it sent.
   */
  z.object({
    type: z.literal("turn.start"),
    at: z.number(),
    origin: z.enum(["helpers", "command", "resume"]).optional(),
    by: authorSchema.optional(),
  }),
  z.object({ type: z.literal("text"), text: z.string() }),
  /** The text segment so far is complete; what follows starts a new paragraph of the reply. */
  z.object({ type: z.literal("text.break") }),
  z.object({ type: z.literal("reasoning"), text: z.string() }),
  z.object({
    type: z.literal("step.start"),
    id: z.string(),
    tool: z.string(),
    at: z.number(),
    label: z.string().optional(),
    app: z.string().optional(),
    context: z.string().optional(),
    args: toolArgsSchema.optional(),
  }),
  z.object({
    type: z.literal("step.progress"),
    id: z.string(),
    message: z.string().optional(),
    percent: z.number().optional(),
  }),
  z.object({
    type: z.literal("step.end"),
    id: z.string(),
    ok: z.boolean(),
    summary: z.string().optional(),
    error: z.string().optional(),
    seconds: z.number().optional(),
    /** A picture the step produced or looked at, served by `files.image`. */
    image: z.string().optional(),
    /** A question step's answers. */
    asked: askedSchema.optional(),
    /** The step waited for the person's permission, and got it. */
    allowed: z.boolean().optional(),
    /** The decision an escalation, a takeover request or a held send recorded. */
    decision: z.string().optional(),
    changes: fileChangesSchema.optional(),
    /** It was not run: the turn had made this same call so often already. */
    repeated: z.number().int().positive().optional(),
    /** It was held once: it names something the Bot has not read, which it looks up again. */
    looksAgain: z.boolean().optional(),
  }),
  /** What the finished step brought from outside holds text that may try to instruct the Bot. */
  z.object({ type: z.literal("step.risk"), id: z.string() }),
  z.object({ type: z.literal("plan"), items: z.array(planItemSchema), revision: z.number() }),
  z.object({
    type: z.literal("helper"),
    id: z.string(),
    goal: z.string(),
    index: z.number(),
    count: z.number(),
    status: helperStatusSchema,
    /** The helper that sent this one, and the call it was sent with. */
    parent: z.string().optional(),
    batch: z.string().optional(),
    /** When it began to work (epoch milliseconds). */
    since: z.number().optional(),
    /** The tool the helper runs now, and its short detail. */
    tool: z.string().optional(),
    detail: z.string().optional(),
    summary: z.string().optional(),
    /** What it was told while it worked and ended too soon to read. */
    unread: z.string().optional(),
    seconds: z.number().optional(),
    /**
     * Set on a `queued` one that a limit or a restart cut off: when Hermes continues it by itself
     * (epoch milliseconds), or null for as soon as it is back up.
     */
    resumes: z.number().nullable().optional(),
  }),
  /**
   * A transient state of the turn: summarizing earlier messages, or waiting before the model is
   * asked again (`until`, epoch milliseconds; `limit` when a usage limit is the reason).
   */
  z.object({
    type: z.literal("status"),
    kind: z.enum(["summarizing", "summarized", "waiting", "note"]),
    text: z.string(),
    until: z.number().optional(),
    limit: z.boolean().optional(),
  }),
  /** A backup model writes this turn, because the Bot's own did not answer. */
  z.object({ type: z.literal("backup"), ...backupReplySchema.shape }),
  z.object({ type: z.literal("ask.open"), ask: askSchema }),
  /** `settled`: closed without an answer from here: answered in another app, or timed out. */
  z.object({
    type: z.literal("ask.close"),
    id: z.string(),
    outcome: z.enum(["answered", "cancelled", "settled"]),
  }),
  z.object({
    type: z.literal("turn.end"),
    status: z.enum(["complete", "error", "interrupted"]),
    text: z.string(),
    error: z.string().optional(),
    failure: turnFailureSchema.optional(),
    recoverable: z.boolean().optional(),
    warning: z.string().optional(),
    userRowId: z.number().optional(),
    assistantRowId: z.number().optional(),
    /** The backup model that wrote the reply, when the Bot's own did not answer. */
    backup: backupReplySchema.optional(),
  }),
  /**
   * Every reaction on a stored row now, one per author. `role` says whose the row is when Hermes
   * reported the change; a person's reaction sent from an app carries none.
   */
  z.object({
    type: z.literal("reaction"),
    rowId: z.number(),
    role: z.string().optional(),
    reactions: z.array(z.object({ emoji: z.string(), author: z.string() })),
  }),
  /** The Bot reacts to the person (hearts from its face). */
  z.object({ type: z.literal("vibe"), kind: z.string() }),
  /** The answer to a side question asked with `bots.aside`. */
  z.object({
    type: z.literal("aside"),
    id: z.string(),
    text: z.string(),
    question: z.string().optional(),
  }),
  /**
   * A request a person asked the Bot to do in the background (`bots.background`): a fresh agent of
   * the Bot works on it in its own session, `id`, beside the chat, and its result comes back here.
   * Every app following the chat shows it until a person dismisses it; the session keeps the work.
   */
  z.object({
    type: z.literal("background"),
    id: z.string(),
    request: z.string().optional(),
    status: z.enum(["running", "done", "failed"]),
    /** The result, or for a failed one what went wrong, in Hermes's words. */
    text: z.string().optional(),
    /** When it was asked for. */
    at: z.number(),
    by: authorSchema.optional(),
  }),
  z.object({ type: z.literal("background.dismissed"), id: z.string() }),
  z.object({ type: z.literal("link"), url: z.string(), label: z.string().optional() }),
  /** Hermes's background review saved a memory or changed a skill, in Hermes's words. */
  z.object({ type: z.literal("learned"), text: z.string().max(2000) }),
  /**
   * A connection the Bot opened (its card), as the newest frame; answered through
   * `connections.respond`.
   */
  z.object({ type: z.literal("connection"), operation: connectionOperationSchema }),
  z.object({
    type: z.literal("notice"),
    key: z.string(),
    text: z.string(),
    level: z.string(),
    ttlMs: z.number().optional(),
  }),
  z.object({ type: z.literal("notice.clear"), key: z.string() }),
  z.object({ type: z.literal("info"), ...chatInfoSchema.shape }),
  z.object({
    type: z.literal("control"),
    goal: goalSchema.nullable(),
    loop: loopSchema.nullable(),
  }),
  /**
   * The messages waiting to run after the current turn, oldest first, as every app sees them.
   * `started` names the ones that just began their own turn; one that left without starting was
   * taken back or dropped.
   */
  z.object({
    type: z.literal("queue"),
    items: z.array(queuedMessageSchema),
    started: z.array(z.string()).optional(),
  }),
  /**
   * A person's message the Bot took, as every app following the chat shows it until the stored
   * history holds it: Hermes stores it only while the turn runs. `clientId` is the sending app's
   * own id for it, so that app keeps the copy it already shows. `mode` as `bots.send` answers.
   * A queued message shows through `queue` instead.
   */
  z.object({
    type: z.literal("said"),
    id: z.string(),
    clientId: z.string().optional(),
    text: z.string(),
    author: authorSchema,
    at: z.number(),
    mode: z.enum(["sent", "redirected", "steered", "instead"]),
    attachments: z
      .array(z.object({ kind: z.enum(["image", "file"]), name: z.string() }))
      .optional(),
  }),
  /** Where a file the reply names in a `::preview` line is read; it arrives before that line. */
  previewRefSchema.extend({ type: z.literal("preview") }),
  /** Stored history may have changed out of sight (a reconnect, a turn from another app). */
  z.object({ type: z.literal("refresh") }),
  /**
   * The lookout's note beside the chat for the person this stream is for, or null when none shows
   * any more. Only that person's stream carries it.
   */
  z.object({ type: z.literal("lookout"), note: lookoutNoteSchema.nullable() }),
  /** The reply that stopped halfway here and how it goes on, or null when none waits any more. */
  z.object({ type: z.literal("carry"), carry: carryOnSchema.nullable() }),
  /** A likely next message for this person's empty box; it goes only when they send it. */
  z.object({ type: z.literal("suggestion"), text: z.string() }),
  /** The reply stored at `rowId` was written without parts of the Bot that did not answer. */
  z.object({
    type: z.literal("without"),
    rowId: z.number(),
    parts: z.array(missingPartSchema),
  }),
  /** Whether the company's memory answers this Bot; the stream opens with it. */
  memoryStandingSchema.extend({ type: z.literal("memory") }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type ChatEvent = z.infer<typeof chatEventSchema>;

/** Events the company's server adds beside a chat's stream; no other computer's Novogent sends them. */
export const BESIDE_EVENTS: ReadonlySet<ChatEvent["type"]> = new Set([
  "suggestion",
  "lookout",
  "carry",
  "without",
  "memory",
]);

/**
 * A file that came with a message. Images are served by `files.image`, any other file by
 * `files.attachment`.
 */
export const attachmentSchema = z.object({
  /** A voice note is `audio`: its recording plays through `files.audio`. */
  kind: z.enum(["image", "file", "audio"]),
  name: z.string(),
  /** Its address, signed for the conversation (`files.attachment`). */
  path: z.string(),
  /** Its path inside the working folder, for a reader who browses it. */
  folderPath: z.string().optional(),
});
export type Attachment = z.infer<typeof attachmentSchema>;

/**
 * A file a Bot's reply hands over: a picture shows in the chat through `files.image`, anything else
 * is a card that downloads through `files.deliverable`.
 */
/** The longest prompt a live preview sends to its Bot, as Hermes caps a widget's prompt. */
export const PREVIEW_PROMPT_MAX = 500;

export const deliverableSchema = z.object({
  kind: z.enum(["image", "file"]),
  name: z.string(),
  path: z.string(),
  size: z.number().int().nonnegative(),
  /** Its path inside the company's working folder, when it is there: the Files page opens it. */
  folderPath: z.string().optional(),
  /** What the server keeps of the file as it was handed over before (`fileVersions`). */
  versions: heldVersionsSchema.optional(),
});
export type Deliverable = z.infer<typeof deliverableSchema>;

/**
 * What happened to a board task, as the board told the Bot: finished, stuck, never started,
 * stopped or out of time (both tried again), or moved to another column (`detail`, Hermes's status).
 */
export const boardEventSchema = z.object({
  kind: z.enum(["done", "blocked", "gaveUp", "crashed", "timedOut", "moved"]),
  card: cardIdSchema,
  /** The Bot the task is given to; none for a task on nobody. */
  bot: botIdSchema.optional(),
  /** The task's title, which only a finished task's event names. */
  title: z.string().optional(),
  /** The summary a finished task left, why it is stuck, the error, or the new column. */
  detail: z.string().optional(),
});
export type BoardEvent = z.infer<typeof boardEventSchema>;

/**
 * A person's answer to a Bot's request for a secret, as the chat's event tells it: the request by
 * its tool call's id, what the Bot called each value, and whether the action took it. Never a value.
 */
export const secretAnswerSchema = z.object({
  call: z.string(),
  outcome: z.enum(["done", "refused"]),
  labels: z.array(z.string()),
});
export type SecretAnswer = z.infer<typeof secretAnswerSchema>;

/** One row of a Bot Chat's stored history, as every client renders it. */
export const historyItemSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("message"),
    id: z.string(),
    rowId: z.number().nullable(),
    role: z.enum(["user", "assistant"]),
    text: z.string(),
    at: z.number().nullable(),
    reasoning: z.string().optional(),
    attachments: z.array(attachmentSchema).optional(),
    /** Files a Bot's reply hands over, taken out of its `text`. */
    files: z.array(deliverableSchema).optional(),
    /** Where the files its `::preview` lines name are read, by the name in the line. */
    previews: z.array(previewRefSchema).optional(),
    reactions: z.array(z.object({ emoji: z.string(), author: z.string() })).optional(),
    /** The person who wrote a `user` message, from the label the Bot saw on it. */
    author: authorSchema.optional(),
    /** The backup model that wrote an `assistant` message, when the Bot's own did not answer. */
    backup: backupReplySchema.optional(),
    /** The Bot's own parts that did not answer while it wrote an `assistant` message. */
    without: z.array(missingPartSchema).optional(),
    /**
     * How the message was made, when not typed: spoken on a call, sent by a routine, a message
     * Hermes wrote for itself (helpers reporting back) that stands for no one's words, another
     * Bot's message to this one (`teammate`), the board telling the Bot about its tasks, a person
     * taking back an answer to the Bot's ask (`answer`), or the server telling the Bot how a
     * person's answer to its request for a secret went (`secret`, by `author`, with no `text`) or
     * how the link a person started on its scan card ended (`scan`, the same way), or what they did
     * with the settings it offered (`settings`, the same way), or the server having the Bot go on
     * with a reply that stopped halfway (`carry`, with no `text`) or after something it waited for
     * (`wait`, the same way), or telling it how the parts of a plan it handed over ended (`plan`,
     * the same way), or a mail a person sent to the Bot's address (`mail`, with what they wrote as
     * `mail`). `failed` closes a turn that did not finish and `stopped` one that was stopped before it said anything, both with no `text`.
     */
    via: z
      .enum([
        "failed",
        "stopped",
        "voice",
        "routine",
        "system",
        "helpers",
        "decision",
        "teammate",
        "board",
        "answer",
        "secret",
        "scan",
        "settings",
        "carry",
        "wait",
        "plan",
        "mail",
      ])
      .optional(),
    /** The routine a `routine` message came from, by its name. */
    routine: z.string().optional(),
    /** The Bot that wrote a `teammate` message; `text` holds its words without the signature. */
    teammate: botIdSchema.optional(),
    /** A `board` message's events, one a line, in the order the board sent them. */
    board: z.array(boardEventSchema).optional(),
    /** What each helper a `helpers` message reports on came back with; `text` is then empty. */
    helpers: z.array(helperReportSchema).optional(),
    /** What stopped the turn a `failed` message closes, as Hermes named it; empty when it did not. */
    failed: z
      .object({
        error: z.string().optional(),
        failure: turnFailureSchema.optional(),
        /** Hermes says its own restart cut the turn off. */
        restarted: z.literal(true).optional(),
      })
      .optional(),
    /** The decision a `decision` message brought to the Bot: an answer, a silence default or a reversal. */
    decision: z.string().optional(),
    /** What a `secret` message reports. */
    secret: secretAnswerSchema.optional(),
    /** What a `scan` message reports. */
    scan: scanEndSchema.optional(),
    /** What a `settings` message reports. */
    offer: offerAnswerSchema.optional(),
    /** What a `wait` message reports. */
    wait: waitEndSchema.optional(),
    /** What a `plan` message reports. */
    plan: planEndSchema.optional(),
    /** The mail a `mail` message brought. */
    mail: mailCameSchema.optional(),
    /** The lookout note the message opened with, quoted (Markdown); `text` holds their words. */
    note: z.string().optional(),
  }),
  z.object({
    kind: z.literal("step"),
    id: z.string(),
    tool: z.string(),
    at: z.number().nullable(),
    label: z.string().optional(),
    app: z.string().optional(),
    context: z.string().optional(),
    args: toolArgsSchema.optional(),
    ok: z.boolean(),
    summary: z.string().optional(),
    /** The plan as this step left it (a todo step). */
    plan: z.array(planItemSchema).optional(),
    asked: askedSchema.optional(),
    image: z.string().optional(),
    decision: z.string().optional(),
    changes: fileChangesSchema.optional(),
    /** The first call of its turn that was not run because it had been made so often already. */
    repeated: z.number().int().positive().optional(),
    /** It was held once: it names something the Bot has not read. */
    looksAgain: z.boolean().optional(),
  }),
  /** Hermes summarized the messages before this point to make room. */
  z.object({
    kind: z.literal("compaction"),
    id: z.string(),
    at: z.number().nullable(),
    count: z.number().optional(),
  }),
]);
export type HistoryItem = z.infer<typeof historyItemSchema>;

export const historyPageSchema = z.object({
  items: z.array(historyItemSchema),
  /** Reads the next older page; null when the start of the chat is reached. */
  cursor: z.string().nullable(),
});
export type HistoryPage = z.infer<typeof historyPageSchema>;

/** A helper by its live id, or as a stored report names it. */
export const helperRefSchema = z.union([
  z.strictObject({ id: z.string().min(1).max(256) }),
  z.strictObject({
    batch: z.string().min(1).max(200),
    index: z.number().int().min(0).max(10_000),
  }),
]);
export type HelperRef = z.infer<typeof helperRefSchema>;

/** The steps of one helper, oldest first; `more` when Hermes keeps earlier ones that are left out. */
export const helperStepsSchema = z.object({
  steps: z.array(historyItemSchema.options[1]),
  running: z.boolean(),
  more: z.boolean(),
});
export type HelperSteps = z.infer<typeof helperStepsSchema>;

/**
 * A file staged for the next message by `bots.upload`. `ref` goes into the message text, where
 * Hermes reads the file from; a picture's names the copy kept in the working folder, null without
 * one, and its `path` goes in the message's `images`.
 */
export const uploadSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("image"),
    path: z.string(),
    mime: z.string(),
    name: z.string(),
    ref: z.string().nullable(),
  }),
  z.object({ kind: z.literal("file"), ref: z.string(), name: z.string() }),
]);
export type Upload = z.infer<typeof uploadSchema>;

/** A slash command the chat offers, from Novogent or from the Bot's Hermes. */
export const commandSchema = z.object({
  /** Without the slash. */
  name: z.string(),
  /** Hermes's own description, in English. */
  description: z.string(),
  takesArgument: z.boolean(),
});
export type Command = z.infer<typeof commandSchema>;

/**
 * Hermes commands a Bot Chat never runs: they would start another session in place of the one Bot
 * Chat, or switch the model for this session only (the model sheet changes the Bot's). Hermes runs
 * a command it receives as a message too, so the server refuses these at send as well.
 */
export const UNAVAILABLE_COMMANDS: ReadonlySet<string> = new Set([
  "new",
  "reset",
  "clear",
  "branch",
  // Hermes's other name for it.
  "fork",
  "resume",
  "sessions",
  "title",
  "handoff",
  "quit",
  "exit",
  "start",
  "topic",
  "model",
]);

/**
 * Hermes commands that act on the open conversation and nothing past it, for whoever may write in
 * it. Every other command Hermes, a plugin or the Bot's own settings registers can change the Bot
 * or its server (tools, approvals, memory, a shell line), so an owner runs it.
 */
export const CONVERSATION_COMMANDS: ReadonlySet<string> = new Set([
  "goal",
  "btw",
  "background",
  "bg",
  "stop",
  "queue",
  "q",
  "steer",
  "retry",
  "undo",
  "compress",
  "compact",
  "loop",
  "plan",
  "review",
  "focus",
  "status",
  "context",
  "agents",
  "help",
]);

// Python's `\s`, by which Hermes splits a message: U+001C to U+001F and U+0085 are blank to it.
const BLANK = String.raw`\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000`;
const LEADING_BLANK = new RegExp(`^[${BLANK}\ufeff]+`);
const COMMAND = new RegExp(`^/([a-z0-9][a-z0-9_-]{0,63})(?=[${BLANK}\ufeff@]|$)`, "i");

/**
 * The command a message starts with ("/new idea" and "/new@bot idea" are "new"), lower-cased; null
 * for a message. Read as Hermes reads it (`get_command` in `gateway/platforms/event.py`): attachment
 * references in front of it do not count.
 */
export function leadingCommand(text: string): string | null {
  const words = text
    .replace(LEADING_BLANK, "")
    .replace(/^(?:@(?:image|file|url):[^\n]+\n?)+/i, "")
    .replace(LEADING_BLANK, "");
  return COMMAND.exec(words)?.[1]?.toLowerCase() ?? null;
}

/** What to do after a command ran: send a message, show the output, or fill the composer. */
export const commandResultSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), text: z.string(), notice: z.string().optional() }),
  z.object({ action: z.literal("show"), text: z.string() }),
  z.object({ action: z.literal("prefill"), text: z.string() }),
]);
export type CommandResult = z.infer<typeof commandResultSchema>;

/** Whether the Bot asks before risky steps in this chat. `everywhere-off`: off for the whole Bot. */
export const askFirstStateSchema = z.enum(["on", "off", "everywhere-off"]);
export type AskFirstState = z.infer<typeof askFirstStateSchema>;
