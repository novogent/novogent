import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import {
  botAccess,
  botLink,
  channelReader,
  personPermission,
  primaryBot,
} from "@novogent/db/schema/access";
import { user } from "@novogent/db/schema/auth";
import { appAccess, appReader } from "@novogent/db/schema/apps";
import { auditEntry } from "@novogent/db/schema/company";
import { sharedConversationBot, sharedConversationPerson } from "@novogent/db/schema/shared";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";

import {
  accessRecord,
  BOT_ACCESS,
  BOT_LINK,
  CHANNEL_READER,
  hasAnyRight,
  linkRecord,
  type BotRights,
} from "./bot-access";
import { PERSON_PERMISSIONS, type Permissions } from "./people";

/**
 * The audit subject of the access a restore closed on a computer that never held the company
 * (packages/installer/src/backup/restored-access.ts writes it).
 */
export const RESTORED_ACCESS = "restoredAccess";

const rights = z.object({
  message: z.boolean(),
  share: z.boolean(),
  assign: z.boolean(),
  manage: z.boolean(),
}) satisfies z.ZodType<BotRights>;
const permissions = z.object({
  makeBots: z.boolean(),
  files: z.boolean(),
  budget: z.boolean(),
  invite: z.boolean(),
}) satisfies z.ZodType<Permissions>;
const closedSchema = z.object({
  grants: z.array(z.object({ userId: z.string(), botId: z.string(), rights })),
  permissions: z.array(z.object({ userId: z.string(), permissions })),
  primaries: z.array(z.object({ userId: z.string(), botId: z.string() })),
  links: z.array(z.object({ from: z.string(), to: z.string() })),
  parts: z.array(z.object({ conversation: z.string(), userId: z.string() })),
  apps: z.array(z.object({ app: z.string(), everyone: z.boolean(), people: z.array(z.string()) })),
  readers: z.array(z.object({ userId: z.string(), botId: z.string() })).default([]),
});
export type ClosedAccess = z.infer<typeof closedSchema>;

export const closedAccessOf = (value: unknown): ClosedAccess | null =>
  closedSchema.safeParse(value).data ?? null;

/**
 * Gives back everything a restore closed, except what an owner has decided since. A Bot whose
 * computer is not paired again yet gets its rows too; they count once it is. A shared conversation
 * was closed to all its readers, so nothing in it was written for fewer people than come back.
 */
export async function reopenRestoredIn(
  tx: Tx,
  actor: Actor,
  entry: Pick<typeof auditEntry.$inferSelect, "id" | "subjectId" | "at">,
  closed: ClosedAccess,
): Promise<void> {
  const at = await entryMoment(tx, Date.now());
  const people = new Set((await tx.select({ id: user.id }).from(user)).map(({ id }) => id));
  const decided = new Set(
    (
      await tx
        .select({ subject: auditEntry.subject, id: auditEntry.subjectId })
        .from(auditEntry)
        .where(gt(auditEntry.at, entry.at))
    ).map(({ subject, id }) => `${subject} ${id}`),
  );
  for (const { userId, botId, rights: given } of closed.grants) {
    if (!people.has(userId) || !hasAnyRight(given)) continue;
    if (decided.has(`${BOT_ACCESS} ${accessRecord(botId, userId)}`)) continue;
    await tx
      .insert(botAccess)
      .values({ userId, botId, ...given, updatedAt: at })
      .onConflictDoUpdate({
        target: [botAccess.userId, botAccess.botId],
        set: { ...given, updatedAt: at },
      });
  }
  for (const { userId, permissions: given } of closed.permissions) {
    if (!people.has(userId) || decided.has(`${PERSON_PERMISSIONS} ${userId}`)) continue;
    await tx
      .insert(personPermission)
      .values({ userId, ...given, updatedAt: at })
      .onConflictDoUpdate({ target: personPermission.userId, set: { ...given, updatedAt: at } });
  }
  const granted = await tx.select().from(botAccess);
  const may = (right: "message" | "share", userId: string, botId: string) =>
    granted.some((row) => row.userId === userId && row.botId === botId && row[right]);
  for (const choice of closed.primaries)
    if (may("message", choice.userId, choice.botId))
      await tx.insert(primaryBot).values(choice).onConflictDoNothing();
  for (const reader of closed.readers) {
    if (decided.has(`${CHANNEL_READER} ${accessRecord(reader.botId, reader.userId)}`)) continue;
    if (granted.some(({ userId, botId }) => userId === reader.userId && botId === reader.botId))
      await tx
        .insert(channelReader)
        .values({ ...reader, createdAt: at })
        .onConflictDoNothing();
  }
  for (const link of closed.links)
    if (!decided.has(`${BOT_LINK} ${linkRecord(link)}`))
      await tx
        .insert(botLink)
        .values({ fromBot: link.from, toBot: link.to, createdAt: at })
        .onConflictDoNothing();
  const bots = await tx.select().from(sharedConversationBot);
  for (const { conversation, userId } of closed.parts) {
    const here = bots.filter((bot) => bot.conversation === conversation);
    if (!here.every(({ botId }) => may("share", userId, botId))) continue;
    await tx
      .update(sharedConversationPerson)
      .set({ endedAt: null })
      .where(
        and(
          eq(sharedConversationPerson.conversation, conversation),
          eq(sharedConversationPerson.userId, userId),
          isNull(sharedConversationPerson.endedBy),
        ),
      );
  }
  for (const { app, everyone, people: readers } of closed.apps) {
    if (decided.has(`appAudience ${app}`)) continue;
    await tx.update(appAccess).set({ everyone }).where(eq(appAccess.app, app));
    for (const userId of readers)
      if (people.has(userId))
        await tx.insert(appReader).values({ app, userId }).onConflictDoNothing();
  }
  await recordChange(tx, {
    actor,
    at,
    subject: RESTORED_ACCESS,
    subjectId: entry.subjectId,
    before: null,
    after: closed,
    undoes: entry.id,
  });
}
