import type { AskFirstState, ControlTarget, Goal, Loop } from "@novogent/api/schemas/chat";
import type { Thinking } from "@novogent/api/schemas/models";
import {
  useApi,
  useLoopWords,
  useRoutineWords,
  useTopic,
  useTopicName,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Menu } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  Ellipsis,
  Info,
  type LucideIcon,
  Monitor,
  Pause,
  Pin,
  Play,
  Repeat,
  Search,
  Share,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Target,
  X,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { I18nManager, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BotFace, type BotFaceProps } from "@/components/bot-face";
import { ComputerChip } from "@/components/computer/status-chip";
import { back, go } from "@/lib/go";

import { ThinkingSub } from "./thinking-sub";

/** The dot before the Bot's status line: green while it works, amber while it waits for someone. */
const STATUS_DOT: Record<BotFaceState, string> = {
  idle: "bg-ink-3",
  typing: "bg-ink-3",
  listening: "bg-success",
  thinking: "bg-success",
  working: "bg-success",
  speaking: "bg-success",
  waiting: "bg-warning",
  done: "bg-success",
  error: "bg-danger",
  offline: "bg-ink-3",
};

type ControlAction = "pause" | "resume" | "clear";

/**
 * The chat's header: Back, the Bot's face, name and what it is doing (in a topic, the topic's name
 * over the Bot's and what it is doing), the call and the chat menu. Its topics, routines and panel
 * stand in `ChatBar`, under the message box.
 */
