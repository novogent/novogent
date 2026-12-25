import { z } from "zod";

import { COMPANY_BOT_ID } from "./bot-id.ts";
import { GROUP_ID_PATTERN } from "./group-id.ts";
import { TOPIC_ID_PATTERN } from "./topic-id.ts";

/** Where a conversation's name leads: a Bot's main chat, one of its topics, or a group. */
export type ConversationPlace =
  | { kind: "chat"; botId: string; topic: string | null }
  | { kind: "group"; groupId: string };

/** Reads a conversation's name: a Bot's main one is its id, others as `topicView` and `groupView` write them. */
export function conversationPlace(name: string): ConversationPlace | null {
  const cut = name.indexOf("/");
  if (cut < 0) return COMPANY_BOT_ID.test(name) ? { kind: "chat", botId: name, topic: null } : null;
  const [of, id] = [name.slice(0, cut), name.slice(cut + 1)];
  if (of === "group") return GROUP_ID_PATTERN.test(id) ? { kind: "group", groupId: id } : null;
  return COMPANY_BOT_ID.test(of) && TOPIC_ID_PATTERN.test(id)
    ? { kind: "chat", botId: of, topic: id }
    : null;
}

/** The name of a conversation as every client and the server write it. */
export const conversationSchema = z
  .string()
  .max(300)
  .refine((name) => conversationPlace(name) !== null, "A conversation");
