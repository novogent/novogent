// The one list of the languages Novogent speaks. It imports nothing, so any package, build script
// or schema can read it without loading a catalog.

/** The interface languages, as BCP 47 codes; each has a directory under `locales/`. */
export const languages = [
  "tr",
  "en",
  "es",
  "ar",
  "pt-BR",
  "fr",
  "de",
  "it",
  "nl",
  "pl",
  "id",
  "ja",
  "ko",
  "zh-Hans",
  "ru",
  "uk",
  "vi",
  "hi",
  "fa",
  "ur",
  "he",
  "sw",
  "ha",
  "am",
  "yo",
  "ro",
  "el",
  "hu",
  "cs",
  "sv",
  "pt-PT",
  "bg",
  "da",
  "fi",
  "sk",
  "hr",
  "lt",
  "sl",
  "lv",
  "et",
  "mt",
  "ga",
  "nb",
  "sr-Latn",
  "sq",
  "bs",
  "mk",
  "be",
  "is",
] as const;
export type Language = (typeof languages)[number];

/** What a text missing from a translated language is shown in. */
export const fallbackLanguage = "en" satisfies Language;

/**
 * The languages every change writes its texts in. The others are translated from them in batches
 * (`pnpm i18n`), so a text can be missing there and shows in `fallbackLanguage` meanwhile.
 */
export const sourceLanguages = ["en", "tr"] as const satisfies readonly Language[];
export type SourceLanguage = (typeof sourceLanguages)[number];

export const isSourceLanguage = (language: string): language is SourceLanguage =>
  sourceLanguages.some((source) => source === language);

/** Languages a native speaker has read through; the interface marks every other one as a beta. */
const proofread: readonly Language[] = ["en", "tr"];

export const isBeta = (language: Language): boolean => !proofread.includes(language);

const RIGHT_TO_LEFT = new Set(["Arab", "Hebr"]);

/** A tag with the script and region it implies (`zh-TW` is `zh-Hant-TW`), or null for no tag. */
function parts(tag: string): Intl.Locale | null {
  try {
    return new Intl.Locale(tag).maximize();
  } catch {
    return null;
  }
}

/** Which way `language` is written, for `<html dir>`. */
export function directionOf(language: string): "ltr" | "rtl" {
  return RIGHT_TO_LEFT.has(parts(language)?.script ?? "") ? "rtl" : "ltr";
}

/** The comma each script sets between the items of a list, with its space; Latin's stands for the rest. */
const COMMAS: Readonly<Record<string, string>> = {
  Arab: "\u060C ",
  Ethi: "\u1363 ",
  Hans: "\u3001",
  Hant: "\u3001",
  Jpan: "\u3001",
};

/**
 * Items side by side with the language's own comma and no "and", for names in a label or a detail
 * line. A list inside a sentence takes `Intl.ListFormat`, which has no such form in every language.
 */
export function joinList(items: readonly string[], language: string): string {
  return items.join(COMMAS[parts(language)?.script ?? ""] ?? ", ");
}

/**
 * What readers of a language take when their own tag is not there: Portuguese outside Brazil follows
 * Portugal, both written Norwegians are read by all, and Serbian readers know both its scripts.
 */
export const readsInstead: Readonly<Record<string, string>> = {
  pt: "pt-PT",
  no: "nb",
  nn: "nb",
  sr: "sr-Latn",
};

/**
 * The first of the preferred tags that one of `supported` answers. A region is no obstacle
 * (`es-MX` reads `es`), another script is (`zh-TW` does not read `zh-Hans`), except where
 * `readsInstead` says otherwise.
 */
export function nearestLanguage<L extends string>(
  preferred: readonly string[],
  supported: readonly L[],
): L | null {
  for (const tag of preferred) {
    const wanted = parts(tag);
    if (!wanted) continue;
    const near = supported.filter((language) => {
      const own = parts(language);
      return own?.language === wanted.language && own.script === wanted.script;
    });
    const match =
      near.find((language) => parts(language)?.region === wanted.region) ??
      supported.find((language) => language === readsInstead[wanted.language]) ??
      near[0];
    if (match) return match;
  }
  return null;
}

/** The first supported language in the user's preferred list (e.g. navigator.languages), if any. */
export function matchLanguage(preferred: readonly string[] = []): Language | null {
  return nearestLanguage(preferred, languages);
}

/** The first supported language from the user's preferred list, else `fallbackLanguage`. */
export function pickLanguage(preferred: readonly string[] = []): Language {
  return matchLanguage(preferred) ?? fallbackLanguage;
}
