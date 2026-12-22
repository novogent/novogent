import type { Topic } from "@novogent/api/schemas/topics";
import { useTranslation } from "@novogent/i18n";
import { Archive, Pencil, Pin, PinOff } from "lucide-react";

import { MenuItem } from "@/components/shell/menu";

import { useKeeps, useTopicActions } from "./use-topics";

/** Rename, pin or unpin, and archive: what a topic's menus offer whoever keeps it. */
export function TopicMenuItems({
  botId,
  topic,
  onRename,
  onArchive,
}: {
  botId: string;
  topic: Topic;
  onRename: () => void;
  /** Called as the topic is archived, for a surface that has to make way. */
  onArchive?: () => void;
}) {
  const { t } = useTranslation();
  const actions = useTopicActions(botId);
  if (!useKeeps()(topic)) return null;
  return (
    <>
      <MenuItem data-action="rename-topic" icon={<Pencil aria-hidden />} onClick={onRename}>
        {t("topics.rename")}
      </MenuItem>
      <MenuItem
        data-action="pin-topic"
        icon={topic.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
        onClick={() => void actions.pin(topic)}
      >
        {topic.pinned ? t("topics.unpin") : t("topics.pin")}
      </MenuItem>
      <MenuItem
        data-action="archive-topic"
        icon={<Archive aria-hidden />}
        onClick={() => {
          onArchive?.();
          void actions.archive(topic, true);
        }}
      >
        {t("topics.archive")}
      </MenuItem>
    </>
  );
}
