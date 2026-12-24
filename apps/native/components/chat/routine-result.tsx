import {
  clockRange,
  messageClock,
  routineHue,
  runOfResult,
  type TimelineEntry,
} from "@novogent/core";
import {
  useChatRuns,
  useChatWords,
  usePanelRun,
  useRunAgain,
  waitingOn,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { MessageSquareQuote, Play } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { ResultPeek } from "./result-peek";
import { RunClock } from "./run-clock";
import { type TurnContext, TurnView } from "./turn";

type Result = Extract<TimelineEntry, { kind: "routine" }>;
type Turn = Extract<TimelineEntry, { kind: "turn" }>;

/**
 * A routine's result in its Bot's chat, as one card: its name beside a short stripe in the
 * routine's own colour, when it ran in words and on a small clock, the top of the result as the
 * Bot wrote it, and what it waits on the person for.
 * Pressed anywhere, it opens the whole run over the chat. For a routine the Bot reviews, the Bot's
 * review sits inside the card rather than as a message of its own; a failed run offers to run it
 * again, and a result the Bot never read can be quoted into the message being written, so the Bot
 * gets it.
 */
export function RoutineResult({
  entry,
  review,
  ctx,
  latest,
  dimmed,
}: {
  entry: Result;
  review: Turn | undefined;
  ctx: TurnContext;
  latest: boolean;
  dimmed: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { duration } = useChatWords();
  const [cut, setCut] = useState(false);
  const runs = useChatRuns();
  const openRun = usePanelRun();
  const again = useRunAgain();
  const run = runOfResult(entry, runs);
  const failed = run?.outcome === "failed";
  const color = String(
    useCSSVariable(failed ? "--color-danger" : `--color-data-${routineHue(entry.name)}`),
  );
  const waiting = waitingOn(run);
  const at = run ? (run.endedAt ?? run.startedAt ?? entry.at) : entry.at;
  const time = at === null ? null : messageClock(at, i18n.language);
  const from =
    run?.startedAt != null && run.endedAt != null && run.endedAt > run.startedAt
      ? run.startedAt
      : null;
  const ran =
    from !== null && at !== null
      ? `${clockRange(from, at, i18n.language)} · ${duration((at - from) / 1000)}`
      : time;
  const line = failed
    ? run.reason
      ? t("chat.run.reason", { reason: run.reason })
      : null
    : run
      ? t("chat.run.noResult")
      : null;
  const ask =
    !entry.reviewed && entry.text && ctx.onQuote
      ? () =>
          ctx.onQuote?.(
            `${t("chat.run.askIntro", { routine: entry.name, time: time ?? "" })}\n\n${entry.text}`,
          )
      : null;
  const open = openRun
    ? () =>
        openRun({
          key: entry.id,
          name: entry.name,
          at,
          text: entry.text,
          ...(run ? { run } : {}),
        })
    : null;

  return (
    // The card's press is for a finger; a screen reader finds the same way on its last button.
    <Pressable
      testID="routine-result"
      accessible={false}
      disabled={!open}
      onPress={open ?? undefined}
      className={`gap-3.5 rounded-3xl bg-elevated p-4 shadow-card active:opacity-90 ${
        dimmed ? "opacity-40" : ""
      }`}
    >
      <View className="flex-row items-center gap-3">
        <View
          style={{ backgroundColor: color, width: 3 }}
          className="my-0.5 self-stretch rounded-full"
        />
        <View className="flex-1">
          <Text size="title" accessibilityRole="header" numberOfLines={2}>
            {entry.name}
          </Text>
          <Text size="footnote" tone="ink-2">
            {failed ? (
              <Text size="footnote" strong tone="danger">
                {t("chat.run.failed")}
              </Text>
            ) : null}
            {failed && ran ? " · " : null}
            {ran ?? (failed ? null : t("chat.run.kind"))}
          </Text>
        </View>
        {at !== null ? <RunClock from={from} to={at} color={color} /> : null}
      </View>

      {entry.text ? (
        <ResultPeek
          text={entry.text}
          at={at}
          cut={cut}
          onCut={setCut}
          short={review !== undefined}
        />
      ) : line ? (
        <Text size="subhead" tone="ink-2">
          {line}
        </Text>
      ) : null}

      {waiting > 0 ? (
        <View className="self-start rounded-full bg-warning-soft px-2.5 py-0.5">
          <Text size="footnote" strong>
            {t("chat.run.needsYou", { count: waiting })}
          </Text>
        </View>
      ) : null}

      {review ? (
        <View className="gap-2 border-t border-line pt-3.5">
          <Text size="footnote" strong tone="ink-2" accessibilityRole="header">
            {t("chat.run.review", { name: ctx.botName })}
          </Text>
          <TurnView turn={review} ctx={ctx} latest={latest} />
        </View>
      ) : null}

      {(failed && run) || ask || open ? (
        <View className="flex-row flex-wrap gap-2">
          {failed && run ? (
            <Button
              testID="run-again"
              icon={Play}
              busy={again.pending(run)}
              onPress={() => again.start(run)}
            >
              {t("chat.run.runAgain")}
            </Button>
          ) : null}
          {ask ? (
            <Button testID="ask-about-run" icon={MessageSquareQuote} onPress={ask}>
              {t("chat.run.ask")}
            </Button>
          ) : null}
          {open ? (
            <Button testID="open-run" onPress={open}>
              {cut ? t("chat.run.readFull") : t("chat.run.details")}
            </Button>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}
