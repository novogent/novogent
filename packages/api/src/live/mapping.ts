import { teammateMessage } from "../company/teammate-message";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import {
  changesFromMetadata,
  clarifyFrom,
  deliverables,
  deliveredReply,
  looksAgain,
  personParts,
  readHelperReports,
  readLabel,
  splitUnread,
  submissionAuthor,
  shortArgs,
  toolFailure,
  withoutRepeatedLabels,
  toTodoItems,
  type Ask as HermesAsk,
  type BotEvent,
  type BotConnection,
  type HermesInstall,
  type TranscriptRow,
  isRestartNotice,
  isStopNotice,
  storedFailure,
} from "@novogent/hermes";
import { z } from "zod";

import {
  isCarryMark,
  markedTurns,
  readAnswerMark,
  readDecisionMark,
  readOfferMark,
  readScanMark,
  readSecretMark,
  readMailMark,
  readPlanMark,
  readWaitMark,
  type OfferMark,
  type ScanMark,
  type SecretMark,
} from "../company/decision-mark";
import { rowSubmissions } from "../company/turn";
import { previewFiles } from "../files/previews";
import { readNote } from "../lookout/mark";
import type {
  Ask,
  Asked,
  Attachment,
  Author,
  BoardEvent,
  ChatEvent,
  HistoryItem,
  PlanItem,
} from "../schemas/chat";
import { thinkingOf } from "../schemas/models";
import { readVoiceNote } from "../voice-note";

const HELPER_STATUS = {
  queued: "queued",
  running: "running",
  completed: "done",
  failed: "failed",
  error: "failed",
  timeout: "failed",
  interrupted: "stopped",
} as const;

/** Turns Hermes starts on its own, by the display kind it gives their opening message. */
const ORIGINS: Record<string, "helpers" | "command" | "resume"> = {
  async_delegation_complete: "helpers",
  process_complete: "command",
  auto_continue: "resume",
};

/** The ask as clients see it: the Hermes session it belongs to stays on the server. */
export function toAsk(ask: HermesAsk): Ask {
  const { sessionId: _sessionId, ...rest } = ask;
  return rest;
}

function toAsked(clarify: { outcome: string; answers: Asked["answers"] }): Asked {
  return {
    outcome:
      clarify.outcome === "submitted"
        ? "answered"
        : clarify.outcome === "timed_out" || clarify.outcome === "undelivered"
          ? "missed"
          : "cancelled",
    answers: clarify.answers,
  };
}

