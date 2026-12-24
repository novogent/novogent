import { useSummarize } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

/** From this share the chat is close to summarizing its earliest messages. */
const NEARLY_FULL = 85;

/** How full the chat is, as a bar. */
export function FullnessBar({ full, label }: { full: number; label: string }) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: full }}
      className="h-1.5 overflow-hidden rounded-full bg-fill-2"
    >
      <View
        style={{ width: `${full}%` }}
        className={`h-full rounded-full ${full >= NEARLY_FULL ? "bg-warning" : "bg-accent"}`}
      />
    </View>
  );
}

/** Summarizes the chat's earlier messages now, once the Bot is free, and says when it could not. */
export function SummarizeNow({
  botId,
  topic,
  busy,
  name,
}: {
  botId: string;
  topic: string | null;
  busy: boolean;
  name: string;
}) {
  const { t } = useTranslation();
  const { run, pending, failed } = useSummarize(botId, topic);
  return (
    <View className="items-start gap-1">
      <Button testID="summarize" disabled={busy} busy={pending} onPress={run}>
        {t(pending ? "chat.info.summarizing" : "chat.info.summarize")}
      </Button>
      {busy && !pending ? (
        <Text size="footnote" tone="ink-2">
          {t("chat.info.summarizeBusy", { name })}
        </Text>
      ) : failed ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert">
          {t("chat.info.summarizeFailed")}
        </Text>
      ) : null}
    </View>
  );
}
