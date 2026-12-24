import { z } from "zod";

import { isFailureNotice } from "./turn-failure";

/**
 * A Bot's main conversation is the profile's session titled exactly "Bot Chat" (Hermes Bot Mode).
 * The title is the identity: it is looked up every time and never replaced by a stored id.
 */
export const BOT_CHAT_TITLE = "Bot Chat";

/**
 * A person's own main conversation with a Bot whose Bot Chat is another person's. Hermes finds it by
 * this title, made from the person and the Bot, so two first opens get the same session.
 */
export const PERSON_CHAT_TITLE = /^Private chat [0-9a-f]{16}$/;

/**
 * A topic is one of the Bot's other conversations, named by its stored session id, which Hermes
 * keeps the same through compression and resets of a gateway-created session.
 */
export const TOPIC_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;

/** The longest topic title Novogent writes. */
export const TOPIC_TITLE_MAX = 80;

/** Refuses a value that is not a topic id before it reaches Hermes. */
export function assertTopicId(id: string): void {
  if (!TOPIC_ID.test(id)) throw new Error(`Invalid topic id: ${JSON.stringify(id)}`);
}

/** The conversation is not one of this Bot's topics: another Bot's, a routine run, a group seat or gone. */
export class NoSuchTopic extends Error {}

/** The title is one Novogent finds a main chat by. */
export class TopicTitleTaken extends Error {}

/** The chat has no message with that stored row id to continue from. */
export class NoSuchMessage extends Error {}

/** The chat is answering or holds queued messages, so Hermes does not continue it elsewhere yet. */
export class ChatBusy extends Error {}

/** The formats `session.export` renders a chat in to save it as a file. */
export type ChatExportFormat = "md" | "html" | "json";

/** Hermes would not render the chat as a file: it is larger than Hermes exports, or holds nothing. */
export class ChatNotExported extends Error {
  constructor(readonly reason: "too_large" | "empty") {
    super(`the chat is not exported: ${reason}`);
  }
}

/** The longest title a topic that continues a chat takes from its message, in characters. */
const BRANCH_TITLE_MAX = 60;

/**
 * The title of a topic that continues a chat from `text` (a message as Hermes stores it): its
 * first line without a Markdown marker, cut at a word within the limit.
 */
export function branchTitle(text: string): string {
  const line =
    text
      .split("\n")
      .map((each) => each.replace(/^\s*(?:#{1,6}|[-*+>]|\d+[.)])\s+/, "").trim())
      .find(Boolean) ?? "";
  if (line.length <= BRANCH_TITLE_MAX) return line;
  const cut = line.slice(0, BRANCH_TITLE_MAX);
  const space = cut.lastIndexOf(" ");
  return `${(space > BRANCH_TITLE_MAX / 2 ? cut.slice(0, space) : cut).trim()}…`;
}

// Conversations a person holds. Routine runs (`cron`), messaging chats, group seats and tool or
// one-shot runs keep their own labels and are never topics.
export const PERSON_SOURCES: ReadonlySet<string> = new Set([
  "local",
  "cli",
  "tui",
  "desktop",
  "gui",
]);

/** A `session.list` row as the live listing with `picker: true` returns it. */
export const sessionRowSchema = z.object({
  id: z.string(),
  resolved_id: z.string().nullish(),
  title: z.string().nullish(),
  source: z.string().nullish(),
  message_count: z.number().nullish(),
  running: z.boolean().nullish(),
  preview: z.string().nullish(),
  last_reply: z.string().nullish(),
  last_active_at: z.number().nullish(),
  started_at: z.number().nullish(),
  pinned: z.boolean().nullish(),
});
export type SessionRow = z.infer<typeof sessionRowSchema>;

export const sessionListSchema = z.object({ sessions: z.array(sessionRowSchema) });

export interface Topic {
  id: string;
  /** The person's or Hermes's title; null until the first exchange names it. */
  title: string | null;
  /** The first message, shortened by Hermes. */
  preview: string | null;
  lastReply: string | null;
  /** The newest reply failed, so there are no words of it to show. */
  failed: boolean;
  /** When it last moved (ms). */
  at: number | null;
  /** When it was opened (ms). */
  startedAt: number | null;
  messages: number;
  running: boolean;
  pinned: boolean;
  archived: boolean;
}

const TITLE_CONTROL = new RegExp(String.raw`[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]`, "g");

/**
 * A title as Hermes stores it (`sanitize_title` in its `persistence/sqlite`): without control,
 * zero-width and direction characters, and with every run of blank space as one space. U+0085 is a
 * space to Hermes and not to JavaScript.
 */
export const cleanTitle = (title: string): string =>
  title
    .replace(TITLE_CONTROL, "")
    .replace(/[\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff\ufffc\ufff9-\ufffb]/g, "")
    .replace(/[\s\u0085]+/g, " ")
    .trim();

const sameTitle = (a: string, b: string) =>
  cleanTitle(a).toLowerCase() === cleanTitle(b).toLowerCase();

/**
 * Whether Hermes or Novogent finds a conversation that is no topic by this title: the Bot Chat, a
 * person's own main chat (a number behind its title included) or a Bot's copy of a group.
 */
export const isMainChatTitle = (title: string): boolean =>
  sameTitle(title, BOT_CHAT_TITLE) ||
  /^(?:private chat [0-9a-f]{16}\b|group: \S*[0-9a-f]{12}\b)/i.test(cleanTitle(title));

/**
 * True for a conversation of the profile that is a person's and not the Bot Chat: a topic, or a
 * person's own main conversation.
 */
export function isTopicRow(row: SessionRow): boolean {
  return (
    TOPIC_ID.test(row.id) &&
    PERSON_SOURCES.has(row.source ?? "") &&
    !sameTitle(row.title ?? "", BOT_CHAT_TITLE)
  );
}

export function toTopic(row: SessionRow, archived: boolean): Topic {
  const seconds = row.last_active_at ?? row.started_at ?? null;
  const failed = isFailureNotice(row.last_reply);
  return {
    id: row.id,
    title: row.title?.trim() || null,
    preview: row.preview?.trim() || null,
    lastReply: failed ? null : row.last_reply?.trim() || null,
    failed,
    at: seconds === null ? null : Math.round(seconds * 1000),
    startedAt: row.started_at == null ? null : Math.round(row.started_at * 1000),
    messages: row.message_count ?? 0,
    running: row.running ?? false,
    pinned: row.pinned ?? false,
    archived,
  };
}

/**
 * A title as Novogent writes it: cleaned as Hermes cleans it, within the limit. Hermes keeps titles
 * unique within a profile and gives a taken one to the newest writer, so the title a main chat is
 * found by is never written.
 */
export function topicTitle(title: string): string {
  const line = cleanTitle(title).slice(0, TOPIC_TITLE_MAX).trim();
  if (!line) throw new Error("A topic title cannot be empty");
  if (isMainChatTitle(line)) throw new TopicTitleTaken(line);
  return line;
}

/** True when two titles name the same conversation to Hermes. */
export const titlesMatch = sameTitle;
