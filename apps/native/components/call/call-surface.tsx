import {
  CALL_FACE,
  CALL_PROBLEM_TEXT,
  type CallProblem,
  callStatusKey,
  isMicProblem,
} from "@novogent/core";
import { useVoiceStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon, type IconTone } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { SheetToast } from "@novogent/ui-native/components/toast";
import { ChevronDown, Keyboard, type LucideIcon, Mic, MicOff, PhoneOff } from "lucide-react-native";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { Linking, Modal, Platform, ScrollView, useWindowDimensions, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BotFace } from "@/components/bot-face";
import { CallLanguage } from "@/components/voice/speech-language";
import { VoiceSheet } from "@/components/voice/voice-sheet";

import { useCallTime } from "./call-button";
import { CallHalo } from "./call-halo";
import type { BotCall } from "./use-bot-call";

/** The face in the middle of the call; the rings of dots start just outside it. */
const FACE_SIZE = 128;
/** How often the sentence being said lights up further. */
const WORDS_MS = 80;

/**
 * A call with a Bot, full screen: its name and the call's time on top, its large live face in rings
 * of dots that move with whoever is talking, the sentence it is saying lighting up word by word,
 * the person's words near the bottom as they say them, and Type instead, the microphone and End
 * call. The chevron and Android's Back fold it into the chat, where the header's pill leads back.
 */
