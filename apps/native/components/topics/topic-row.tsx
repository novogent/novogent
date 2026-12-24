import type { Topic } from "@novogent/api/schemas/topics";
import { topicsWaiting } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { Pin, Plus, Users } from "lucide-react-native";
import type { ReactNode } from "react";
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

/** Half of each mark with the air around it: where the rail stops short of the row's middle. */
const GAP = { open: 11, running: 9, pinned: 10, plain: 8, new: 10, icon: 14 } as const;

/**
 * One row's part of the line that ties a Bot's topics to its face: the line above and below the
 * row's mark, under the face's middle. The last row's line ends at its mark.
 */
export function RailStop({
  kind,
  end = false,
  children,
}: {
  kind: keyof typeof GAP;
  end?: boolean;
  children?: ReactNode;
}) {
  return (
    <View pointerEvents="none" className="absolute inset-y-0 start-5.5 w-6 items-center">
      <View className="w-0.5 flex-1 bg-line-strong" />
      <View className="items-center justify-center" style={{ height: 2 * GAP[kind] }}>
        {children ??
          (kind === "new" ? (
            <Icon icon={Plus} size={14} tone="ink-2" />
          ) : (
            <View className="size-2 rounded-full bg-ink-3" />
          ))}
      </View>
      <View className={`w-0.5 flex-1 ${end ? "" : "bg-line-strong"}`} />
    </View>
  );
}

const stopOf = (topic: Topic, open: boolean) =>
  topic.icon
    ? "icon"
    : open
      ? "open"
      : topic.running
        ? "running"
        : topic.pinned
          ? "pinned"
          : "plain";

/** A Bot's topic on its rail; its press opens it and holding it opens its menu. */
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
    <View className="py-px ps-14 pe-1">
      <RailStop kind={stopOf(topic, open)}>
        <TopicMark topic={topic} open={open} />
      </RailStop>
      <Pressable
        testID={`topic-${topic.id}`}
        accessibilityRole="button"
        accessibilityLabel={[name, shared, time].filter(Boolean).join(", ")}
        accessibilityState={{ selected: open }}
        accessibilityActions={[{ name: "menu", label: t("topics.menuFor", { name }) }]}
        onAccessibilityAction={onMenu}
        onPress={() => show(topic.id)}
        onLongPress={onMenu}
        className={`min-h-11 flex-row items-center gap-2 rounded-lg ps-3 pe-2 active:bg-fill-2 ${open ? "bg-lifted" : ""}`}
      >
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
    </View>
  );
}
