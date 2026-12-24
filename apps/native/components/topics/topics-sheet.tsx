import type { Topic } from "@novogent/api/schemas/topics";
import { topicsWaiting } from "@novogent/core";
import { usePinOrder, useTopicFilter, useTopicName, useTopics } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronUp,
  Ellipsis,
  Pin,
  Plus,
  Trash2,
  Users,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { useRosterWords } from "@/components/roster/row";
import { useShell } from "@/components/shell/shell-context";

import { TopicFilter } from "./filter";
import { TopicMenu } from "./topic-menu";
import { TopicMark } from "./topic-row";
import { useKeeps, useTopicActions } from "./use-topics";

type Asked = { topic: Topic; part: "menu" | "delete" };

/**
 * A chat's topics: the main chat with the Bot's face, then every topic with its last reply as stops
 * on one rail, each with its "…", a new one from the head and the archived ones at the foot. A long
 * list has a field over it that narrows both.
 */
export function TopicsSheet({
  botId,
  botName,
  topic: openId,
  open,
  onOpenChange,
  onNew,
  onGo,
}: {
  botId: string;
  botName: string;
  /** The topic open, null in the main chat. */
  topic: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNew: () => void;
  onGo: (topic: string | null) => void;
}) {
  const { t } = useTranslation();
  const talks = useBotRights(botId).may("message");
  const close = () => onOpenChange(false);
  return (
    <Sheet
      open={open}
      onClose={close}
      title={t("topics.label")}
      action={
        talks ? (
          <Button
            testID="new-topic"
            icon={Plus}
            onPress={() => {
              close();
              onNew();
            }}
          >
            {t("topics.new")}
          </Button>
        ) : undefined
      }
    >
      <Topics
        botId={botId}
        botName={botName}
        openId={openId}
        talks={talks}
        onClose={close}
        onGo={(topic) => {
          close();
          onGo(topic);
        }}
      />
    </Sheet>
  );
}

