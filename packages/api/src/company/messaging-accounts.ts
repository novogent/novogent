import type { Tx } from "@novogent/db/audit";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { messagingAccount } from "@novogent/db/schema/messaging";
import { and, eq } from "drizzle-orm";

import { accessFor } from "../access/access";
import type { ServerContext } from "../context";
import { runMemoryAction } from "./ability-dispatch";
import type { Sender } from "./callbacks";

// Whose a messaging app's account is, and the person a one-to-one message there comes from.

/**
 * The platforms that authenticate a sender themselves and hand Hermes an id nobody chooses. E-mail
 * and SMS carry a sender anyone can write, and an IRC nickname or an ntfy topic is anyone's.
 */
export const PROVEN_SENDERS: readonly string[] = [
  "telegram",
  "whatsapp",
  "whatsapp_cloud",
  "discord",
  "slack",
  "signal",
];

const byNumber = (platform: string) => platform === "whatsapp" || platform === "whatsapp_cloud";

/** The id an account is kept under: WhatsApp knows a person by their number, without its address. */
export const accountOn = (platform: string, id: string): string =>
  byNumber(platform) ? id.replace(/[:@].*$/, "").replace(/^\+/, "") : id;

interface Account {
  botId: string;
  platform: string;
  id: string;
}
const isAccount = ({ botId, platform, id }: Account) =>
  and(
    eq(messagingAccount.botId, botId),
    eq(messagingAccount.platform, platform),
    eq(messagingAccount.accountId, accountOn(platform, id)),
  );

/** The person whose account it is, or null. */
export async function accountPerson(
  db: Pick<Database, "select">,
  account: Account,
): Promise<string | null> {
  const [row] = await db
    .select({ userId: messagingAccount.userId })
    .from(messagingAccount)
    .where(isAccount(account));
  return row?.userId ?? null;
}

/** Makes the account `userId`'s, or nobody's. */
export async function writeAccountIn(
  tx: Tx,
  account: Account,
  userId: string | null,
): Promise<void> {
  await tx.delete(messagingAccount).where(isAccount(account));
  if (userId === null) return;
  const { botId, platform, id } = account;
  await tx
    .insert(messagingAccount)
    .values({ botId, platform, accountId: accountOn(platform, id), userId });
}

/** The accounts of a Bot that are somebody's, by platform, each with its person. */
export async function accountsOf(db: Database, botId: string) {
  const rows = await db
    .select({
      platform: messagingAccount.platform,
      id: messagingAccount.accountId,
      userId: messagingAccount.userId,
      name: user.name,
    })
    .from(messagingAccount)
    .innerJoin(user, eq(user.id, messagingAccount.userId))
    .where(eq(messagingAccount.botId, botId))
    .orderBy(messagingAccount.createdAt);
  return Map.groupBy(rows, (row) => row.platform);
}

/**
 * The person a turn from a messaging app works for: `sender` wrote its message to the Bot alone,
 * Hermes's own record of the session says so too, and the account is that of somebody who may still
 * give the Bot work. Null for everyone else, a group chat included.
 */
export async function senderPerson(
  source: ServerContext,
  botId: string,
  session: string,
  sender: Sender,
): Promise<string | null> {
  const { platform, user: writer, account } = sender;
  if (!PROVEN_SENDERS.includes(platform)) return null;
  const userId = await accountPerson(source.db, { botId, platform, id: account });
  if (!userId) return null;
  const found = await runMemoryAction(source, botId, { op: "sessionPeer", session });
  const peer = found.op === "sessionPeer" ? found.peer : null;
  const same = (id: string) => accountOn(platform, id) === accountOn(platform, peer?.userId ?? "");
  // A conversation begun elsewhere and resumed in the app holds words that are not the sender's.
  if (
    !peer ||
    peer.source !== platform ||
    peer.createdSource !== platform ||
    peer.chatType !== "dm" ||
    !(same(writer) || same(account))
  )
    return null;
  // Slack calls a direct message among several people one too; only a pair's id begins with D.
  if (platform === "slack" && !peer.chatId?.startsWith("D")) return null;
  const access = await accessFor(source, userId, botId);
  return access.person && access.may(botId, "assign") ? userId : null;
}
