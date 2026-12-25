import type { Topic } from "@novogent/api/schemas/topics";
import { topicsWaiting } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Archive, ArchiveRestore, ChevronDown, Ellipsis, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { Sheet } from "@/components/bot-page/sheet";
import { useChatPlace } from "@/components/chat/pane";
import { useRosterWords } from "@/components/roster/words";
import { Menu, MenuContent, MenuTrigger } from "@/components/shell/menu";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError } from "@/components/states";

import { askTopicDelete } from "./delete-target";
import { TopicFilter } from "./filter";
import { PinMark, RailStop, SharedMark, stopOf } from "./rail";
import { TopicRenameField } from "./rename-field";
import { TopicMenuItems } from "./topic-menu";
import { usePinOrder, useTopicFilter, useTopicName, useTopics } from "@novogent/core/queries";
import { useKeeps, useTopicActions } from "./use-topics";

const ROW = "relative flex h-15.5 items-center";
const LINK =
  "ms-13.5 flex h-14.5 min-w-0 flex-1 items-center gap-2.5 rounded-xl focus-visible:z-1 ps-3 active:bg-fill-2 aria-[current=page]:bg-fill-1";

/**
 * A phone's list of a chat's topics: the main chat with the Bot's face, then every topic with its
 * last reply as stops on one rail, each with its "…", a new one from the head and the archived ones
 * at the foot. A long list has a field over it that narrows both.
 */
