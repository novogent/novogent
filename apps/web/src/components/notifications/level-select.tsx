import type { BotNotifyLevel } from "@novogent/api/schemas/notifications";
import { useTranslation } from "@novogent/i18n";
import { Select } from "@novogent/ui/components/select";

const LEVELS: readonly BotNotifyLevel[] = ["all", "needs", "off"];

/** How much a person hears from one Bot, as a compact choice for a row's end. */
export function LevelSelect({
  id,
  value,
  label,
  disabled,
  onChange,
}: {
  id: string;
  value: BotNotifyLevel;
  label: string;
  disabled?: boolean;
  onChange: (level: BotNotifyLevel) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select
      id={id}
      value={value}
      aria-label={label}
      disabled={disabled}
      options={LEVELS.map((level) => ({
        value: level,
        label: t(`notifications.settings.levels.${level}`),
      }))}
      onValueChange={onChange}
      className="h-11 w-auto max-w-44 rounded-full bg-fill-2 px-3 text-subhead"
    />
  );
}
