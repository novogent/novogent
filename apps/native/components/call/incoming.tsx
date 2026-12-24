import type { RingingCall, SettleCallInput } from "@novogent/api/schemas/calls";
import { ringSoftly } from "@novogent/core";
import { useIncomingCalls } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { closeSheets } from "@novogent/ui-native/open-sheets";
import { ImpactFeedbackStyle, impactAsync } from "expo-haptics";
import { Phone, PhoneOff } from "lucide-react-native";
import { type ReactNode, useEffect } from "react";
import { AccessibilityInfo, Modal, Platform, ScrollView, View } from "react-native";
import Animated, { FadeInUp, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";

import { BotFace } from "@/components/bot-face";
import { useAppLock } from "@/lib/app-lock";
import { useVoicePlatform } from "@/lib/audio";
import { backTo } from "@/lib/go";

/** How often the phone taps the hand while it rings. */
const PULSE_MS = 1500;

/** The call's own window comes next, and iOS shows none over a sheet that is still open. */
async function openChat(botId: string, topic: string | null): Promise<void> {
  await closeSheets();
  backTo(topic ? `/bots/${botId}?topic=${encodeURIComponent(topic)}` : `/bots/${botId}`);
}

/**
 * A Bot calling the person, mounted once in the app's shell: the server rings every open app, and
 * whichever answers first gets the call. A locked app rings and says nothing of who calls.
 */
export function IncomingCallLayer() {
  const { call, busy, heading, reason, answer } = useIncomingCalls(openChat);
  const { locked } = useAppLock();
  const words = [heading, ...reason].join(" ");
  const id = call?.id ?? null;
  useRing(id);
  useEffect(() => {
    if (id && !locked) AccessibilityInfo.announceForAccessibility(words);
  }, [id, locked, words]);
  if (!call || locked) return null;
  return (
    <Over>
      <RingCard
        key={call.id}
        call={call}
        heading={heading}
        reason={reason}
        busy={busy}
        onSettle={answer}
      />
    </Over>
  );
}

/** Above every open sheet, as an answer waits for nobody to close one. */
function Over({ children }: { children: ReactNode }) {
  if (Platform.OS === "ios") return <FullWindowOverlay>{children}</FullWindowOverlay>;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent>
      {children}
    </Modal>
  );
}

/** Plays the tone, silent on a silent phone, and taps the hand while `id` rings. */
function useRing(id: string | null): void {
  const platform = useVoicePlatform();
  useEffect(() => {
    if (!id) return;
    const quiet = ringSoftly(platform);
    const pulse = () => void impactAsync(ImpactFeedbackStyle.Medium).catch(() => undefined);
    pulse();
    const timer = setInterval(pulse, PULSE_MS);
    return () => {
      clearInterval(timer);
      quiet();
    };
  }, [id, platform]);
}

/** The ringing card at the top of whatever is on screen. */
function RingCard({
  call,
  heading,
  reason,
  busy,
  onSettle,
}: {
  call: RingingCall;
  heading: string;
  reason: string[];
  busy: boolean;
  onSettle: (as: SettleCallInput["as"]) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  return (
    <View
      pointerEvents="box-none"
      style={{ paddingTop: insets.top + 8 }}
      className="absolute inset-0 items-center px-4"
    >
      <Animated.View
        testID="incoming-call"
        entering={still ? undefined : FadeInUp.duration(280)}
        className="max-h-4/5 w-full max-w-md gap-4 rounded-2xl bg-elevated p-4 shadow-float"
      >
        <View className="shrink flex-row items-start gap-3">
          <BotFace botId={call.botId} size={56} state="waiting" />
          <ScrollView className="shrink" alwaysBounceVertical={false}>
            <Text strong accessibilityRole="header">
              {heading}
            </Text>
            {reason.map((sentence, index) => (
              <Text key={index} size="subhead" tone="ink-2" numberOfLines={4} className="mt-0.5">
                {sentence}
              </Text>
            ))}
          </ScrollView>
        </View>
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button
              testID="call-decline"
              size="lg"
              icon={PhoneOff}
              disabled={busy}
              onPress={() => onSettle("decline")}
            >
              {t("call.incoming.decline")}
            </Button>
          </View>
          <View className="flex-1">
            <Button
              testID="call-answer"
              variant="primary"
              size="lg"
              icon={Phone}
              disabled={busy}
              onPress={() => onSettle("answer")}
            >
              {t("call.incoming.answer")}
            </Button>
          </View>
        </View>
        {call.why.kind === "own" || call.why.kind === "asked" ? (
          <Button
            testID={`call-stop-${call.why.kind}`}
            variant="quiet"
            disabled={busy}
            onPress={() => onSettle("declineAndStop")}
          >
            {t(call.why.kind === "own" ? "call.incoming.stopOwn" : "call.incoming.notAsked")}
          </Button>
        ) : null}
      </Animated.View>
    </View>
  );
}
