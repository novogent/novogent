import { botButtonName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";

/**
 * The new Bot screen's one action, named after the Bot. Once pressed, the screen gives way to the
 * steps of making it (`MakingBot`).
 */
export function CreateButton({
  name,
  disabled,
  onPress,
}: {
  name: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const short = botButtonName(name);
  return (
    <Button testID="bot-create" variant="primary" size="lg" disabled={disabled} onPress={onPress}>
      {short ? t("botEditor.create", { name: short }) : t("botEditor.createBot")}
    </Button>
  );
}
