import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { TOPIC_ID_PATTERN } from "@novogent/api/schemas/topic-id";

/** How many chats can stand side by side; `chat.beside.subtitle` says the number in words. */
export const COLUMNS_MAX = 5;

/** One chat of the page: a Bot's Bot Chat, or one of its topics. */
export interface ChatColumn {
  botId: string;
  /** Null for the Bot Chat. */
  topic: string | null;
}

/** The address of a chat with the others beside it, for a link or `navigate`. */
export interface ChatPlace {
  to: "/bots/$botId";
  params: { botId: string };
  search: { topic?: string; with?: string };
  /** False among the chat page's columns: the router would put their old scroll positions back. */
  resetScroll?: false;
}

/** Names a chat apart from every other, the same Bot's included. */
export const columnKey = ({ botId, topic }: ChatColumn): string =>
  topic ? `${botId}/${topic}` : botId;

/** Each chat once, at its first place, up to the most that stand side by side. */
export function distinctColumns(columns: readonly ChatColumn[]): ChatColumn[] {
  const byKey = new Map<string, ChatColumn>();
  for (const column of columns) {
    const key = columnKey(column);
    if (!byKey.has(key)) byKey.set(key, column);
  }
  return [...byKey.values()].slice(0, COLUMNS_MAX);
}

/** The chats `?with=` names: `<bot>` or `<bot>/<topic>`, split by commas; anything else is left out. */
export function readBeside(value: unknown): ChatColumn[] {
  if (typeof value !== "string") return [];
  return value.split(",").flatMap((part): ChatColumn[] => {
    const [botId = "", topic, ...rest] = part.split("/");
    if (!COMPANY_BOT_ID.test(botId) || rest.length > 0) return [];
    if (topic === undefined) return [{ botId, topic: null }];
    return TOPIC_ID_PATTERN.test(topic) ? [{ botId, topic }] : [];
  });
}

/** What `?with=` holds for these chats; undefined for none. */
export const writeBeside = (columns: readonly ChatColumn[]): string | undefined =>
  columns.map(columnKey).join(",") || undefined;

/** Where the first chat stands with the rest beside it. */
export function columnsPlace(first: ChatColumn, rest: readonly ChatColumn[] = []): ChatPlace {
  const beside = writeBeside(distinctColumns([first, ...rest]).slice(1));
  return {
    to: "/bots/$botId",
    params: { botId: first.botId },
    search: { ...(first.topic ? { topic: first.topic } : {}), ...(beside ? { with: beside } : {}) },
  };
}

/** Where the page stands once the chat at `index` gave way to another. */
export function replacedPlace(
  columns: readonly ChatColumn[],
  index: number,
  next: ChatColumn,
): ChatPlace {
  const [first = next, ...rest] = columns.map((column, at) => (at === index ? next : column));
  return columnsPlace(first, rest);
}
