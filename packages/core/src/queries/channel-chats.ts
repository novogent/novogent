import type { ChannelPage, ChannelPeer } from "@novogent/api/schemas/channel-chats";
import { useTranslation } from "@novogent/i18n";
import {
  type InfiniteData,
  type UseInfiniteQueryResult,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { channelRows, closedByPlatform, everyChat, platformName } from "../index.ts";
import { useApi } from "./api.ts";
import { useBotOf } from "./bots-page.ts";
import { errorCodeOf } from "./error-key.ts";

/** How often an open conversation asks for new messages; Hermes tells nobody here about them. */
const LIVE_MS = 5_000;
const LIST_MS = 30_000;
const TYPED_MS = 300;
const SEARCH_MIN = 2;

/** What others write leaves the device's memory with the page that showed it. */
const PRIVATE = { gcTime: 0, meta: { ownErrorState: true } } as const;

function useChats(botId: string, live: boolean) {
  const { orpc } = useApi();
  const query = useInfiniteQuery({
    ...orpc.channelChats.list.infiniteOptions({
      input: (from: number) => ({ botId, from }),
      initialPageParam: 0,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    ...PRIVATE,
    refetchInterval: live ? LIST_MS : false,
  });
  const pages = query.data?.pages ?? [];
  const chats = everyChat(pages);
  const closed = closedByPlatform(pages);
  return { query, chats, closed, any: chats.length + closed.length > 0 || query.hasNextPage };
}

/** Whether a Bot's page offers its messaging conversations: only once there is one to see. */
export const useHasChannelChats = (botId: string): boolean => useChats(botId, false).any;

/** The words of a messaging conversation: whom it is with, and what its reader may do. */
export function useChannelWords(botName: string) {
  const { t } = useTranslation();
  return {
    /** The other side as the app names it. */
    name: ({ name, group, platform }: Pick<ChannelPeer, "name" | "group" | "platform">) =>
      name ??
      t(group ? "messaging.chats.group" : "messaging.person.someone", {
        platform: platformName(platform),
      }),
    line: ({ from, text }: { from: "them" | "bot"; text: string }) =>
      from === "bot" ? t("messaging.chats.botSaid", { name: botName, text }) : text,
    closed: ([platform, count]: [string, number]) =>
      t("messaging.chats.closed", { count, platform: platformName(platform) }),
    /** What stands where a message box would: whoever cannot answer in the app only reads. */
    where: ({ mine, link, platform }: Pick<ChannelPeer, "link" | "platform"> & { mine: boolean }) =>
      t(mine || link ? "messaging.chats.answerThere" : "messaging.chats.onlyRead", {
        platform: platformName(platform),
      }),
  };
}

/** A Bot's messaging conversations a page at a time, and the search that reaches them alone. */
export function useChannelChats(botId: string) {
  const { orpc } = useApi();
  const { name } = useBotOf(botId);
  const list = useChats(botId, true);
  const [typed, setTyped] = useState("");
  const [words, setWords] = useState("");
  useEffect(() => {
    const wait = setTimeout(() => setWords(typed.trim()), TYPED_MS);
    return () => clearTimeout(wait);
  }, [typed]);
  const searching = words.length >= SEARCH_MIN && typed.trim().length >= SEARCH_MIN;
  const found = useQuery({
    ...orpc.channelChats.search.queryOptions({ input: { botId, query: words } }),
    ...PRIVATE,
    enabled: searching,
  });
  return { ...list, name, words: useChannelWords(name), typed, setTyped, searching, found };
}

/** One messaging conversation, to read only, with new messages as they come. */
export function useChannelChat(botId: string, chatId: string) {
  const { orpc } = useApi();
  const { name } = useBotOf(botId);
  const query: UseInfiniteQueryResult<InfiniteData<ChannelPage>> = useInfiniteQuery({
    ...orpc.channelChats.read.infiniteOptions({
      input: (cursor: string | undefined) => ({
        botId,
        chat: chatId,
        ...(cursor ? { cursor } : {}),
      }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.cursor ?? undefined,
    }),
    ...PRIVATE,
    refetchInterval: ({ state }) => (over(state.error) ? false : LIVE_MS),
  });
  const pages = query.data?.pages;
  const rows = useMemo(
    () => channelRows((pages ?? []).toReversed().flatMap((page) => page.messages)),
    [pages],
  );
  return {
    query,
    name,
    words: useChannelWords(name),
    chat: pages?.[0]?.chat ?? null,
    rows,
    /** Why there is nothing to read any more, even with messages still in memory. */
    over: over(query.error),
  };
}

/** Hermes deleted the conversation, or it is not this person's to read. */
function over(error: unknown): "gone" | "refused" | null {
  const code = errorCodeOf(error);
  if (code === "GONE") return "gone";
  return code === "FORBIDDEN" || code === "NOT_FOUND" ? "refused" : null;
}
