import { topicView } from "@novogent/api/schemas/topic-id";
import type { Topic } from "@novogent/api/schemas/topics";
import { usePinOrder } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  MessageSquareDot,
  Pencil,
  Pin,
  PinOff,
  Shapes,
  Trash2,
} from "lucide-react";

import { MenuItem } from "@/components/shell/menu";
import { useMarkUnread } from "@/components/shell/use-mark-unread";

import { askTopicDelete } from "./delete-target";
import { chooseTopicIcon } from "./icon-target";
import { useKeeps, useTopicActions } from "./use-topics";

/**
 * What a topic's menus offer: marking it as unread and a pinned one's place among the pinned, which
 * are everyone's own, and for whoever keeps the topic its name, icon, pin, archive and delete.
 */
export function TopicMenuItems({
  botId,
  topic,
  onRename,
  onLeave,
}: {
  botId: string;
  topic: Topic;
  onRename: () => void;
  /** Called as the topic is archived or left, for a surface that has to make way. */
  onLeave?: () => void;
}) {
  const { t } = useTranslation();
  const actions = useTopicActions(botId);
  const markUnread = useMarkUnread();
  const keeps = useKeeps()(topic);
  const { pins, place } = usePinOrder(botId);
  const at = topic.pinned ? pins.indexOf(topic.id) : -1;
  const moves =
    at >= 0 && pins.length > 1
      ? [
          {
            action: "topic-up",
            icon: <ArrowUp aria-hidden />,
            to: pins[at - 1],
            label: t("topics.moveUp"),
          },
          {
            action: "topic-down",
            icon: <ArrowDown aria-hidden />,
            to: pins[at + 1],
            label: t("topics.moveDown"),
          },
        ].map(({ action, icon, to, label }) => (
          <MenuItem
            key={action}
            data-action={action}
            icon={icon}
            disabled={to === undefined}
            onClick={() => {
              if (to !== undefined) place(topic.id, to);
            }}
          >
            {label}
          </MenuItem>
        ))
      : null;
  const unread = (
    <MenuItem
      data-action="mark-unread"
      icon={<MessageSquareDot aria-hidden />}
      onClick={() => {
        onLeave?.();
        markUnread(topicView(botId, topic.id));
      }}
    >
      {t("roster.markUnread")}
    </MenuItem>
  );
  if (!keeps)
    return (
      <>
        {unread}
        {moves}
      </>
    );
  return (
    <>
      {unread}
      <MenuItem data-action="rename-topic" icon={<Pencil aria-hidden />} onClick={onRename}>
        {t("topics.rename")}
      </MenuItem>
      <MenuItem
        data-action="topic-icon"
        icon={<Shapes aria-hidden />}
        onClick={() => chooseTopicIcon({ botId, topic })}
      >
        {t("topics.icon")}
      </MenuItem>
      <MenuItem
        data-action="pin-topic"
        icon={topic.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
        onClick={() => void actions.pin(topic)}
      >
        {topic.pinned ? t("topics.unpin") : t("topics.pin")}
      </MenuItem>
      {moves}
      <MenuItem
        data-action="archive-topic"
        icon={<Archive aria-hidden />}
        onClick={() => {
          onLeave?.();
          void actions.archive(topic, true);
        }}
      >
        {t("topics.archive")}
      </MenuItem>
      <MenuItem
        data-action="delete-topic"
        icon={<Trash2 aria-hidden />}
        onClick={() => askTopicDelete({ botId, topic })}
      >
        {t("topics.delete.action")}
      </MenuItem>
    </>
  );
}
