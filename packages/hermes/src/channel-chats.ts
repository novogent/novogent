import { z } from "zod";

import type { HermesApi } from "./api";
import { assertProfileName } from "./profile-name";
import { fromMessagingApp, OWN_SOURCES } from "./session-source";

// The conversations people have with a Bot in messaging apps, as Hermes stores them. Hermes's own
// list does not say who wrote last or which number stands behind a WhatsApp address, so Novogent's
// plugin reads both (hermes-plugin/dashboard/channel_routes.py).

const text = z.string().nullish();
const peerSchema = z.object({
  id: z.string(),
  platform: z.string(),
  chat_type: text,
  chat_id: text,
  accounts: z.array(z.string()),
  sure: z.boolean(),
  number: text,
  user_name: text,
  chat_name: text,
  scope: text,
});
const chatSchema = peerSchema.extend({
  last_active: z.number().nullish(),
  recent: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      text: z.string(),
      at: z.number().nullish(),
      kind: text,
    }),
  ),
});

/** Whom a stored conversation is with. */
export interface ChannelPeer {
  /** The stored session, as it goes on now. */
  id: string;
  platform: string;
  /** Several people may write in it. */
  group: boolean;
  /** One account and the Bot alone, by what the app says of the chat. */
  pair: boolean;
  /** Every id the app may know the other side by. */
  accounts: string[];
  /** Whether those surely name one account; without it the conversation may be anyone's. */
  sure: boolean;
  /** The other side as the app names it, a group by its own name. */
  name: string | null;
  /** Where a person answers in the app themselves, where it has an address for that. */
  link: string | null;
}

/** One of the latest stored messages; `at` in seconds, `kind` Hermes's mark on a note of its own. */
export interface ChannelLine {
  role: "user" | "assistant";
  text: string;
  at: number | null;
  kind: string | null;
}

export interface ChannelChat extends ChannelPeer {
  /** Seconds since the epoch. */
  lastActive: number | null;
  /** The latest messages, newest first. */
  recent: ChannelLine[];
}

/** The app's own address of the conversation; a chat with a bot account opens for nobody else. */
function linkOf(row: z.infer<typeof peerSchema>, group: boolean): string | null {
  const at = encodeURIComponent;
  if (row.platform === "whatsapp" && !group && row.number) return `https://wa.me/${at(row.number)}`;
  if (!group || !row.scope || !row.chat_id) return null;
  if (row.platform === "discord")
    return `https://discord.com/channels/${at(row.scope)}/${at(row.chat_id)}`;
  if (row.platform === "slack")
    return `https://app.slack.com/client/${at(row.scope)}/${at(row.chat_id)}`;
  return null;
}

/** Hermes's names for a chat with one side; one of no stated kind counts, as fewer may read it. */
const PRIVATE_KINDS: ReadonlySet<string> = new Set(["", "dm", "direct", "private"]);

function toPeer(row: z.infer<typeof peerSchema>): ChannelPeer {
  const group = !PRIVATE_KINDS.has((row.chat_type ?? "").toLowerCase());
  const named = group ? row.chat_name : row.user_name || row.chat_name;
  return {
    id: row.id,
    platform: row.platform,
    group,
    // Slack calls a direct message among several people one too; only a pair's id begins with D.
    pair: !group && (row.platform !== "slack" || row.chat_id?.startsWith("D") === true),
    accounts: row.accounts,
    sure: row.sure,
    name: named?.trim() || (row.number ? `+${row.number}` : null),
    link: linkOf(row, group),
  };
}

const toChat = (row: z.infer<typeof chatSchema>): ChannelChat => ({
  ...toPeer(row),
  lastActive: row.last_active ?? row.recent[0]?.at ?? null,
  recent: row.recent.map(({ role, text: said, at, kind }) => ({
    role,
    text: said,
    at: at ?? null,
    kind: kind ?? null,
  })),
});

type Asks = Pick<HermesApi, "request">;

function ask<T>(api: Asks, path: string, profile: string, more: object, schema: z.ZodType<T>) {
  assertProfileName(profile);
  return api.request("POST", `/api/plugins/novogent/channels/${path}`, {
    body: { profile, own: OWN_SOURCES, ...more },
    schema,
  });
}

// Hermes writes these where it lost the source, so no app can be named.
const UNNAMED: ReadonlySet<string> = new Set(["import", "recovered", "unknown"]);
const named = ({ platform }: { platform: string }) =>
  fromMessagingApp(platform) && !UNNAMED.has(platform);

/** A page of the profile's messaging conversations, the latest first; `next` reads the older ones. */
export async function listChats(
  api: Asks,
  profile: string,
  window: { offset: number; limit: number },
): Promise<{ chats: ChannelChat[]; next: number | null }> {
  const schema = z.object({ chats: z.array(chatSchema), next: z.number().int().nullable() });
  const page = await ask(api, "chats", profile, window, schema);
  return { chats: page.chats.filter(named).map(toChat), next: page.next };
}

/** One messaging conversation, also by the id it had before; null when the profile holds none. */
export async function readChat(
  api: Asks,
  profile: string,
  session: string,
): Promise<ChannelChat | null> {
  const schema = z.object({ chat: chatSchema.nullable() });
  const { chat } = await ask(api, "chat", profile, { session }, schema);
  return chat && named(chat) ? toChat(chat) : null;
}

export interface ChannelFind {
  chat: ChannelPeer;
  role: "user" | "assistant";
  /** Marks matches with `>>>` and `<<<`. */
  snippet: string;
  /** Seconds since the epoch. */
  at: number | null;
}

/** The newest passage of each messaging conversation that holds the words, newest first. */
export async function searchChats(
  api: Asks,
  profile: string,
  query: string,
): Promise<ChannelFind[]> {
  const schema = z.object({
    found: z.array(
      z.object({
        chat: peerSchema,
        role: z.enum(["user", "assistant"]),
        snippet: z.string(),
        at: z.number().nullish(),
      }),
    ),
  });
  const { found } = await ask(api, "words", profile, { query }, schema);
  return found
    .filter(({ chat }) => named(chat))
    .map(({ chat, at, ...rest }) => ({ ...rest, chat: toPeer(chat), at: at ?? null }));
}
