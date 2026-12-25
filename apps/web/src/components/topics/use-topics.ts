import type { Topic } from "@novogent/api/schemas/topics";
import { keepsTopic, useNewTopic, useTopicBranch, useTopicChanges } from "@novogent/core/queries";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import { toast } from "sonner";

import {
  columnKey,
  columnsPlace,
  distinctColumns,
  readBeside,
  type ChatColumn,
} from "@/components/chat/columns";
import { useChatPlace } from "@/components/chat/pane";
import { authClient } from "@/lib/auth-client";

export { useTopic, useTopicName } from "@novogent/core/queries";

/** Opens a topic of the Bot in place of the chat it is called from. */
function useGoToTopic(botId: string): (topic: string) => void {
  const navigate = useNavigate();
  const place = useChatPlace();
  return useCallback((topic) => void navigate(place({ botId, topic })), [botId, navigate, place]);
}

/** Starts a new topic with the Bot and opens it, in place of the chat it is called from or by `open`. */
export function useStartTopic(botId: string, open?: (topic: string) => void): () => void {
  const go = useGoToTopic(botId);
  return useNewTopic(botId, open ?? go);
}

/** As `useStartTopic`, with `before` called with the new topic just before it opens. */
export function useMoveToTopic(botId: string, before: (topic: string) => void): () => void {
  const go = useGoToTopic(botId);
  const open = useCallback(
    (topic: string) => {
      before(topic);
      go(topic);
    },
    [before, go],
  );
  return useNewTopic(botId, open);
}

/** Continues a chat of the Bot in a new topic from a message, and opens it. See `useTopicBranch`. */
export function useBranchTopic(
  botId: string,
  topic: string | null,
): (rowId: number) => Promise<void> {
  return useTopicBranch(botId, topic, useGoToTopic(botId));
}

/** Leaves a topic that is going for the Bot Chat, in every column that has it open. */
export function useLeaveTopic(botId: string): (topic: string) => void {
  const navigate = useNavigate();
  const open = useOpenColumns();
  return useCallback(
    (topic) => {
      const gone = columnKey({ botId, topic });
      const [first, ...rest] = open.map((column) =>
        columnKey(column) === gone ? { botId, topic: null } : column,
      );
      if (first && open.some((column) => columnKey(column) === gone))
        void navigate(columnsPlace(first, rest));
    },
    [botId, navigate, open],
  );
}

/**
 * What can be done to one of a Bot's topics; one that goes leaves the columns that have it open.
 * `remove` asks nothing, because its notice undoes it, and says a failure as a notice too.
 */
export function useTopicActions(botId: string) {
  const changes = useTopicChanges(botId, useLeaveTopic(botId));
  return useMemo(
    () => ({
      ...changes,
      remove: async (topic: Topic) => {
        const problem = await changes.remove(topic);
        if (problem) toast.error(problem);
      },
    }),
    [changes],
  );
}

/** Whether the person may rename, pin or archive the topic. */
export function useKeeps(): (topic: Topic) => boolean {
  const me = authClient.useSession().data?.user.id;
  return useCallback((topic) => keepsTopic(topic, me), [me]);
}

/** The chats the address has open, the first and those beside it; none on any other page. */
function useOpenColumns(): ChatColumn[] {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const beside = useRouterState({ select: (state) => state.location.search.with });
  const topic = useOpenTopic();
  return useMemo(() => {
    const botId = /^\/bots\/([^/]+)\/?$/.exec(path)?.[1];
    if (!botId) return [];
    return distinctColumns([{ botId: decodeURIComponent(botId), topic }, ...readBeside(beside)]);
  }, [path, topic, beside]);
}

/** The topic the address names, or null in the Bot Chat. */
export function useOpenTopic(): string | null {
  return useRouterState({
    select: (state) => {
      const topic: unknown = state.location.search.topic;
      return typeof topic === "string" ? topic : null;
    },
  });
}
