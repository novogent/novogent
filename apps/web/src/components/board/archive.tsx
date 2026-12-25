import type { CardView } from "@novogent/api/schemas/board";
import {
  useArchivedCards,
  useCardNote,
  useKeepCard,
  useMoveCard,
  useWhen,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { SearchField } from "@novogent/ui/components/search-field";
import { Link } from "@tanstack/react-router";
import { Archive, Clock } from "lucide-react";
import { useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";

import { PutOffSheet } from "./card-plan";
import { useBoardBots } from "./live";

/** The tasks put away, searched by their words; each opens its page, where it is brought back. */
export function ArchiveSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [words, setWords] = useState("");
  const archive = useArchivedCards(words);
  const { bots } = useBoardBots();
  const when = useWhen();
  const cards = archive.data?.cards ?? [];
  const more = (archive.data?.total ?? 0) - cards.length;
  return (
    <Sheet
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t("board.archive.title")}
      description={t("board.archive.hint")}
    >
      <div id="board-archive" className="flex min-h-40 flex-col gap-3">
        <SearchField
          name="archive-search"
          label={t("board.archive.search")}
          value={words}
          onChange={setWords}
        />
        {archive.isPending ? (
          <ListSkeleton label={t("common.loading")} rows={3} />
        ) : archive.isError ? (
          <LoadError
            message={t("board.archive.loadError")}
            retry={t("common.retry")}
            onRetry={() => void archive.refetch()}
          />
        ) : cards.length === 0 && words.trim() === "" ? (
          <EmptyState quiet art={<Archive aria-hidden className="size-6 text-accent" />}>
            {t("board.archive.empty")}
          </EmptyState>
        ) : cards.length === 0 ? (
          <p role="status" className="py-6 text-center text-subhead text-ink-2">
            {t("board.search.noMatch", { query: words.trim() })}
          </p>
        ) : (
          <ul className="flex flex-col">
            {cards.map((card) => {
              const bot = bots.find(({ id }) => id === (card.maker ?? card.botId));
              return (
                <li key={card.id}>
                  <Link
                    to="/board/$cardId"
                    params={{ cardId: card.id }}
                    data-archived={card.id}
                    onClick={onClose}
                    className="flex min-h-13 items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-100 hover:bg-fill-1"
                  >
                    {bot ? (
                      <BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />
                    ) : (
                      <Archive aria-hidden className="mx-1 size-5 shrink-0 text-ink-3" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-subhead font-medium break-words">
                        {card.title}
                      </span>
                      <span className="block truncate text-footnote text-ink-2">
                        {card.completedAt
                          ? t("board.finishedAt", { time: when.day(card.completedAt) })
                          : t("board.archive.unfinished")}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {more > 0 ? (
          <p className="px-2 text-footnote text-ink-2">
            {t("board.archive.more", { count: more })}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}

/** A task up next that nobody touched for weeks: it stays, waits for a day or goes away. */
export function Untouched({ card }: { card: CardView }) {
  const { t } = useTranslation();
  const line = useCardNote()(card);
  const kept = useKeepCard(card);
  const { move, pending } = useMoveCard();
  const [putting, setPutting] = useState(false);
  const busy = pending || kept.pending;
  return (
    <Notice id="card-untouched" role="status" className="mt-4" icon={<Clock strokeWidth={2} />}>
      <p>{line}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          variant="primary"
          size="sm"
          data-action="keep-card"
          busy={kept.pending}
          disabled={busy}
          onClick={kept.keep}
        >
          {t("board.untouched.keep")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          data-action="put-off-untouched"
          disabled={busy}
          onClick={() => setPutting(true)}
        >
          {t("board.putOff.set")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          data-action="archive-untouched"
          disabled={busy}
          onClick={() => move(card, "archived")}
        >
          {t("board.card.archive")}
        </Button>
      </div>
      {putting ? (
        <PutOffSheet
          until={null}
          onOpenChange={setPutting}
          onPick={(until) => {
            setPutting(false);
            move(card, "scheduled", { until });
          }}
        />
      ) : null}
    </Notice>
  );
}
