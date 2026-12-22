import type { Topic } from "@novogent/api/schemas/topics";
import { useTranslation } from "@novogent/i18n";
import { useNavigate } from "@tanstack/react-router";
import { ArchiveRestore, MessagesSquare, Plus, Settings } from "lucide-react";
import { useState } from "react";

import { useBotRights } from "@/components/bot-page/rights";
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

import { SharedMark, StopMark, stopOf, TopicsIcon } from "./rail";
import { TopicRenameField } from "./rename-field";
import { TopicMenuItems } from "./topic-menu";
import { useStartTopic, useTopicActions, useTopicName, useTopics } from "./use-topics";

/**
 * The wide chat header's Topics button: a pill with how many there are and opens a menu: a
 * new topic, what can be done to the open one, the Bot Chat and every topic, the archived ones and
 * the Bot's page; renaming the open topic turns the pill into its title field.
 */
export function TopicsButton({
  botId,
  botName,
  topic: openId,
}: {
  botId: string;
  botName: string;
  /** The topic open, null in the Bot Chat. */
  topic: string | null;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const name = useTopicName();
  const topics = useTopics(botId);
  const startTopic = useStartTopic(botId);
  // Somebody given only conversations with others has no chat of their own here.
  const talks = useBotRights(botId).may("message");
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

  const label =
    count > 0
      ? `${t("topics.label")}, ${t("topics.count", { count })}`
      : `${t("topics.label")}, ${botName}`;
  return (
    <Menu>
      <MenuTrigger
        data-menu="topics"
        aria-label={label}
        title={t("topics.menuFor", { name: botName })}
        className="pressable relative flex h-10 flex-none items-center justify-center gap-2 rounded-full bg-fill-2 ps-3 pe-3.5 text-subhead font-medium text-ink hover:bg-fill-3 data-popup-open:bg-fill-3"
      >
        <TopicsIcon className="size-4.5" />
        <span aria-hidden>{t("topics.label")}</span>
        {/* A space, so the words read on screen stay part of the name. */}{" "}
        {count > 0 ? (
          <span aria-hidden className="font-normal text-ink-2 tabular-nums">
            {count}
          </span>
        ) : null}
      </MenuTrigger>
      <MenuContent align="end" className="max-h-[min(32rem,70dvh)] min-w-60 overflow-y-auto">
        {talks ? (
          <MenuItem data-action="new-topic" icon={<Plus aria-hidden />} onClick={startTopic}>
            {t("topics.new")}
          </MenuItem>
        ) : null}
        {open ? (
          <TopicMenuItems botId={botId} topic={open} onRename={() => setRenaming(true)} />
        ) : null}
        {talks ? (
          <>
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
          </>
        ) : null}
        {list.map((each) => (
          <MenuItem
            key={each.id}
            data-topic={each.id}
            aria-current={each.id === openId ? "page" : undefined}
            icon={
              <span className="grid size-4 flex-none place-items-center">
                <StopMark kind={stopOf(each, each.id === openId)} />
              </span>
            }
            onClick={() => go(each.id)}
            className={each.id === openId ? "font-semibold" : undefined}
          >
            {name(each)}
            <SharedMark topic={each} />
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
