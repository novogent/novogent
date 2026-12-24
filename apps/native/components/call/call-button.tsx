import { callClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { AudioLines, Phone } from "lucide-react-native";
import { useEffect, useState } from "react";

import type { BotCall } from "./use-bot-call";

/**
 * The chat header's way into a call. While a call is folded back into the chat it becomes a live
 * pill with the time, which returns to the call.
 */
export function CallButton({ call, name }: { call: BotCall; name: string }) {
  const { t } = useTranslation();
  if (call.open && call.state.folded) return <LivePill call={call} />;
  return (
    <IconButton
      testID="chat-call"
      icon={Phone}
      label={t("call.startLabel", { name })}
      variant="raised"
      disabled={call.open}
      onPress={() => call.start()}
    />
  );
}

/** The time since `from`, moving on each second until `until` is known. */
export function useCallTime(from: number, until: number | null): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until !== null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  return callClock((until ?? now) - from);
}

function LivePill({ call }: { call: BotCall }) {
  const { t } = useTranslation();
  const time = useCallTime(call.state.startedAt, call.state.endedAt);
  return (
    <Pressable
      testID="chat-call-live"
      accessibilityLabel={`${t("call.back")}, ${time}`}
      onPress={() => call.fold(false)}
      className="h-control-md flex-row items-center gap-1.5 rounded-full bg-accent px-3.5"
    >
      <Icon icon={AudioLines} size={16} tone="accent-ink" />
      <Text
        size="footnote"
        tone="accent-ink"
        strong
        maxFontSizeMultiplier={1.4}
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {time}
      </Text>
    </Pressable>
  );
}
