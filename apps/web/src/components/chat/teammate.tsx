import type { BoardEvent } from "@novogent/api/schemas/chat";
import { cardStatusSchema } from "@novogent/api/schemas/board";
import { messageClock, type TimelineEntry } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ListTodo } from "lucide-react";
import { memo } from "react";

import { BotFace } from "@/components/bot-face";
import { orpc } from "@/utils/orpc";

import { Markdown } from "./markdown";

type Teammate = Extract<TimelineEntry, { kind: "teammate" }>;
type Wake = Extract<TimelineEntry, { kind: "wake" }>;

/** Another Bot of the company by its id: its name and colour from the roster, its id while unknown. */
function useBotOf(botId: string | undefined): { name: string | undefined; hue: number } {
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const bot = botId ? bots.data?.find((each) => each.id === botId) : undefined;
  return { name: bot?.name ?? botId, hue: hueForBot(bot ?? { id: botId ?? "" }) };
}

/** A teammate's message to this Bot: the sender's face and name in its colour, then its words. */
export const TeammateMessage = memo(function TeammateMessage({
  entry,
  dimmed,
}: {
  entry: Teammate;
  dimmed: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { name, hue } = useBotOf(entry.bot);
  return (
    <div
      data-entry={entry.id}
      data-role="teammate"
      data-teammate={entry.bot}
      data-row={entry.rowId ?? undefined}
      className={cn("flex flex-col gap-2 transition-opacity", dimmed && "opacity-40")}
    >
      <p className="flex min-w-0 items-center gap-2">
        <BotFace botId={entry.bot} hue={hue} size={24} />
        <span className="min-w-0 truncate text-subhead font-semibold text-accent">
          {name ?? entry.bot}
        </span>
        <span className="flex-none text-caption text-ink-2">
          {t("chat.teammate.role")}
          {entry.at !== null ? ` · ${messageClock(entry.at, i18n.language)}` : null}
        </span>
      </p>
      <div data-find={entry.id} className="w-fit max-w-full rounded-xl bg-accent-soft px-4 py-3">
        <Markdown text={entry.text} at={entry.at} />
      </div>
    </div>
  );
});

/** Above a reply to a teammate: whom it answers, so team traffic reads apart from the person's. */
export function ReplyTo({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { name, hue } = useBotOf(botId);
  return (
    <p data-reply-to={botId} className="flex items-center gap-1.5 text-caption text-ink-2">
      <BotFace botId={botId} hue={hue} size={18} />
      <span className="min-w-0 truncate">{t("chat.teammate.to", { name: name ?? botId })}</span>
    </p>
  );
}

function BoardLine({ event }: { event: BoardEvent }) {
  const { t } = useTranslation();
  const bot = useBotOf(event.bot);
  const name = bot.name ?? t("chat.board.someone");
  let sentence: string;
  if (event.kind === "moved") {
    const status = cardStatusSchema.safeParse(event.detail);
    const column = status.success ? t(`board.columns.${status.data}`) : (event.detail ?? "");
    sentence = event.bot
      ? t("chat.board.moved", { name, column })
      : t("chat.board.movedNobody", { column });
  } else {
    sentence = t(`chat.board.${event.kind}`, { name });
  }
  // A finished task names its title; a stuck or failed one says why, with the rest on hover.
  const note = event.kind === "moved" ? undefined : (event.title ?? event.detail);
  return (
    <li className="flex max-w-full justify-center">
      <Link
        to="/board/$cardId"
        params={{ cardId: event.card }}
        data-board={event.kind}
        title={event.detail}
        className="flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-full px-3 text-footnote text-ink-2 transition-colors duration-100 hover:bg-fill-1 hover:text-ink"
      >
        {event.bot ? (
          <BotFace botId={event.bot} hue={bot.hue} size={18} />
        ) : (
          <ListTodo aria-hidden className="size-3.5 flex-none" />
        )}
        <span className="min-w-0 truncate">
          {sentence}
          {note ? ` · ${note}` : null}
        </span>
      </Link>
    </li>
  );
}

/** What the board told the Bot about its tasks: one quiet line a task, each opening the task. */
export function BoardEvents({ entry, dimmed }: { entry: Wake; dimmed: boolean }) {
  return (
    <ul
      data-entry={entry.id}
      data-wake="board"
      className={cn("flex flex-col gap-0.5 transition-opacity", dimmed && "opacity-40")}
    >
      {(entry.board ?? []).map((event, index) => (
        <BoardLine key={`${event.card}-${index}`} event={event} />
      ))}
    </ul>
  );
}
