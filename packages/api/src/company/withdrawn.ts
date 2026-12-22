import { BOT_CHAT } from "@novogent/auth/conversations";
import { botConversation } from "@novogent/db/schema/conversations";
import {
  sharedConversation,
  sharedConversationBot,
  sharedConversationPerson,
} from "@novogent/db/schema/shared";
import { NoSuchTopic } from "@novogent/hermes";
import { eq } from "drizzle-orm";

import { accessFor, type Access } from "../access/access";
import { personId } from "../schemas/person";
import { BindingError } from "./bindings";
import { runMessage } from "./chat-dispatch";
import type { CompanySource } from "./installations";

/** One person's part in one conversation with one Bot. */
interface Part {
  botId: string;
  /** Hermes's stored session id, or null for the Bot Chat. */
  topic: string | null;
  userId: string;
  /** Nobody else writes in it. */
  own: boolean;
}

const keyOf = ({ botId, topic, userId }: Part) => JSON.stringify([botId, topic, userId]);

/** The conversations people were in and may no longer write in. */
async function lostParts(source: CompanySource): Promise<Part[]> {
  const { db } = source;
  const [held, shared] = await Promise.all([
    db.select().from(botConversation),
    db
      .select({
        botId: sharedConversationBot.botId,
        topic: sharedConversation.id,
        userId: sharedConversationPerson.userId,
        endedAt: sharedConversationPerson.endedAt,
      })
      .from(sharedConversationPerson)
      .innerJoin(
        sharedConversation,
        eq(sharedConversation.id, sharedConversationPerson.conversation),
      )
      .innerJoin(
        sharedConversationBot,
        eq(sharedConversationBot.conversation, sharedConversation.id),
      )
      .where(eq(sharedConversation.kind, "topic")),
  ]);
  const people = new Map<string, Access>();
  const lost: Part[] = [];
  const consider = async (part: Part, ended: boolean) => {
    const access = people.get(part.userId) ?? (await accessFor(source, part.userId));
    people.set(part.userId, access);
    if (ended || !access.may(part.botId, part.own ? "message" : "share")) lost.push(part);
  };
  for (const { botId, session, userId } of held)
    await consider(
      { botId, topic: session === BOT_CHAT ? null : session, userId, own: true },
      false,
    );
  for (const { endedAt, ...part } of shared)
    await consider({ ...part, own: false }, endedAt !== null);
  return lost;
}

/**
 * Takes back what somebody still had waiting with a Bot when their access ended, and stops the
 * reply they were waiting for. Hermes holds both and asks nobody again before it runs them. Another
 * person's message and reply in the same conversation go on. Returns the pass to run after every
 * change of access; a Bot that cannot be reached is tried again by the next one.
 */
export function withdrawing(source: CompanySource): () => Promise<void> {
  // Empty at every start: the server may have stopped before it reached a Bot, and taking back
  // twice changes nothing.
  let done = new Set<string>();
  return async () => {
    const lost = await lostParts(source);
    const before = done;
    const now = new Set<string>();
    done = now;
    const failures: unknown[] = [];
    for (const part of lost) {
      const key = keyOf(part);
      if (!before.has(key))
        try {
          const { botId, topic, userId, own } = part;
          await runMessage(source, botId, { op: "withdraw", topic, author: personId(userId), own });
        } catch (error) {
          // A Bot or a conversation that is gone holds nothing.
          const gone =
            error instanceof NoSuchTopic ||
            (error instanceof BindingError && error.reason !== "unreachable");
          if (!gone) {
            failures.push(error);
            continue;
          }
        }
      now.add(key);
    }
    if (failures.length > 0) throw new AggregateError(failures, "Some messages still wait.");
  };
}
