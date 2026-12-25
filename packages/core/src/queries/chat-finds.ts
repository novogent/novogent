import type { AskedMessage } from "@novogent/api/schemas/chat-finds";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";

import { addDays, askedDays, dayStart, mergeFinds } from "../index.ts";
import { useApi } from "./api.ts";

const NONE: AskedMessage[] = [];

/** Reads on by itself while what came back holds nothing to show and older messages remain. */
function useReadOn(
  empty: boolean,
  { hasNextPage, isFetching, isError, fetchNextPage }: ReadOn,
): void {
  const next = empty && hasNextPage && !isFetching && !isError;
  useEffect(() => {
    if (next) void fetchNextPage();
  }, [next, fetchNextPage]);
}

interface ReadOn {
  hasNextPage: boolean;
  isFetching: boolean;
  isError: boolean;
  fetchNextPage: () => unknown;
}

/** Looks again when a turn ends, since it added messages. */
function useLookAgain(version: number, refetch: () => unknown): void {
  const seen = useRef(version);
  useEffect(() => {
    if (seen.current === version) return;
    seen.current = version;
    void refetch();
  }, [version, refetch]);
}

/**
 * The person's own messages in a chat under the days they wrote them, newest first and a page at a
 * time, or everyone's in a shared topic. `day` (a `YYYY-MM-DD` key) starts the list at that day.
 */
export function useAskedMessages({
  botId,
  topic,
  everyone,
  day,
  version,
}: {
  botId: string;
  topic: string | null;
  everyone: boolean;
  day: string | null;
  version: number;
}) {
  const { orpc } = useApi();
  const query = useInfiniteQuery({
    ...orpc.bots.asked.infiniteOptions({
      input: (cursor: string | undefined) => ({
        botId,
        topic,
        everyone,
        ...(cursor ? { cursor } : {}),
        ...(day ? { until: dayStart(addDays(day, 1)) } : {}),
      }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.cursor ?? undefined,
    }),
    meta: { ownErrorState: true },
  });
  const messages = useMemo(
    () => query.data?.pages.flatMap((page) => page.messages) ?? NONE,
    [query.data],
  );
  useReadOn(messages.length === 0, query);
  useLookAgain(version, query.refetch);
  return { query, days: useMemo(() => askedDays(messages), [messages]) };
}

/** The files, links and pages of a chat, a page of messages at a time. */
export function useChatFinds({
  botId,
  topic,
  version,
}: {
  botId: string;
  topic: string | null;
  version: number;
}) {
  const { orpc } = useApi();
  const query = useInfiniteQuery({
    ...orpc.bots.finds.infiniteOptions({
      input: (cursor: string | undefined) => ({ botId, topic, ...(cursor ? { cursor } : {}) }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.cursor ?? undefined,
    }),
    meta: { ownErrorState: true },
  });
  const finds = useMemo(() => mergeFinds(query.data?.pages ?? []), [query.data]);
  const empty = Object.values(finds).every((list) => list.length === 0);
  useReadOn(empty, query);
  useLookAgain(version, query.refetch);
  return { query, finds, empty };
}
