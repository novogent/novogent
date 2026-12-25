import { channelChats, type HermesHub, type TranscriptRow } from "@novogent/hermes";
import { z } from "zod";

import { toHistoryItems, withDeliverables } from "../live/mapping";
import {
  channelChatIdSchema,
  channelChatSchema,
  channelFindSchema,
  channelPageSchema,
  channelPeerSchema,
  type ChannelMessage,
} from "../schemas/channel-chats";
import type { HistoryItem } from "../schemas/chat";
import { snippetParts } from "./snippets";

// Reads a Bot's messaging conversations at the Bot's own Hermes. Whose they are is on record at the
// company, so every answer names the accounts and `channel-chats.ts` decides what leaves.

const PAGE = 60;
/** How much of a last message a list shows. */
const LINE_CHARS = 200;

export const channelChatAction = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("list"),
    offset: z.number().int().min(0),
    limit: z.number().int().min(1).max(100),
  }),
  z.strictObject({ op: z.literal("chat"), chat: channelChatIdSchema }),
  z.strictObject({
    op: z.literal("page"),
    chat: channelChatIdSchema,
    group: z.boolean(),
    cursor: z.string().max(4096).optional(),
  }),
  z.strictObject({ op: z.literal("words"), query: z.string().min(1).max(200) }),
]);
export type ChannelChatAction = z.infer<typeof channelChatAction>;

/** What tells whose conversation it is; never sent to a client. */
const ownership = {
  pair: z.boolean(),
  accounts: z.array(z.string()),
  sure: z.boolean(),
};
const storedChat = channelChatSchema.omit({ mine: true }).extend(ownership).strict();
export type StoredChat = z.infer<typeof storedChat>;
const storedPeer = channelPeerSchema.extend(ownership).strict();
export type StoredPeer = z.infer<typeof storedPeer>;

export const channelChatResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("list"),
    chats: z.array(storedChat),
    next: z.number().int().nullable(),
  }),
  z.strictObject({ op: z.literal("chat"), chat: storedChat.nullable() }),
  z.strictObject({ op: z.literal("page"), ...channelPageSchema.omit({ chat: true }).shape }),
  z.strictObject({
    op: z.literal("words"),
    found: z.array(channelFindSchema.extend({ chat: storedPeer }).strict()),
  }),
]);
export type ChannelChatResult = z.infer<typeof channelChatResult>;

const toMs = (seconds: number | null) => (seconds === null ? null : Math.round(seconds * 1000));

/**
 * A stored item as the app showed it: the words and the names of files. Steps, thoughts and what
 * Hermes wrote to the Bot itself were never sent, and what a person here wrote is not the app's.
 */
export function toChannelMessage(item: HistoryItem, group: boolean): ChannelMessage | null {
  if (item.kind !== "message" || item.author?.id) return null;
  const sent =
    !item.via || item.via === "voice" || (item.via === "routine" && item.role !== "user");
  if (!sent) return null;
  const files = [...(item.attachments ?? []), ...(item.files ?? [])].map(({ name }) => name);
  const name = item.author?.name ?? null;
  // Only a group's messages carry their writer's name; elsewhere somebody typed the brackets.
  const text = name && !group ? `[${name}] ${item.text}` : item.text;
  if (!text.trim() && files.length === 0) return null;
  return {
    id: item.id,
    from: item.role === "user" ? "them" : "bot",
    name: group ? name : null,
    text,
    at: toMs(item.at),
    files,
  };
}

const messagesOf = (row: TranscriptRow, index: number, group: boolean) =>
  toHistoryItems(row, index).flatMap((item) => toChannelMessage(item, group) ?? []);

function toStored(chat: channelChats.ChannelChat): StoredChat {
  const { lastActive, recent, ...peer } = chat;
  let last: ChannelMessage | undefined;
  for (const { role, text, at, kind } of recent) {
    last = messagesOf({ role, text, timestamp: at, display_kind: kind }, 0, chat.group).at(-1);
    if (last) break;
  }
  const line = last && (last.text || last.files.join(", ")).replace(/\s+/g, " ").trim();
  return {
    ...peer,
    at: last?.at ?? toMs(lastActive),
    last: last && line ? { from: last.from, text: line.slice(0, LINE_CHARS) } : null,
  };
}

export async function executeChannelChat(
  hub: HermesHub,
  profile: string,
  action: ChannelChatAction,
): Promise<ChannelChatResult> {
  const { op } = action;
  switch (op) {
    case "list": {
      const { offset, limit } = action;
      const page = await channelChats.listChats(hub.api, profile, { offset, limit });
      return { op, chats: page.chats.map(toStored), next: page.next };
    }
    case "chat": {
      const chat = await channelChats.readChat(hub.api, profile, action.chat);
      return { op, chat: chat && toStored(chat) };
    }
    case "page": {
      const bot = hub.bot(profile);
      const { cursor, group } = action;
      const page = await bot.transcript(action.chat, {
        limit: PAGE,
        ...(cursor ? { cursor } : {}),
      });
      const items = await Promise.all(
        page.rows
          .flatMap(toHistoryItems)
          .filter((item) => item.kind === "message")
          .map((item) => withDeliverables(item, hub.install, bot)),
      );
      const messages = items.flatMap((item) => toChannelMessage(item, group) ?? []);
      return { op, messages, cursor: page.nextCursor };
    }
    case "words": {
      const found = await channelChats.searchChats(hub.api, profile, action.query);
      return {
        op,
        found: found.map(({ chat, role, snippet, at }) => ({
          chat,
          from: role === "user" ? "them" : "bot",
          parts: snippetParts(snippet),
          at: toMs(at),
        })),
      };
    }
  }
}
