import { interfaceLanguageChoices, parseLanguage, parseTheme, type Theme } from "@novogent/core";
import { isBeta, type Language, languages, useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { View } from "react-native";
import { Uniwind, useUniwind } from "uniwind";

import { speak } from "@/lib/preferences";

const THEMES: readonly Theme[] = ["light", "dark", "system"];

/** Light, dark or the phone's; the person's account keeps the choice. */
export function ThemeChoice() {
  const { t } = useTranslation();
  const { theme, hasAdaptiveThemes } = useUniwind();
  return (
    <View className="w-52">
      <Segmented<Theme>
        legend={t("settings.appearance.theme")}
        value={hasAdaptiveThemes ? "system" : parseTheme(theme)}
        onChange={(value) => Uniwind.setTheme(value)}
        options={THEMES.map((value) => ({ value, label: t(`settings.appearance.${value}`) }))}
      />
    </View>
  );
}

/** The language Novogent speaks to this person, which their account keeps. */
export function LanguageChoice() {
  const { t, i18n } = useTranslation();
  return (
    <View className="px-4 py-2">
      <Select<Language>
        testID="settings-language"
        label={t("settings.language.title")}
        value={parseLanguage(i18n.language, languages)}
        onChange={(value) => void speak(value)}
        options={interfaceLanguageChoices(i18n.language).map((choice) => ({
          value: choice.language,
          label: isBeta(choice.language)
            ? t("settings.language.beta", { name: choice.name })
            : choice.name,
        }))}
      />
    </View>
  );
}
