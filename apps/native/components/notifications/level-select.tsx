import type { BotNotifyLevel } from "@novogent/api/schemas/notifications";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Select } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown } from "lucide-react-native";
import { Pressable } from "react-native";

const LEVELS: readonly BotNotifyLevel[] = ["all", "needs", "off"];

/** How much a person hears from one Bot, as a compact choice for a row's end. */
export function LevelSelect({
  id,
  value,
  label,
  disabled = false,
  onChange,
}: {
  id: string;
  value: BotNotifyLevel;
  label: string;
  disabled?: boolean;
  onChange: (level: BotNotifyLevel) => void;
}) {
  const { t } = useTranslation();
  const name = (level: BotNotifyLevel) => t(`notifications.settings.levels.${level}`);
  return (
    <Select
      label={label}
      value={value}
      options={LEVELS.map((level) => ({ value: level, label: name(level) }))}
      onChange={onChange}
      trigger={(open) => (
        <Pressable
          testID={id}
          accessibilityRole="combobox"
          accessibilityLabel={label}
          accessibilityValue={{ text: name(value) }}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={open}
          className={`min-h-11 max-w-44 flex-row items-center gap-1 rounded-full bg-fill-1 px-3 active:bg-fill-2 ${
            disabled ? "opacity-60" : ""
          }`}
        >
          <Text size="subhead" className="shrink">
            {name(value)}
          </Text>
          <Icon icon={ChevronDown} size={16} tone="ink-3" />
        </Pressable>
      )}
    />
  );
}
