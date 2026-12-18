import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Ellipsis, Hash, Pin } from "lucide-react";
import { useState } from "react";

import { deferPopup } from "@/components/deferred-popup";
import { useShell } from "@/components/shell/shell-context";
import { TopicRenameField } from "@/components/topics/rename-field";
import { useOpenTopic, useTopicName, useTopics } from "@/components/topics/use-topics";

import { useRosterWords } from "./words";

const SHOWN = 3;

const TopicMenu = deferPopup("menu", () =>
  import("@/components/topics/row-topic-menu-popup").then((module) => module.RowTopicMenuPopup),
);

/**
 * The open Bot's topics under its row in the wide frame: the pinned and most recent three, and the
 * rest on request. Each opens the topic beside the Bot Chat, and its "..." menu renames, pins or
 * archives it.
 */
export function RowTopics({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { roster } = useShell();
  const open = useOpenTopic();
  const name = useTopicName();
  const topics = useTopics(botId);
  const [all, setAll] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const list = topics.data ?? [];
  if (list.length === 0) return null;
  const shown = all ? list : list.slice(0, SHOWN);
  return (
    <ul aria-label={t("topics.label")} className="ms-12 me-1 mt-px mb-1.5 space-y-px">
      {shown.map((topic) => {
        const current = topic.id === open;
        const label = name(topic);
        if (renaming === topic.id)
          return (
            <li key={topic.id} className="flex h-8 items-center px-1">
              <TopicRenameField botId={botId} topic={topic} onDone={() => setRenaming(null)} />
            </li>
          );
        return (
          <li key={topic.id} className="group/topic relative">
            <Link
              to="/bots/$botId"
              params={{ botId }}
              search={{ topic: topic.id }}
              data-row-topic={topic.id}
              aria-current={current ? "page" : undefined}
              onDoubleClick={() => setRenaming(topic.id)}
              className="flex h-8 items-center gap-2 rounded-md ps-2 pe-8 text-footnote text-ink-2 transition-colors duration-100 hover:bg-fill-1 hover:text-ink aria-[current=page]:bg-fill-2 aria-[current=page]:font-medium aria-[current=page]:text-ink"
            >
              {topic.pinned ? (
                <Pin className="size-3.5 flex-none" strokeWidth={2} aria-hidden />
              ) : (
                <Hash className="size-3.5 flex-none" strokeWidth={2} aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate">{label}</span>
              {topic.running ? (
                <span
                  aria-label={t("topics.working")}
                  className="size-1.5 flex-none animate-pulse rounded-full bg-accent"
                />
              ) : topic.at ? (
                <span
                  className={cn(
                    "flex-none text-caption tabular-nums group-hover/topic:invisible group-focus-within/topic:invisible",
                    // ink-3 falls under 4.5:1 on the open topic's fill over the open Bot's colour.
                    current ? "text-ink-2" : "text-ink-3",
                    menuFor === topic.id && "invisible",
                  )}
                >
                  {words.time(topic.at, roster.now)}
                </span>
              ) : null}
            </Link>
            <span className="absolute inset-y-0 end-0 flex items-center pe-1">
              <TopicMenu
                botId={botId}
                topic={topic}
                onRename={() => setRenaming(topic.id)}
                open={menuFor === topic.id}
                onOpenChange={(next) => setMenuFor(next ? topic.id : null)}
                trigger={{
                  "aria-label": t("topics.menuFor", { name: label }),
                  title: t("topics.menuFor", { name: label }),
                  "data-topic-menu": topic.id,
                  className: cn(
                    "pressable grid size-6 place-items-center rounded-md text-ink-2 hover:bg-fill-3 hover:text-ink focus-visible:opacity-100 data-popup-open:bg-fill-3 data-popup-open:opacity-100 pointer-coarse:opacity-100",
                    !current && menuFor !== topic.id && "opacity-0 group-hover/topic:opacity-100",
                  ),
                  children: <Ellipsis className="size-4" strokeWidth={2} aria-hidden />,
                }}
              />
            </span>
          </li>
        );
      })}
      {list.length > SHOWN ? (
        <li>
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="flex h-7 items-center rounded-md px-2 text-caption font-medium text-ink-2 hover:text-ink"
          >
            {all ? t("topics.showLess") : t("topics.showMore", { count: list.length - SHOWN })}
          </button>
        </li>
      ) : null}
    </ul>
  );
}
