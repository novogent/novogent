import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, MessagesSquare, Plus } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError } from "@/components/states";
import { SharedMark, StopMark, stopOf } from "@/components/topics/rail";
import { useTopics, NAMELESS_BOT } from "@novogent/core/queries";
import { useStartTopic, useTopicName } from "@/components/topics/use-topics";
import { orpc } from "@/utils/orpc";

import { columnKey, type ChatColumn } from "./columns";

/** Topics listed before "more", so the other Bots stay in reach under a long list. */
const TOPICS_SHOWN = 4;

/**
 * Picks the chat that opens beside the others: with the Bot whose chat asked, a new topic, its main
 * chat or one of its topics; or another Bot's main chat. What is open already is left out.
 */
export function BesideChooser({
  botId,
  columns,
  onClose,
  onPick,
}: {
  /** The Bot whose chat asked; null while closed. */
  botId: string | null;
  columns: readonly ChatColumn[];
  onClose: () => void;
  onPick: (chat: ChatColumn) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={botId !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("chat.beside.title")}
      description={t("chat.beside.subtitle")}
    >
      {botId ? <Choices botId={botId} columns={columns} onClose={onClose} onPick={onPick} /> : null}
    </Sheet>
  );
}

function Choices({
  botId,
  columns,
  onClose,
  onPick,
}: {
  botId: string;
  columns: readonly ChatColumn[];
  onClose: () => void;
  onPick: (chat: ChatColumn) => void;
}) {
  const { t } = useTranslation();
  const { rows } = useShell().roster;
  const bots = useQuery(orpc.bots.list.queryOptions());
  const topics = useTopics(botId);
  const topicName = useTopicName();
  const startTopic = useStartTopic(botId, (topic) => onPick({ botId, topic }));
  const [all, setAll] = useState(false);
  const talks = (id: string) => rows.find((row) => row.id === id)?.can.message !== false;
  const open = new Set(columns.map(columnKey));
  const free = (chat: ChatColumn) => !open.has(columnKey(chat));
  const name = bots.data?.find((bot) => bot.id === botId)?.name ?? NAMELESS_BOT;
  const others = (bots.data ?? []).filter(
    (bot) => bot.id !== botId && talks(bot.id) && free({ botId: bot.id, topic: null }),
  );
  const list = (topics.data ?? []).filter((topic) => free({ botId, topic: topic.id }));
  const shown = all ? list : list.slice(0, TOPICS_SHOWN);
  const more = list.length - shown.length;
  return (
    <div className="flex flex-col gap-5">
      <Group title={name}>
        {talks(botId) ? (
          <Choice
            data-action="beside-new-topic"
            onClick={() => {
              onClose();
              startTopic();
            }}
            art={<Plus aria-hidden className="size-5" strokeWidth={2} />}
          >
            {t("topics.new")}
          </Choice>
        ) : null}
        {talks(botId) && free({ botId, topic: null }) ? (
          <Choice
            data-beside={botId}
            onClick={() => onPick({ botId, topic: null })}
            art={<MessagesSquare aria-hidden className="size-5" strokeWidth={1.85} />}
          >
            {t("topics.main")}
          </Choice>
        ) : null}
        {shown.map((topic) => (
          <Choice
            key={topic.id}
            data-beside-topic={topic.id}
            onClick={() => onPick({ botId, topic: topic.id })}
            art={<StopMark kind={stopOf(topic, false)} icon={topic.icon} />}
            mark={<SharedMark topic={topic} />}
          >
            {topicName(topic)}
          </Choice>
        ))}
      </Group>
      {topics.isError ? (
        <LoadError message={t("topics.loadFailed")} onRetry={() => void topics.refetch()} />
      ) : topics.data === undefined ? (
        <ListSkeleton rows={2} />
      ) : more > 0 ? (
        <Button
          variant="quiet"
          size="sm"
          data-action="beside-more-topics"
          onClick={() => setAll(true)}
          className="-mt-3 self-start"
        >
          {t("topics.showMore", { count: more })}
        </Button>
      ) : null}
      {others.length > 0 ? (
        <Group title={t("chat.beside.others")}>
          {others.map((bot) => (
            <Choice
              key={bot.id}
              data-beside={bot.id}
              onClick={() => onPick({ botId: bot.id, topic: null })}
              face={<BotFace botId={bot.id} hue={hueForBot(bot)} size={40} />}
            >
              {bot.name}
            </Choice>
          ))}
        </Group>
      ) : null}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId}>
      <h3 id={titleId} className="px-4 pb-1.5 text-footnote font-semibold text-ink-2">
        {title}
      </h3>
      <ul className="card overflow-hidden">{children}</ul>
    </section>
  );
}

/** One chat to open: a Bot's face, or an icon on a round ground as large. */
function Choice({
  face,
  art,
  mark,
  children,
  onClick,
  ...data
}: {
  face?: ReactNode;
  art?: ReactNode;
  mark?: ReactNode;
  children: ReactNode;
  onClick: () => void;
  "data-action"?: string;
  "data-beside"?: string;
  "data-beside-topic"?: string;
}) {
  return (
    <li className="not-first:separator-t">
      <button
        type="button"
        {...data}
        onClick={onClick}
        className="pressable flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-start hover:bg-fill-2"
      >
        {face ?? (
          <span className="grid size-10 flex-none place-items-center rounded-full bg-fill-1">
            {art}
          </span>
        )}
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-body font-medium">
          <span className="truncate">{children}</span>
          {mark}
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />
      </button>
    </li>
  );
}
