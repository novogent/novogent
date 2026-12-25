import { BOT_ACTION_DAYS } from "@novogent/api/schemas/actions";
import type { BotTalk } from "@novogent/api/schemas/between-bots";
import { joinList, useTranslation } from "@novogent/i18n";
import { useInfiniteQuery } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";

/** How often a card a Bot works on is read again: a question may just have been asked. */
const LIVE_MS = 15_000;

/**
 * What Bots asked each other and what came back, newest first: on one card, or lately in everything
 * the reader may open. Hermes keeps the words, so a card's are there as long as its runs are.
 */
export function useBetweenBots(
  botName: NameOfBot,
  { cardId, live = false }: { cardId?: string; live?: boolean } = {},
) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const query = useInfiniteQuery({
    ...orpc.actions.betweenBots.infiniteOptions({
      input: (cursor: string | undefined) => ({
        ...(cardId ? { cardId } : {}),
        ...(cursor ? { cursor } : {}),
      }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    refetchInterval: live ? LIVE_MS : false,
    meta: { ownErrorState: true },
  });
  const pages = query.data?.pages ?? [];
  const unread = [...new Set(pages.flatMap((page) => page.unread))].map(botName);
  return {
    query,
    talks: pages.flatMap((page) => page.talks),
    /** How many days back the company's list goes. */
    days: BOT_ACTION_DAYS,
    unread: unread.length
      ? t("activity.between.unread", { names: joinList(unread, language) })
      : null,
    words: (talk: BotTalk) => {
      const to = joinList(
        talk.to.map(({ name }) => name),
        language,
      );
      return {
        title: t(`activity.between.line.${talk.state}`, { from: botName(talk.botId), to }),
        /** What stands over the answer, or in its place when there is none. */
        answer: talk.reply
          ? talk.state === "failed"
            ? t("activity.between.why")
            : t("activity.between.answer", { name: to })
          : talk.state === "answered"
            ? null
            : t(`activity.between.note.${talk.state}`, { to }),
        card: talk.card ? t("activity.between.forCard", { title: talk.card.title }) : null,
      };
    },
  };
}
