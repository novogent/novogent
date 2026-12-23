import i18next, { type i18n } from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";

import type { Catalog } from "./locales/en";

import {
  initOptions,
  loadAvatarWords,
  loadWords,
  numbersInText,
  pickLanguage,
  type Language,
} from "./catalog";

export {
  directionOf,
  fallbackLanguage,
  isBeta,
  joinList,
  languages,
  loadEnglish,
  loadFixedT,
  matchLanguage,
  pickLanguage,
  type Language,
} from "./catalog";

const REWORD = "reword";

/**
 * Creates an i18n instance holding `language`'s catalog, and English beside a translated one,
 * whose missing texts show in it.
 */
export async function createI18n(language: Language): Promise<i18n> {
  const instance = i18next.createInstance();
  await instance
    .use(numbersInText)
    .use(initReactI18next)
    .init({
      ...(await initOptions(language)),
      react: { bindI18n: `languageChanged ${REWORD}` },
    });
  return instance;
}

/**
 * Draws everything that holds words again in the same language, for what reads in them otherwise
 * than before: the times, once the reader's clock moved.
 */
export const reword = (instance: i18n): void => instance.emit(REWORD);

/** Switches an instance to `language`, loading the catalogs it needs first. */
export async function changeLanguage(instance: i18n, language: Language): Promise<void> {
  for (const [each, words] of await loadWords(language))
    if (!instance.hasResourceBundle(each, "translation"))
      instance.addResourceBundle(each, "translation", words);
  await instance.changeLanguage(language);
}

/** Adds the avatar editor's words (`avatar.*`) in `language` to an instance, once. */
export async function addAvatarWords(instance: i18n, language: Language): Promise<void> {
  for (const [each, avatar] of await loadAvatarWords(language))
    if (instance.getResource(each, "translation", "avatar") === undefined)
      instance.addResourceBundle(each, "translation", { avatar }, true);
}

/** The language the screen is in, for what the server writes in a person's language. */
export function useLanguage(): Language {
  const { i18n } = useTranslation();
  return pickLanguage([i18n.language]);
}

export type { en } from "./locales/en";
export type { Catalog };
export { useTranslation };
export { I18nextProvider } from "react-i18next";