export function CallSurface({
  call,
  botId,
  name,
  hue,
  activity,
  working,
  onTypeInstead,
  onOpenChat,
}: {
  call: BotCall;
  botId: string;
  name: string;
  hue: number;
  /** What the Bot is doing now, in present tense, while it works. */
  activity: string | null;
  working: boolean;
  /** The call is folded and out of the way of the keyboard. */
  onTypeInstead: () => void;
  onOpenChat: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const still = useReducedMotion();
  const [voiceOpen, setVoiceOpen] = useState(false);
  const { state, player, interrupted } = call;
  const shown = call.open && !state.folded;
  const voice = useVoiceStatus(botId, call.open);
  // A live voice hears and speaks by itself; the Bot's own voice matters turn by turn only.
  const notSetUp =
    state.problem === "notSetUp" ||
    (!call.live && voice.data !== undefined && (!voice.data.hears || !voice.data.speaks));
  const problem = notSetUp ? "notSetUp" : state.problem;
  const busyWith = working && state.phase === "thinking" && !state.muted ? activity : null;
  const status = busyWith ?? t(callStatusKey(state), { name });
  const botLevel = () => player.current?.level() ?? 0;

  // The keyboard opens only once the call's own window has left the screen.
  const typing = useRef(false);
  const leave = () => {
    if (!typing.current) return;
    typing.current = false;
    onTypeInstead();
  };
  const left = useEffectEvent(leave);
  useEffect(() => {
    if (!shown && Platform.OS !== "ios") left();
  }, [shown]);

  return (
    <Modal
      visible={shown}
      statusBarTranslucent
      navigationBarTranslucent
      animationType={still ? "none" : "fade"}
      onRequestClose={() => call.fold(true)}
      onDismiss={leave}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          testID="call"
          accessibilityViewIsModal
          onAccessibilityEscape={() => call.fold(true)}
          style={{ paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }}
          className="flex-1 bg-bg"
        >
          <View className="h-14 flex-row items-center px-3">
            <View className="flex-1 items-start">
              <IconButton
                testID="call-fold"
                icon={ChevronDown}
                label={t("chat.back")}
                onPress={() => call.fold(true)}
              />
            </View>
            <Title call={call} name={name} />
            <View className="flex-1" />
          </View>

          <ScrollView
            className="flex-1"
            contentContainerClassName="grow items-center justify-center gap-4 px-5"
            alwaysBounceVertical={false}
          >
            <CallHalo
              phase={state.phase}
              muted={state.muted}
              active={shown}
              personLevel={call.level}
              botLevel={botLevel}
              faceSize={FACE_SIZE}
              width={Math.max(
                FACE_SIZE + 48,
                Math.min(window.width - 40, window.width >= 640 ? 384 : 320, window.height * 0.4),
              )}
            >
              <BotFace
                botId={botId}
                hue={hue}
                size={FACE_SIZE}
                state={problem && isMicProblem(problem) ? "error" : CALL_FACE[state.phase]}
                level={state.phase === "speaking" ? botLevel : call.level}
              />
            </CallHalo>
            <Text
              testID="call-status"
              size="subhead"
              tone="ink-2"
              accessibilityLiveRegion="polite"
              className="min-h-6 text-center"
            >
              {status}
            </Text>
            <View className="min-h-24 w-full max-w-lg">
              {state.spoken && state.phase === "speaking" ? (
                <SpokenSentence key={state.spoken.id} text={state.spoken.text} player={player} />
              ) : null}
            </View>
            {interrupted ? (
              <Trouble text={t("phone.voice.paused")}>
                <Button testID="call-resume" onPress={call.resume}>
                  {t("phone.voice.resume")}
                </Button>
              </Trouble>
            ) : problem ? (
              <Trouble
                text={t(
                  problem === "micDenied" ? "phone.voice.micDenied" : CALL_PROBLEM_TEXT[problem],
                  { name },
                )}
              >
                <Remedy problem={problem} call={call} onVoice={() => setVoiceOpen(true)} />
              </Trouble>
            ) : state.phase === "waiting" ? (
              <Button testID="call-open-chat" onPress={onOpenChat}>
                {t("call.openChat")}
              </Button>
            ) : null}
          </ScrollView>

          <View className="min-h-16 items-center justify-end gap-2 px-6 pt-2 pb-4">
            {state.you ? (
              <Text
                size="subhead"
                tone="ink-2"
                numberOfLines={3}
                accessibilityLabel={`${t("call.you")}: ${state.you}`}
                className="w-full max-w-lg text-center"
              >
                {state.you}
              </Text>
            ) : null}
            {state.phase === "hearing" ? (
              <Button testID="call-done-talking" onPress={call.finishTurn}>
                {t("call.doneTalking")}
              </Button>
            ) : null}
          </View>

          <View className="items-center px-6 pb-4">
            <CallLanguage language={state.language} onChange={call.setLanguage} />
          </View>

          <View className="flex-row items-start justify-center gap-6 px-6">
            <Control
              testID="call-type"
              label={t("call.typeInstead")}
              icon={Keyboard}
              onPress={() => {
                typing.current = true;
                call.fold(true);
              }}
            />
            <Control
              testID="call-mute"
              label={t("call.mute")}
              icon={state.muted ? MicOff : Mic}
              look={state.muted ? "muted" : "microphone"}
              pressed={state.muted}
              onPress={() => (interrupted ? call.resume() : call.mute(!state.muted))}
            />
            <Control
              testID="call-end"
              label={t("call.end")}
              icon={PhoneOff}
              look="danger"
              onPress={call.end}
            />
          </View>
        </View>
        <VoiceSheet
          open={voiceOpen}
          onOpenChange={setVoiceOpen}
          botId={botId}
          name={name}
          hue={hue}
        />
        <SheetToast />
      </GestureHandlerRootView>
    </Modal>
  );
}

/** The Bot's name and the call's time, which stops when it ends. */
function Title({ call, name }: { call: BotCall; name: string }) {
  const { t } = useTranslation();
  const time = useCallTime(call.state.startedAt, call.state.endedAt);
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${t("call.heading", { name })}, ${time}`}
      className="h-11 max-w-56 flex-row items-center gap-2 rounded-full bg-elevated px-4 shadow-card"
    >
      <Text size="subhead" strong numberOfLines={1} maxFontSizeMultiplier={1.4} className="shrink">
        {name}
      </Text>
      <View className="size-1 rounded-full bg-ink-3" />
      <Text
        size="footnote"
        tone="ink-2"
        maxFontSizeMultiplier={1.4}
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {time}
      </Text>
    </View>
  );
}

/** The Bot's sentence, each word lighting up in time with its voice. */
function SpokenSentence({ text, player }: { text: string; player: BotCall["player"] }) {
  const words = text.split(/\s+/).filter(Boolean);
  const count = words.length;
  const still = useReducedMotion();
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => {
      const voice = player.current;
      const duration = voice?.current?.duration ?? 0;
      const share = duration > 0 ? (voice?.position ?? 0) / duration : 1;
      setLit(Math.min(count, Math.ceil(share * count)));
    }, WORDS_MS);
    return () => clearInterval(timer);
  }, [player, count, still]);
  return (
    <Text size="title" accessibilityLabel={text} className="text-center">
      {words.map((word, index) => (
        <Text key={index} size="title" tone={still || index < lit ? "ink" : "ink-3"}>
          {`${word} `}
        </Text>
      ))}
    </Text>
  );
}

function Trouble({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <View className="w-full max-w-sm items-center gap-3">
      <Text
        size="subhead"
        tone="ink-2"
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        className="text-center"
      >
        {text}
      </Text>
      {children}
    </View>
  );
}

/** What the person can do about a problem of the call. */
function Remedy({
  problem,
  call,
  onVoice,
}: {
  problem: CallProblem;
  call: BotCall;
  onVoice: () => void;
}) {
  const { t } = useTranslation();
  const again = (
    <Button testID="call-again" onPress={call.retry}>
      {t("call.tryAgain")}
    </Button>
  );
  if (problem === "notSetUp")
    return (
      <Button testID="call-voice" onPress={onVoice}>
        {t("call.chooseVoice")}
      </Button>
    );
  if (problem === "micDenied")
    return (
      <View className="items-center gap-2">
        <Button testID="call-phone-settings" onPress={() => void Linking.openSettings()}>
          {t("phone.settings.openPhoneSettings")}
        </Button>
        {again}
      </View>
    );
  if (isMicProblem(problem)) return again;
  if (problem !== "liveFailed") return null;
  return (
    <View className="items-center gap-2">
      {again}
      <Button testID="call-turn-by-turn" variant="quiet" onPress={call.turnByTurn}>
        {t("call.turnByTurn")}
      </Button>
    </View>
  );
}

/** The microphone is the call's main control: larger, and lime while it hears the person. */
const LOOK: Record<"plain" | "microphone" | "muted" | "danger", { disc: string; tone: IconTone }> =
  {
    plain: { disc: "size-14 bg-elevated shadow-card", tone: "ink" },
    microphone: { disc: "size-18 bg-highlight", tone: "highlight-ink" },
    muted: { disc: "size-18 bg-accent", tone: "accent-ink" },
    danger: { disc: "size-14 bg-danger", tone: "danger-ink" },
  };

function Control({
  label,
  icon,
  look = "plain",
  pressed,
  onPress,
  testID,
}: {
  label: string;
  icon: LucideIcon;
  look?: keyof typeof LOOK;
  pressed?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { disc, tone } = LOOK[look];
  return (
    <View className="w-20 items-center gap-2">
      {/* The microphone's height for every control, so their names sit on one line. */}
      <View className="h-18 justify-center">
        <Pressable
          testID={testID}
          accessibilityLabel={label}
          accessibilityRole={pressed === undefined ? "button" : "switch"}
          accessibilityState={pressed === undefined ? {} : { checked: pressed }}
          onPress={onPress}
          className={`items-center justify-center rounded-full ${disc}`}
        >
          <Icon icon={icon} size={look === "plain" || look === "danger" ? 24 : 28} tone={tone} />
        </Pressable>
      </View>
      <Text
        size="caption"
        tone="ink-2"
        maxFontSizeMultiplier={1.4}
        accessible={false}
        importantForAccessibility="no"
        className="text-center"
      >
        {label}
      </Text>
    </View>
  );
}
