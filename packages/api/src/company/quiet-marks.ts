import type { Database } from "@novogent/db";
import { quietTopic } from "@novogent/db/schema/topics";
import { and, eq, isNotNull } from "drizzle-orm";

import type { Topic } from "../schemas/topics";

// Which topics Novogent archived because they were quiet, and which somebody brought back. Hermes
// keeps no reason for an archived session.

interface At {
  botId: string;
  topic: string;
}

const isTopic = ({ botId, topic }: At) =>
  and(eq(quietTopic.botId, botId), eq(quietTopic.topic, topic));

const write = async (db: Database, at: At, set: { archivedAt: Date | null; backAt?: Date }) => {
  await db
    .insert(quietTopic)
    .values({ ...at, ...set })
    .onConflictDoUpdate({ target: [quietTopic.botId, quietTopic.topic], set });
};

/** The topic was archived for being quiet. */
export const markQuiet = (db: Database, at: At, archivedAt: Date): Promise<void> =>
  write(db, at, { archivedAt });

/** The topic is open again, so its 30 days start now. */
export const markBack = (db: Database, at: At, backAt = new Date()): Promise<void> =>
  write(db, at, { archivedAt: null, backAt });

/** Whether the topic is in the archive because it was quiet. */
export async function isQuiet(db: Database, at: At): Promise<boolean> {
  const rows = await db
    .select({ topic: quietTopic.topic })
    .from(quietTopic)
    .where(and(isTopic(at), isNotNull(quietTopic.archivedAt)));
  return rows.length > 0;
}

/** What is kept of a Bot's topics, by topic. */
export async function readQuiet(db: Database, botId: string) {
  const rows = await db.select().from(quietTopic).where(eq(quietTopic.botId, botId));
  return new Map(rows.map((row) => [row.topic, row]));
}

/** Names among archived `topics` those archived for being quiet. */
export async function withQuiet(
  db: Database,
  botId: string,
  topics: readonly Topic[],
): Promise<Topic[]> {
  const kept = await readQuiet(db, botId);
  return topics.map((topic) =>
    topic.archived && kept.get(topic.id)?.archivedAt ? { ...topic, quiet: true as const } : topic,
  );
}
