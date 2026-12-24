import type { Topic } from "@novogent/api/schemas/topics";
import { keepsTopic, useNewTopic, useTopicBranch, useTopicChanges } from "@novogent/core/queries";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { useCallback } from "react";

import { go, type Path, swap } from "@/lib/go";
import { useSession } from "@/lib/session";

export { useAudience, usePinOrder, useTopic, useTopicName } from "@novogent/core/queries";

const chatOf = (botId: string, topic: string | null): Path =>
  topic ? `/bots/${botId}?topic=${encodeURIComponent(topic)}` : `/bots/${botId}`;

/** The topic the address names, or null in the Bot Chat. */
export function useOpenTopic(): string | null {
  const { topic } = useGlobalSearchParams<{ topic?: string }>();
  return typeof topic === "string" ? topic : null;
}

/** Opens one of the Bot's chats, null for the main one, in place of another one of its chats. */
export function useGoToTopic(botId: string): (topic: string | null) => void {
  const path = usePathname();
  const open = useOpenTopic();
  const here = path === `/bots/${botId}`;
  return useCallback(
    (topic) => {
      if (!here) go(chatOf(botId, topic));
      else if (open !== topic) swap(chatOf(botId, topic));
    },
    [botId, here, open],
  );
}

/** Starts a new topic with the Bot and opens it, or hands it to `open`. */
export function useStartTopic(botId: string, open?: (topic: string) => void): () => void {
  const show = useGoToTopic(botId);
  return useNewTopic(botId, open ?? show);
}

/** Continues a chat of the Bot in a new topic from a message, and opens it. See `useTopicBranch`. */
export function useBranchTopic(
  botId: string,
  topic: string | null,
): (rowId: number) => Promise<void> {
  return useTopicBranch(botId, topic, useGoToTopic(botId));
}

/** Leaves a topic that is going for the Bot Chat when it is the open one. */
export function useLeaveTopic(botId: string): (topic: string) => void {
  const path = usePathname();
  const open = useOpenTopic();
  const here = path === `/bots/${botId}` ? open : null;
  return useCallback(
    (topic) => {
      if (topic === here) swap(chatOf(botId, null));
    },
    [botId, here],
  );
}

/** What can be done to one of a Bot's topics; the open one makes way when it goes. */
export function useTopicActions(botId: string) {
  return useTopicChanges(botId, useLeaveTopic(botId));
}

/** Whether the person may rename, pin or archive the topic. */
export function useKeeps(): (topic: Topic) => boolean {
  const { person } = useSession();
  return useCallback((topic) => keepsTopic(topic, person.id), [person.id]);
}
