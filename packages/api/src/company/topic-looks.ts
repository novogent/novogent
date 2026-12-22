import type { Database } from "@novogent/db";
import { topicIcon, topicOrder } from "@novogent/db/schema/topics";
import { and, eq, inArray } from "drizzle-orm";

import type { DrawnIcon } from "../schemas/icons";
import type { Topic } from "../schemas/topics";
import { iconMask } from "./page-styles";

// What Novogent keeps of a topic beside Hermes's session: its icon, one for everyone who reads it,
// and each person's own order of the topics pinned with a Bot.

/** The icons of a Bot's `topics`, by topic; one the installed set cannot draw is left out. */
export async function readTopicIcons(
  db: Database,
  botId: string,
  topics: readonly string[],
): Promise<ReadonlyMap<string, DrawnIcon>> {
  if (topics.length === 0) return new Map();
  const rows = await db
    .select({ topic: topicIcon.topic, icon: topicIcon.icon })
    .from(topicIcon)
    .where(and(eq(topicIcon.botId, botId), inArray(topicIcon.topic, [...topics])));
  return new Map(
    rows.flatMap(({ topic, icon }) => {
      const mask = iconMask(icon);
      return mask ? [[topic, { name: icon, mask }] as const] : [];
    }),
  );
}

export async function writeTopicIcon(
  db: Database,
  at: { botId: string; topic: string },
  icon: string | null,
): Promise<void> {
  if (icon === null)
    await db
      .delete(topicIcon)
      .where(and(eq(topicIcon.botId, at.botId), eq(topicIcon.topic, at.topic)));
  else
    await db
      .insert(topicIcon)
      .values({ ...at, icon })
      .onConflictDoUpdate({ target: [topicIcon.botId, topicIcon.topic], set: { icon } });
}

export async function writeTopicOrder(
  db: Database,
  at: { userId: string; botId: string },
  topics: string[],
): Promise<void> {
  await db
    .insert(topicOrder)
    .values({ ...at, topics })
    .onConflictDoUpdate({ target: [topicOrder.userId, topicOrder.botId], set: { topics } });
}

/** A person's `topics` with their icons, and the pinned ones in the person's own order. */
export async function withLooks(
  db: Database,
  at: { userId: string; botId: string },
  topics: readonly Topic[],
): Promise<Topic[]> {
  const [icons, [kept]] = await Promise.all([
    readTopicIcons(
      db,
      at.botId,
      topics.map(({ id }) => id),
    ),
    db
      .select({ topics: topicOrder.topics })
      .from(topicOrder)
      .where(and(eq(topicOrder.userId, at.userId), eq(topicOrder.botId, at.botId))),
  ]);
  const rank = new Map((kept?.topics ?? []).map((id, index) => [id, index]));
  const place = (topic: Topic) =>
    topic.pinned ? (rank.get(topic.id) ?? rank.size) : Number.POSITIVE_INFINITY;
  return topics
    .map((topic) => {
      const icon = icons.get(topic.id);
      return icon ? { ...topic, icon } : topic;
    })
    .sort((a, b) => {
      const [first, second] = [place(a), place(b)];
      return first === second ? 0 : first - second;
    });
}
