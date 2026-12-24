import { useApi, useRefreshTopics } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useCallback } from "react";

import { go } from "@/lib/go";

/** Starts a new topic with the Bot and opens it. */
export function useStartTopic(botId: string): () => void {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refresh = useRefreshTopics();
  return useCallback(
    () =>
      void client.topics.create({ botId }).then(
        (created) => {
          void refresh(botId);
          go(`/bots/${botId}?topic=${encodeURIComponent(created.id)}`);
        },
        () => tell({ tone: "error", text: t("topics.failed") }),
      ),
    [botId, client, refresh, t, tell],
  );
}

/** What a topic is called; the main chat for null. */
export function useTopicName(): (
  topic: { title: string | null; preview?: string | null } | null,
) => string {
  const { t } = useTranslation();
  return useCallback(
    (topic) => (topic ? (topic.title ?? topic.preview ?? t("topics.untitled")) : t("topics.main")),
    [t],
  );
}
