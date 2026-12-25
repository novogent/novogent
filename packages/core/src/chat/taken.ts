import { maskSecrets } from "@novogent/api/schemas/bring-over";
import { conversationPlace } from "@novogent/api/schemas/conversation";

import type { ChatFileDoor } from "../files/chat-files.ts";
import type { RoomEntry } from "../groups/room.ts";
import { dateFormat } from "../reader-clock.ts";
import { asQuote } from "./file-marks.ts";
import { readableLine } from "./markdown.ts";
import { bySomeoneElse, type Reader, type TimelineEntry } from "./timeline.ts";

/** What one message to a Bot holds (`sendInput`). */
export const MESSAGE_MAX = 100_000;
/** The most text a card takes (`createCardInputSchema`). */
export const CARD_BODY_MAX = 10_000;

/** A file of a message that can go along, by the way its chat opens it. */
export type TakenFile = { key: string; name: string } & (
  | { from: "chat"; botId: string; door: ChatFileDoor | "audio"; path: string }
  | { from: "group"; groupId: string; messageId: string; fileId: string }
);

/** A message a person can take to a task or to another Bot. */
export interface TakenMessage {
  /** The entry's id in its chat, or the reply's. */
  id: string;
  rowId: number | null;
  /** Its writer's name, as the copy says it. */
  who: string;
  /** Another person wrote it. */
  other: boolean;
  text: string;
  at: number | null;
  files: TakenFile[];
}

type Turn = Extract<TimelineEntry, { kind: "turn" }>;

const chatFile = (botId: string, door: ChatFileDoor | "audio", name: string, path: string) => ({
  key: `${door}:${path}`,
  name,
  from: "chat" as const,
  botId,
  door,
  path,
});

/** A finished reply's words and files, without its steps and thinking; null when it has neither. */
function takenTurn(turn: Turn, botId: string, who: string): TakenMessage | null {
  if (turn.live) return null;
  const said = turn.groups.filter((group) => group.kind === "text");
  const text = said
    .map((group) => group.text)
    .join("\n\n")
    .trim();
  const files = said
    .flatMap((group) => group.files ?? [])
    .map(({ kind, name, path }) =>
      chatFile(botId, kind === "image" ? "image" : "deliverable", name, path),
    );
  if (!text && files.length === 0) return null;
  return {
    id: turn.id,
    rowId: said.at(-1)?.rowId ?? null,
    who,
    other: false,
    text: maskSecrets(text),
    at: turn.startedAt,
    files,
  };
}

/** The messages of a Bot's chat a person can take along: what people wrote and what the Bot replied. */
export function takeable(
  entries: readonly TimelineEntry[],
  { botId, botName, reader }: { botId: string; botName: string; reader: Reader | null },
): TakenMessage[] {
  return entries.flatMap((entry, index) => {
    if (entry.kind === "turn") {
      // Such a reply is drawn inside the routine's result, with no place of its own to pick it at.
      const before = entries[index - 1];
      if (before?.kind === "routine" && before.reviewed) return [];
      return takenTurn(entry, botId, botName) ?? [];
    }
    if (entry.kind !== "user" || entry.pending || entry.rowId === null) return [];
    const other = bySomeoneElse(entry.author, reader);
    const files = entry.attachments.flatMap((file) =>
      "path" in file
        ? [chatFile(botId, file.kind === "file" ? "attachment" : file.kind, file.name, file.path)]
        : [],
    );
    const text = [entry.note, entry.text].filter(Boolean).join("\n\n");
    if (!text && files.length === 0) return [];
    return {
      id: entry.id,
      rowId: entry.rowId,
      who: (other ? entry.author?.name : reader?.name) ?? "",
      other,
      text: maskSecrets(text),
      at: entry.at,
      files,
    };
  });
}

/** The same of a group, whose messages have no stored row. `nameOf` names a Bot by its id. */
export function takeableInRoom(
  entries: readonly RoomEntry[],
  given: {
    groupId: string;
    reader: { id: string | null; name: string };
    nameOf: (botId: string) => string;
  },
): TakenMessage[] {
  const { groupId, reader, nameOf } = given;
  return entries.flatMap((entry) => {
    if (entry.kind === "section")
      return entry.turns.flatMap((turn) => takenTurn(turn, entry.botId, nameOf(entry.botId)) ?? []);
    if (entry.kind !== "person" || entry.pending) return [];
    const from = entry.from?.id === reader.id ? null : entry.from;
    const messageId = entry.files?.messageId ?? "";
    return {
      id: entry.id,
      rowId: null,
      who: from?.name ?? reader.name,
      other: from !== null,
      text: maskSecrets(entry.text),
      at: entry.at,
      files: (entry.files?.list ?? []).map(({ id, name }) => ({
        key: `group:${messageId}:${id}`,
        name,
        from: "group" as const,
        groupId,
        messageId,
        fileId: id,
      })),
    };
  });
}

