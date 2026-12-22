import { readReach } from "@novogent/auth/bot-reach";
import type { Database } from "@novogent/db";
import { ORPCError } from "@orpc/server";

import type { Access } from "./access";

/**
 * Whether the person may watch and use the Bot's computer: whoever talks with the Bot, unless an
 * owner turned the computer off in conversations. Whoever manages the Bot still may, because a
 * routine that stops at a sign-in needs somebody at its screen.
 */
export async function mayWatch(db: Database, access: Access, botId: string): Promise<boolean> {
  if (!access.may(botId, "message")) return false;
  return access.may(botId, "manage") || (await readReach(db, botId)).computer;
}

export async function requireScreen(db: Database, access: Access, botId: string): Promise<void> {
  access.require(botId, "message");
  if (!(await mayWatch(db, access, botId)))
    throw new ORPCError("FORBIDDEN", {
      message: "An owner turned this Bot's computer off in chats.",
    });
}
