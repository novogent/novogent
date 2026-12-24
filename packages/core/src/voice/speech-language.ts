import type { SpeechLanguage } from "@novogent/api/schemas/appearance";

/**
 * The languages a person can speak to Bots: the ones Hermes's speech-to-text services (Whisper,
 * OpenAI, ElevenLabs) hear well and its multilingual voices say. `auto` stands before them all.
 */
export const SPEECH_LANGUAGES = [
  "ar",
  "bg",
  "ca",
  "cs",
  "da",
  "de",
  "el",
  "en",
  "es",
  "et",
  "fa",
  "fi",
  "fr",
  "he",
  "hi",
  "hr",
  "hu",
  "id",
  "it",
  "ja",
  "ko",
  "lt",
  "lv",
  "ms",
  "nl",
  "no",
  "pl",
  "pt",
  "ro",
  "ru",
  "sk",
  "sl",
  "sr",
  "sv",
  "th",
  "tr",
  "uk",
  "ur",
  "vi",
  "zh",
] as const;

/**
 * The language a person speaks: their own choice, else the one the app shows them in, without its
 * script or region (`pt-BR` is spoken `pt`), or detected where the speech services do not take it.
 */
export function speechLanguageOf(
  setting: SpeechLanguage | null | undefined,
  appLanguage: string,
): SpeechLanguage {
  if (setting) return setting;
  const base = appLanguage.split("-")[0];
  // The speech services know Norwegian only as `no`.
  const spoken = base === "nb" ? "no" : base;
  return SPEECH_LANGUAGES.find((code) => code === spoken) ?? "auto";
}

/** Own names of languages Chromium ships no names in: its Intl answers with the English ones. */
const OWN_NAMES: Readonly<Record<string, string>> = {
  be: "Беларуская",
  ga: "Gaeilge",
  is: "Íslenska",
  mk: "Македонски",
  mt: "Malti",
  sq: "Shqip",
  yo: "Yorùbá",
};

/**
 * A language's name in `locale` ("Türkçe", "Turkish"), capitalized as a choice in a list (CLDR
 * writes "français"), or its code where Intl has none.
 */
export function languageName(code: string, locale: string): string {
  const own = code === locale ? OWN_NAMES[code] : undefined;
  if (own) return own;
  try {
    const name = new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code;
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    return code;
  }
}

export interface SpeechLanguageChoice {
  code: string;
  /** Its name in itself ("Deutsch"), so a person who cannot read the app's language finds theirs. */
  own: string;
  /** Its name in the app's language ("Almanca"). */
  name: string;
}

/**
 * The languages to offer, in the order of their names in `locale`; a chosen one the list lacks
 * (set on another device or by an older list) is offered too.
 */
export function speechLanguageChoices(
  locale: string,
  current?: SpeechLanguage | null,
): SpeechLanguageChoice[] {
  const codes: string[] = [...SPEECH_LANGUAGES];
  if (current && current !== "auto" && !codes.includes(current)) codes.push(current);
  return codes
    .map((code) => ({ code, own: languageName(code, code), name: languageName(code, locale) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}
