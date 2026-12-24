import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { ArrowLeft, ArrowRight } from "lucide-react-native";
import { I18nManager } from "react-native";

/** Back on its raised disc, at the start of a screen's bar. */
export function BackButton({
  onPress,
  testID = "back",
  disabled,
}: {
  onPress: () => void;
  testID?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <IconButton
      testID={testID}
      icon={I18nManager.isRTL ? ArrowRight : ArrowLeft}
      label={t("common.back")}
      variant="raised"
      disabled={disabled}
      onPress={onPress}
    />
  );
}
