import { TEXT_SIZES, type TextSize, type Theme } from "@novogent/core";
import { languages, useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";

import { useTheme } from "@/components/theme-provider";

import { useLanguage, useTextSize } from "./preferences";

const THEME_ICONS: Record<Theme, LucideIcon> = { light: Sun, dark: Moon, system: Monitor };
/** The theme's choices in the order Settings draws them. */
const THEME_ORDER: readonly Theme[] = ["light", "dark", "system"];

/** Light, dark or the system's, as a round track; the person's account keeps the choice. */
export function ThemeChoice({ withIcons = false }: { withIcons?: boolean }) {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const current = THEME_ORDER.find((value) => value === theme) ?? "system";
  return (
    <Segmented<Theme>
      legend={t("settings.appearance.theme")}
      value={current}
      onChange={setTheme}
      // Drawn at 13 px so "System" fits beside its name on a phone; the track has no smaller size.
      className="shrink-0"
      options={THEME_ORDER.map((value) => {
        const name = t(`settings.appearance.${value}`);
        const Icon = THEME_ICONS[value];
        return {
          value,
          name,
          label: withIcons ? (
            <span className="flex items-center justify-center gap-1.5">
              <Icon className="size-4 shrink-0" strokeWidth={1.75} />
              <span className="hidden @min-[18rem]:inline">{name}</span>
            </span>
          ) : (
            name
          ),
        };
      })}
    />
  );
}

/** The five text sizes, each drawn as an "A" of its size: 11 px for the smallest, 2 px a step up. */
export function TextSizeChoice({ full = false }: { full?: boolean }) {
  const { t } = useTranslation();
  const [textSize, setTextSize] = useTextSize();
  return (
    <Segmented<TextSize>
      legend={t("settings.appearance.textSize")}
      value={textSize}
      onChange={setTextSize}
      className={full ? "w-full" : "w-52 shrink-0"}
      options={TEXT_SIZES.map((value, index) => ({
        value,
        name: t(`settings.appearance.${value}`),
        label: (
          <span className="font-heading leading-none" style={{ fontSize: 11 + 2 * index }}>
            {t("settings.appearance.sample")}
          </span>
        ),
      }))}
    />
  );
}

/** The interface language, each named in itself so a person who cannot read this one finds theirs. */
export function LanguageChoice({ id, full = false }: { id?: string; full?: boolean }) {
  const { t } = useTranslation();
  const [language, setLanguage] = useLanguage();
  return (
    <Select
      id={id}
      aria-label={t("settings.language.title")}
      name="language"
      value={language}
      onValueChange={setLanguage}
      options={languages.map((value) => ({ value, label: t(`settings.language.${value}`) }))}
      className={full ? "w-full rounded-full" : "w-52 shrink-0 rounded-full"}
    />
  );
}