/** One Bot event in Novogent's chat vocabulary; null for events the chat does not show. */
export function toChatEvent(event: BotEvent, at: number): ChatEvent | null {
  switch (event.type) {
    case "turn.start": {
      const origin = event.origin ? ORIGINS[event.origin] : undefined;
      return { type: "turn.start", at, ...(origin ? { origin } : {}) };
    }
    case "text.delta":
      return { type: "text", text: event.text };
    case "text.break":
      return { type: "text.break" };
    case "reasoning.delta":
      return { type: "reasoning", text: event.text };
    case "wait":
      return {
        type: "status",
        kind: "waiting",
        text: event.resetsIn ?? "",
        until: at + event.seconds * 1000,
        limit: event.reason === "limit",
      };
    case "tool.start":
      return {
        type: "step.start",
        id: event.toolId,
        tool: event.name,
        at,
        ...(event.label ? { label: event.label } : {}),
        ...(event.app ? { app: event.app } : {}),
        ...(event.context ? { context: event.context } : {}),
        ...(event.args ? { args: event.args } : {}),
      };
    case "tool.progress":
      return {
        type: "step.progress",
        id: event.toolId,
        ...(event.message ? { message: event.message } : {}),
        ...(event.percent != null ? { percent: event.percent } : {}),
      };
    case "tool.risk":
      return { type: "step.risk", id: event.toolId };
    case "tool.complete":
      return {
        type: "step.end",
        id: event.toolId,
        ok: event.ok,
        ...(event.summary ? { summary: event.summary } : {}),
        ...(event.error ? { error: event.error } : {}),
        ...(event.durationS != null ? { seconds: event.durationS } : {}),
        ...(event.imagePath ? { image: event.imagePath } : {}),
        ...(event.clarify ? { asked: toAsked(event.clarify) } : {}),
        ...(event.approval ? { allowed: true } : {}),
        ...(event.decision ? { decision: event.decision } : {}),
        ...(event.changes ? { changes: event.changes } : {}),
        ...(event.repeated ? { repeated: event.repeated } : {}),
        ...(event.looksAgain ? { looksAgain: true } : {}),
      };
    case "todo":
      return { type: "plan", items: event.items, revision: event.revision };
    case "helper": {
      const status =
        event.status !== undefined
          ? HELPER_STATUS[event.status]
          : event.phase === "requested"
            ? "queued"
            : event.phase === "complete"
              ? "done"
              : "running";
      const { said, unread } = splitUnread(event.summary ?? "");
      return {
        type: "helper",
        id: event.id,
        goal: event.goal,
        index: event.index,
        count: event.count,
        status,
        ...(event.parent ? { parent: event.parent } : {}),
        ...(event.batch ? { batch: event.batch } : {}),
        ...(event.phase === "start" ? { since: at } : {}),
        ...(event.toolName ? { tool: event.toolName } : {}),
        ...(event.toolDetail ? { detail: event.toolDetail } : {}),
        ...(said ? { summary: said } : {}),
        ...(unread ? { unread } : {}),
        ...(event.durationS != null ? { seconds: event.durationS } : {}),
      };
    }
    case "status": {
      // Hermes's own words stay data; the chat shows its own words for the kinds it knows.
      const kind =
        event.kind === "compacting"
          ? "summarizing"
          : event.kind === "compacted"
            ? "summarized"
            : "note";
      return { type: "status", kind, text: event.text };
    }
    case "ask.open":
      return { type: "ask.open", ask: toAsk(event.ask) };
    case "ask.close":
      return { type: "ask.close", id: event.id, outcome: event.outcome };
    case "turn.complete":
      return {
        type: "turn.end",
        status: event.status,
        text: event.status === "interrupted" && isStopNotice(event.text) ? "" : event.text,
        ...(event.error ? { error: event.error } : {}),
        ...(event.failure ? { failure: event.failure } : {}),
        ...(event.recoverable != null ? { recoverable: event.recoverable } : {}),
        ...(event.warning ? { warning: event.warning } : {}),
        ...(event.userRowId != null ? { userRowId: event.userRowId } : {}),
        ...(event.assistantRowId != null ? { assistantRowId: event.assistantRowId } : {}),
      };
    case "reaction":
      return { type: "reaction", rowId: event.rowId, role: event.role, reactions: event.reactions };
    case "vibe":
      return { type: "vibe", kind: event.kind };
    case "aside":
      return {
        type: "aside",
        id: event.taskId,
        text: event.text,
        ...(event.question ? { question: event.question } : {}),
      };
    case "background": {
      // Hermes reports a request that failed as its result, prefixed `error: `.
      const failed = /^error:\s*/i.exec(event.text);
      return {
        type: "background",
        id: event.taskId,
        status: failed ? "failed" : "done",
        text: failed ? event.text.slice(failed[0].length) : event.text,
        at,
      };
    }
    case "link":
      return { type: "link", url: event.url, ...(event.label ? { label: event.label } : {}) };
    case "learned":
      return { type: "learned", text: event.text.slice(0, 2000) };
    case "connection":
      return { type: "connection", operation: event.operation };
    case "notice":
      return {
        type: "notice",
        key: event.key,
        text: event.text,
        level: event.level,
        ...(event.ttlMs != null ? { ttlMs: event.ttlMs } : {}),
      };
    case "notice.clear":
      return { type: "notice.clear", key: event.key };
    case "session.info":
      return {
        type: "info",
        ...(event.model ? { model: event.model } : {}),
        ...(event.effort ? { thinking: thinkingOf(event.effort) } : {}),
        ...(event.askFirst != null ? { askFirst: event.askFirst } : {}),
      };
    case "session.usage": {
      const info = {
        ...(event.contextPercent != null ? { contextPercent: event.contextPercent } : {}),
        ...(event.contextUsed != null ? { contextUsed: event.contextUsed } : {}),
        ...(event.contextMax != null ? { contextMax: event.contextMax } : {}),
        ...(event.costUsd != null ? { costUsd: event.costUsd } : {}),
        ...(event.tokensPerSecond != null ? { tokensPerSecond: event.tokensPerSecond } : {}),
        ...(event.cacheHitPercent != null ? { cacheHitPercent: event.cacheHitPercent } : {}),
        ...(event.cacheWarmUntil != null ? { cacheWarmUntil: event.cacheWarmUntil } : {}),
      };
      return Object.keys(info).length > 0 ? { type: "info", ...info } : null;
    }
    case "control":
      return { type: "control", goal: event.goal, loop: event.loop };
    case "resync":
      return { type: "refresh" };
    case "error":
      return { type: "error", message: event.message };
    default:
      return null;
  }
}

