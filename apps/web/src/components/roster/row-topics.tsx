import type { Topic } from "@novogent/api/schemas/topics";
import { topicsWaiting } from "@novogent/core";
import {
  usePinOrder,
  useStartingTopic,
  useTopicFilter,
  useTopicName,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Ellipsis } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useBotRights } from "@/components/bot-page/rights";
import { deferPopup } from "@/components/deferred-popup";
import { useShell } from "@/components/shell/shell-context";
import { TopicFilter } from "@/components/topics/filter";
import { TopicDrag, useTopicSort } from "@/components/topics/order";
import { PinMark, RailStop, SharedMark, stopOf } from "@/components/topics/rail";
import { TopicRenameField } from "@/components/topics/rename-field";
import { useKeeps, useOpenTopic, useStartTopic } from "@/components/topics/use-topics";

import { useLongPress } from "./use-long-press";
import { useRosterWords } from "./words";

const SHOWN = 3;
/** What the first press for more shows, and what each one after it adds. */
const OPENED = 10;
const STEP = 20;

const TopicMenu = deferPopup("menu", () =>
  import("@/components/topics/row-topic-menu-popup").then((module) => module.RowTopicMenuPopup),
);

const ROW = "relative h-11.5 compact:h-9";
/** From 12 px before the Bot's name to 4 px from the row's end, so names and times line up with it. */
const PILL = "absolute inset-y-px start-[calc(var(--words)-0.75rem)] end-1 rounded-lg";
const FOOT =
  "pressable flex h-full items-center rounded-lg px-3 text-footnote font-medium text-ink-2 hover:bg-fill-1 hover:text-ink compact:text-subhead";

/**
 * A Bot's topics under its row: stops on a rail that starts at the Bot's face (`--rail`, `--words`
 * from the row), the first three with the open one and the one active last, more on request, a step at a
 * time under a field that finds the others, and a new one at the end. A topic opens beside the main chat; its "…", a right click or a held finger
 * renames, pins or archives it.
 */
export function RowTopics({
  id,
  botId,
  botName,
  topics,
}: {
  id: string;
  botId: string;
  botName: string;
  topics: Topic[];
}) {
  const { t } = useTranslation();
  const open = useOpenTopic();
  const start = useStartTopic(botId);
  const starting = useStartingTopic(botId);
  const talks = useBotRights(botId).may("message");
  const [room, setRoom] = useState(SHOWN);
  const more = room > SHOWN;
  const filter = useTopicFilter(topics);
  const { pins } = usePinOrder(botId);
  const [renaming, setRenaming] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  // However many are pinned, the one active last shows after them.
  const latest = filter.shown.find((topic) => !topic.pinned)?.id;
  const shown = filter.shown.filter(
    (topic, at) => at < room || (!filter.words && (topic.id === open || topic.id === latest)),
  );
  const hidden = filter.shown.length - shown.length;

  // The field takes the focus with it when it goes; the topic it named gets it back.
  const renamed = useRef<string | null>(null);
  useEffect(() => {
    if (renaming) {
      renamed.current = renaming;
      return;
    }
    const topic = renamed.current;
    renamed.current = null;
    if (topic && document.activeElement === document.body)
      list.current?.querySelector<HTMLElement>(`[data-row-topic="${CSS.escape(topic)}"]`)?.focus();
  }, [renaming]);

  return (
    <ul
      ref={list}
      id={id}
      aria-label={t("topics.listOf", { name: botName })}
      className="animate-fade pb-1 motion-reduce:animate-none"
    >
      {more && filter.offered ? (
        <li className="relative py-1 ps-[calc(var(--words)-0.75rem)] pe-1">
          <span
            aria-hidden
            className="absolute inset-y-0 start-(--rail) w-0.5 -translate-x-1/2 rtl:translate-x-1/2 bg-line-strong"
          />
          <TopicFilter filter={filter} />
        </li>
      ) : null}
      <TopicDrag botId={botId} shown={shown}>
        {shown.map((topic, index) => (
          <TopicRow
            key={topic.id}
            botId={botId}
            topic={topic}
            index={index}
            current={topic.id === open}
            movable={topic.pinned && pins.length > 1}
            sortable={!filter.words}
            renaming={renaming === topic.id}
            onRename={(on) => setRenaming(on ? topic.id : null)}
          />
        ))}
      </TopicDrag>
      <li className={talks || hidden > 0 || more ? ROW : "hidden"}>
        <RailStop kind={talks ? "new" : "plain"} end />
        <span className={cn(PILL, "flex justify-between")}>
          {talks ? (
            <button
              type="button"
              data-row-new-topic={botId}
              aria-label={t("topics.newWith", { name: botName })}
              aria-busy={starting}
              onClick={start}
              className={cn(FOOT, "gap-1.5")}
            >
              {t("topics.new")}
              {starting ? <Spinner className="size-3.5" /> : null}
            </button>
          ) : null}
          {hidden > 0 || (more && topics.length > SHOWN) ? (
            <button
              type="button"
              data-row-more-topics={botId}
              aria-expanded={more}
              onClick={() => {
                if (hidden > 0) return setRoom(more ? room + STEP : OPENED);
                setRoom(SHOWN);
                filter.setQuery("");
              }}
              className={cn(FOOT, "gap-1 pe-2")}
            >
              {hidden > 0 ? t("topics.showMore", { count: hidden }) : t("topics.showLess")}
              <ChevronDown
                aria-hidden
                strokeWidth={2.4}
                className={cn(
                  "size-3.5 transition-transform duration-150 motion-reduce:transition-none",
                  hidden === 0 && "rotate-180",
                )}
              />
            </button>
          ) : null}
        </span>
      </li>
    </ul>
  );
}

