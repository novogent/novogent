import { callClock } from "@novogent/core";
import { METER_BARS, useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { Check, Mic, SendHorizontal } from "lucide-react-native";
import { useEffect } from "react";
import { Linking, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";

import { useInterrupted } from "@/lib/audio-session";

import { useDictation } from "./use-dictation";

/** A bar's least height, so silence still shows a line. */
const LEAST = 0.08;

/**
 * The composer's lime microphone: speech into the box, to read over before sending, or straight to
 * the Bot as a voice note. While it records, a sheet shows the level, the time and the words as they
 * are heard, with Done and Send; closing it cancels. With `wordsOnly` nothing is sent from it.
 */
export function DictationButton({
  botId,
  topic,
  audience,
  disabled = false,
  onText,
  wordsOnly = false,
}: {
  botId: string;
  topic: string | null;
  audience: string | null;
  disabled?: boolean;
  onText: (text: string) => void;
  wordsOnly?: boolean;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const interrupted = useInterrupted();
  const dictation = useDictation({ botId, topic, audience, onText });
  const { phase, problem, clearProblem, stop, retry, words } = dictation;
  const recording = phase === "recording";

  useEffect(() => {
    if (!problem) return;
    if (problem === "micDenied")
      tell({
        tone: "error",
        text: t("phone.voice.micDenied"),
        action: {
          label: t("phone.settings.openPhoneSettings"),
          onPress: () => void Linking.openSettings(),
        },
      });
    else
      tell({
        tone: "error",
        text: t(`voice.problems.${problem}`),
        // The recording is still here, so nothing has to be said twice.
        ...(problem === "notHeard" || problem === "noteNotSent"
          ? { action: { label: t("common.retry"), onPress: () => void retry() } }
          : {}),
      });
    clearProblem();
  }, [problem, clearProblem, retry, tell, t]);

  // A phone call ends the recording; what was said until then is kept as words.
  useEffect(() => {
    if (recording && interrupted) void stop();
  }, [recording, interrupted, stop]);

  const settling = phase === "transcribing" || phase === "sending";
  const status =
    phase === "sending"
      ? t("voice.dictation.sending")
      : phase === "transcribing"
        ? t("voice.dictation.working")
        : t("voice.dictation.listening");
  return (
    <>
      <Pressable
        testID="dictate"
        accessibilityLabel={t("voice.dictate")}
        accessibilityState={{ busy: dictation.active, disabled: disabled || dictation.active }}
        disabled={disabled || dictation.active}
        onPress={() => void dictation.start()}
        className="size-control-md items-center justify-center rounded-full bg-highlight"
      >
        <Icon icon={Mic} size={20} tone="highlight-ink" />
      </Pressable>
      <Sheet
        open={recording || settling}
        onClose={dictation.cancel}
        title={t("voice.dictate")}
        footer={
          <View className="gap-2">
            <Button
              testID="dictate-done"
              variant="primary"
              size="lg"
              icon={Check}
              disabled={!recording}
              busy={phase === "transcribing"}
              onPress={() => void stop()}
            >
              {t("voice.dictation.done")}
            </Button>
            {wordsOnly ? null : (
              <Button
                testID="send-note"
                size="lg"
                icon={SendHorizontal}
                disabled={!recording}
                busy={phase === "sending"}
                onPress={() => void stop("note")}
              >
                {t("voice.dictation.sendNote")}
              </Button>
            )}
          </View>
        }
      >
        <View className="gap-4 px-5 pt-1 pb-3">
          <View className="flex-row items-center justify-between gap-3">
            <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite" className="shrink">
              {status}
            </Text>
            <Text size="subhead" tone="ink-2" style={{ fontVariant: ["tabular-nums"] }}>
              {callClock(dictation.elapsed)}
            </Text>
          </View>
          <Meter levels={dictation.levels} subscribe={dictation.subscribe} />
          {/* Not announced while it changes: the words land in the message box, where they are read. */}
          <Text
            testID="heard"
            size="title"
            tone={settling ? "ink-2" : "ink"}
            className="min-h-16"
            accessibilityLiveRegion="none"
          >
            {words}
          </Text>
        </View>
      </Sheet>
    </>
  );
}

/** The live level as bars moving right to left, drawn outside React so the chat never re-renders. */
function Meter({
  levels,
  subscribe,
}: {
  levels: { current: number[] };
  subscribe: (listener: () => void) => () => void;
}) {
  const { t } = useTranslation();
  const shown = useSharedValue<number[]>([]);
  useEffect(
    () =>
      subscribe(() => {
        shown.value = [...levels.current];
      }),
    [levels, subscribe, shown],
  );
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("voice.dictation.level")}
      className="h-14 flex-row items-center justify-between rounded-2xl bg-fill-1 px-4"
    >
      {Array.from({ length: METER_BARS }, (_, index) => (
        <Bar key={index} index={index} levels={shown} />
      ))}
    </View>
  );
}

function Bar({ index, levels }: { index: number; levels: SharedValue<number[]> }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleY: Math.max(LEAST, levels.value[index] ?? 0) }],
  }));
  return <Animated.View style={style} className="h-10 w-0.75 rounded-full bg-accent" />;
}
