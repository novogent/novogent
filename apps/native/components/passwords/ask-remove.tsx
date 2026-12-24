import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

/** The question under a row before it goes for good. */
export function AskRemove({
  note,
  confirm,
  busy,
  onRemove,
  onCancel,
}: {
  note: string;
  confirm: string;
  busy: boolean;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-2 px-4 pb-3">
      <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
        {note}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        <Button testID="confirm-remove" variant="danger" busy={busy} onPress={onRemove}>
          {confirm}
        </Button>
        <Button disabled={busy} onPress={onCancel}>
          {t("passwords.form.cancel")}
        </Button>
      </View>
    </View>
  );
}