function TopicRow({
  botId,
  topic,
  index,
  current,
  movable,
  sortable,
  renaming,
  onRename,
}: {
  botId: string;
  topic: Topic;
  index: number;
  current: boolean;
  /** One of several pinned topics, which the person puts in their own order. */
  movable: boolean;
  /** The list is drawn in order, so a place in it can be dropped on. */
  sortable: boolean;
  renaming: boolean;
  onRename: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { roster } = useShell();
  const label = useTopicName()(topic);
  const keeps = useKeeps()(topic);
  const offers = keeps || movable;
  const sort = useTopicSort<HTMLLIElement>(topic, index, movable && sortable);
  const [menu, setMenu] = useState(false);
  const press = useLongPress(() => {
    if (offers) setMenu(true);
  });
  const stop = <RailStop kind={stopOf(topic, current)} icon={topic.icon} />;
  if (renaming)
    return (
      <li ref={sort.ref} className={ROW}>
        {stop}
        <span className={cn(PILL, "flex items-center pe-1")}>
          <TopicRenameField
            botId={botId}
            topic={topic}
            onDone={() => onRename(false)}
            className="h-9 bg-elevated px-3 text-body ring-1 ring-ink-3 compact:h-7.5"
          />
        </span>
      </li>
    );
  const time = topicsWaiting(roster.rows, botId).has(topic.id)
    ? t("roster.filter.waitingForYou")
    : topic.running
      ? t("topics.working")
      : topic.at
        ? words.time(topic.at, roster.now)
        : null;
  return (
    <li
      ref={sort.ref}
      onClickCapture={sort.onClickCapture}
      className={cn(ROW, "group/topic", sort.isDragging && "rounded-lg bg-elevated shadow-float")}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (offers) setMenu(true);
      }}
    >
      {stop}
      <Link
        to="/bots/$botId"
        params={{ botId }}
        search={{ topic: topic.id }}
        ref={sort.handleRef}
        data-row-topic={topic.id}
        aria-current={current ? "page" : undefined}
        title={label}
        onDoubleClick={() => {
          if (keeps) onRename(true);
        }}
        {...press}
        className={cn(
          PILL,
          "flex items-center gap-2 ps-3 pe-2 text-subhead text-ink transition-colors duration-100 select-none [-webkit-touch-callout:none] focus-visible:-outline-offset-2 compact:text-body",
          current
            ? "bg-lifted font-medium pointer-fine:pe-9"
            : "active:bg-fill-2 pointer-fine:group-hover/topic:bg-fill-1",
          menu && !current && "bg-fill-1",
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="truncate">{label}</span>
          <PinMark topic={topic} />
          <SharedMark topic={topic} />
        </span>
        {time ? (
          <span
            className={cn(
              "flex-none text-caption font-normal text-ink-2 tabular-nums compact:text-footnote",
              !current &&
                "pointer-fine:group-focus-within/topic:opacity-0 pointer-fine:group-hover/topic:opacity-0 pointer-fine:group-has-data-popup-open/topic:opacity-0",
              !current && menu && "pointer-fine:opacity-0",
            )}
          >
            {time}
          </span>
        ) : null}
      </Link>
      {!offers ? null : (
        <TopicMenu
          botId={botId}
          topic={topic}
          onRename={() => onRename(true)}
          open={menu}
          onOpenChange={setMenu}
          trigger={{
            "aria-label": t("topics.menuFor", { name: label }),
            title: t("topics.menuFor", { name: label }),
            "data-topic-menu": topic.id,
            className: cn(
              "pressable absolute end-1.75 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-ink-2 hover:bg-fill-2 hover:text-ink focus-visible:opacity-100 data-popup-open:bg-fill-2 data-popup-open:text-ink data-popup-open:opacity-100",
              // A finger holds the row instead; the button stays in place only to anchor the menu.
              "pointer-coarse:pointer-events-none pointer-coarse:opacity-0",
              !current &&
                "opacity-0 group-focus-within/topic:opacity-100 group-hover/topic:opacity-100",
            ),
            children: <Ellipsis className="size-4" strokeWidth={2} aria-hidden />,
          }}
        />
      )}
    </li>
  );
}
