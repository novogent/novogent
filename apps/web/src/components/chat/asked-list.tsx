import type { AskedMessage } from "@novogent/api/schemas/chat-finds";
import { dayKey, messageClock, readableLine } from "@novogent/core";
import { useAskedMessages, useTimeHeader } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown, MessageSquareText } from "lucide-react";
import { useId, useState } from "react";

import { DateField } from "@/components/date-field";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

import type { ShowMessage } from "./use-show-row";

/**
 * The person's own messages in this chat under the days they wrote them, newest first: a table of
 * contents of a chat that never ends. A press goes to the message, and the headings of a long reply
 * fold out under its question. A date goes back to that day without reading what came after it.
 */
export function AskedList({
  botId,
  topic,
  shared,
  version,
  onShow,
}: {
  botId: string;
  topic: string | null;
  /** Several people write here, so the list can hold everyone's messages. */
  shared: boolean;
  version: number;
  onShow: ShowMessage;
}) {
  const { t } = useTranslation();
  const header = useTimeHeader();
  const labelId = useId();
  const [whose, setWhose] = useState<"mine" | "everyone">("mine");
  const [day, setDay] = useState<string | null>(null);
  const everyone = shared && whose === "everyone";
  const { query, days } = useAskedMessages({ botId, topic, everyone, day, version });
  return (
    <div data-asked className="flex flex-col gap-3 px-3 pt-1 pb-4">
      <div className="flex flex-wrap items-center gap-2 px-1">
        <span id={labelId} className="text-footnote text-ink-2">
          {t("chat.asked.from")}
        </span>
        <DateField
          value={day ?? dayKey(Date.now())}
          labelledBy={labelId}
          onChange={(next) => setDay(next === dayKey(Date.now()) ? null : next)}
        />
        {day ? (
          <Button size="sm" variant="accent" onClick={() => setDay(null)}>
            {t("chat.asked.latest")}
          </Button>
        ) : null}
      </div>
      {shared ? (
        <Segmented
          legend={t("chat.asked.whose")}
          value={whose}
          onChange={setWhose}
          options={[
            { value: "mine", label: t("chat.asked.mine"), name: t("chat.asked.mine") },
            { value: "everyone", label: t("chat.asked.everyone"), name: t("chat.asked.everyone") },
          ]}
        />
      ) : null}
      {query.isError ? (
        <LoadError message={t("chat.asked.failed")} onRetry={() => void query.refetch()} />
      ) : query.isPending || (days.length === 0 && query.hasNextPage) ? (
        <ListSkeleton label={t("common.loading")} rows={5} />
      ) : days.length === 0 ? (
        <EmptyState
          quiet
          art={<MessageSquareText aria-hidden className="size-6 text-accent" />}
          title={t("chat.asked.empty")}
        >
          {t("chat.asked.emptyHint")}
        </EmptyState>
      ) : (
        <>
          {days.map(({ key, at, messages }) => (
            <section key={key} aria-label={at === null ? undefined : header(at, Date.now()).day}>
              {at === null ? null : (
                <h3 className="px-2.5 pb-1 text-caption font-medium text-ink-2">
                  {header(at, Date.now()).day}
                </h3>
              )}
              <ul className="flex flex-col">
                {messages.map((message, index) => (
                  <AskedRow
                    key={`${message.rowId}-${index}`}
                    message={message}
                    named={everyone}
                    onShow={onShow}
                  />
                ))}
              </ul>
            </section>
          ))}
          {query.hasNextPage ? (
            <Button
              className="self-center"
              data-asked-earlier
              busy={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {t("chat.earlier")}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

const row =
  "flex min-h-11 w-full items-center rounded-lg px-2.5 py-1.5 text-start transition-colors duration-100 hover:bg-fill-1";

function AskedRow({
  message: { rowId, text, at, author, file, headings },
  named,
  onShow,
}: {
  message: AskedMessage;
  named: boolean;
  onShow: ShowMessage;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const words = readableLine(text.split("\n").find((line) => line.trim()) ?? "") || text || file;
  // One heading is the reply's title, which leads nowhere the question does not.
  const parts = headings.length > 1 ? headings : [];
  return (
    <li>
      <div className="flex items-center gap-1">
        <button
          type="button"
          data-asked-row={rowId}
          onClick={() => onShow(rowId)}
          className={cn(row, "gap-3")}
        >
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-subhead break-words">{words}</span>
            {named && author ? (
              <span className="block truncate text-caption text-ink-2">{author}</span>
            ) : null}
          </span>
          {at === null ? null : (
            <span className="flex-none text-caption text-ink-2 tabular-nums">
              {messageClock(at * 1000, i18n.language)}
            </span>
          )}
        </button>
        {parts.length ? (
          <IconButton
            size="sm"
            data-asked-headings={rowId}
            aria-expanded={open}
            aria-controls={listId}
            label={t(open ? "chat.asked.hideHeadings" : "chat.asked.headings")}
            onClick={() => setOpen((was) => !was)}
          >
            <ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
          </IconButton>
        ) : null}
      </div>
      {parts.length ? (
        <ul id={listId} hidden={!open} className="ms-4 border-s border-line ps-1.5">
          {parts.map((heading, index) => {
            const title = readableLine(heading.text) || heading.text;
            return (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => onShow(heading.rowId, title)}
                  className={cn(row, "text-footnote text-ink-2 hover:text-ink")}
                >
                  <span className="line-clamp-2 break-words">{title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}