// Rows Hermes writes for its own machinery, never shown as conversation.
const HIDDEN_KINDS = new Set([
  "hidden",
  "internal_notification",
  "process_complete",
  "auto_continue",
]);
const SYSTEM_KINDS = new Set(["model_switch", "personality_switch", "note", "skill_invocation"]);
/** The kinds of a person's own words besides a plain message: spoken, or steered into a turn. */
const PERSON_KINDS = new Set(["voice", "steer"]);
const TODO_TOOLS = new Set(["todo_list", "todo"]);

const completionNote = z.object({ completion_note: z.array(z.string()).min(1) });
const NOTED_HEADER = /^Cronjob Response: (.+)\n\(job_id: [^)]*\)\n-+\n+/;
const NOTED_FOOTER = "\nTo stop or manage this job, send me a new message";
const HANDED = /^\[Cronjob "(?:\[bot:[^\]]*\] )?([^"]+)" output[^\n]*\]\n*/;

/**
 * A routine's result in a Bot Chat, as Hermes stores it at the installed version: a note holding
 * the result when the routine delivers to where it was set up in chat (gateway/session_cron.py),
 * or the hidden turn that hands the result to the Bot for a review of its own (`handed`) when it
 * delivers to `bot-chat`. `text` is the result; null when the row holds none.
 */
export function routineRow(
  row: TranscriptRow,
): { name: string; text: string | null; handed: boolean } | null {
  if (row.display_kind !== "internal_notification") return null;
  const content = rowText(row);
  const note = completionNote.safeParse(row.display_metadata);
  if (note.success && note.data.completion_note.some((each) => each.startsWith('["cron"'))) {
    const header = NOTED_HEADER.exec(content);
    const name = header?.[1]?.trim();
    if (!header || !name) return null;
    const noted = content.slice(header[0].length);
    const last = noted.lastIndexOf("\n");
    const text = noted.slice(0, noted.startsWith(NOTED_FOOTER, last) ? last : undefined).trim();
    return text ? { name, text, handed: false } : null;
  }
  const handed = HANDED.exec(content);
  const name = handed?.[1]?.trim();
  if (!handed || !name) return null;
  const text = content.slice(handed[0].length).trim();
  return { name, text: text || null, handed: true };
}

// One line of a board notification Hermes hands a chat (`_format_kanban_event_text` in
// tui_gateway/session_notifications.py): a status glyph, the board, the task's Bot, the task and
// what happened to it. A line without that head continues the event before it.
const BOARD_LINE =
  /^\S+ (?:\[[^\]\n]+\] )?(?:@([a-z0-9][a-z0-9_-]{0,63}) )?Kanban ([\w-]{1,128}) (.*)$/;
// Hermes writes an em dash before a finished task's title and an arrow before a new status.
const BOARD_DONE = /^done(?: — (.+))?$/;
const BOARD_BLOCKED = /^blocked(?:: (.+))?$/;
const BOARD_MOVED = /^→ ?(\S.*)$/;

