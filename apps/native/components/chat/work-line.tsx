import { stepFamily, type WorkGroup } from "@novogent/core";
import { stepSeconds, useChatWords, workSummary } from "@novogent/core/queries";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { Check, ChevronDown, ChevronUp, ShieldAlert, X } from "lucide-react-native";
import { memo, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { ComputerCard } from "@/components/computer/computer-card";
import { useShell } from "@/components/shell/shell-context";

import { botBubble } from "./bubbles";
import { StepImage } from "./step-image";

/**
 * A run of steps as one line in the Bot's bubble. While the Bot works it is a live line with its
 * latest step, in the present tense while it runs; a tap lists the steps before it, listed from the
 * start when the person keeps steps open. Once done it is a quiet past-tense summary after a check
 * that opens the list of steps.
 */
export const WorkLine = memo(function WorkLine({
  group,
  botId,
  hue,
  botName,
}: {
  group: WorkGroup;
  botId: string;
  hue: number;
  botName: string;
}) {
  const words = useChatWords();
  const { t, step: label } = words;
  const { stepsOpen } = useShell().appearance.appearance;
  const [open, setOpen] = useState(false);
  // Null follows the person's setting; a tap on the live line decides for this run.
  const [liveOpen, setLiveOpen] = useState<boolean | null>(null);
  const { steps } = group;

  if (group.live) {
    const running = steps.findLast((each) => each.status === "running");
    const latest = running ?? steps.at(-1);
    const said = latest
      ? label(latest, running ? "running" : latest.status === "error" ? "failed" : "done")
      : null;
    const more = steps.length > 1;
    const listed = more && (liveOpen ?? stepsOpen);
    const now = said
      ? [said.words, said.detail].filter(Boolean).join(" · ")
      : t("chat.work.thinking");
    const line = (
      <>
        <BotFace botId={botId} hue={hue} size={18} state={running ? "working" : "thinking"} />
        <Text size="footnote" tone="ink-2" numberOfLines={1} className="shrink grow">
          {now}
        </Text>
      </>
    );
    return (
      <View testID="work-live" className={`${botBubble} gap-1`}>
        {more ? (
          <Pressable
            accessibilityLabel={`${now}, ${t("chat.work.steps", { count: steps.length })}`}
            accessibilityHint={t(listed ? "chat.work.hideSteps" : "chat.work.showSteps")}
            accessibilityState={{ expanded: listed }}
            accessibilityLiveRegion="polite"
            hitSlop={4}
            onPress={() => setLiveOpen(!listed)}
            className="min-h-9 flex-row items-center gap-2"
          >
            {line}
            <Text size="caption" tone="ink-2" className="tabular-nums">
              {t("chat.work.steps", { count: steps.length })}
            </Text>
            <Icon icon={listed ? ChevronUp : ChevronDown} size={16} tone="ink-3" />
          </Pressable>
        ) : (
          <View
            accessible
            accessibilityLabel={now}
            accessibilityLiveRegion="polite"
            className="min-h-8 flex-row items-center gap-2"
          >
            {line}
          </View>
        )}
        {listed ? <StepList group={group} botName={botName} compact shown={latest?.id} /> : null}
        {/* The list marks its own steps; the line speaks for the ones it does not show. */}
        {steps.some((each) => each.risky && (!listed || each === latest)) ? (
          <RiskNote botName={botName} />
        ) : null}
        <Images group={group} botId={botId} botName={botName} />
        {/* While the Bot uses its browser or screen, its computer can be watched from here. */}
        {steps.some((each) => ["browser", "computer"].includes(stepFamily(each.tool))) ? (
          <ComputerCard botId={botId} name={botName} />
        ) : null}
      </View>
    );
  }

  const summary = workSummary(group, words);
  if (!summary) return null;
  const failed = steps.some((each) => each.status === "error");
  return (
    <View testID="work-done" className={`${botBubble} gap-1.5`}>
      <Pressable
        accessibilityLabel={summary}
        accessibilityHint={t(open ? "chat.work.hideSteps" : "chat.work.showSteps")}
        accessibilityState={{ expanded: open }}
        hitSlop={6}
        onPress={() => setOpen(!open)}
        className="min-h-8 flex-row items-center gap-2.5"
      >
        <View
          className={`size-4.5 items-center justify-center rounded-full ${
            failed ? "bg-warning" : "bg-success"
          }`}
        >
          <Icon icon={failed ? X : Check} size={12} tone="accent-ink" />
        </View>
        <Text size="footnote" numberOfLines={2} className="shrink grow">
          {summary}
        </Text>
        <Icon icon={open ? ChevronUp : ChevronDown} size={16} tone="ink-3" />
      </Pressable>
      {open ? (
        <StepList group={group} botName={botName} />
      ) : steps.some((each) => each.risky) ? (
        <RiskNote botName={botName} />
      ) : null}
      <Images group={group} botId={botId} botName={botName} />
    </View>
  );
});

/** Says that what a step brought from outside may try to instruct the Bot; nothing to answer. */
function RiskNote({ botName }: { botName: string }) {
  const { t } = useChatWords();
  return (
    <View testID="step-risk" className="flex-row items-start gap-2.5 pb-1">
      <Icon icon={ShieldAlert} size={16} tone="warning" />
      <Text size="footnote" tone="ink-2" className="shrink">
        {t("chat.work.risky", { name: botName })}
      </Text>
    </View>
  );
}

/** The pictures the steps made, each file once: a step that wrote the same file again replaced it. */
function Images({ group, botId, botName }: { group: WorkGroup; botId: string; botName: string }) {
  if (group.images.length === 0) return null;
  return (
    <View className="flex-row flex-wrap gap-2">
      {[...new Set(group.images)].map((path) => (
        <StepImage key={path} botId={botId} path={path} botName={botName} />
      ))}
    </View>
  );
}

/**
 * The steps of a run, under its thoughts. `compact` is the live line's list: no thoughts, and
 * without the step the line itself shows (`shown`).
 */
function StepList({
  group,
  botName,
  compact = false,
  shown,
}: {
  group: WorkGroup;
  botName: string;
  compact?: boolean;
  shown?: string;
}) {
  const { t, duration, step: label } = useChatWords();
  const steps = compact ? group.steps.filter((each) => each.id !== shown) : group.steps;
  return (
    <View className="gap-2 pb-1">
      {group.reasoning && !compact ? (
        <Text size="footnote" tone="ink-2" selectable>
          {group.reasoning}
        </Text>
      ) : null}
      {steps.map((step) => {
        const failed = step.status === "error";
        const { words, detail } = label(
          step,
          step.status === "running" ? "running" : failed ? "failed" : "done",
        );
        const seconds = stepSeconds(step);
        const took =
          seconds !== undefined && seconds >= 1 && step.status !== "running"
            ? duration(seconds)
            : null;
        return (
          <View key={step.id} className="flex-row items-start gap-2.5">
            <View className="size-4.5 items-center justify-center">
              {step.status === "running" ? (
                <ActivityIndicator size="small" />
              ) : (
                <Icon icon={failed ? X : Check} size={16} tone={failed ? "danger" : "success"} />
              )}
            </View>
            <View className="shrink gap-1">
              {/* What a step ran, read or met (a command, a file, an error) is copied elsewhere. */}
              <Text size="footnote" tone="ink-2" selectable>
                <Text size="footnote" tone={failed ? "danger" : "ink-2"}>
                  {words}
                </Text>
                {[detail, took].flatMap((part) => (part ? [` · ${part}`] : []))}
              </Text>
              {failed && step.error ? (
                <Text size="footnote" tone="ink-2" selectable>
                  {step.error}
                </Text>
              ) : null}
              {step.asked?.answers.map((answer) => (
                <Text key={answer.question} size="footnote" tone="ink-2" selectable>
                  {`${answer.question} · ${
                    answer.answer ??
                    t(
                      step.asked?.outcome === "missed"
                        ? "asks.receipt.missed"
                        : "asks.receipt.declined",
                    )
                  }`}
                </Text>
              ))}
              {step.risky ? <RiskNote botName={botName} /> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
