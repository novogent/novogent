import type { PanelTab } from "@novogent/core/queries";
import { useTopics } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Menu, type MenuAction } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import {
  AlarmClock,
  Hash,
  ListTodo,
  MessageSquarePlus,
  PanelBottom,
  Plus,
  Users,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { NewRoutineSheet } from "@/components/routines/new-routine-sheet";
import { useShell } from "@/components/shell/shell-context";
import { TopicsSheet } from "@/components/topics/topics-sheet";
import { useGoToTopic, useStartTopic } from "@/components/topics/use-topics";
import { go } from "@/lib/go";

/**
 * The chat's bar under its message box, icons alone: the Bot's face for the main chat, its topics
 * with how many there are, its routines, the chat's panel, and what can be started with the Bot. It
 * leaves its room to the open keyboard.
 */
export function ChatBar({
  botId,
  botName,
  hue,
  topic: openId,
  onPanel,
}: {
  botId: string;
  botName: string;
  hue: number;
  /** The topic open, null in the main chat. */
  topic: string | null;
  onPanel: (tab: PanelTab) => void;
}) {
  const { t, i18n } = useTranslation();
  const { giveTask } = useShell();
  const { may } = useBotRights(botId);
  const startTopic = useStartTopic(botId);
  const show = useGoToTopic(botId);
  const list = useTopics(botId).data ?? [];
  const [open, setOpen] = useState<"topics" | "add" | "routine" | null>(null);
  const close = () => setOpen(null);
  // Somebody given only conversations with others has no chat of their own here.
  const talks = may("message");
  const assigns = may("assign");
  const shares = may("share");
  const count = list.length;
  const running = list.filter((each) => each.running && each.id !== openId).length;
  const starts: MenuAction[] = [
    ...(talks ? [{ label: t("topics.new"), icon: MessageSquarePlus, onPress: startTopic }] : []),
    ...(assigns
      ? [
          {
            label: t("routines.newRoutine"),
            icon: AlarmClock,
            onPress: () => setOpen("routine"),
          },
          { label: t("shell.give.title"), icon: ListTodo, onPress: () => giveTask(botId) },
        ]
      : []),
    ...(shares
      ? [
          {
            label: t("groups.newGroup"),
            icon: Users,
            onPress: () => go(`/groups/new?bots=${encodeURIComponent(botId)}`),
          },
        ]
      : []),
  ];
  return (
    <>
      <View
        testID="chat-bar"
        accessibilityLabel={t("chat.bar.label", { name: botName })}
        className="flex-row"
      >
        {talks ? (
          <Item
            item="main"
            label={t("topics.main")}
            current={openId === null}
            onPress={() => show(null)}
          >
            <BotFace botId={botId} hue={hue} size={28} state="idle" />
          </Item>
        ) : null}
        <Item
          item="topics"
          label={joinList(
            [
              t("topics.label"),
              ...(count > 0 ? [t("topics.count", { count })] : []),
              ...(running > 0 ? [t("topics.running", { count: running })] : []),
            ],
            i18n.language,
          )}
          current={openId !== null}
          onPress={() => setOpen("topics")}
        >
          <Icon icon={Hash} size={22} tone={openId === null ? "ink-2" : "ink"} />
          {count > 0 ? (
            <View className="absolute start-1/2 top-0.5 ms-1.5 min-w-4.5 items-center rounded-full bg-accent px-1">
              <Text
                size="caption"
                tone="accent-ink"
                strong
                maxFontSizeMultiplier={1.2}
                className="tabular-nums"
              >
                {String(count)}
              </Text>
            </View>
          ) : null}
          {running > 0 ? (
            <View
              testID="topics-running"
              className="absolute bottom-1.5 end-1/2 me-2 size-2.5 rounded-full bg-success"
            />
          ) : null}
        </Item>
        {assigns ? (
          <Item
            item="routines"
            label={t("chat.panel.routines")}
            onPress={() => onPanel("routines")}
          >
            <Icon icon={AlarmClock} size={22} tone="ink-2" />
          </Item>
        ) : null}
        <Item item="panel" label={t("chat.panel.label")} onPress={() => onPanel("work")}>
          <Icon icon={PanelBottom} size={22} tone="ink-2" />
        </Item>
        {starts.length > 0 ? (
          <Item
            item="add"
            label={t("chat.bar.add", { name: botName })}
            onPress={() => setOpen("add")}
          >
            <View className="size-9 items-center justify-center rounded-full bg-accent">
              <Icon icon={Plus} size={20} tone="accent-ink" />
            </View>
          </Item>
        ) : null}
      </View>
      <TopicsSheet
        botId={botId}
        botName={botName}
        topic={openId}
        open={open === "topics"}
        onOpenChange={(next) => setOpen(next ? "topics" : null)}
        onNew={startTopic}
        onGo={show}
      />
      <Menu
        open={open === "add"}
        onClose={close}
        title={t("chat.bar.add", { name: botName })}
        actions={starts}
      />
      {assigns ? (
        <NewRoutineSheet
          botId={botId}
          botName={botName}
          open={open === "routine"}
          onOpenChange={(next) => setOpen(next ? "routine" : null)}
          // The panel is a sheet too, and iOS opens none while this one leaves.
          onCreated={(routine) => go(`/bots/${botId}/routines/${routine.id}`)}
        />
      ) : null}
    </>
  );
}

/** One place of the bar: the chat it goes to, or the sheet it opens. */
function Item({
  item,
  label,
  current = false,
  onPress,
  children,
}: {
  item: string;
  label: string;
  current?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <View className="flex-1 px-1">
      <Pressable
        testID={`bar-${item}`}
        accessibilityLabel={label}
        accessibilityState={{ selected: current }}
        onPress={onPress}
        className={`min-h-11 items-center justify-center rounded-full ${current ? "bg-fill-2" : ""}`}
      >
        {children}
      </Pressable>
    </View>
  );
}
