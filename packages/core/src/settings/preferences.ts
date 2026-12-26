import { TEXT_SIZES, THEMES, type TextSize, type Theme } from "@novogent/api/schemas/appearance";
import { languages, type Language } from "@novogent/i18n/languages";

import { languageName } from "../voice/speech-language.ts";

// How Novogent looks on a device: the theme, the text size and the language. Each person's choice
// lives in their account (`useAppearance`); each device also keeps the last value it applied (the
// browser's storage, the phone's), so its first frame and the sign-in page already wear it.
// Platforms read and write that stored copy; this module owns the defaults and the storage keys
// every platform shares.

export { TEXT_SIZES, THEMES, type TextSize, type Theme } from "@novogent/api/schemas/appearance";

/** How much each text size scales the root font size; every size and space follows it. */
export const TEXT_SCALE: Readonly<Record<TextSize, number>> = {
  small: 0.9,
  default: 1,
  large: 1.1,
  larger: 1.2,
  largest: 1.3,
};

/** Storage keys, the same on every platform. The web theme key is also next-themes' own. */
export const PREFERENCE_KEYS = {
  theme: "novogent-theme",
  textSize: "novogent-text-size",
  language: "novogent-language",
} as const;

const isOneOf = <T extends string>(values: readonly T[], raw: unknown): raw is T =>
  typeof raw === "string" && (values as readonly string[]).includes(raw);

/** A stored theme, or `system` for anything else (nothing stored, an old or broken value). */
export function parseTheme(raw: unknown): Theme {
  return isOneOf(THEMES, raw) ? raw : "system";
}

export function parseTextSize(raw: unknown): TextSize {
  return isOneOf(TEXT_SIZES, raw) ? raw : "default";
}

/** A stored language the app ships, or null so the device's own languages decide. */
export function parseLanguage<L extends string>(raw: unknown, supported: readonly L[]): L | null {
  return isOneOf(supported, raw) ? raw : null;
}

/**
 * The interface languages to offer, each named in itself so a person who cannot read this one
 * finds theirs, in the alphabetical order of those names for a reader of `locale`.
 */
export function interfaceLanguageChoices(locale: string): { language: Language; name: string }[] {
  return languages
    .map((language) => ({ language, name: languageName(language, language) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

/** The root font size for a text size, as a percentage of the browser's or the system's own. */
export const rootFontPercent = (size: TextSize): string => `${Math.round(TEXT_SCALE[size] * 100)}%`;

/**
 * Which side gives way when one choice differs on the device and in the account: `apply` puts the
 * account's on the device, `save` puts the device's in the account. The side that moved since they
 * last `agreed` wins, the account when both moved. Before they first agree the account wins unless
 * the device moved since the visit began (`visit`): a choice made in this browser, in this tab or
 * another, while the account's answer was on its way is newer than that answer. An account that holds
 * nothing yet takes a choice made here and gives none.
 */
export function settleChoice<T extends string>(
  account: T | null,
  device: T,
  agreed: { account: T | null; device: T } | null,
  visit: T,
): "apply" | "save" | null {
  if (account === device) return null;
  const deviceMoved = agreed
    ? agreed.account === account && agreed.device !== device
    : device !== visit;
  if (deviceMoved) return "save";
  return account === null ? null : "apply";
}