function boardEvent(what: string): Pick<BoardEvent, "kind" | "title" | "detail"> | null {
  const done = BOARD_DONE.exec(what);
  if (done) return { kind: "done", ...(done[1] ? { title: done[1].trim() } : {}) };
  const blocked = BOARD_BLOCKED.exec(what);
  if (blocked) return { kind: "blocked", ...(blocked[1] ? { detail: blocked[1].trim() } : {}) };
  if (what.startsWith("gave up")) return { kind: "gaveUp" };
  if (what.startsWith("worker crashed")) return { kind: "crashed" };
  if (what.startsWith("timed out")) return { kind: "timedOut" };
  const moved = BOARD_MOVED.exec(what)?.[1]?.trim();
  return moved ? { kind: "moved", detail: moved } : null;
}

// The notice Hermes wakes a subscribed chat with when its card ends (`gateway.kanban.wake.*` in
// Hermes's locales/en.yaml, the language Hermes writes in unless display.language says otherwise):
// the card and its statuses, title, Bot and board, then the result or review feedback, then guidance.
const WAKE_HEAD =
  /^\[kanban\] Task ([\w-]{1,128}) (.+)\.\nTitle: (.*)\nAssignee: @([a-z0-9][a-z0-9_-]{0,63})?\n/;
const WAKE_RESULT = /\nResult: ([\s\S]*?)(?:\n\nThis is an automatic task-status notification|$)/;
const WAKE_FEEDBACK = /\nReview feedback: (.*)/;

function wakeStatus(status: string): Pick<BoardEvent, "kind" | "detail"> | null {
  if (status === "completed") return { kind: "done" };
  if (status.startsWith("blocked")) return { kind: "blocked" };
  if (status.startsWith("gave up")) return { kind: "gaveUp" };
  if (status.startsWith("crashed")) return { kind: "crashed" };
  if (status.startsWith("timed out")) return { kind: "timedOut" };
  if (status.startsWith("review requested changes")) return { kind: "blocked" };
  if (status.startsWith("handed off for review")) return { kind: "moved", detail: "review" };
  if (status.startsWith("routed to triage")) return { kind: "moved", detail: "triage" };
  return null;
}

function wakeEvents(text: string): BoardEvent[] | null {
  const [, card, statuses, title, bot] = WAKE_HEAD.exec(text) ?? [];
  if (!card || !statuses) return null;
  const result = WAKE_RESULT.exec(text)?.[1]?.trim();
  const feedback = WAKE_FEEDBACK.exec(text)?.[1]?.trim();
  const events = statuses.split(", ").flatMap((status): BoardEvent[] => {
    const what = wakeStatus(status);
    if (!what) return [];
    const detail = what.kind === "done" ? result : what.kind === "blocked" ? feedback : what.detail;
    return [
      {
        kind: what.kind,
        card,
        ...(bot ? { bot } : {}),
        ...(what.kind === "done" && title?.trim() ? { title: title.trim() } : {}),
        ...(detail ? { detail } : {}),
      },
    ];
  });
  return events.length > 0 ? events : null;
}

/** The events of a board notification in a Bot Chat, one a line; null for any other text. */
export function boardEvents(text: string): BoardEvent[] | null {
  const woken = wakeEvents(text);
  if (woken) return woken;
  const events: BoardEvent[] = [];
  for (const line of text.trim().split("\n")) {
    const [, bot, card, rest] = BOARD_LINE.exec(line) ?? [];
    const what = card && rest !== undefined ? boardEvent(rest) : null;
    if (card && what) {
      events.push({ ...what, card, ...(bot ? { bot } : {}) });
      continue;
    }
    const last = events.at(-1);
    if (!last) return null;
    const more = line.trim();
    if (more) last.detail = last.detail ? `${last.detail} ${more}` : more;
  }
  return events.length > 0 ? events : null;
}

/** A stored row's words, however Hermes kept them. */
export const rowText = (row: TranscriptRow): string => {
  if (typeof row.text === "string") return row.text;
  if (typeof row.content === "string") return row.content;
  if (Array.isArray(row.content)) {
    return row.content
      .map((part) =>
        part && typeof part === "object" && "text" in part && typeof part.text === "string"
          ? part.text
          : "",
      )
      .join("");
  }
  return "";
};

