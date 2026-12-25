import type { Database } from "@novogent/db";
import { backupReply } from "@novogent/db/schema/backup-replies";
import { carryOn } from "@novogent/db/schema/carry-on";
import { chatWait } from "@novogent/db/schema/chat-waits";
import { decision } from "@novogent/db/schema/company";
import { botConversation } from "@novogent/db/schema/conversations";
import { lookoutNote } from "@novogent/db/schema/lookout";
import { botMail } from "@novogent/db/schema/mail";
import { memoryTrace } from "@novogent/db/schema/memory-notes";
import { chatPin } from "@novogent/db/schema/pins";
import { replyWithout } from "@novogent/db/schema/reply-without";
import { fileRestore } from "@novogent/db/schema/restores";
import { chatDraft } from "@novogent/db/schema/drafts";
import { sharedConversation } from "@novogent/db/schema/shared";
import { chatSeen } from "@novogent/db/schema/seen";
import { quietTopic, topicIcon, topicOrder } from "@novogent/db/schema/topics";
import { and, eq, isNotNull, ne } from "drizzle-orm";

import { dropVersionsIn } from "../files/versions";
import { topicView } from "../schemas/topic-id";

/**
 * Forgets what Novogent keeps of a topic Hermes deleted: whose it was, its icon and place, its
 * pinned messages, side notes, unsent messages, waits, read marks, file restores, the copies of
 * files handed over there and the subject and sender's name of a mail worked on there. A reminder
 * of a message in it stays with the words it kept, and so does a decision made there. One of a
 * person's own loses only the link, so an answer still owed reaches their main chat; one its readers shared keeps
 * it, because without the topic it would read as the company's.
 */
export async function forgetTopic(
  db: Database,
  { botId, topic }: { botId: string; topic: string },
): Promise<void> {
  await db.transaction(
    async (tx) => {
      await tx
        .delete(botConversation)
        .where(
          and(
            eq(botConversation.botId, botId),
            eq(botConversation.session, topic),
            eq(botConversation.main, false),
          ),
        );
      await tx
        .delete(sharedConversation)
        .where(and(eq(sharedConversation.id, topic), eq(sharedConversation.kind, "topic")));
      for (const table of [
        topicIcon,
        quietTopic,
        chatPin,
        lookoutNote,
        fileRestore,
        backupReply,
        replyWithout,
        carryOn,
        chatWait,
        memoryTrace,
      ])
        await tx.delete(table).where(and(eq(table.botId, botId), eq(table.topic, topic)));
      await dropVersionsIn(tx, { botId, topic });
      // Its row stays without the words, so a copy of the same mail starts nothing again.
      await tx
        .update(botMail)
        .set({ topic: null, subject: "", senderName: null, given: null, seenAt: new Date() })
        .where(
          and(eq(botMail.botId, botId), eq(botMail.topic, topic), ne(botMail.state, "waiting")),
        );
      await tx.delete(chatDraft).where(eq(chatDraft.chat, `${botId}/${topic}`));
      await tx.delete(chatSeen).where(eq(chatSeen.chat, topicView(botId, topic)));
      await tx
        .update(decision)
        .set({ topic: null })
        .where(
          and(eq(decision.botId, botId), eq(decision.topic, topic), isNotNull(decision.forUser)),
        );
      const orders = await tx.select().from(topicOrder).where(eq(topicOrder.botId, botId));
      for (const { userId, topics } of orders)
        if (topics.includes(topic))
          await tx
            .update(topicOrder)
            .set({ topics: topics.filter((id) => id !== topic) })
            .where(and(eq(topicOrder.userId, userId), eq(topicOrder.botId, botId)));
    },
    { behavior: "immediate" },
  );
}
