import type { Database } from "@novogent/db";
import type { botAction } from "@novogent/db/schema/actions";
import { everLook, personalLook } from "@novogent/db/schema/routine-help";
import { workUsage } from "@novogent/db/schema/work-usage";
import { inArray } from "drizzle-orm";

import type { Access } from "../access/access";
import type { CompanySource } from "./installations";
import { refreshWorkUsage } from "./work-usage";

// A person's look runs on a Bot others work with too, and what it does there names their mail. Every
// list of what Bots did asks here before it shows the words of a run nobody was at.

type Row = Pick<typeof botAction.$inferSelect, "botId" | "session" | "card">;

/** The looks of everybody but the reader, those that ended included. */
export async function othersLooks(db: Database, access: Pick<Access, "person">) {
  const { botId, routineId, userId } = everLook;
  const ever = await db.select({ botId, routineId, userId }).from(everLook);
  return [...ever, ...(await db.select().from(personalLook))].filter(
    (look) => look.userId !== access.person?.id,
  );
}

/**
 * Whether a run was another person's look, whose words come from their mail. A run the record does
 * not name yet counts as one while its Bot has such a look.
 */
export async function othersLooksAmong(
  source: CompanySource & { access: Pick<Access, "person"> },
  rows: readonly Row[],
): Promise<(row: Row) => boolean> {
  const { access, db } = source;
  const looks = await othersLooks(db, access);
  const sessions = rows.flatMap(({ botId, session, card }) =>
    session && !card && looks.some((look) => look.botId === botId) ? [session] : [],
  );
  if (sessions.length === 0) return () => false;
  await refreshWorkUsage(source);
  const runs = await db.select().from(workUsage).where(inArray(workUsage.sessionId, sessions));
  return ({ botId, session, card }) => {
    if (card) return false;
    const run = runs.find((each) => each.botId === botId && each.sessionId === session);
    return looks.some(
      (look) => look.botId === botId && (run === undefined || run.workId === look.routineId),
    );
  };
}
