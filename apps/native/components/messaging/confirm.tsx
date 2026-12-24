import { useAskOnce } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import type { ReactNode } from "react";
import { View } from "react-native";

/**
 * An action that asks once, inline, before it changes something a press cannot take back: turning a
 * channel off, restarting or starting messaging, forgetting everything.
 */
export function InlineConfirm({
  trigger,
  title,
  body,
  confirm,
  working,
  failed,
  tone = "danger",
  onConfirm,
}: {
  trigger: (open: () => void) => ReactNode;
  title: string;
  body: string;
  confirm: string;
  working: string;
  failed: string;
  tone?: "danger" | "bot";
  /** Resolves when done; rejects when nothing changed. */
  onConfirm: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const ask = useAskOnce(onConfirm, failed);
  const { busy } = ask;
  if (!ask.asking) return trigger(ask.open);
  return (
    <View className={`gap-3 rounded-2xl p-5 ${tone === "danger" ? "bg-danger-soft" : "bg-fill-1"}`}>
      <View className="gap-1">
        <Text strong accessibilityRole="header" accessibilityLiveRegion="polite">
          {title}
        </Text>
        <Text size="subhead" tone="ink-2">
          {body}
        </Text>
      </View>
      {ask.problem ? (
        <Text size="footnote" accessibilityRole="alert">
          {ask.problem}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap gap-2">
        <Button
          testID="confirm"
          variant={tone === "danger" ? "danger" : "primary"}
          onPress={() => ask.run()}
          busy={busy}
        >
          {busy ? working : confirm}
        </Button>
        <Button testID="confirm-cancel" variant="quiet" onPress={ask.close} disabled={busy}>
          {t("messaging.cancel")}
        </Button>
      </View>
    </View>
  );
}
