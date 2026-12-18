import i18next, { type TFunction } from "i18next";

import type { Catalog } from "./locales/en";

// The catalogs without React, for a Node process that speaks to a person and loads no renderer,
// such as the installer (apps/cli).

export const languages = ["tr", "en"] as const;
export type Language = (typeof languages)[number];
export const fallbackLanguage: Language = "en";

// One chunk per language, so a client downloads only the catalog it shows.
const catalogs: Record<Language, () => Promise<Catalog>> = {
  en: () => import("./locales/en").then((module) => module.en),
  tr: () => import("./locales/tr").then((module) => module.tr),
};

/** Loads one language's catalog; each language is its own module chunk in a bundled client. */
export function loadCatalog(language: Language): Promise<Catalog> {
  return catalogs[language]();
}

/** One language's catalog and an i18next `t` fixed to it, for a process that renders no React. */
export async function loadFixedT(language: Language): Promise<{ catalog: Catalog; t: TFunction }> {
  const catalog = await loadCatalog(language);
  const instance = i18next.createInstance();
  await instance.init({
    resources: { [language]: { translation: catalog } },
    lng: language,
    fallbackLng: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  });
  return { catalog, t: instance.getFixedT(language) };
}

/** Picks the first supported language from the user's preferred list (e.g. navigator.languages). */
export function pickLanguage(preferred: readonly string[] = []): Language {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split("-")[0];
    const match = languages.find((l) => l === base);
    if (match) return match;
  }
  return fallbackLanguage;
}

export type { Catalog, en } from "./locales/en";