/** The ids from one message to another, both included, whichever comes first. */
export function takenRange(
  messages: readonly Pick<TakenMessage, "id">[],
  from: string,
  to: string,
): string[] {
  const ids = messages.map(({ id }) => id);
  const [one, other] = [ids.indexOf(from), ids.indexOf(to)];
  if (one < 0 || other < 0) return [];
  return ids.slice(Math.min(one, other), Math.max(one, other) + 1);
}

/** One message as a copy tells it: who wrote it and when, the date in full, over its words. */
function copyOf({ who, at, text, files }: TakenMessage, locale: string, attached: string): string {
  const when =
    at === null
      ? ""
      : dateFormat(locale, {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }).format(at);
  const head = [`**${who}**`, when].filter(Boolean).join(", ");
  const names = files.map(({ name }) => name).join(", ");
  const words = [text, names && `${attached} ${names}`].filter(Boolean).join("\n\n");
  return `${head}\n\n${asQuote(words)}`;
}

/**
 * The chosen messages as one text, in their order and each whole, up to `max` characters. `fits` is
 * how many are in it, so whoever shows it can say which stay behind.
 */
export function packTaken(
  messages: readonly TakenMessage[],
  given: { intro: string; attached: string; locale: string; max: number },
): { text: string; fits: number } {
  let text = given.intro;
  let fits = 0;
  for (const message of messages) {
    const next = [text, copyOf(message, given.locale, given.attached)].filter(Boolean).join("\n\n");
    if (next.length > given.max) break;
    text = next;
    fits += 1;
  }
  return { text, fits };
}

/**
 * Which files go with a copy: the first `max` that are not in `without`. The messages come back
 * naming only those, so nobody is told of a file that stayed behind.
 */
export function goingFiles(
  messages: readonly TakenMessage[],
  without: ReadonlySet<string>,
  max: number,
): { messages: TakenMessage[]; files: TakenFile[] } {
  const all = new Map(messages.flatMap(({ files }) => files).map((file) => [file.key, file]));
  const files = [...all.values()].filter(({ key }) => !without.has(key)).slice(0, max);
  const going = new Set(files.map(({ key }) => key));
  return {
    messages: messages.map((message) => ({
      ...message,
      files: message.files.filter(({ key }) => going.has(key)),
    })),
    files,
  };
}

/** Where a card was taken from: a conversation and, in a Bot's chat, the message. */
export interface CardSource {
  chat: string;
  rowId: number | null;
}

const TASK_TITLE = 80;

/**
 * Messages as the words of a task: its first line names it, and the rest holds what was said. One
 * short line stands for itself, and one message needs no writer, who is the source's.
 */
export function taskWords(
  messages: readonly TakenMessage[],
  given: { attached: string; locale: string },
): string {
  const [first] = messages;
  if (!first) return "";
  const body =
    messages.length === 1
      ? first.text
      : packTaken(messages, { ...given, intro: "", max: Number.POSITIVE_INFINITY }).text;
  const line = readableLine(first.text);
  if (messages.length === 1 && line === body.trim() && line.length <= TASK_TITLE) return line;
  const title =
    line.length > TASK_TITLE
      ? `${line.slice(0, TASK_TITLE - 1).trimEnd()}…`
      : line || first.files[0]?.name;
  return [title, body].filter(Boolean).join("\n\n");
}

// The source stands in the card's own words, as its last paragraph, so the Bot that opens the card
// reads it too. Text sent to Bots stays English.
const SOURCE = /(?:^|\n\n)Taken from the chat: (\S+?)(?:, message (\d+))?$/;

export const joinSource = (body: string, source: CardSource | null): string =>
  source
    ? [
        body,
        `Taken from the chat: ${source.chat}${source.rowId === null ? "" : `, message ${source.rowId}`}`,
      ]
        .filter(Boolean)
        .join("\n\n")
    : body;

/** A card's words and where they were taken from; words that only look like it stay as they are. */
export function splitSource(body: string): { body: string; source: CardSource | null } {
  const found = SOURCE.exec(body.trimEnd());
  const chat = found?.[1];
  if (!found || !chat || !conversationPlace(chat)) return { body, source: null };
  return {
    body: body.slice(0, found.index),
    source: { chat, rowId: found[2] ? Number(found[2]) : null },
  };
}
