import type { SpeechLanguage } from "@novogent/api/schemas/appearance";
import { languageName, speechLanguageChoices } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Select, type SelectOption } from "@novogent/ui/components/select";
import { Languages } from "lucide-react";
import { useMemo } from "react";

import { useShell } from "@/components/shell/shell-context";

/** The choice that follows the app's language, kept as no choice in the account. */
const APP = "app";

/** Every language to speak, named in the app's language with its own name beneath. */
function useOptions(current: SpeechLanguage | null): SelectOption<string>[] {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  return useMemo(
    () => [
      { value: "auto", label: t("voice.language.auto") },
      ...speechLanguageChoices(locale, current).map((choice) => ({
        value: choice.code,
        label: choice.name,
        ...(choice.own !== choice.name ? { detail: choice.own } : {}),
      })),
    ],
    [t, locale, current],
  );
}

/** The language the person speaks to Bots, kept in their account, on their account page. */
export function SpeechLanguageChoice() {
  const { t, i18n } = useTranslation();
  const { speechLanguage } = useShell();
  const languages = useOptions(speechLanguage.setting);
  const options = useMemo(
    () => [
      {
        value: APP,
        label: t("voice.language.app", { language: languageName(i18n.language, i18n.language) }),
      },
      ...languages,
    ],
    [t, i18n.language, languages],
  );
  return (
    <Select
      aria-label={t("voice.language.title")}
      name="speechLanguage"
      value={speechLanguage.setting ?? APP}
      onValueChange={(value) => speechLanguage.set(value === APP ? null : value)}
      options={options}
      className="w-52 shrink-0 rounded-full"
    />
  );
}

/**
 * The language a call hears the person in, as a white pill with the languages icon and the
 * language's name, just above the call's controls: it starts from their account's choice, and
 * picking another moves this call only.
 */
export function CallLanguage({
  language,
  onChange,
}: {
  language: SpeechLanguage;
  onChange: (language: SpeechLanguage) => void;
}) {
  const { t, i18n } = useTranslation();
  const options = useOptions(language);
  const name =
    language === "auto" ? t("voice.language.auto") : languageName(language, i18n.language);
  return (
    <Select
      bare
      aria-label={t("voice.language.call", { language: name })}
      data-action="call-language"
      value={language}
      onValueChange={onChange}
      options={options}
      display={() => (
        <span aria-hidden className="flex min-w-0 items-center gap-1.5">
          <Languages className="size-4 shrink-0" />
          <span className="max-w-40 truncate">
            {language === "auto" ? t("voice.language.autoShort") : name}
          </span>
        </span>
      )}
      className="pressable h-11 shrink-0 gap-1 rounded-full bg-elevated pe-2.5 ps-3 text-footnote font-semibold text-ink shadow-card hover:bg-elevated-hover data-popup-open:bg-elevated-hover"
    />
  );
}
