import type { BotTalk } from "@novogent/api/schemas/between-bots";
import { useBetweenBots, useWhen } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";

import { Markdown } from "@/components/chat/markdown";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

import { StillFace } from "./face";

type Words = ReturnType<ReturnType<typeof useBetweenBots>["words"]>;

/** One question: who asked whom and what, with its answer folded until the reader opens it. */
function Talk({
  talk,
  words,
  open = false,
  link = false,
}: {
  talk: BotTalk;
  words: Words;
  open?: boolean;
  /** Names the card it was asked for, which its own page need not. */
  link?: boolean;
}) {
  const when = useWhen();
  return (
    <li data-talk={talk.state}>
      <details open={open} className="group card">
        <summary className="flex min-h-14 cursor-pointer list-none items-start gap-3 rounded-[inherit] px-3.5 py-3 select-none [&::-webkit-details-marker]:hidden">
          <StillFace botId={talk.botId} size={32} />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-3">
              <span className="min-w-0 flex-1 text-subhead font-medium text-pretty break-words compact:text-body">
                {words.title}
              </span>
              <span className="shrink-0 text-caption text-ink-3 tabular-nums compact:text-footnote">
                {when.stamp(talk.at)}
              </span>
            </span>
            <span className="mt-0.5 line-clamp-2 text-footnote break-words text-ink-2 group-open:hidden compact:text-subhead">
              {talk.message}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className="mt-1 size-4 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
            strokeWidth={2}
          />
        </summary>
        <div className="space-y-3 px-3.5 pb-3.5 text-subhead select-text compact:text-body">
          <div data-asked className="rounded-xl bg-fill-1 px-3.5 py-3 break-words">
            <Markdown text={talk.message} />
          </div>
          {words.answer ? <p className="text-footnote text-ink-2">{words.answer}</p> : null}
          {talk.reply ? (
            <div data-answer className="rounded-xl bg-fill-1 px-3.5 py-3 break-words">
              <Markdown text={talk.reply} />
            </div>
          ) : null}
          {link && talk.card ? (
            <Link
              to="/board/$cardId"
              params={{ cardId: talk.card.id }}
              className="flex min-h-11 items-center text-footnote break-words text-ink-2 hover:text-ink compact:min-h-8"
            >
              {words.card}
            </Link>
          ) : null}
        </div>
      </details>
    </li>
  );
}

/** What Bots asked each other while they worked on a card; nothing when they asked nothing. */
export function useCardTalks(cardId: string, live: boolean) {
  const { query, talks, unread, words } = useBetweenBots(useBotNames(), { cardId, live });
  if (!talks.length && !unread && !query.isError) return null;
  return { talks, unread, words, failed: query.isError && talks.length === 0 };
}

export function CardTalks({ talks }: { talks: NonNullable<ReturnType<typeof useCardTalks>> }) {
  const { t } = useTranslation();
  if (talks.failed)
    return <p className="text-footnote text-ink-2">{t("activity.between.loadFailed")}</p>;
  return (
    <>
      {talks.talks.length ? (
        <ul className="space-y-2">
          {talks.talks.map((talk) => (
            <Talk key={talk.id} talk={talk} words={talks.words(talk)} open />
          ))}
        </ul>
      ) : null}
      {talks.unread ? <p className="mt-2 text-footnote text-ink-2">{talks.unread}</p> : null}
    </>
  );
}

/** What the Bots of the company asked each other lately, one line for each question. */
export function BetweenBots() {
  const { t } = useTranslation();
  const { query, talks, days, unread, words } = useBetweenBots(useBotNames());
  if (query.isPending) return <ListSkeleton rows={4} />;
  if (query.isError && talks.length === 0)
    return (
      <LoadError message={t("activity.between.loadFailed")} onRetry={() => void query.refetch()} />
    );
  return (
    <div id="between-bots" className="space-y-3">
      <p className="px-1 text-footnote text-pretty text-ink-2 compact:text-subhead">
        {t("activity.between.intro", { count: days })}
      </p>
      {unread ? <Notice role="status">{unread}</Notice> : null}
      {talks.length === 0 && !query.hasNextPage ? (
        <EmptyState id="between-empty">{t("activity.between.empty")}</EmptyState>
      ) : (
        <ul className="space-y-2">
          {talks.map((talk) => (
            <Talk key={talk.id} talk={talk} words={words(talk)} link />
          ))}
        </ul>
      )}
      {query.hasNextPage ? (
        <div className="flex justify-center">
          <Button onClick={() => void query.fetchNextPage()} busy={query.isFetchingNextPage}>
            {t("activity.between.earlier")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
