import type { Topic } from "@novogent/api/schemas/topics";
import { topicsWaiting } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArchiveRestore, ChevronDown, Ellipsis, MessagesSquare, Plus, Trash2 } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";

import { useBotRights } from "@/components/bot-page/rights";
import { useChatPlace } from "@/components/chat/pane";
import { deferPopup } from "@/components/deferred-popup";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError } from "@/components/states";

import { TopicFilter } from "./filter";
import { TopicDrag, useTopicSort } from "./order";
import { PinMark, SharedMark, StopMark, stopOf, UnreadMark } from "./rail";
import { TopicRenameField } from "./rename-field";
import { usePinOrder, useTopicFilter, useTopicName, useTopics } from "@novogent/core/queries";
import { useKeeps, useTopicActions } from "./use-topics";

const TopicMenu = deferPopup("menu", () =>
  import("./row-topic-menu-popup").then((module) => module.RowTopicMenuPopup),
);

const row =
  "flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 text-subhead text-ink-2 transition-colors duration-100 hover:bg-fill-1 hover:text-ink focus-visible:-outline-offset-2 aria-[current=page]:bg-fill-2 aria-[current=page]:font-medium aria-[current=page]:text-ink";

/**
 * A Bot's chats in the wide frame, for the header's Topics panel and the side panel's tab: a field
 * once the list is long, a new topic, the main chat, every topic with its "…", and the archived
 * ones to bring back. The arrow keys walk from the field through the chats.
 */
export function TopicsList({
  botId,
  topic,
  onNewTopic,
  onGo,
  filterClass = "pb-2",
}: {
  botId: string;
  /** The topic open, null in the main chat. */
  topic: string | null;
  onNewTopic: () => void;
  /** Goes to a chat no link was pressed for: the field's first match, or one brought back. */
  onGo: (topic: string) => void;
  filterClass?: string;
}) {
  const { t } = useTranslation();
  const place = useChatPlace();
  const topics = useTopics(botId);
  // Somebody given only conversations with others has no chat of their own here.
  const talks = useBotRights(botId).may("message");
  const [showArchived, setShowArchived] = useState(false);
  const archived = useTopics(botId, { archived: true, enabled: showArchived });
  const filter = useTopicFilter(topics.data ?? []);
  const put = archived.data?.filter(filter.keeps);
  const { pins } = usePinOrder(botId);
  const root = useRef<HTMLDivElement>(null);
  const walk = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const stops = [
      ...(root.current?.querySelectorAll<HTMLElement>('input[type="search"], a[data-topic]') ?? []),
    ];
    const at = stops.findIndex((each) => each === event.target);
    const next = stops[at + (event.key === "ArrowDown" ? 1 : -1)];
    if (at < 0 || !next) return;
    event.preventDefault();
    next.focus();
  };
  return (
    <div ref={root} onKeyDown={walk} className="flex flex-col gap-px px-2 pt-1">
      <TopicFilter
        filter={filter}
        onSubmit={() => {
          const [first] = filter.shown;
          if (first && filter.words) onGo(first.id);
        }}
        className={filterClass}
      />
      {talks ? (
        <>
          <button
            type="button"
            data-action="new-topic"
            onClick={onNewTopic}
            className={cn(row, "flex-none font-medium text-accent hover:text-accent")}
          >
            <Plus className="size-4 flex-none" strokeWidth={2} aria-hidden />
            {t("topics.new")}
          </button>
          <Link
            {...place({ botId, topic: null })}
            activeOptions={{ exact: true }}
            data-topic="main"
            aria-current={topic === null ? "page" : undefined}
            className={cn(row, "flex-none")}
          >
            <MessagesSquare className="size-4 flex-none" strokeWidth={1.85} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{t("topics.main")}</span>
          </Link>
        </>
      ) : null}
      {topics.isError ? (
        <LoadError message={t("topics.loadFailed")} onRetry={() => void topics.refetch()} />
      ) : topics.data === undefined ? (
        <ListSkeleton rows={2} />
      ) : null}
      <TopicDrag botId={botId} shown={filter.shown}>
        {filter.shown.map((each, index) => (
          <TopicRow
            key={each.id}
            botId={botId}
            topic={each}
            index={index}
            current={each.id === topic}
            movable={each.pinned && pins.length > 1}
            sortable={!filter.words}
          />
        ))}
      </TopicDrag>
      <Button
        variant="quiet"
        size="sm"
        data-action="archived-topics"
        aria-expanded={showArchived}
        onClick={() => setShowArchived(!showArchived)}
        className="mt-3 gap-1.5 self-start px-2.5"
      >
        {t("topics.archived")}
        <ChevronDown
          className={cn("transition-transform duration-150", showArchived && "rotate-180")}
          strokeWidth={2}
          aria-hidden
        />
      </Button>
      {!showArchived ? null : archived.isError ? (
        <LoadError message={t("topics.loadFailed")} onRetry={() => void archived.refetch()} />
      ) : put === undefined ? (
        <ListSkeleton rows={2} />
      ) : put.length === 0 ? (
        <p className="px-2.5 py-2 text-footnote text-ink-2">
          {filter.words ? t("topics.noneFound", { query: filter.words }) : t("topics.noArchived")}
        </p>
      ) : (
        put.map((each) => (
          <ArchivedRow key={each.id} botId={botId} topic={each} onBack={() => onGo(each.id)} />
        ))
      )}
    </div>
  );
}