/**
 * The answer to a Bot's request for a secret that a stored row reports; null for any other row.
 * The mark counts only at the very start of the row: the server sends that turn without a label,
 * while a message a person types in the app carries their name in front of it.
 */
export function secretAnswerOf(row: TranscriptRow): SecretMark | null {
  return row.role === "user" ? readSecretMark(rowText(row)) : null;
}

/** How a scan card's link ended, as a stored row reports it, the way `secretAnswerOf` reads one. */
export function scanEndOf(row: TranscriptRow): ScanMark | null {
  const read = row.role === "user" ? readScanMark(rowText(row)) : null;
  if (!read) return null;
  const { rest: _rest, ...mark } = read;
  return mark;
}

/** A person's answer to offered settings, as a stored row reports it, the way `secretAnswerOf` reads one. */
export function offerAnswerOf(row: TranscriptRow): OfferMark | null {
  const read = row.role === "user" ? readOfferMark(rowText(row)) : null;
  if (!read) return null;
  const { rest: _rest, ...mark } = read;
  return mark;
}

/** The plan a todo step wrote, from its arguments (the list Hermes was given). */
function planOf(row: TranscriptRow): PlanItem[] | undefined {
  const todos = row.args?.todos;
  const items = Array.isArray(todos) ? toTodoItems(todos) : [];
  return items.length > 0 ? items : undefined;
}

/** A clarify step's answers, when the stored row carries its result. */
function askedOf(text: string): Asked | undefined {
  const clarify = clarifyFrom(text);
  return clarify ? toAsked(clarify) : undefined;
}

// What Hermes adds to a person's message when it stores it: a description of each attached image
// for a model that cannot see, and the text of attached files. The chat shows the person's words.
const IMAGE_NOTE = /^\[The user sent an image~[\s\S]*?~\]\s*/;
const IMAGE_PATH = /image_url:\s*(\S+?)\s*~\]/;
const FILE_CONTEXT = "--- Attached Context ---";
// Hermes quotes a path with a space or a bracket in backticks, else double or single quotes. Read
// no wider than Hermes reads it, because a file named here opens for the chat's people: a letter,
// digit or slash before the `@` leaves it a word, and U+001C to U+001F and U+0085 are blanks.
const FILE_REF = new RegExp(
  String.raw` ?(?<![\p{L}\p{N}_/])@file:(?:\x60([^\x60\n]+)\x60|"([^"\n]+)"|'([^'\n]+)'|([^\s\x1c-\x1f\x85]+))`,
  "gu",
);
const PICTURE = /\.(?:png|jpe?g|gif|webp)$/i;

const baseName = (path: string) => path.split(/[\\/]/).pop() || path;

/** A pattern for the end of a line tries every blank it meets, so a message of blanks is counted. */
function withoutTrailingBlanks(line: string): string {
  let end = line.length;
  while (line[end - 1] === " " || line[end - 1] === "\t") end -= 1;
  return line.slice(0, end);
}

/** A stored message of the person, split into its words and the files that came with it. */
export function readUserText(stored: string): { text: string; attachments: Attachment[] } {
  const note = readVoiceNote(stored);
  if (note) {
    return {
      text: note.words,
      attachments: [{ kind: "audio", name: baseName(note.path), path: note.path }],
    };
  }
  const noted: Attachment[] = [];
  let text = stored;
  for (let note = IMAGE_NOTE.exec(text); note; note = IMAGE_NOTE.exec(text)) {
    const path = IMAGE_PATH.exec(note[0])?.[1];
    if (path) noted.push({ kind: "image", name: baseName(path), path });
    text = text.slice(note[0].length);
  }
  const context = text.indexOf(FILE_CONTEXT);
  if (context >= 0) text = text.slice(0, context).trimEnd();
  const named: Attachment[] = [];
  text = text.replace(FILE_REF, (_match, ...values: (string | undefined)[]) => {
    const path = values.slice(0, 4).find((value) => value !== undefined) ?? "";
    if (path)
      named.push({ kind: PICTURE.test(path) ? "image" : "file", name: baseName(path), path });
    return "";
  });
  // A picture kept in the working folder is named by its reference too: the chat shows that copy,
  // which stays, rather than the one Hermes's note names and clears after a day.
  const kept = named.some((file) => file.kind === "image");
  return {
    text: text
      .split("\n")
      .map((line, at, lines) => (at < lines.length - 1 ? withoutTrailingBlanks(line) : line))
      .join("\n")
      .trim(),
    attachments: kept ? named : [...noted, ...named],
  };
}

