import DateTimePicker from "@expo/ui/community/datetime-picker";
import { dateFormat, deviceClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { CalendarDays } from "lucide-react-native";
import { useState } from "react";
import { Platform, View } from "react-native";
import { useCSSVariable } from "uniwind";

const isKey = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

// The system's picker works on the phone's own clock. A day is handed over as noon there and read
// back from the same clock, so no zone moves it to another day.
const toDate = (key: string) => {
  const [y = 1970, mo = 1, d = 1] = key.split("-").map(Number);
  return new Date(y, mo - 1, d, 12);
};
const toKey = (date: Date) => deviceClock(date).day;

/**
 * A calendar day as `YYYY-MM-DD`, picked in the phone's own calendar: in place on an iPhone, in a
 * dialog on Android. Days before `min` cannot be picked. `label` names the field to a screen reader.
 */
export function DateField({
  value,
  onChange,
  min,
  label,
  disabled = false,
  testID,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  label: string;
  disabled?: boolean;
  testID?: string;
}) {
  const { t, i18n } = useTranslation();
  const accent = String(useCSSVariable("--color-accent"));
  const [open, setOpen] = useState(false);
  const day = isKey(value) ? value : (min ?? toKey(new Date()));
  const picker = {
    mode: "date" as const,
    value: toDate(day),
    ...(min ? { minimumDate: toDate(min) } : {}),
    accentColor: accent,
  };
  if (Platform.OS === "ios")
    return (
      <View testID={testID} accessibilityLabel={label} className="min-h-control-md justify-center">
        <DateTimePicker
          {...picker}
          display="compact"
          locale={i18n.language}
          disabled={disabled}
          onValueChange={(_event, date) => onChange(toKey(date))}
        />
      </View>
    );
  const shown = dateFormat(i18n.language, {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.parse(`${day}T00:00:00Z`));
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
        <Text size="subhead" className="shrink">
          {shown}
        </Text>
        <Icon icon={CalendarDays} size={16} tone="ink-2" />
      </Pressable>
      {open ? (
        <DateTimePicker
          {...picker}
          positiveButton={{ label: t("phone.board.choose") }}
          negativeButton={{ label: t("shell.give.cancel") }}
          onValueChange={(_event, date) => {
            setOpen(false);
            onChange(toKey(date));
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
