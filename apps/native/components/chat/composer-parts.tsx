import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { ArrowUp, Square } from "lucide-react-native";

/** A phone has one form of composer: a white pill over the thread. */
export type ComposerLayout = "pill";

/** A name short enough for the field's hint to show whole on a phone. */
export const shortName = (name: string): string =>
  name.length > 22 ? `${name.slice(0, 21)}…` : name;

/** The round send, an arrow on the ink. */
export function SendDisc({
  disabled,
  label,
  id,
  onPress,
}: {
  disabled: boolean;
  label: string;
  id?: string;
  onPress: () => void;
}) {
  return (
    <IconButton
      testID={id}
      icon={ArrowUp}
      variant="primary"
      label={label}
      disabled={disabled}
      onPress={onPress}
    />
  );
}

/** Stops the work under way. */
export function StopButton({
  label,
  onStop,
  id,
}: {
  layout: ComposerLayout;
  label: string;
  onStop: () => void;
  id: string;
}) {
  const { t } = useTranslation();
  return (
    <IconButton
      testID={id}
      icon={Square}
      variant="primary"
      label={label || t("chat.stop")}
      onPress={onStop}
    />
  );
}
