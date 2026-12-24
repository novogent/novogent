import type { AskFirstState } from "@novogent/api/schemas/chat";
import { useConnectionsSummary } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Row } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { useBotRights } from "@/components/bot-page/rights";

/**
 * Whether the Bot asks before a risky step in this chat, a sheet the composer's "+" opens; when the
 * company turned asking off for every Bot it says so and cannot switch.
 */
export function AskFirstItems({
  state,
  name,
  open,
  onClose,
  onChange,
}: {
  state: AskFirstState | null;
  name: string;
  open: boolean;
  onClose: () => void;
  onChange: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  const asks = state === "on";
  const pick = (on: boolean) => {
    if (on !== asks) onChange(on);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("chat.composer.askFirst.label")}>
      <View accessibilityRole="radiogroup" className="px-1">
        <Row
          testID="ask-on"
          title={t("chat.composer.askFirst.ask")}
          chosen={asks}
          disabled={state === "everywhere-off"}
          onPress={() => pick(true)}
        />
        <Row
          testID="ask-off"
          title={t("chat.composer.askFirst.go")}
          chosen={!asks}
          disabled={state === "everywhere-off"}
          onPress={() => pick(false)}
        />
      </View>
      <Text size="footnote" tone="ink-2" className="px-5 pt-2">
        {state === "everywhere-off"
          ? t("asks.stopAsking.everywhereBody", { name })
          : t("chat.composer.askFirst.thisChat")}
      </Text>
    </Sheet>
  );
}

/**
 * The Bot's connections: whether a sign-in it started still waits, and how many are on. Null for
 * whoever does not manage the Bot.
 */
export function useConnectionsNote(botId: string): { label: string; waiting: boolean } | null {
  return useConnectionsSummary(botId, useBotRights(botId).may("manage"));
}
