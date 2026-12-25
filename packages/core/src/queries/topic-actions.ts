import type { IconList } from "@novogent/api/schemas/icons";
import type { Audience } from "@novogent/api/schemas/shared";
import type { Topic } from "@novogent/api/schemas/topics";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useIsMutating, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useDeferredValue, useMemo, useState } from "react";

import { findIn } from "../chat/find.ts";
import { useApi } from "./api.ts";
import { useRefreshTopics, useTopics } from "./topics.ts";
import { useRestoreTrash } from "./trash.ts";

const failedWith = (error: unknown, code: string) =>
  error instanceof ORPCError && error.code === code;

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

const NEW_TOPIC = "new-topic";

/** Whether a new topic with the Bot is on its way, whichever control asked for it. */
export const useStartingTopic = (botId: string): boolean =>
  useIsMutating({ mutationKey: [NEW_TOPIC, botId] }) > 0;

/** Starts a new topic with the Bot, one at a time, and hands its id to `open`. */
export function useNewTopic(botId: string, open: (topic: string) => void): () => void {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refresh = useRefreshTopics();
  const queryClient = useQueryClient();
  return useCallback(() => {
    const mutationKey = [NEW_TOPIC, botId];
    if (queryClient.isMutating({ mutationKey }) > 0) return;
    // Built on the cache, not `useMutation`: the control that asked may be a menu that closes.
    void queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationKey,
        mutationFn: () => client.topics.create({ botId }),
        // Offline it fails and says so, rather than wait and open a topic much later.
        networkMode: "always",
      })
      .execute(undefined)
      .then(
        (created) => {
          void refresh(botId);
          open(created.id);
        },
        () => tell({ tone: "error", text: t("topics.failed") }),
      );
  }, [botId, client, open, queryClient, refresh, t, tell]);
}

/**
 * Continues a chat of the Bot (the Bot Chat for `topic` null) in a new topic from the message with
 * that stored row, and hands the topic to `open`; resolves once it opened or the failure was said.
 */
export function useTopicBranch(
  botId: string,
  topic: string | null,
  open: (topic: string) => void,
): (rowId: number) => Promise<void> {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refresh = useRefreshTopics();
  return useCallback(
    (rowId: number) =>
      client.topics.branch({ botId, rowId, ...(topic ? { topic } : {}) }).then(
        (branched) => {
          void refresh(botId);
          open(branched.id);
        },
        (error: unknown) =>
          tell({
            tone: "error",
            text: failedWith(error, "NO_SUCH_MESSAGE")
              ? t("topics.branchGone")
              : failedWith(error, "CHAT_BUSY")
                ? t("topics.branchBusy")
                : t("topics.branchFailed"),
          }),
      ),
    [botId, client, topic, open, refresh, t, tell],
  );
}

/**
 * What can be done to one of a Bot's topics, wherever it is shown: give it an icon, pin it, archive
 * it with an undo and bring it back, each failure said as a notice; and rename or delete it, a delete
 * with its undo, which resolve to what went wrong in the person's words, or null. `leave` closes a topic that is going.
 */