export function TopicsSheet({
  botId,
  botName,
  hue,
  topic: openId,
  open,
  onOpenChange,
  onNew,
  onGo,
}: {
  botId: string;
  botName: string;
  hue: number;
  /** The topic open, null in the main chat. */
  topic: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNew: () => void;
  onGo: (topic: string | null) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const topics = useTopics(botId, { enabled: open });
  const archived = useTopics(botId, { archived: true, enabled: open });
  const [showArchived, setShowArchived] = useState(false);
  const keepsTopic = useKeeps();
  const actions = useTopicActions(botId);
  const talks = useBotRights(botId).may("message");
  const name = useTopicName();
  const row = roster.rows.find((each) => each.id === botId);
  const filter = useTopicFilter(topics.data ?? []);
  const { shown: list, setQuery } = filter;
  useEffect(() => {
    if (!open) setQuery("");
  }, [open, setQuery]);
  const put = archived.data?.filter(filter.keeps);
  const close = () => onOpenChange(false);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("topics.label")}
      action={
        talks ? (
          <Button
            data-action="new-topic"
            onClick={() => {
              close();
              onNew();
            }}
          >
            <Plus aria-hidden strokeWidth={2} />
            {t("topics.new")}
          </Button>
        ) : undefined
      }
    >
      <TopicFilter filter={filter} className="pb-3" />
      <ul aria-label={t("topics.listOf", { name: botName })} className="-mx-1 [--rail:2rem]">
        <li className={talks ? ROW : "hidden"}>
          {list.length > 0 ? (
            <span
              aria-hidden
              className="absolute start-(--rail) top-[calc(50%+25px)] bottom-0 w-0.5 -translate-x-1/2 rtl:translate-x-1/2 bg-line-strong"
            />
          ) : null}
          <span aria-hidden className="absolute start-(--rail) top-1/2 -translate-1/2">
            <BotFace botId={botId} hue={hue} size={44} state="idle" />
          </span>
          <TopicLink
            botId={botId}
            topic={null}
            current={openId === null}
            line={row?.subtitle.kind === "message" ? row.subtitle.text : null}
            time={row?.at ?? null}
            onGo={close}
            className="pe-3.5"
          />
        </li>
        {list.map((topic, at) => (
          <TopicRow
            key={topic.id}
            botId={botId}
            topic={topic}
            current={topic.id === openId}
            last={at === list.length - 1}
            onClose={close}
          />
        ))}
      </ul>
      {topics.isError ? (
        <LoadError message={t("topics.loadFailed")} onRetry={() => void topics.refetch()} />
      ) : topics.data === undefined ? (
        <ListSkeleton rows={2} />
      ) : null}
      <button
        type="button"
        data-action="archived-topics"
        aria-expanded={showArchived}
        onClick={() => setShowArchived(!showArchived)}
        className="pressable mt-2 flex h-12 w-full items-center gap-6 rounded-xl ps-5 pe-3 text-start text-body text-ink-2 active:bg-fill-2"
      >
        <Archive aria-hidden className="size-5 flex-none" strokeWidth={1.85} />
        <span className="flex-1">{t("topics.archived")}</span>
        {put?.length ? <span className="tabular-nums">{put.length}</span> : null}
        <ChevronDown
          aria-hidden
          className={cn(
            "size-4 flex-none transition-transform duration-150 motion-reduce:transition-none",
            showArchived && "rotate-180",
          )}
        />
      </button>
      {!showArchived ? null : archived.isError ? (
        <LoadError message={t("topics.loadFailed")} onRetry={() => void archived.refetch()} />
      ) : put === undefined ? (
        <ListSkeleton rows={2} />
      ) : put.length === 0 ? (
        <p className="ps-16 text-footnote text-ink-2">
          {filter.words ? t("topics.noneFound", { query: filter.words }) : t("topics.noArchived")}
        </p>
      ) : (
        <ul aria-label={t("topics.archived")}>
          {put.map((topic) => (
            <li key={topic.id} className="flex h-12 items-center gap-2 ps-16">
              <span className="min-w-0 flex-1 truncate text-body">{name(topic)}</span>
              <IconButton
                data-archived-topic={topic.id}
                label={t("topics.restore", { name: name(topic) })}
                onClick={() =>
                  void actions.archive(topic, false).then((back) => {
                    if (!back) return;
                    close();
                    onGo(topic.id);
                  })
                }
              >
                <ArchiveRestore aria-hidden strokeWidth={1.85} />
              </IconButton>
              {keepsTopic(topic) ? (
                <IconButton
                  data-delete-topic={topic.id}
                  label={t("topics.delete.named", { name: name(topic) })}
                  onClick={() => askTopicDelete({ botId, topic })}
                >
                  <Trash2 aria-hidden strokeWidth={1.85} />
                </IconButton>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function TopicRow({
  botId,
  topic,
  current,
  last,
  onClose,
}: {
  botId: string;
  topic: Topic;
  current: boolean;
  last: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const label = useTopicName()(topic);
  const keeps = useKeeps()(topic);
  const { pins } = usePinOrder(botId);
  const waits = topicsWaiting(useShell().roster.rows, botId).has(topic.id);
  const offers = keeps || (topic.pinned && pins.length > 1);
  const [renaming, setRenaming] = useState(false);
  return (
    <li className={ROW}>
      <RailStop kind={stopOf(topic, current)} icon={topic.icon} end={last} />
      {renaming ? (
        <span className="relative ms-13.5 flex min-w-0 flex-1 pe-3">
          <TopicRenameField
            botId={botId}
            topic={topic}
            onDone={() => setRenaming(false)}
            className="h-11 bg-elevated px-3 text-body ring-1 ring-ink-3"
          />
        </span>
      ) : (
        <>
          <TopicLink
            botId={botId}
            topic={topic}
            current={current}
            line={topic.failed ? t("roster.line.failed") : topic.lastReply}
            time={waits ? "waiting" : topic.running ? "running" : topic.at}
            onGo={onClose}
            className="pe-12"
          />
          {!offers ? null : (
            <Menu>
              <MenuTrigger
                data-topic-menu={topic.id}
                aria-label={t("topics.menuFor", { name: label })}
                className="pressable absolute end-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-ink-2 data-popup-open:bg-fill-2 data-popup-open:text-ink"
              >
                <Ellipsis aria-hidden className="size-4.5" strokeWidth={2} />
              </MenuTrigger>
              <MenuContent align="end">
                {/* The sheet covers the toast that offers Undo, so archiving leaves it. */}
                <TopicMenuItems
                  botId={botId}
                  topic={topic}
                  onRename={() => setRenaming(true)}
                  onArchive={onClose}
                />
              </MenuContent>
            </Menu>
          )}
        </>
      )}
    </li>
  );
}

/** A chat as two lines, its name over what was last said, with when it moved at the end. */
function TopicLink({
  botId,
  topic,
  current,
  line,
  time,
  onGo,
  className,
}: {
  botId: string;
  /** Null for the main chat. */
  topic: Topic | null;
  current: boolean;
  line: string | null;
  time: number | "running" | "waiting" | null;
  onGo: () => void;
  className: string;
}): ReactNode {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { roster } = useShell();
  const name = useTopicName();
  const place = useChatPlace();
  return (
    <Link
      {...place({ botId, topic: topic?.id ?? null })}
      activeOptions={{ exact: true }}
      data-topic={topic?.id ?? "main"}
      aria-current={current ? "page" : undefined}
      onClick={onGo}
      className={cn(LINK, className)}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="flex min-w-0 items-center gap-1.5 text-body leading-5.25 font-medium">
          <span className="truncate">{name(topic)}</span>
          {topic ? <PinMark topic={topic} /> : null}
          {topic ? <SharedMark topic={topic} /> : null}
        </span>
        {line ? <span className="truncate text-footnote text-ink-2">{line}</span> : null}
      </span>
      {time === null ? null : (
        <span className="flex-none text-caption text-ink-2 tabular-nums">
          {time === "waiting"
            ? t("roster.filter.waitingForYou")
            : time === "running"
              ? t("topics.working")
              : words.time(time, roster.now)}
        </span>
      )}
    </Link>
  );
}