/** The image a stored step looked at or made, from the argument Hermes names it in. */
function imageOf(row: TranscriptRow): string | undefined {
  const value = row.name === "vision_analyze" ? row.args?.image_url : undefined;
  return typeof value === "string" && value.startsWith("/") ? value : undefined;
}

const bridgedCall = z.object({
  calls: z
    .array(z.object({ name: z.string(), arguments: z.record(z.string(), z.unknown()).nullish() }))
    .length(1),
});

/**
 * Hermes runs some tools (the plan among them) through its `tool_call` bridge and stores the
 * bridge's row; the step is the one call inside it, as the live events already name it.
 */
export function unbridged(row: TranscriptRow): TranscriptRow {
  if (row.name !== "tool_call") return row;
  const bridged = bridgedCall.safeParse(row.args);
  const call = bridged.success ? bridged.data.calls[0] : undefined;
  return call ? { ...row, name: call.name, args: call.arguments ?? {}, labels: null } : row;
}

/** A Bot's message with the files its reply hands over taken out of its words, and those it draws. */
export async function withDeliverables(
  item: HistoryItem,
  install: HermesInstall,
  bot: BotConnection,
): Promise<HistoryItem> {
  if (item.kind !== "message" || (item.role !== "assistant" && item.via !== "routine")) return item;
  const previews = previewFiles(item.text).map((file) => ({ file, path: file }));
  const shown = previews.length ? { ...item, previews } : item;
  if (item.role !== "assistant") return shown;
  const { text, files } = await deliverables.findDeliverables(install, bot, item.text);
  return files.length ? { ...shown, text, files } : shown;
}

/**
 * A stored transcript row as the history items it holds: one per server turn Hermes joined into
 * it (`markedTurns`), one or none for any other row.
 */
export function toHistoryItems(row: TranscriptRow, index: number): HistoryItem[] {
  const turns = row.role === "user" ? markedTurns(personParts(rowText(row))) : [];
  if (turns.length < 2) {
    const item = toHistoryItem(row, index);
    return item ? [item] : [];
  }
  return turns.flatMap((text, turn) => {
    const item = toHistoryItem({ ...row, text }, index);
    return item ? [turn ? { ...item, id: `${item.id}-${turn}` } : item] : [];
  });
}

