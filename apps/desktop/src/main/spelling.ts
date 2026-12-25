/** The dictionary for one language, or null where Chromium has none that fits. */
function dictionaryFor(language: string, available: ReadonlySet<string>): string | null {
  let locale: Intl.Locale;
  try {
    locale = new Intl.Locale(language);
  } catch {
    return null;
  }
  if (available.has(locale.baseName)) return locale.baseName;
  // Latin Serbian must not get the Cyrillic dictionary, which would underline every word.
  if (locale.script) return null;
  if (available.has(locale.language)) return locale.language;
  const { region } = new Intl.Locale(locale.language).maximize();
  const usual = `${locale.language}-${region}`;
  return available.has(usual) ? usual : null;
}

/**
 * The dictionaries for what a person writes: their language in Novogent and those of the computer.
 * Novogent's "en" names no country, so a computer set to British English decides which one it is.
 */
export function spellingLanguages(
  novogent: string,
  system: readonly string[],
  available: readonly string[],
): string[] {
  const known = new Set(available);
  const find = (language: string) => dictionaryFor(language, known);
  const base = (language: string) => language.split("-")[0];
  const ofSystem = system.flatMap((language) => find(language) ?? []);
  const decided =
    !novogent.includes("-") && ofSystem.some((language) => base(language) === novogent);
  const own = decided ? null : find(novogent);
  return [...new Set([...(own ? [own] : []), ...ofSystem])];
}
