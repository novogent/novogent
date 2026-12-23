import type { Audience } from "@novogent/api/schemas/shared";
import type { Topic } from "@novogent/api/schemas/topics";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { client, orpc } from "@/utils/orpc";

/** A Bot's topics as the server lists them, pinned first in the person's order, then the most recent. */
export function useTopics(
  botId: string,
  options: { archived?: boolean; enabled?: boolean; staleTime?: number } = {},
) {
  return useQuery({
    ...orpc.topics.list.queryOptions({
      input: { botId, ...(options.archived ? { archived: true } : {}) },
    }),
    enabled: options.enabled ?? true,
    staleTime: options.staleTime ?? 30_000,
    meta: { ownErrorState: true },
  });
}

/** Reads a Bot's topic lists again after one of them changed. */
export function useRefreshTopics(): (botId: string) => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    (botId: string) =>
      queryClient.invalidateQueries({ queryKey: orpc.topics.list.key({ input: { botId } }) }),
    [queryClient],
  );
}

/** Starts a new topic with the Bot and opens it, in place of the chat it is called from or by `open`. */
export function useStartTopic(botId: string, open?: (topic: string) => void): () => void {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const place = useChatPlace();
  const refresh = useRefreshTopics();
  return useCallback(
    () =>
      void client.topics.create({ botId }).then(
        (created) => {
          void refresh(botId);
          if (open) open(created.id);
          else void navigate(place({ botId, topic: created.id }));
        },
        () => toast.error(t("topics.failed")),
      ),
    [botId, navigate, open, place, refresh, t],
  );
}

/**
 * Continues a chat of the Bot (the Bot Chat for `topic` null) in a new topic from the message with
 * that stored row, and opens the topic; resolves once it opened or the failure was said.
 */
export function useBranchTopic(
  botId: string,
  topic: string | null,
): (rowId: number) => Promise<void> {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const place = useChatPlace();
  const refresh = useRefreshTopics();
  return useCallback(
    (rowId: number) =>
      client.topics.branch({ botId, rowId, ...(topic ? { topic } : {}) }).then(
        (branched) => {
          void refresh(botId);
          void navigate(place({ botId, topic: branched.id }));
        },
        (error: unknown) =>
          void toast.error(
            error instanceof ORPCError && error.code === "NO_SUCH_MESSAGE"
              ? t("topics.branchGone")
              : error instanceof ORPCError && error.code === "CHAT_BUSY"
                ? t("topics.branchBusy")
                : t("topics.branchFailed"),
          ),
      ),
    [botId, topic, navigate, place, refresh, t],
  );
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
 * What can be done to one of a Bot's topics, wherever it is shown: rename it, give it an icon, pin it, archive it
 * with an undo (leaving it for the Bot Chat when it is open) and bring it back. Failures say so.
 */
export function useTopicActions(botId: string) {
  const { t } = useTranslation();
  const refresh = useRefreshTopics();
  const name = useTopicName();
  const leave = useLeaveTopic(botId);
  const failed = useCallback(() => void toast.error(t("topics.failed")), [t]);
  return useMemo(() => {
    const rename = (topic: Topic, title: string) =>
      client.topics.rename({ botId, topic: topic.id, title }).then(
        () => void refresh(botId),
        (error: unknown) =>
          void toast.error(
            error instanceof ORPCError && error.code === "TITLE_TAKEN"
              ? t("topics.titleTaken", { title })
              : t("topics.failed"),
          ),
      );
    const pin = (topic: Topic) =>
      client.topics
        .pin({ botId, topic: topic.id, pinned: !topic.pinned })
        .then(() => void refresh(botId), failed);
    const setIcon = (topic: Topic, icon: string | null) =>
      client.topics
        .setIcon({ botId, topic: topic.id, icon })
        .then(() => void refresh(botId), failed);
    /** Resolves true once the topic is archived or back, false after a failure it reported. */
    const archive = (topic: Topic, archived: boolean): Promise<boolean> =>
      client.topics.archive({ botId, topic: topic.id, archived }).then(
        () => {
          void refresh(botId);
          if (!archived) return true;
          leave(topic.id);
          toast(t("topics.archivedToast", { name: name(topic) }), {
            action: { label: t("topics.undo"), onClick: () => void archive(topic, false) },
          });
          return true;
        },
        () => {
          failed();
          return false;
        },
      );
    return { rename, setIcon, pin, archive };
  }, [botId, refresh, failed, leave, name, t]);
}

/**
 * The person's own order of a Bot's pinned topics, by id. `place` puts one where another stands, at
 * once on the screen and then on the server, whose order comes back when it refuses.
 */
export function usePinOrder(botId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const refresh = useRefreshTopics();
  const topics = useTopics(botId, { enabled: false }).data;
  return useMemo(() => {
    const pins = (topics ?? []).flatMap((topic) => (topic.pinned ? [topic.id] : []));
    const place = (topic: string, at: string) => {
      const to = pins.indexOf(at);
      if (to < 0 || !pins.includes(topic)) return;
      const order = pins.filter((id) => id !== topic);
      order.splice(to, 0, topic);
      const key = orpc.topics.list.queryKey({ input: { botId } });
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, (listed) => {
        const byId = new Map(listed?.map((each) => [each.id, each]));
        return (
          listed && [
            ...order.flatMap((id) => byId.get(id) ?? []),
            ...listed.filter((each) => !order.includes(each.id)),
          ]
        );
      });
      void client.topics
        .order({ botId, topics: order })
        .catch(() => toast.error(t("topics.failed")))
        .finally(() => void refresh(botId));
    };
    return { pins, place };
  }, [botId, topics, queryClient, refresh, t]);
}

/** A Bot's topic by its id once the list has it; null in the main chat and for an archived topic. */
export function useTopic(botId: string, topic: string | null): Topic | null {
  const topics = useTopics(botId, { enabled: topic !== null });
  return (topic && topics.data?.find((each) => each.id === topic)) || null;
}

/** Who reads the open topic, archived or not; null in a chat only the person reads. */
export function useAudience(botId: string, topic: string | null): Audience | null {
  const listed = useTopics(botId, { enabled: topic !== null });
  const here = listed.data?.find((each) => each.id === topic);
  const archived = useTopics(botId, {
    archived: true,
    enabled: topic !== null && listed.isSuccess && !here,
  });
  return (here ?? archived.data?.find((each) => each.id === topic))?.audience ?? null;
}

/** Whether the person may rename, pin or archive the topic: one others read is its host's. */
export function useKeeps(): (topic: Topic) => boolean {
  const me = authClient.useSession().data?.user.id;
  return useCallback((topic) => !topic.audience || topic.audience.host === me, [me]);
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

/**
 * What a chat is called: a topic's title, else its first message, else "New topic"; the Bot Chat
 * (`null`) is the main chat.
 */
export function useTopicName(): (
  topic: { title: string | null; preview?: string | null } | null,
) => string {
  const { t } = useTranslation();
  return useCallback(
    (topic) => (topic ? (topic.title ?? topic.preview ?? t("topics.untitled")) : t("topics.main")),
    [t],
  );
}
