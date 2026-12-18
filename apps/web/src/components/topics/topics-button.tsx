import type { Topic } from "@novogent/api/schemas/topics";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { ArchiveRestore, Hash, MessagesSquare, Pin, Plus, Settings } from "lucide-react";
import { useState } from "react";

import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@/components/shell/menu";

import { TopicRenameField } from "./rename-field";
import { TopicMenuItems } from "./topic-menu";
import { useStartTopic, useTopicActions, useTopicName, useTopics } from "./use-topics";

/**
 * The chat header's Topics button and its menu: a new topic, what can be done to the open one,
 * the Bot Chat and every topic, the archived ones and the Bot's page. Wide, it is a pill that names
 * the open topic, or says Topics with how many there are; on a phone a round button with the count
 * on its corner. Renaming the open topic turns the pill into its title field.
 */
export function TopicsButton({
  botId,
  botName,
  topic: openId,
  wide,
}: {
  botId: string;
  botName: string;
  /** The topic open, null in the Bot Chat. */
  topic: string | null;
  wide: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const name = useTopicName();
  const topics = useTopics(botId);
  const startTopic = useStartTopic(botId);
  const actions = useTopicActions(botId);
  const [renaming, setRenaming] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const archived = useTopics(botId, { archived: true, enabled: archivedOpen });
  const list = topics.data ?? [];
  const open = openId ? (list.find((each) => each.id === openId) ?? null) : null;
  const count = list.length;
  const go = (id: string | null) =>
    void navigate({ to: "/bots/$botId", params: { botId }, search: id ? { topic: id } : {} });

  if (renaming && open)
    return (
      <span className="flex h-10 w-48 flex-none items-center rounded-full bg-fill-2 px-1.5">
        <TopicRenameField
          botId={botId}
          topic={open}
          onDone={() => setRenaming(false)}
          className="h-7 rounded-full bg-elevated px-3 text-subhead"
        />
      </span>
    );

  const label = open ? name(open) : t("topics.label");
  const Icon = open ? Hash : MessagesSquare;
  return (
    <Menu>
      <MenuTrigger
        data-menu="topics"
        aria-label={
          count > 0 ? `${label}, ${t("topics.count", { count })}` : `${label}, ${botName}`
        }
        title={t("topics.menuFor", { name: botName })}
        className={cn(
          "pressable relative flex flex-none items-center justify-center rounded-full text-ink hover:bg-fill-3 data-popup-open:bg-fill-3",
          wide
            ? "h-10 max-w-56 gap-2 bg-fill-2 ps-3 pe-3.5 text-subhead font-medium"
            : "size-11 bg-elevated shadow-card",
        )}
      >
        <Icon aria-hidden className={wide ? "size-4.5" : "size-5"} strokeWidth={1.85} />
        {wide ? (
          <>
            <span aria-hidden className="min-w-0 truncate">
              {label}
            </span>
            {/* A space, so the words read on screen stay part of the name. */}{" "}
            {!open && count > 0 ? (
              <span aria-hidden className="font-normal text-ink-3 tabular-nums">
                {count}
              </span>
            ) : null}
          </>
        ) : count > 0 ? (
          <span
            aria-hidden
            className="absolute -end-0.5 -top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-ink px-1 text-caption font-medium text-elevated tabular-nums ring-2 ring-bg"
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </MenuTrigger>
      <MenuContent align="end" className="max-h-[min(32rem,70dvh)] min-w-60 overflow-y-auto">
        <MenuItem data-action="new-topic" icon={<Plus aria-hidden />} onClick={startTopic}>
          {t("topics.new")}
        </MenuItem>
        {open ? (
          <TopicMenuItems botId={botId} topic={open} onRename={() => setRenaming(true)} />
        ) : null}
        <MenuSeparator />
        <MenuItem
          data-topic="main"
          aria-current={openId === null ? "page" : undefined}
          icon={<MessagesSquare aria-hidden />}
          onClick={() => go(null)}
          className={openId === null ? "font-semibold" : undefined}
        >
          {t("topics.main")}
        </MenuItem>
        {list.map((each) => (
          <MenuItem
            key={each.id}
            data-topic={each.id}
            aria-current={each.id === openId ? "page" : undefined}
            icon={each.pinned ? <Pin aria-hidden /> : <Hash aria-hidden />}
            onClick={() => go(each.id)}
            className={each.id === openId ? "font-semibold" : undefined}
          >
            {name(each)}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuSub open={archivedOpen} onOpenChange={setArchivedOpen}>
          <MenuSubTrigger data-action="archived-topics">{t("topics.archived")}</MenuSubTrigger>
          <MenuSubContent className="max-h-[min(28rem,60dvh)] overflow-y-auto">
            <Archived
              topics={archived.data ?? null}
              name={name}
              onRestore={(each) =>
                void actions.archive(each, false).then((back) => back && go(each.id))
              }
            />
          </MenuSubContent>
        </MenuSub>
        <MenuSeparator />
        <MenuItem
          data-action="bot-page"
          icon={<Settings aria-hidden />}
          onClick={() => void navigate({ to: "/bots/$botId/about", params: { botId } })}
        >
          {t("chat.openBot")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/** The archived topics once the submenu has read them. */
function Archived({
  topics,
  name,
  onRestore,
}: {
  topics: Topic[] | null;
  name: (topic: Topic) => string;
  onRestore: (topic: Topic) => void;
}) {
  const { t } = useTranslation();
  if (topics === null)
    return <p className="px-3 py-2 text-footnote text-ink-2">{t("common.loading")}</p>;
  if (topics.length === 0)
    return <p className="px-3 py-2 text-footnote text-ink-2">{t("topics.noArchived")}</p>;
  return topics.map((each) => (
    <MenuItem
      key={each.id}
      data-archived-topic={each.id}
      icon={<ArchiveRestore aria-hidden />}
      onClick={() => onRestore(each)}
    >
      {name(each)}
    </MenuItem>
  ));
}
