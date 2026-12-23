import { workedWithBySeveral } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";
import { channelOwner } from "@novogent/db/schema/routines";
import { messaging } from "@novogent/hermes";
import { eq } from "drizzle-orm";

import type { Context } from "../context";
import { companyBot } from "./identity";

// Whether a Bot is one person's alone. Its memory, folder and skills are the same for everyone who
// reaches it, so what one of them tells it can show in another's turn.

/** Whether an account of a messaging app that Novogent has on record belongs to the Bot. */
async function onMessagingApp(db: Database, botId: string): Promise<boolean> {
  const here = eq(channelOwner.botId, botId);
  return (
    (await db.select({ at: channelOwner.botId }).from(channelOwner).where(here).limit(1)).length > 0
  );
}

/** Whether anybody but one person reaches the Bot or ever did, as far as Novogent's records say. */
export async function severalReach(db: Database, botId: string): Promise<boolean> {
  const [worked, connected] = await Promise.all([
    workedWithBySeveral(db, botId),
    onMessagingApp(db, botId),
  ]);
  return worked || connected;
}

/** Platforms of Hermes nobody writes to the Bot through as a person: a routine's hook and an API. */
const NOBODY_WRITES = new Set(["webhook", "msgraph_webhook", "api_server"]);

/**
 * Whether a messaging app is on for a Bot of the primary Hermes. Novogent has no record of some
 * apps, such as Slack or Discord, so Hermes is asked; it throws when Hermes does not say.
 */
export async function answersOnApps(hermes: Context["hermes"], botId: string): Promise<boolean> {
  const hub = await hermes();
  const platforms = await messaging.readPlatforms(hub, companyBot(hub, botId).profile);
  return platforms.some(({ id, enabled }) => enabled && !NOBODY_WRITES.has(id));
}
