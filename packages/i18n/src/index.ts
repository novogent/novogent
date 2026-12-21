import i18next, { type i18n } from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";

import type { Catalog } from "./locales/en";

import { avatarWords, loadCatalog, pickLanguage, type Language } from "./catalog";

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

/** Adds the avatar editor's words (`avatar.*`) in `language` to an instance, once. */
export async function addAvatarWords(instance: i18n, language: Language): Promise<void> {
  if (instance.getResource(language, "translation", "avatar") !== undefined) return;
  instance.addResourceBundle(
    language,
    "translation",
    { avatar: await avatarWords[language]() },
    true,
  );
}

/** The language the screen is in, for what the server writes in a person's language. */
export function useLanguage(): Language {
  const { i18n } = useTranslation();
  return pickLanguage([i18n.resolvedLanguage ?? i18n.language]);
}

export { routineSubjectWords } from "./routine-subjects";
export type { en } from "./locales/en";
export type { Catalog };
export { useTranslation };
export { I18nextProvider } from "react-i18next";
