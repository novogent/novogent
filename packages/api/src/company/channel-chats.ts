import { mayReadChannels } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import { messagingAccount } from "@novogent/db/schema/messaging";
import { and, eq, sql } from "drizzle-orm";

import type {
  ChannelChat,
  ChannelChats,
  ChannelFind,
  ChannelPage,
  ChannelPeer,
} from "../schemas/channel-chats";
import { runChannelChatAction } from "./ability-dispatch";
import { CHANNEL_OWNER, channelOwnerOf, channelOwnerValues } from "./audit";
import type { StoredChat, StoredPeer } from "./channel-chat-actions";
import type { CompanySource } from "./installations";
import { accountOn } from "./messaging-accounts";

// Who reads which of a Bot's messaging conversations (ADR-029, "What others write in messaging
// apps"). No answer that leaves here holds a word of a conversation its reader may not open.

/** Everyone each account of a Bot ever belonged to, by platform and account. */
type Linked = ReadonlyMap<string, ReadonlyMap<string, ReadonlySet<string>>>;

/**
 * A conversation stays private after its account is no longer on record, so the change log counts as
 * much as the record does. It also keeps the accounts of people who are gone.
 */
async function everLinked(db: Pick<Database, "select">, botId: string): Promise<Linked> {
  const record = `${botId}:`;
  const [now, changes] = await Promise.all([
    db.select().from(messagingAccount).where(eq(messagingAccount.botId, botId)),
    db
      .select({
        id: auditEntry.subjectId,
        before: auditEntry.before,
        after: auditEntry.after,
      })
      .from(auditEntry)
      .where(
        and(
          eq(auditEntry.subject, CHANNEL_OWNER),
          sql`substr(${auditEntry.subjectId}, 1, ${record.length}) = ${record}`,
        ),
      ),
  ]);
  const linked = new Map<string, Map<string, Set<string>>>();
  const add = (platform: string, id: string, userId: string | null) => {
    if (userId === null) return;
    const accounts = linked.get(platform) ?? new Map<string, Set<string>>();
    linked.set(platform, accounts);
    const account = accountOn(platform, id);
    accounts.set(account, (accounts.get(account) ?? new Set()).add(userId));
  };
  for (const { platform, accountId, userId } of now) add(platform, accountId, userId);
  for (const { id, before, after } of changes) {
    const { platform, userId: account } = channelOwnerOf(id);
    for (const value of [before, after]) add(platform, account, channelOwnerValues(value).account);
  }
  return linked;
}

/** What somebody learns of a conversation: its words, that it exists, or nothing. */
export type Openness = "own" | "open" | "closed" | "unseen";

export function openness(
  chat: Pick<StoredPeer, "platform" | "group" | "pair" | "accounts" | "sure">,
  linked: Linked,
  reader: { id: string; reads: boolean },
): Openness {
  const everyone = reader.reads ? "open" : "unseen";
  const accounts = linked.get(chat.platform);
  if (chat.group || !accounts) return everyone;
  const people = new Set(
    chat.accounts.flatMap((id) => [...(accounts.get(accountOn(chat.platform, id)) ?? [])]),
  );
  // An account the app does not name for sure may be the recorded one under another address.
  if (people.size === 0 && chat.sure) return everyone;
  if (chat.sure && chat.pair && people.size === 1 && people.has(reader.id)) return "own";
  return reader.reads ? "closed" : "unseen";
}

const HOST_PAGE = 50;
const ENOUGH = 20;
/** Pages of the Bot's Hermes one read may take when most of them hold nothing for the reader. */
const PAGES_MAX = 5;

export class NoSuchChat extends Error {
  override name = "NoSuchChat";
}
export class ChatNotYours extends Error {
  override name = "ChatNotYours";
}

/** The conversation without the accounts that tell whose it is. */
const peerOf = ({ id, platform, group, name, link }: StoredPeer): ChannelPeer => ({
  id,
  platform,
  group,
  name,
  link,
});

const shown = (chat: StoredChat, mine: boolean): ChannelChat => ({
  ...peerOf(chat),
  // The number is the reader's own, which opens their notes to themselves and not the Bot.
  link: mine && chat.platform === "whatsapp" ? null : chat.link,
  mine,
  at: chat.at,
  last: chat.last,
});

async function readerOf(db: Database, botId: string, userId: string) {
  const [reads, linked] = await Promise.all([
    mayReadChannels(db, { userId, botId }),
    everLinked(db, botId),
  ]);
  const own = [...linked.values()].some((accounts) =>
    [...accounts.values()].some((people) => people.has(userId)),
  );
  return { reader: { id: userId, reads }, linked, any: reads || own };
}

/** The conversations somebody may open, and how many private ones others have; one page of them. */
export async function listChannelChats(
  source: CompanySource,
  { botId, userId, from }: { botId: string; userId: string; from: number },
): Promise<ChannelChats> {
  const { reader, linked, any } = await readerOf(source.db, botId, userId);
  const found: ChannelChats = { chats: [], closed: [], next: null };
  if (!any) return found;
  let offset = from;
  for (let read = 0; read < PAGES_MAX; read += 1) {
    const page = await runChannelChatAction(source, botId, {
      op: "list",
      offset,
      limit: HOST_PAGE,
    });
    for (const chat of page.chats) {
      const open = openness(chat, linked, reader);
      if (open === "closed") found.closed.push(chat.platform);
      else if (open !== "unseen") found.chats.push(shown(chat, open === "own"));
    }
    found.next = page.next;
    if (page.next === null || found.chats.length >= ENOUGH) break;
    offset = page.next;
  }
  return found;
}

/** A page of one conversation's messages, once its reader may open it. */
export async function readChannelChat(
  source: CompanySource,
  {
    botId,
    userId,
    chat: id,
    cursor,
  }: {
    botId: string;
    userId: string;
    chat: string;
    cursor?: string | undefined;
  },
): Promise<ChannelPage> {
  const { reader, linked, any } = await readerOf(source.db, botId, userId);
  if (!any) throw new ChatNotYours();
  const { chat } = await runChannelChatAction(source, botId, { op: "chat", chat: id });
  if (!chat) throw new NoSuchChat();
  const open = openness(chat, linked, reader);
  if (open !== "own" && open !== "open") throw new ChatNotYours();
  const { messages, cursor: older } = await runChannelChatAction(source, botId, {
    op: "page",
    chat: chat.id,
    group: chat.group,
    ...(cursor ? { cursor } : {}),
  });
  return { chat: shown(chat, open === "own"), messages, cursor: older };
}

/** The newest passage of each conversation somebody may open that holds the words. */
export async function searchChannelChats(
  source: CompanySource,
  { botId, userId, query }: { botId: string; userId: string; query: string },
): Promise<ChannelFind[]> {
  const { reader, linked, any } = await readerOf(source.db, botId, userId);
  if (!any) return [];
  const { found } = await runChannelChatAction(source, botId, { op: "words", query });
  return found.flatMap(({ chat, ...find }) => {
    const open = openness(chat, linked, reader);
    if (open !== "own" && open !== "open") return [];
    return [{ ...find, chat: peerOf(chat) }];
  });
}