function Topics({
  botId,
  botName,
  openId,
  talks,
  onClose,
  onGo,
}: {
  botId: string;
  botName: string;
  openId: string | null;
  talks: boolean;
  onClose: () => void;
  onGo: (topic: string | null) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const topics = useTopics(botId);
  const archived = useTopics(botId, { archived: true });
  const [showArchived, setShowArchived] = useState(false);
  const [asked, setAsked] = useState<Asked | null>(null);
  const keeps = useKeeps();
  const name = useTopicName();
  const { pins } = usePinOrder(botId);
  const actions = useTopicActions(botId);
  const row = roster.rows.find((each) => each.id === botId);
  const waits = topicsWaiting(roster.rows, botId);
  const filter = useTopicFilter(topics.data ?? []);
  const put = archived.data?.filter(filter.keeps);
  const list = filter.shown;
  return (
    <View className="gap-2 px-3">
      <TopicFilter
        filter={filter}
        onSubmit={() => {
          const [first] = list;
          if (first && filter.words) onGo(first.id);
        }}
      />
      <View accessibilityRole="list" accessibilityLabel={t("topics.listOf", { name: botName })}>
        {talks ? (
          <Stop
            testID="topic-main"
            mark={<BotFace botId={botId} size={44} state="idle" />}
            above={false}
            below={list.length > 0}
            name={t("topics.main")}
            line={row?.subtitle.kind === "message" ? row.subtitle.text : null}
            time={row?.at ?? null}
            current={openId === null}
            onPress={() => onGo(null)}
          />
        ) : null}
        {list.map((topic, at) => (
          <Stop
            key={topic.id}
            testID={`stop-${topic.id}`}
            mark={<TopicMark topic={topic} open={topic.id === openId} />}
            above={talks || at > 0}
            below={at < list.length - 1}
            name={name(topic)}
            topic={topic}
            line={topic.failed ? t("roster.line.failed") : topic.lastReply}
            time={waits.has(topic.id) ? "waiting" : topic.running ? "running" : topic.at}
            current={topic.id === openId}
            onPress={() => onGo(topic.id)}
            onMenu={
              keeps(topic) || (topic.pinned && pins.length > 1)
                ? () => setAsked({ topic, part: "menu" })
                : undefined
            }
          />
        ))}
      </View>
      {topics.isError ? (
        <LoadError message={t("topics.loadFailed")} onRetry={() => void topics.refetch()} />
      ) : topics.data === undefined ? (
        <ListSkeleton rows={2} />
      ) : null}
      <Pressable
        testID="archived-topics"
        accessibilityRole="button"
        accessibilityLabel={[t("topics.archived"), put?.length || null].filter(Boolean).join(", ")}
        accessibilityState={{ expanded: showArchived }}
        onPress={() => setShowArchived(!showArchived)}
        className="min-h-12 flex-row items-center gap-3 rounded-xl px-3 active:bg-fill-2"
      >
        <View className="w-5 items-center">
          <Icon icon={Archive} tone="ink-2" />
        </View>
        <Text tone="ink-2" className="flex-1">
          {t("topics.archived")}
        </Text>
        {put?.length ? (
          <Text tone="ink-2" className="tabular-nums">
            {put.length}
          </Text>
        ) : null}
        <Icon icon={showArchived ? ChevronUp : ChevronDown} size={16} tone="ink-2" />
      </Pressable>
      {!showArchived ? null : archived.isError ? (
        <LoadError message={t("topics.loadFailed")} onRetry={() => void archived.refetch()} />
      ) : put === undefined ? (
        <ListSkeleton rows={2} />
      ) : put.length === 0 ? (
        <Text size="footnote" tone="ink-2" className="px-11 pb-2">
          {filter.words ? t("topics.noneFound", { query: filter.words }) : t("topics.noArchived")}
        </Text>
      ) : (
        put.map((topic) => (
          <View key={topic.id} className="min-h-12 flex-row items-center gap-1 ps-11">
            <Text numberOfLines={1} className="flex-1">
              {name(topic)}
            </Text>
            <IconButton
              testID={`restore-${topic.id}`}
              icon={ArchiveRestore}
              label={t("topics.restore", { name: name(topic) })}
              onPress={() =>
                void actions.archive(topic, false).then((back) => {
                  if (back) onGo(topic.id);
                })
              }
            />
            {keeps(topic) ? (
              <IconButton
                icon={Trash2}
                label={t("topics.delete.named", { name: name(topic) })}
                onPress={() => setAsked({ topic, part: "delete" })}
              />
            ) : null}
          </View>
        ))
      )}
      {asked ? (
        <TopicMenu
          key={asked.topic.id}
          botId={botId}
          topic={asked.topic}
          start={asked.part}
          onClose={() => setAsked(null)}
          onArchive={onClose}
        />
      ) : null}
    </View>
  );
}

/** One chat on the rail, its name over what was last said, with when it moved at the end. */
function Stop({
  mark,
  above,
  below,
  name,
  topic,
  line,
  time,
  current,
  onPress,
  onMenu,
  testID,
}: {
  mark: ReactNode;
  /** Whether the rail goes on over and under the mark. */
  above: boolean;
  below: boolean;
  name: string;
  topic?: Topic;
  line: string | null;
  time: number | "running" | "waiting" | null;
  current: boolean;
  onPress: () => void;
  onMenu?: (() => void) | undefined;
  testID: string;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { roster } = useShell();
  const when =
    time === null
      ? null
      : time === "waiting"
        ? t("roster.filter.waitingForYou")
        : time === "running"
          ? t("topics.working")
          : words.time(time, roster.now);
  const shared = topic?.audience
    ? t("topics.shared", { count: topic.audience.people.length })
    : null;
  return (
    <View className="flex-row">
      <View className="w-11 items-center">
        <View className={`w-0.5 flex-1 ${above ? "bg-line-strong" : ""}`} />
        {mark}
        <View className={`w-0.5 flex-1 ${below ? "bg-line-strong" : ""}`} />
      </View>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={[name, shared, line, when].filter(Boolean).join(", ")}
        accessibilityState={{ selected: current }}
        accessibilityActions={
          onMenu ? [{ name: "menu", label: t("topics.menuFor", { name }) }] : undefined
        }
        onAccessibilityAction={onMenu}
        onPress={onPress}
        onLongPress={onMenu}
        className={`my-0.5 min-h-14.5 flex-1 flex-row items-center gap-2.5 rounded-xl px-3 py-1.5 active:bg-fill-2 ${
          current ? "bg-fill-1" : ""
        }`}
      >
        <View className="flex-1">
          <View className="flex-row items-center gap-1.5">
            <Text strong numberOfLines={1} className="shrink">
              {name}
            </Text>
            {topic?.pinned && topic.icon ? <Icon icon={Pin} size={12} tone="ink-2" /> : null}
            {topic?.audience ? <Icon icon={Users} size={14} tone="ink-2" /> : null}
          </View>
          {line ? (
            <Text size="footnote" tone="ink-2" numberOfLines={1}>
              {line}
            </Text>
          ) : null}
        </View>
        {when ? (
          <Text size="caption" tone="ink-2" className="tabular-nums">
            {when}
          </Text>
        ) : null}
      </Pressable>
      {onMenu ? (
        <View className="justify-center">
          <IconButton
            testID={`more-${testID}`}
            icon={Ellipsis}
            label={t("topics.menuFor", { name })}
            onPress={onMenu}
          />
        </View>
      ) : null}
    </View>
  );
}
