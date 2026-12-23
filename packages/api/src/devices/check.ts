import { BOT_CHAT, holderOf } from "@novogent/auth/conversations";
import { readSharedOne } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { session } from "@novogent/db/schema/auth";
import type { BotConnection } from "@novogent/hermes";
import { and, eq, gt } from "drizzle-orm";

import { accessFor } from "../access/access";
import { severalShape } from "../company/several";
import { confirmedSubmission } from "../company/turn";
import { readWorkPlace } from "../company/work-place";
import type { DeviceLink } from "./link";

/** A conversation as its person holds it: `topic` null is the Bot's own Bot Chat. */
export interface Place {
  botId: string;
  topic: string | null;
}

/**
 * Why the computer behind `link` may not work for this conversation now, in words for the Bot; null
 * when it may. Everything is read again on every call, because a turn outlives what it began with.
 */
export async function denial(db: Database, link: DeviceLink, at: Place): Promise<string | null> {
  const { userId, sessionId } = link.owner;
  if (link.closed.aborted) return "The computer is not connected any more";
  if ((await readWorkPlace(db)).value !== "people")
    return "The workspace's rule keeps Bots off people's computers";
  const [signedIn] = await db
    .select({ id: session.id })
    .from(session)
    .where(
      and(eq(session.id, sessionId), eq(session.userId, userId), gt(session.expiresAt, new Date())),
    );
  if (!signedIn) return "The person is no longer signed in on that computer";
  if (!(await accessFor({ db }, userId)).may(at.botId, "message"))
    return "The person may no longer write to this Bot";
  if ((await holderOf(db, at.botId, at.topic ?? BOT_CHAT)) !== userId)
    return "This conversation is not that person's own";
  if (at.topic !== null && (await readSharedOne(db, at.topic)))
    return "Other people read this conversation";
  if (await severalShape(db, at.botId)) return "This Bot is not one person's alone";
  return link.closed.aborted ? "The computer is not connected any more" : null;
}

/** The submission of the one person whose message the conversation's running turn answers, or null. */
export async function runningMessage(
  bot: BotConnection,
  topic: string | null,
): Promise<string | null> {
  const { sessionId } = await bot.open(topic);
  return confirmedSubmission(
    {
      runningSubmission: () => bot.runningSubmission(topic ?? sessionId),
      redirectedBy: (_session, text) => bot.redirectedBy(topic ?? sessionId, text),
      // A long chat goes on under another stored session, which `history` follows.
      transcript: (_session, page) => bot.history({ topic, ...page }),
    },
    topic ?? sessionId,
  );
}
