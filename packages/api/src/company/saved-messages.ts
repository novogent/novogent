import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import type { Tx } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { savedMessage } from "@novogent/db/schema/saved-messages";
import { and, asc, eq, ne } from "drizzle-orm";
import type { z } from "zod";

import type { Access } from "../access/access";
import {
  SAVED_MAX,
  type SavedChange,
  type SavedMessage,
  type saveMessageSchema,
} from "../schemas/saved-messages";

export class SavedNotFound extends Error {}
export class TooManySaved extends Error {}
/** Only an owner offers a message to everyone. */
export class SharingRefused extends Error {}

type Row = typeof savedMessage.$inferSelect;

const toSaved = (
  { id, name, text, botId, shared, position }: Row,
  by: string | null,
): SavedMessage => ({ id, name, text, botId, shared, position, by });

const ownOf = (db: Database | Tx, userId: string) =>
  db
    .select()
    .from(savedMessage)
    .where(eq(savedMessage.userId, userId))
    .orderBy(asc(savedMessage.position), asc(savedMessage.createdAt));

/**
 * The person's own in their order, then what owners offer to everyone, without those of a Bot the
 * person has no chat with. What somebody offered as an owner ends when they are no longer one.
 */
export async function listSaved(
  db: Database,
  access: Access,
  userId: string,
): Promise<SavedMessage[]> {
  const own = await ownOf(db, userId);
  const offered = await db
    .select({ row: savedMessage, by: user.name })
    .from(savedMessage)
    .innerJoin(user, eq(user.id, savedMessage.userId))
    .where(
      and(
        eq(savedMessage.shared, true),
        ne(savedMessage.userId, userId),
        eq(user.superadmin, true),
      ),
    )
    .orderBy(asc(savedMessage.name));
  return [
    ...own.map((row) => toSaved(row, null)),
    ...offered
      .filter(({ row }) => row.botId === null || access.may(row.botId, "talk"))
      .map(({ row, by }) => toSaved(row, by)),
  ];
}

export async function saveMessage(
  db: Database,
  access: Access,
  userId: string,
  given: z.infer<typeof saveMessageSchema>,
): Promise<SavedMessage> {
  if (given.shared && !access.owner) throw new SharingRefused();
  if (given.botId !== null) access.require(given.botId, "see");
  return db.transaction(async (tx) => {
    const own = await ownOf(tx, userId);
    if (own.length >= SAVED_MAX) throw new TooManySaved();
    const [row] = await tx
      .insert(savedMessage)
      .values({
        ...given,
        id: randomBytes(12).toString("base64url"),
        userId,
        position: given.position ?? (own[0]?.position ?? 0) - 1,
      })
      .returning();
    if (!row) throw new SavedNotFound();
    return toSaved(row, null);
  });
}

/** Changes the person's own; an owner may also end what another owner offers, and nothing else of it. */
export async function changeSaved(
  db: Database,
  access: Access,
  userId: string,
  { id, ...change }: SavedChange,
): Promise<void> {
  if (change.shared && !access.owner) throw new SharingRefused();
  const [row] = await db.select().from(savedMessage).where(eq(savedMessage.id, id));
  const mine = row?.userId === userId;
  const ends = row?.shared && access.owner && change.shared === false;
  if (!row || (!mine && !ends)) throw new SavedNotFound();
  // One tied to a Bot that has since left, or left the person's reach, can still be renamed.
  if (change.botId && change.botId !== row.botId) access.require(change.botId, "see");
  await db
    .update(savedMessage)
    .set(mine ? { ...change, name: change.name ?? row.name } : { shared: false })
    .where(eq(savedMessage.id, id));
}

export async function orderSaved(
  db: Database,
  userId: string,
  ids: readonly string[],
): Promise<void> {
  await db.transaction(async (tx) => {
    const own = await ownOf(tx, userId);
    const held = new Map(own.map((row) => [row.id, row]));
    const named = [...new Set(ids)].flatMap((id) => held.get(id) ?? []);
    const rest = own.filter((row) => !named.includes(row));
    for (const [position, row] of [...named, ...rest].entries()) {
      if (row.position === position) continue;
      await tx.update(savedMessage).set({ position }).where(eq(savedMessage.id, row.id));
    }
  });
}

export async function removeSaved(db: Database, userId: string, id: string): Promise<void> {
  const gone = await db
    .delete(savedMessage)
    .where(and(eq(savedMessage.id, id), eq(savedMessage.userId, userId)))
    .returning({ id: savedMessage.id });
  if (gone.length === 0) throw new SavedNotFound();
}
