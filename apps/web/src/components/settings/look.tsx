import { CHAT_WIDTHS, type ChatWidth } from "@novogent/api/schemas/appearance";
import { TEXT_SIZES, interfaceLanguageChoices, type TextSize, type Theme } from "@novogent/core";
import { isBeta, useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Slider } from "@novogent/ui/components/slider";
import {
  Monitor,
  Moon,
  RectangleHorizontal,
  RectangleVertical,
  Square,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { useShell } from "@/components/shell/shell-context";
import { useTheme } from "@/components/theme-provider";

import { useLanguage, useTextSize } from "./preferences";

const THEME_ICONS: Record<Theme, LucideIcon> = { light: Sun, dark: Moon, system: Monitor };
/** The theme's choices in the order Settings draws them. */
const THEME_ORDER: readonly Theme[] = ["light", "dark", "system"];

/**
 * Light, dark or the system's, as a round track; the person's account keeps the choice. `icons`
 * draws each as its icon alone, with its name as the tooltip, across the width of its box.
 */
export function ThemeChoice({ icons = false }: { icons?: boolean }) {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const current = THEME_ORDER.find((value) => value === theme) ?? "system";
  return (
    <Segmented<Theme>
      legend={t("settings.appearance.theme")}
      value={current}
      onChange={setTheme}
      // Drawn at 13 px so "System" fits beside its name on a phone; the track has no smaller size.
      className={icons ? "w-full" : "shrink-0"}
      options={THEME_ORDER.map((value) => {
        const name = t(`settings.appearance.${value}`);
        const Icon = THEME_ICONS[value];
        return {
          value,
          name,
          label: icons ? <Icon className="size-4.5" strokeWidth={1.75} /> : name,
        };
      })}
    />
  );
}

/** The five text sizes, each drawn as an "A" of its size: 11 px for the smallest, 2 px a step up. */
export function TextSizeChoice() {
  const { t } = useTranslation();
  const [textSize, setTextSize] = useTextSize();
  return (
    <Segmented<TextSize>
      legend={t("settings.appearance.textSize")}
      value={textSize}
      onChange={setTextSize}
      className="w-52 shrink-0"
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

/**
 * The five text sizes as one slider between a small and a large "A". The size changes when the
 * thumb is let go: a page that grew while it was held would move the track from under the pointer.
 */
export function TextSizeSlider() {
  const { t } = useTranslation();
  const [textSize, setTextSize] = useTextSize();
  const [held, setHeld] = useState<number | null>(null);
  const sample = (size: string) => (
    <span className={`font-heading leading-none text-ink-2 ${size}`}>
      {t("settings.appearance.sample")}
    </span>
  );
  return (
    <Slider
      name="text-size"
      label={t("settings.appearance.textSize")}
      value={held ?? TEXT_SIZES.indexOf(textSize)}
      min={0}
      max={TEXT_SIZES.length - 1}
      format={(step) => t(`settings.appearance.${TEXT_SIZES[step] ?? "default"}`)}
      onChange={setHeld}
      onCommit={(step) => {
        setHeld(null);
        setTextSize(TEXT_SIZES[step] ?? "default");
      }}
      ends={[sample("text-footnote"), sample("text-title compact:text-headline")]}
      className="w-full"
    />
  );
}

/** Each width as a box that grows wider. */
const WIDTH_ICONS: Record<ChatWidth, LucideIcon> = {
  usual: RectangleVertical,
  wide: Square,
  full: RectangleHorizontal,
};

/**
 * How wide a chat's messages and composer run; it shows only in the wide frame, so its callers
 * leave it out of a narrow window. `icons` draws the choices as `ThemeChoice` does.
 */
export function ChatWidthTrack({ icons = false }: { icons?: boolean }) {
  const { t } = useTranslation();
  const { chatWidth } = useShell();
  return (
    <Segmented<ChatWidth>
      legend={t("chat.width.title")}
      value={chatWidth.width}
      onChange={chatWidth.set}
      className={icons ? "w-full" : "shrink-0"}
      options={CHAT_WIDTHS.map((value) => {
        const name = t(`chat.width.${value}`);
        const Icon = WIDTH_ICONS[value];
        return {
          value,
          name,
          label: icons ? <Icon className="size-4.5" strokeWidth={1.75} /> : name,
        };
      })}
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
      options={interfaceLanguageChoices(language).map((choice) => ({
        value: choice.language,
        label: isBeta(choice.language)
          ? t("settings.language.beta", { name: choice.name })
          : choice.name,
      }))}
      className={full ? "w-full rounded-full" : "w-52 shrink-0 rounded-full"}
    />
  );
}
