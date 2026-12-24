import DateTimePicker from "@expo/ui/community/datetime-picker";
import { dateFormat, deviceClock, twelveHourClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { Clock } from "lucide-react-native";
import { useState } from "react";
import { Platform, View } from "react-native";
import { useCSSVariable } from "uniwind";

/**
 * A time of day as minutes from midnight, picked on the phone's own clock face: in place on an
 * iPhone, in a dialog on Android. It is a written hour and belongs to whichever zone the form reads
 * it in. `label` names the field to a screen reader.
 */
export function TimeField({
  minutes,
  onChange,
  label,
  disabled = false,
  testID,
}: {
  minutes: number;
  onChange: (minutes: number) => void;
  label: string;
  disabled?: boolean;
  testID?: string;
}) {
  const { t, i18n } = useTranslation();
  const accent = String(useCSSVariable("--color-accent"));
  const [open, setOpen] = useState(false);
  const picker = {
    mode: "time" as const,
    // No clock change falls on this day, so every hour of it exists on every phone.
    value: new Date(2001, 0, 15, Math.floor(minutes / 60) % 24, minutes % 60),
    accentColor: accent,
  };
  const take = (date: Date) => onChange(deviceClock(date).minutes);
  if (Platform.OS === "ios")
    return (
      <View testID={testID} accessibilityLabel={label} className="min-h-control-md justify-center">
        <DateTimePicker
          {...picker}
          display="compact"
          locale={i18n.language}
          disabled={disabled}
          onValueChange={(_event, date) => take(date)}
        />
      </View>
    );
  const shown = dateFormat(i18n.language, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(Date.UTC(2001, 0, 15, Math.floor(minutes / 60) % 24, minutes % 60));
  return (
    <>
      <Pressable
        testID={testID}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityValue={{ text: shown }}
        onPress={() => setOpen(true)}
        className="min-h-control-md flex-row items-center gap-2 rounded-full bg-fill-1 px-4 py-2"
      >
        <Text size="subhead" className="tabular-nums">
          {shown}
        </Text>
        <Icon icon={Clock} size={16} tone="ink-2" />
      </Pressable>
      {open ? (
        <DateTimePicker
          {...picker}
          is24Hour={!twelveHourClock(i18n.language)}
          positiveButton={{ label: t("phone.board.choose") }}
          negativeButton={{ label: t("shell.give.cancel") }}
          onValueChange={(_event, date) => {
            setOpen(false);
            take(date);
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
