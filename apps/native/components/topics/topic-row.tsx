import type { Topic } from "@novogent/api/schemas/topics";
import { topicsWaiting } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { Pin, Users } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { AppIcon } from "@/components/app-icon";
import { useRosterWords } from "@/components/roster/row";
import { useShell } from "@/components/shell/shell-context";

import { useGoToTopic, useOpenTopic, useTopicName } from "./use-topics";

/** A topic's mark: its icon, else a pin, a green dot while it works, lime while it is open. */
export function TopicMark({ topic, open }: { topic: Topic; open: boolean }) {
  if (topic.icon)
    return (
      <View
        className={`size-6 items-center justify-center rounded-full ${open ? "bg-highlight" : ""}`}
      >
        <AppIcon
          mask={topic.icon.mask}
          size={16}
          color={open ? "--color-highlight-ink" : "--color-ink-2"}
        />
        {topic.running ? (
          <View className="absolute end-0 bottom-0 size-2 rounded-full bg-success" />
        ) : null}
      </View>
    );
  return (
    <View className="size-6 items-center justify-center">
      {open ? (
        <View className="size-4 rounded-full border-2 border-highlight-edge bg-highlight" />
      ) : topic.running ? (
        <View className="size-2.5 rounded-full bg-success" />
      ) : topic.pinned ? (
        <Icon icon={Pin} size={14} tone="ink-2" />
      ) : (
        <View className="size-2 rounded-full bg-ink-3" />
      )}
    </View>
  );
}

/** One of a Bot's topics in a list; its press opens it and holding it opens its menu. */
export function TopicRow({
  botId,
  topic,
  onMenu,
}: {
  botId: string;
  topic: Topic;
  onMenu: () => void;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { roster, selectedId } = useShell();
  const at = useOpenTopic();
  const show = useGoToTopic(botId);
  const open = selectedId === botId && at === topic.id;
  const name = useTopicName()(topic);
  const time = topicsWaiting(roster.rows, botId).has(topic.id)
    ? t("roster.filter.waitingForYou")
    : topic.running
      ? t("topics.working")
      : topic.at
        ? words.time(topic.at, roster.now)
        : null;
  const shared = topic.audience
    ? t("topics.shared", { count: topic.audience.people.length })
    : null;
  return (
    <Pressable
      testID={`topic-${topic.id}`}
      accessibilityRole="button"
      accessibilityLabel={[name, shared, time].filter(Boolean).join(", ")}
      accessibilityState={{ selected: open }}
      accessibilityActions={[{ name: "menu", label: t("topics.menuFor", { name }) }]}
      onAccessibilityAction={onMenu}
      onPress={() => show(topic.id)}
      onLongPress={onMenu}
      className={`min-h-11 flex-row items-center gap-2 rounded-lg px-2 active:bg-fill-2 ${open ? "bg-elevated" : ""}`}
    >
      <TopicMark topic={topic} open={open} />
      <Text size="subhead" strong={open} numberOfLines={1} className="shrink">
        {name}
      </Text>
      {topic.pinned && topic.icon ? <Icon icon={Pin} size={12} tone="ink-2" /> : null}
      {topic.audience ? <Icon icon={Users} size={14} tone="ink-2" /> : null}
      <View className="flex-1" />
      {time ? (
        <Text size="caption" tone="ink-2" className="tabular-nums">
          {time}
        </Text>
      ) : null}
    </Pressable>
  );
}