function TopicRow({
  botId,
  topic,
  index,
  current,
  movable,
  sortable,
}: {
  botId: string;
  topic: Topic;
  index: number;
  current: boolean;
  /** One of several pinned topics, which the person puts in their own order. */
  movable: boolean;
  /** The whole list is drawn, so a place in it can be dropped on. */
  sortable: boolean;
}) {
  const { t } = useTranslation();
  const place = useChatPlace();
  const words = useRosterWords();
  const label = useTopicName()(topic);
  const sort = useTopicSort<HTMLDivElement>(topic, index, movable && sortable);
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState(false);
  const now = Date.now();
  const { rows } = useShell().roster;
  if (renaming)
    return (
      <span className="flex min-h-10 items-center px-1">
        <TopicRenameField
          botId={botId}
          topic={topic}
          onDone={() => setRenaming(false)}
          className="h-8 px-2.5 text-subhead"
        />
      </span>
    );
  return (
    <div
      ref={sort.ref}
      onClickCapture={sort.onClickCapture}
      className={cn(
        "group/topic relative flex",
        sort.isDragging && "rounded-lg bg-elevated shadow-float",
      )}
      onContextMenu={(event) => {
        event.preventDefault();
        setMenu(true);
      }}
    >
      <Link
        {...place({ botId, topic: topic.id })}
        ref={sort.handleRef}
        data-topic={topic.id}
        aria-current={current ? "page" : undefined}
        title={label}
        className={cn(row, "pointer-coarse:pe-10", menu && "bg-fill-1")}
      >
        <span className="grid size-4 flex-none place-items-center">
          <StopMark kind={stopOf(topic, current)} icon={topic.icon} />
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="truncate">{label}</span>
          <PinMark topic={topic} />
          <SharedMark topic={topic} />
          <UnreadMark botId={botId} topic={topic} />
        </span>
        {topic.running || topic.at ? (
          <span
            className={cn(
              "flex-none text-caption font-normal text-ink-2 tabular-nums",
              "pointer-fine:group-focus-within/topic:opacity-0 pointer-fine:group-hover/topic:opacity-0 pointer-fine:group-has-data-popup-open/topic:opacity-0",
              menu && "pointer-fine:opacity-0",
            )}
          >
            {topicsWaiting(rows, botId).has(topic.id)
              ? t("roster.filter.waitingForYou")
              : topic.running
                ? t("topics.working")
                : words.time(topic.at ?? now, now)}
          </span>
        ) : null}
      </Link>
      <TopicMenu
        botId={botId}
        topic={topic}
        onRename={() => setRenaming(true)}
        open={menu}
        onOpenChange={setMenu}
        trigger={{
          "aria-label": t("topics.menuFor", { name: label }),
          title: t("topics.menuFor", { name: label }),
          "data-topic-menu": topic.id,
          className:
            "pressable absolute end-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-ink-2 hover:bg-fill-2 hover:text-ink data-popup-open:bg-fill-2 data-popup-open:text-ink pointer-fine:opacity-0 pointer-fine:group-focus-within/topic:opacity-100 pointer-fine:group-hover/topic:opacity-100 pointer-fine:data-popup-open:opacity-100",
          children: <Ellipsis className="size-4" strokeWidth={2} aria-hidden />,
        }}
      />
    </div>
  );
}

function ArchivedRow({
  botId,
  topic,
  onBack,
}: {
  botId: string;
  topic: Topic;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const name = useTopicName();
  const actions = useTopicActions(botId);
  const keeps = useKeeps()(topic);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex min-h-10 items-center gap-2.5 px-2.5 text-subhead text-ink-2">
      <span className="flex min-w-0 flex-1 flex-col py-1">
        <span className="truncate">{name(topic)}</span>
        {topic.quiet ? (
          <span data-quiet-topic className="text-caption text-pretty">
            {t("topics.quiet")}
          </span>
        ) : null}
      </span>
      <IconButton
        disabled={busy}
        data-archived-topic={topic.id}
        label={t("topics.restore", { name: name(topic) })}
        size="sm"
        onClick={() => {
          setBusy(true);
          void actions.archive(topic, false).then((back) => {
            setBusy(false);
            if (back) onBack();
          });
        }}
      >
        <ArchiveRestore strokeWidth={1.85} aria-hidden />
      </IconButton>
      {keeps ? (
        <IconButton
          data-delete-topic={topic.id}
          label={t("topics.delete.named", { name: name(topic) })}
          size="sm"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void actions.remove(topic).finally(() => setBusy(false));
          }}
        >
          <Trash2 strokeWidth={1.85} aria-hidden />
        </IconButton>
      ) : null}
    </div>
  );
}
