import type { SpeechLanguage } from "@novogent/api/schemas/appearance";
import { languageName, speechLanguageChoices } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Row } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { type Option, Select } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, Languages } from "lucide-react-native";

import { useShell } from "@/components/shell/shell-context";

/** The choice that follows the app's language, kept as no choice in the account. */
const APP = "app";

/** Every language to speak, named in the app's language with its own name beneath. */
function useOptions(current: SpeechLanguage | null): Option<string>[] {
  const { t, i18n } = useTranslation();
  return [
    { value: "auto", label: t("voice.language.auto") },
    ...speechLanguageChoices(i18n.language, current).map((choice) => ({
      value: choice.code,
      label: choice.name,
      ...(choice.own !== choice.name ? { detail: choice.own } : {}),
    })),
  ];
}

/** The language the person speaks to Bots, kept in their account, as a row of their account page. */
export function SpeechLanguageChoice() {
  const { t, i18n } = useTranslation();
  const { appearance } = useShell();
  const { speechLanguage: setting } = appearance.appearance;
  const options = [
    {
      value: APP,
      label: t("voice.language.app", { language: languageName(i18n.language, i18n.language) }),
    },
    ...useOptions(setting),
  ];
  const value = setting ?? APP;
  return (
    <Select
      label={t("voice.language.title")}
      value={value}
      options={options}
      onChange={(next) => appearance.update({ speechLanguage: next === APP ? null : next })}
      trigger={(open) => (
        <Row
          testID="speech-language"
          title={t("voice.language.title")}
          detail={options.find((option) => option.value === value)?.label}
          opens
          onPress={open}
        />
      )}
    />
  );
}

/**
 * The language a call hears the person in, as a white pill just above the call's controls: it starts
 * from their account's choice, and picking another moves this call only.
 */
export function CallLanguage({
  language,
  onChange,
}: {
  language: SpeechLanguage;
  onChange: (language: SpeechLanguage) => void;
}) {
  const { t, i18n } = useTranslation();
  const auto = language === "auto";
  const name = auto ? t("voice.language.auto") : languageName(language, i18n.language);
  return (
    <Select
      label={t("voice.language.title")}
      value={language}
      options={useOptions(language)}
      onChange={onChange}
      trigger={(open) => (
        <Pressable
          testID="call-language"
          accessibilityLabel={t("voice.language.call", { language: name })}
          onPress={open}
          className="min-h-control-md flex-row items-center gap-1.5 rounded-full bg-elevated ps-3 pe-2.5 shadow-card"
        >
          <Icon icon={Languages} size={16} />
          <Text size="footnote" strong numberOfLines={1} className="max-w-48">
            {auto ? t("voice.language.autoShort") : name}
          </Text>
          <Icon icon={ChevronDown} size={16} tone="ink-3" />
        </Pressable>
      )}
    />
  );
}