export function useTopicChanges(botId: string, leave: (topic: string) => void) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refresh = useRefreshTopics();
  const restore = useRestoreTrash();
  const name = useTopicName();
  return useMemo(() => {
    const done = () => void refresh(botId);
    const failed = () => tell({ tone: "error", text: t("topics.failed") });
    const rename = async (topic: Topic, title: string): Promise<string | null> => {
      try {
        await client.topics.rename({ botId, topic: topic.id, title });
      } catch (error) {
        return failedWith(error, "TITLE_TAKEN")
          ? t("topics.titleTaken", { title })
          : t("topics.failed");
      }
      done();
      return null;
    };
    const pin = (topic: Topic) =>
      client.topics.pin({ botId, topic: topic.id, pinned: !topic.pinned }).then(done, failed);
    const setIcon = (topic: Topic, icon: string | null) =>
      client.topics.setIcon({ botId, topic: topic.id, icon }).then(done, failed);
    /** Resolves true once the topic is archived or back, false after a failure it reported. */
    const archive = (topic: Topic, archived: boolean): Promise<boolean> =>
      client.topics.archive({ botId, topic: topic.id, archived }).then(
        () => {
          done();
          if (!archived) return true;
          leave(topic.id);
          tell({
            text: t("topics.archivedToast", { name: name(topic) }),
            action: { label: t("topics.undo"), onPress: () => void archive(topic, false) },
          });
          return true;
        },
        () => {
          failed();
          return false;
        },
      );
    const remove = async (topic: Topic): Promise<string | null> => {
      let trash: string | null;
      try {
        ({ trash } = await client.topics.remove({ botId, topic: topic.id }));
      } catch (error) {
        return t(failedWith(error, "CHAT_BUSY") ? "topics.delete.busy" : "topics.delete.failed");
      }
      leave(topic.id);
      done();
      const named = name(topic);
      tell(
        trash
          ? {
              text: t("topics.delete.doneKept", { name: named }),
              action: {
                label: t("trash.undo"),
                onPress: () => void restore(trash, "topic", named),
              },
            }
          : { text: t("topics.delete.done", { name: named }) },
      );
      return null;
    };
    return { rename, setIcon, pin, archive, remove };
  }, [botId, client, refresh, restore, leave, name, t, tell]);
}

/**
 * The person's own order of a Bot's pinned topics, by id. `place` puts one where another stands, at
 * once on the screen and then on the server, whose order comes back when it refuses.
 */
export function usePinOrder(botId: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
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
        .catch(() => tell({ tone: "error", text: t("topics.failed") }))
        .finally(() => void refresh(botId));
    };
    return { pins, place };
  }, [botId, client, orpc, topics, queryClient, refresh, t, tell]);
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

/** Reads who the open topic's readers are, for a message sent before `useAudience` knows them. */
export function useReadAudience(
  botId: string,
  topic: string | null,
): () => Promise<Audience | null> {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return useCallback(async () => {
    if (topic === null) return null;
    for (const input of [{ botId }, { botId, archived: true }]) {
      const listed = await queryClient.ensureQueryData(orpc.topics.list.queryOptions({ input }));
      const here = listed.find((each) => each.id === topic);
      if (here) return here.audience ?? null;
    }
    return null;
  }, [botId, topic, orpc, queryClient]);
}

/** Whether `me` may rename, pin or archive the topic: one others read is its host's. */
export const keepsTopic = (topic: Topic, me: string | undefined): boolean =>
  !topic.audience || topic.audience.host === me;

/** A list of more topics than this has a field that narrows it. */
const FILTER_FROM = 8;

/**
 * Narrows a Bot's topics by name as the person types. `shown` is what is left, `keeps` narrows
 * another list, the archived ones, by the same words, and `offered` says whether to draw the field.
 */
export function useTopicFilter(topics: readonly Topic[]) {
  const name = useTopicName();
  const [query, setQuery] = useState("");
  const words = query.trim();
  const keeps = (topic: Topic) => !words || findIn(name(topic), words).length > 0;
  return {
    query,
    setQuery,
    words,
    keeps,
    shown: topics.filter(keeps),
    offered: topics.length > FILTER_FROM || query !== "",
  };
}

/**
 * The icons a topic can take, by category, narrowed to one `category` (null for all) and to the
 * words of `query`. `none` holds once the words find no icon.
 */
export function useTopicIcons(query: string, category: string | null) {
  const { orpc } = useApi();
  const language = useLanguage();
  // The set changes only with the server's version.
  const list = useQuery({
    ...orpc.topics.icons.queryOptions({ input: { language } }),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const words = useDeferredValue(query.trim());
  const shown = useMemo(
    () =>
      (list.data ?? []).flatMap((each): IconList => {
        if (category !== null && each.id !== category) return [];
        if (!words) return [each];
        const icons = each.icons.filter((icon) => findIn(icon.words, words).length > 0);
        return icons.length ? [{ ...each, icons }] : [];
      }),
    [list.data, category, words],
  );
  return { list, shown, words, none: words !== "" && list.isSuccess && shown.length === 0 };
}