export function ChatHeader({
  botId,
  hue,
  name,
  faceState,
  playing,
  status,
  showBack,
  topic,
  goal,
  loop,
  askFirst,
  thinking,
  onControl,
  onAskFirst,
  onChangeModel,
  onFind,
  onPins,
  pinCount,
  onCopy,
  onExport,
  onShare,
  onInfo,
  actions,
}: {
  botId: string;
  hue: number;
  name: string;
  faceState: BotFaceState;
  /** An expression its face plays over its state. */
  playing: BotFaceProps["playing"];
  status: string;
  showBack: boolean;
  /** The topic open, null in the Bot Chat. */
  topic: string | null;
  goal: Goal | null;
  loop: Loop | null;
  askFirst: AskFirstState | null;
  /** The open chat's thinking level, as the chat's info reports it. */
  thinking: Thinking | undefined;
  onControl: (target: ControlTarget, action: ControlAction) => Promise<void>;
  onAskFirst: (on: boolean) => void;
  /** Absent for a person who does not manage the Bot. */
  onChangeModel?: (() => void) | undefined;
  onFind: () => void;
  onPins: () => void;
  /** How many messages the chat has pinned, shown beside its menu item. */
  pinCount: number;
  onCopy: () => void;
  onExport: () => void;
  onShare: () => void;
  onInfo: () => void;
  /** Drawn before the menu: the call button. */
  actions?: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const openTopic = useTopic(botId, topic);
  const topicName = useTopicName();
  const [open, setOpen] = useState<"menu" | "thinking" | null>(null);
  const close = () => setOpen(null);
  const title = openTopic ? topicName(openTopic) : name;
  const line = openTopic ? [name, status].filter(Boolean).join(" · ") : status;
  return (
    <View style={{ paddingTop: insets.top }} className="bg-bg">
      <View className="min-h-14 w-full max-w-2xl flex-row items-center gap-2 self-center px-4">
        {showBack ? (
          <IconButton
            testID="back"
            icon={I18nManager.isRTL ? ArrowRight : ArrowLeft}
            label={t("common.back")}
            variant="raised"
            onPress={() => back("/")}
          />
        ) : null}
        <View className="flex-1">
          <Pressable
            testID="chat-title"
            accessibilityLabel={[title, line].filter(Boolean).join(", ")}
            accessibilityHint={t("chat.openBot")}
            onPress={() => go(`/bots/${botId}/about`)}
            className="min-h-control-md flex-row items-center gap-2.5"
          >
            <BotFace
              botId={botId}
              hue={hue}
              size={40}
              state={faceState}
              playing={playing}
              featured
            />
            <View className="flex-1">
              <Text testID="chat-name" size="subhead" strong numberOfLines={1}>
                {title}
              </Text>
              <View className="flex-row items-center gap-1.5">
                <View className={`size-1.75 rounded-full ${STATUS_DOT[faceState]}`} />
                <Text
                  size="caption"
                  tone="ink-2"
                  numberOfLines={1}
                  accessibilityLiveRegion="polite"
                  className="shrink"
                >
                  {line}
                </Text>
              </View>
            </View>
          </Pressable>
        </View>
        {actions}
        <IconButton
          testID="chat-menu"
          icon={Ellipsis}
          label={t("chat.menu.label")}
          variant="raised"
          onPress={() => setOpen("menu")}
        />
      </View>
      <View className="w-full max-w-2xl flex-row flex-wrap gap-2 self-center px-4">
        <ComputerChip botId={botId} />
        {goal ? <GoalChip goal={goal} onGoal={(action) => onControl("goal", action)} /> : null}
        {loop ? <LoopChip loop={loop} onAction={(action) => onControl("loop", action)} /> : null}
      </View>
      <Menu
        open={open === "menu"}
        onClose={close}
        title={t("chat.menu.label")}
        actions={[
          { label: t("chat.menu.find"), icon: Search, onPress: onFind },
          {
            label: pinCount > 0 ? `${t("chat.menu.pins")} · ${pinCount}` : t("chat.menu.pins"),
            icon: Pin,
            onPress: onPins,
          },
          { label: t("chat.menu.copy"), icon: Copy, onPress: onCopy },
          { label: t("chat.menu.export"), icon: Download, onPress: onExport },
          { label: t("chat.menu.share"), icon: Share, onPress: onShare },
          ...(onChangeModel
            ? [
                {
                  label: `${t("chat.tools.thinking")} · ${t(`models.levels.${thinking ?? "auto"}`)}`,
                  icon: Sparkles,
                  onPress: () => setOpen("thinking"),
                },
              ]
            : []),
          {
            label: t("chat.tools.computer", { name }),
            icon: Monitor,
            onPress: () => go(`/bots/${botId}/computer`),
          },
          ...(askFirst === "on"
            ? [
                {
                  label: t("asks.stopAsking.action"),
                  icon: ShieldOff,
                  onPress: () => onAskFirst(false),
                },
              ]
            : askFirst === "off"
              ? [
                  {
                    label: t("asks.stopAsking.resume"),
                    icon: ShieldCheck,
                    onPress: () => onAskFirst(true),
                  },
                ]
              : []),
          { label: t("chat.menu.info"), icon: Info, onPress: onInfo },
        ]}
      />
      {onChangeModel ? (
        <ThinkingSub
          botId={botId}
          name={name}
          thinking={thinking}
          open={open === "thinking"}
          onClose={close}
          onChangeModel={onChangeModel}
        />
      ) : null}
    </View>
  );
}

/** A chip under the header that opens what it stands for in a sheet, with what can be done to it. */
function ControlChip({
  id,
  icon,
  label,
  lines,
  actions,
  failed,
  onAction,
}: {
  id: string;
  icon: LucideIcon;
  label: string;
  /** What the sheet says: the first line is its title. */
  lines: readonly (string | null)[];
  actions: readonly { action: ControlAction; icon: LucideIcon; label: string }[];
  /** What a refused action says. */
  failed: string;
  onAction: (action: ControlAction) => Promise<void>;
}) {
  const { tell } = useApi();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = (action: ControlAction) => {
    setBusy(true);
    setOpen(false);
    onAction(action)
      .catch(() => tell({ tone: "error", text: failed }))
      .finally(() => setBusy(false));
  };
  const [title, ...rest] = lines;
  return (
    <>
      <Pressable
        testID={`chip-${id}`}
        accessibilityLabel={label}
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        onPress={() => setOpen(true)}
        className="mb-1.5 min-h-11 max-w-full flex-row items-center gap-1.5 rounded-full bg-fill-1 px-3"
      >
        <Icon icon={icon} size={14} />
        <Text size="footnote" numberOfLines={1} className="shrink">
          {label}
        </Text>
      </Pressable>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={title ?? label}
        footer={
          <View className="gap-2">
            {actions.map((each) => (
              <Button
                key={each.action}
                testID={`${id}-${each.action}`}
                size="lg"
                icon={each.icon}
                onPress={() => run(each.action)}
              >
                {each.label}
              </Button>
            ))}
          </View>
        }
      >
        <View className="gap-1.5 px-5 pb-2">
          {rest.map((line, index) =>
            line ? (
              <Text
                key={index}
                size={index === 0 ? "body" : "footnote"}
                tone={index === 0 ? "ink" : "ink-2"}
              >
                {line}
              </Text>
            ) : null,
          )}
        </View>
      </Sheet>
    </>
  );
}

/**
 * The chat's loop (`/loop`): what it runs, how often and how many times. Stopping a finished loop
 * only takes its chip away.
 */
function LoopChip({
  loop,
  onAction,
}: {
  loop: Loop;
  onAction: (action: ControlAction) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const { label, title } = useLoopWords(loop);
  const paused = loop.status === "paused";
  const done = loop.status === "done";
  return (
    <ControlChip
      id="loop"
      icon={paused ? Pause : Repeat}
      label={label}
      lines={[
        title,
        loop.prompt,
        loop.until ? t("chat.loop.until", { until: loop.until }) : null,
        loop.times > 0
          ? t("chat.loop.ranOf", { runs: loop.runs, times: loop.times })
          : t("chat.loop.ran", { count: loop.runs }),
        loop.heldByGoal
          ? t("chat.loop.heldByGoal")
          : loop.status === "active" && loop.nextRunAt !== null
            ? t("chat.loop.next", { time: moment(loop.nextRunAt * 1000) })
            : null,
      ]}
      actions={[
        ...(done
          ? []
          : paused
            ? [{ action: "resume" as const, icon: Play, label: t("chat.loop.resume") }]
            : [{ action: "pause" as const, icon: Pause, label: t("chat.loop.pause") }]),
        { action: "clear", icon: X, label: t(done ? "chat.loop.dismiss" : "chat.loop.stop") },
      ]}
      failed={t("chat.loop.failed")}
      onAction={onAction}
    />
  );
}

function GoalChip({
  goal,
  onGoal,
}: {
  goal: Goal;
  onGoal: (action: ControlAction) => Promise<void>;
}) {
  const { t } = useTranslation();
  const paused = goal.status === "paused";
  return (
    <ControlChip
      id="goal"
      icon={paused ? Pause : Target}
      label={`${t(paused ? "chat.goal.paused" : "chat.goal.working")} ${goal.title}`}
      lines={[
        t("chat.goal.workingToward"),
        goal.title,
        t("chat.goal.turns", { used: goal.turnsUsed, max: goal.maxTurns }),
      ]}
      actions={[
        paused
          ? { action: "resume", icon: Play, label: t("chat.goal.keepGoing") }
          : { action: "pause", icon: Pause, label: t("chat.goal.pause") },
        { action: "clear", icon: X, label: t("chat.goal.clear") },
      ]}
      failed={t("chat.goal.failed")}
      onAction={onGoal}
    />
  );
}
