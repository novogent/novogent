import type { Topic } from "@novogent/api/schemas/topics";
import type { RosterRow } from "@novogent/core";
import { useStartingTopic, useTopicFilter } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { TopicFilter } from "@/components/topics/filter";
import { TopicMenu } from "@/components/topics/topic-menu";
import { RailStop, TopicRow } from "@/components/topics/topic-row";
import { useOpenTopic, useStartTopic } from "@/components/topics/use-topics";

const SHOWN = 3;
/** What the first press for more shows, and what each one after it adds. */
const OPENED = 10;
const STEP = 20;

const FOOT = "min-h-11 flex-row items-center rounded-lg px-3 active:bg-fill-2";

/**
 * A Bot's topics under its row: stops on a rail that starts at the Bot's face, the first three with
 * the open one and the one active last, more on request, a step at a time under a field that finds
 * the others, and a new one at the end.
 */
export function RowTopics({ row, topics }: { row: RosterRow; topics: Topic[] }) {
  const { t } = useTranslation();
  const open = useOpenTopic();
  const start = useStartTopic(row.id);
  const starting = useStartingTopic(row.id);
  const [menu, setMenu] = useState<Topic | null>(null);
  const [room, setRoom] = useState(SHOWN);
  const more = room > SHOWN;
  const filter = useTopicFilter(topics);
  const talks = row.can.message;
  // However many are pinned, the one active last shows after them.
  const latest = filter.shown.find((topic) => !topic.pinned)?.id;
  const shown = filter.shown.filter(
    (topic, at) => at < room || (!filter.words && (topic.id === open || topic.id === latest)),
  );
  const hidden = filter.shown.length - shown.length;
  const foot = hidden > 0 || (more && topics.length > SHOWN);
  return (
    <View className="pb-1">
      {more && filter.offered ? (
        <View className="py-1 ps-14 pe-1">
          <View className="absolute inset-y-0 start-8.25 w-0.5 bg-line-strong" />
          <TopicFilter filter={filter} />
        </View>
      ) : null}
      {shown.map((topic) => (
        <TopicRow key={topic.id} botId={row.id} topic={topic} onMenu={() => setMenu(topic)} />
      ))}
      {talks || foot ? (
        <View className="min-h-11.5 flex-row items-center justify-between ps-14 pe-1">
          <RailStop kind={talks ? "new" : "plain"} end />
          {talks ? (
            <Pressable
              testID={`new-topic-${row.id}`}
              accessibilityRole="button"
              accessibilityLabel={t("topics.newWith", { name: row.bot.name })}
              accessibilityState={{ busy: starting }}
              onPress={start}
              className={`${FOOT} gap-1.5`}
            >
              <Text size="footnote" tone="ink-2" strong>
                {t("topics.new")}
              </Text>
              {starting ? <ActivityIndicator size="small" /> : null}
            </Pressable>
          ) : (
            <View />
          )}
          {foot ? (
            <Pressable
              testID={`more-topics-${row.id}`}
              accessibilityRole="button"
              accessibilityState={{ expanded: more }}
              onPress={() => {
                if (hidden > 0) return setRoom(more ? room + STEP : OPENED);
                setRoom(SHOWN);
                filter.setQuery("");
              }}
              className={`${FOOT} gap-1 pe-2`}
            >
              <Text size="footnote" tone="ink-2" strong className="tabular-nums">
                {hidden > 0 ? t("topics.showMore", { count: hidden }) : t("topics.showLess")}
              </Text>
              <Icon icon={hidden > 0 ? ChevronDown : ChevronUp} size={14} tone="ink-2" />
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {menu ? <TopicMenu botId={row.id} topic={menu} onClose={() => setMenu(null)} /> : null}
    </View>
  );
}
