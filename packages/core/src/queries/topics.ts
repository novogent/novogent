import type { Topic } from "@novogent/api/schemas/topics";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import type { RosterRow } from "../roster.ts";
import { useApi } from "./api.ts";

/** A Bot's topics as the server lists them, pinned first in the person's order, then the most recent. */
export function useTopics(
  botId: string,
  options: { archived?: boolean; enabled?: boolean; staleTime?: number } = {},
) {
  const { orpc } = useApi();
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
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    (botId: string) =>
      queryClient.invalidateQueries({ queryKey: orpc.topics.list.key({ input: { botId } }) }),
    [orpc, queryClient],
  );
}

/** Another Bot's topics change here through the person's own actions, which refresh them at once. */
const OTHERS_STALE_MS = 5 * 60_000;

const NONE: Topic[] = [];

/** Whether the person opened or closed a Bot's topics, kept while the app lives. */
const chosen = new Map<string, boolean>();

/**
 * The topics a Bot's row shows. They are read once the row was `seen`, because the server asks
 * Hermes for each Bot's, and again when a chat of the Bot's beside its main one starts or ends.
 * `opens` is whether they stand open until the person says otherwise.
 */
export function useRowTopicList(
  row: RosterRow,
  { seen, opens }: { seen: boolean; opens: boolean },
) {
  const refresh = useRefreshTopics();
  const [choice, setChoice] = useState(() => chosen.get(row.id) ?? null);
  const reachable = row.face !== "offline";
  const allowed = row.can.message || row.can.share;
  const topics = useTopics(row.id, {
    enabled: seen && reachable && allowed,
    ...(opens ? {} : { staleTime: OTHERS_STALE_MS }),
  });
  const chats = row.now.work.filter((work) => work.kind === "chat");
  const atWork = reachable ? JSON.stringify(chats.map((work) => work.title)) : null;
  const before = useRef(atWork);
  useEffect(() => {
    if (atWork === null || before.current === atWork) return;
    before.current = atWork;
    void refresh(row.id);
  }, [atWork, refresh, row.id]);
  const list = allowed ? (topics.data ?? NONE) : NONE;
  const open = list.length > 0 && (choice ?? opens);
  return {
    list,
    open,
    toggle: () => {
      chosen.set(row.id, !open);
      setChoice(!open);
    },
  };
}