/** A stored transcript row as one history item; null for rows the chat does not show. */
export function toHistoryItem(stored: TranscriptRow, index: number): HistoryItem | null {
  let row = stored;
  const id = row.row_id != null ? String(row.row_id) : `row-${index}`;
  const at = row.timestamp ?? null;
  if (row.row_kind === "compaction") {
    return {
      kind: "compaction",
      id,
      at,
      ...(row.compacted_messages != null ? { count: row.compacted_messages } : {}),
    };
  }
  const routine = routineRow(row);
  if (routine) {
    // A routine's result Hermes wrote into the chat as a note is the Bot's; a result handed to the
    // Bot for its review is the user's turn, which the Bot's reply answers.
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: routine.handed ? "user" : "assistant",
      text: routine.text ?? "",
      at,
      via: "routine",
      routine: routine.name,
    };
  }
  // Hermes stores a teammate's message and a board notice as a notification or a plain turn; both
  // are the user's role in its rows, and neither is the person's words.
  if (row.role === "user" && (!row.display_kind || row.display_kind === "internal_notification")) {
    const raw = rowText(row);
    const teammate = teammateMessage(raw);
    if (teammate) {
      return {
        kind: "message",
        id,
        rowId: row.row_id ?? null,
        role: "user",
        text: COMPANY_BOT_ID.test(teammate.bot) ? raw : teammate.text,
        at,
        via: "teammate",
        teammate: COMPANY_BOT_ID.test(teammate.bot) ? undefined : teammate.bot,
      };
    }
    const board = boardEvents(raw);
    if (board) {
      return {
        kind: "message",
        id,
        rowId: row.row_id ?? null,
        role: "user",
        text: raw.trim(),
        at,
        via: "board",
        board,
      };
    }
  }
  if (row.display_kind && HIDDEN_KINDS.has(row.display_kind)) return null;
  if (row.role === "tool") {
    const text = rowText(row);
    const failure = toolFailure(text);
    row = unbridged(row);
    const label = row.labels?.find((each) => each.text);
    const args = shortArgs(row.name ?? "tool", row.args);
    const plan = row.name && TODO_TOOLS.has(row.name) ? planOf(row) : undefined;
    const asked = row.name === "clarify" && text ? askedOf(text) : undefined;
    const image = imageOf(row);
    const changes = changesFromMetadata(row.display_metadata);
    return {
      kind: "step",
      // Stored tool rows carry no row id; their call id is stable across reads and is the id the
      // live step had, so a reply the history takes over keeps what only the live step knew.
      id: row.row_id != null ? id : (row.tool_call_id ?? id),
      tool: row.name ?? "tool",
      at,
      ...(label?.text ? { label: label.text } : {}),
      ...(label?.app ? { app: label.app } : {}),
      ...(row.context ? { context: row.context } : {}),
      ...(args ? { args } : {}),
      ok: failure === false,
      ...(looksAgain(failure) ? { looksAgain: true } : {}),
      ...(plan ? { plan } : {}),
      ...(asked ? { asked } : {}),
      ...(image ? { image } : {}),
      ...(changes ? { changes } : {}),
    };
  }
  if (row.role !== "user" && row.role !== "assistant") return null;
  if (row.role === "assistant" && isStopNotice(rowText(row)))
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "assistant",
      text: "",
      at,
      via: "stopped",
    };
  // Hermes closes a turn that failed with a line of its own, which is not the Bot's.
  const failed = row.role === "assistant" ? storedFailure(row) : null;
  if (failed)
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "assistant",
      text: "",
      at,
      via: "failed",
      failed: { ...failed, ...(isRestartNotice(rowText(row)) ? { restarted: true as const } : {}) },
    };
  // A person's message (typed, spoken or steered into a turn) carries their name as the label the
  // Bot saw, and the row's submission id names them; Hermes's own notes open with brackets too.
  // Messages Hermes ran as one turn share one row, and read as one message of their author; where
  // two people wrote them, every label stays, because each part is another person's.
  const person = row.role === "user" && (!row.display_kind || PERSON_KINDS.has(row.display_kind));
  const several = person && writersOf(row).size > 1;
  const written = person ? personParts(rowText(row)) : rowText(row);
  const early = person ? readLabel(written) : null;
  const raw = early && !several ? withoutRepeatedLabels(early.text, early.name) : written;
  const answered = secretAnswerOf(row);
  if (answered) {
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "user",
      // The row's words are the Bot's to read; the chat tells the event from the mark alone.
      text: "",
      at,
      via: "secret",
      author: authorOfRow(row, answered.by),
      secret: { call: answered.call, outcome: answered.outcome, labels: answered.labels },
    };
  }
  const scanned = scanEndOf(row);
  if (scanned) {
    const { by, ...scan } = scanned;
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "user",
      text: "",
      at,
      via: "scan",
      author: authorOfRow(row, by),
      scan,
    };
  }
  const offered = offerAnswerOf(row);
  if (offered) {
    const { by, ...offer } = offered;
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "user",
      text: "",
      at,
      via: "settings",
      author: authorOfRow(row, by),
      offer,
    };
  }
  // The server sends these turns under nobody's label; behind a label the words are the person's.
  const unsigned = row.role === "user" && !early;
  const brought = unsigned ? readDecisionMark(raw) : null;
  if (brought) {
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "user",
      text: brought.rest.trim(),
      at,
      via: "decision",
      decision: brought.id,
    };
  }
  const takenBack = unsigned ? readAnswerMark(raw) : null;
  if (takenBack) {
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "user",
      text: takenBack.rest.trim(),
      at,
      via: "answer",
    };
  }
  if (unsigned && isCarryMark(raw))
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "user",
      text: "",
      at,
      via: "carry",
    };
  const waited = unsigned ? readWaitMark(raw) : null;
  if (waited)
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "user",
      text: "",
      at,
      via: "wait",
      wait: waited,
    };
  const plan = unsigned ? readPlanMark(raw) : null;
  if (plan)
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "user",
      text: "",
      at,
      via: "plan",
      plan,
    };
  const mail = unsigned ? readMailMark(raw) : null;
  if (mail)
    return {
      kind: "message",
      id,
      rowId: row.row_id ?? null,
      role: "user",
      text: "",
      at,
      via: "mail",
      mail,
    };
  // A reply that only says the Bot stays silent is no message, as Hermes's live reply shows it.
  const read =
    row.role === "user" ? readUserText(raw) : { text: deliveredReply(raw).trim(), attachments: [] };
  // Hermes puts its notes on a picture in front of the message, and so before the label.
  const late = person && !early ? readLabel(read.text) : null;
  const label = early ?? late;
  const by = label ? authorOfRow(row, label.name) : undefined;
  const said = late && !several ? withoutRepeatedLabels(late.text, late.name).trim() : read.text;
  // A lookout note the person sent opens their message; the chat shows its quote apart.
  const carried = person ? readNote(said) : null;
  const text = carried ? carried.rest.trim() : said;
  const attachments = read.attachments;
  if (!text && attachments.length === 0 && !carried) return null;
  const via =
    row.display_kind === "async_delegation_complete"
      ? ("helpers" as const)
      : row.display_kind && SYSTEM_KINDS.has(row.display_kind)
        ? ("system" as const)
        : row.display_kind === "voice"
          ? ("voice" as const)
          : undefined;
  const helpers = via === "helpers" ? readHelperReports(raw) : [];
  return {
    kind: "message",
    id,
    rowId: row.row_id ?? null,
    role: row.role,
    // The rest of a report is for the Bot to read: ids, file paths and what to do next.
    text: helpers.length > 0 ? "" : text,
    ...(helpers.length > 0 ? { helpers } : {}),
    at,
    ...(row.reasoning ? { reasoning: row.reasoning } : {}),
    ...(attachments.length ? { attachments } : {}),
    ...reactionsOf(row),
    ...(by ? { author: by } : {}),
    ...(via ? { via } : {}),
    ...(carried ? { note: carried.note } : {}),
  };
}

const storedReactions = z.object({
  reactions: z.array(z.object({ emoji: z.string(), author: z.string() })),
});

/** A row's reactions: Hermes's transcript keeps them in the row's display metadata. */
function reactionsOf(row: TranscriptRow): { reactions?: { emoji: string; author: string }[] } {
  const stored = storedReactions.safeParse(row.display_metadata);
  return stored.success && stored.data.reactions.length
    ? { reactions: stored.data.reactions.map((r) => ({ emoji: r.emoji, author: r.author })) }
    : {};
}

/** Everyone whose messages Hermes stored as this one row, by account; null for one that names none. */
const writersOf = (row: TranscriptRow) => new Set(rowSubmissions(row).map(submissionAuthor));

/**
 * The person a labelled row names, with their id when its submission id carries it. A row that holds
 * messages of several is no one's: it has no id, and its name counts the others.
 */
function authorOfRow(row: TranscriptRow, name: string): Author {
  const [id, ...others] = writersOf(row);
  if (others.length > 0) return { name: `${name} +${others.length}` };
  return id ? { name, id } : { name };
}
