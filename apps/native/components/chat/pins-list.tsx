import type { ChatPin } from "@novogent/api/schemas/pins";
import { dateFormat } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { EmptyState } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Pin, PinOff } from "lucide-react-native";
import { View } from "react-native";

/** The messages pinned in a Bot's chat, newest pin first, each with a way back to it in the chat. */
export function PinsList({
  name,
  pins,
  failed,
  onShow,
  onUnpin,
}: {
  name: string;
  pins: ChatPin[];
  failed: boolean;
  onShow: (rowId: number) => void;
  onUnpin: (pin: ChatPin) => void;
}) {
  const { t, i18n } = useTranslation();
  const day = dateFormat(i18n.language, { dateStyle: "medium" });
  if (failed)
    return (
      <Text size="subhead" tone="ink-2" accessibilityRole="alert" className="px-5 pb-6">
        {t("chat.pins.loadFailed")}
      </Text>
    );
  if (pins.length === 0)
    return (
      <EmptyState
        art={<Icon icon={Pin} size={24} />}
        title={t("chat.pins.empty")}
        body={t("chat.pins.emptyHint")}
      />
    );
  return (
    <View className="px-5 pb-4">
      {pins.map((pin, index) => {
        const date = day.format(pin.pinnedAt);
        return (
          <View
            key={pin.rowId}
            testID={`pin-${pin.rowId}`}
            className={`gap-1 py-3 ${index ? "border-t border-line" : ""}`}
          >
            <Text size="caption" tone="ink-2" strong>
              {t(pin.role === "user" ? "chat.pins.toBot" : "chat.pins.fromBot", { name })}
            </Text>
            <Text size="subhead" numberOfLines={4}>
              {pin.text}
            </Text>
            <View className="flex-row flex-wrap items-center gap-1">
              <Text size="caption" tone="ink-2" className="flex-1">
                {pin.pinnedBy
                  ? t("chat.pins.pinnedBy", { person: pin.pinnedBy, date })
                  : t("chat.pins.pinnedOn", { date })}
              </Text>
              <Button size="sm" onPress={() => onShow(pin.rowId)}>
                {t("chat.pins.show")}
              </Button>
              <IconButton icon={PinOff} label={t("chat.pins.unpin")} onPress={() => onUnpin(pin)} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
