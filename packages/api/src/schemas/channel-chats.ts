import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { snippetPartSchema } from "./roster.ts";

// What people write to a Bot in messaging apps, to read only (ADR-029). A conversation is named by
// the id Hermes stores it under.

export const channelChatIdSchema = z.string().min(1).max(200);

/** An app, by Hermes's name for it. */
const platformSchema = z.string().min(1).max(100);

/** Whose words a message holds: the other side's in the app, or the Bot's. */
const writerSchema = z.enum(["them", "bot"]);

export const channelPeerSchema = z.object({
  id: channelChatIdSchema,
  platform: platformSchema,
  /** Several people may write in it. */
  group: z.boolean(),
  /** The other side as the app names it; null when it gave no name. */
  name: z.string().nullable(),
  /** Where a person answers in the app themselves, where it has an address for that. */
  link: z.string().nullable(),
});
export type ChannelPeer = z.infer<typeof channelPeerSchema>;

export const channelChatSchema = channelPeerSchema.extend({
  /** The reader's own private conversation, which nobody else reads. */
  mine: z.boolean(),
  /** When somebody last wrote (ms). */
  at: z.number().nullable(),
  last: z.object({ from: writerSchema, text: z.string() }).nullable(),
});
export type ChannelChat = z.infer<typeof channelChatSchema>;

export const channelChatsSchema = z.object({
  /** The conversations the reader may open, the latest first. */
  chats: z.array(channelChatSchema),
  /** The app of each private conversation of somebody else, which is all a reader learns of it. */
  closed: z.array(platformSchema),
  /** Reads the older ones; null at the oldest. */
  next: z.number().int().nullable(),
});
export type ChannelChats = z.infer<typeof channelChatsSchema>;

export const channelMessageSchema = z.object({
  id: z.string(),
  from: writerSchema,
  /** Who wrote it in a group, as the app names them. */
  name: z.string().nullable(),
  text: z.string(),
  /** Milliseconds since the epoch. */
  at: z.number().nullable(),
  /** The names of the files that came with it. */
  files: z.array(z.string()),
});
export type ChannelMessage = z.infer<typeof channelMessageSchema>;

export const channelPageSchema = z.object({
  chat: channelChatSchema,
  /** Oldest first. */
  messages: z.array(channelMessageSchema),
  /** Reads the next older page; null when the start is reached. */
  cursor: z.string().nullable(),
});
export type ChannelPage = z.infer<typeof channelPageSchema>;

export const channelFindSchema = z.object({
  chat: channelPeerSchema,
  from: writerSchema,
  parts: z.array(snippetPartSchema),
  at: z.number().nullable(),
});
export type ChannelFind = z.infer<typeof channelFindSchema>;

export const listChatsInputSchema = z.object({
  botId: botIdSchema,
  from: z.number().int().min(0).default(0),
});
export const readChatInputSchema = z.object({
  botId: botIdSchema,
  chat: channelChatIdSchema,
  cursor: z.string().max(4096).optional(),
});
export const searchChatsInputSchema = z.object({
  botId: botIdSchema,
  query: z.string().trim().min(2).max(200),
});
