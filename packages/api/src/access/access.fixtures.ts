import type { Session } from "@novogent/auth";
import {
  ALL_RIGHTS,
  BOT_RIGHTS,
  NO_RIGHTS,
  writeAccessIn,
  type BotRight,
} from "@novogent/auth/bot-access";
import { BOT_CHAT, keepConversation } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import type { AnyRouter } from "@orpc/server";

import type { Person } from "../context";
import { Access } from "./access";
import type { AccessPolicy } from "./policies";
import { classifyForTest, registered } from "./registry";

/**
 * An account written straight to the database, with a session as sign-in would hand it on and every
 * right on the Bots `on` names.
 */
export async function testPerson(
  db: Database,
  id: string,
  { owner = false, on = [] }: { owner?: boolean; on?: readonly string[] } = {},
): Promise<Session> {
  const now = new Date();
  const [row] = await db
    .insert(user)
    .values({
      id,
      name: id,
      email: `${id}@example.test`,
      emailVerified: true,
      superadmin: owner ? true : null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  if (!row) throw new Error("No account was written.");
  for (const botId of on) await testGrant(db, id, botId, ...BOT_RIGHTS);
  return {
    user: row,
    session: {
      id: `session-${id}`,
      userId: id,
      token: `token-${id}`,
      expiresAt: new Date(now.getTime() + 3_600_000),
      createdAt: now,
      updatedAt: now,
    },
  } as Session;
}

/** Gives a person exactly `rights` on a Bot, as an owner's edit would; none takes all away. */
export async function testGrant(
  db: Database,
  userId: string,
  botId: string,
  ...rights: BotRight[]
): Promise<void> {
  const next = { ...NO_RIGHTS, ...Object.fromEntries(rights.map((right) => [right, true])) };
  await db.transaction((tx) =>
    writeAccessIn(tx, { kind: "system", id: null }, { userId, botId }, next),
  );
}

/** Records a conversation as the person's: the Bot's own Bot Chat, their main one, or a topic. */
export async function testConversation(
  db: Database,
  userId: string,
  botId: string,
  session: string = BOT_CHAT,
  main = session === BOT_CHAT,
): Promise<void> {
  await keepConversation(db, { botId, session, userId, main });
}

/** Gives every procedure of a router a test makes for itself one policy, and returns the router. */
export function testRouter<T extends AnyRouter>(
  router: T,
  policy: AccessPolicy = { rule: "account" },
): T {
  for (const { procedure } of registered(router, null)) classifyForTest(procedure, policy);
  return router;
}

/** An access decided without a database: an owner's, or a member's with every right on `botIds`. */
export function testAccess(botIds: readonly string[] = [], owner = false): Access {
  const person = { id: "tester", name: "Tester", superadmin: owner } as Person;
  return new Access(person, null, new Map(botIds.map((botId) => [botId, ALL_RIGHTS])));
}
