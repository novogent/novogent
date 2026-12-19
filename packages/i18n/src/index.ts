import i18next, { type i18n } from "i18next";
import { initReactI18next } from "react-i18next";

import type { Catalog } from "./locales/en";

import { loadCatalog, type Language } from "./catalog";

export {
  fallbackLanguage,
  languages,
  loadCatalog,
  loadFixedT,
  matchLanguage,
  pickLanguage,
  type Language,
} from "./catalog";

/**
 * Creates an i18n instance holding only `language`'s catalog. Every catalog has every key (the
 * `locale-parity` validator), so nothing falls back to a second language.
 */
export async function createI18n(language: Language): Promise<i18n> {
  const instance = i18next.createInstance();
  await instance.use(initReactI18next).init({
    resources: { [language]: { translation: await loadCatalog(language) } },
    lng: language,
    fallbackLng: false,
    interpolation: { escapeValue: false }, // React escapes output.
    returnNull: false,
  });
  return instance;
}

/** Switches an instance to `language`, loading that catalog first when the instance lacks it. */
export async function changeLanguage(instance: i18n, language: Language): Promise<void> {
  if (!instance.hasResourceBundle(language, "translation")) {
    instance.addResourceBundle(language, "translation", await loadCatalog(language));
  }
  await instance.changeLanguage(language);
}

export type { en } from "./locales/en";
export type { Catalog };
export { I18nextProvider, useTranslation } from "react-i18next";
