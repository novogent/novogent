import i18next, { type Resource, type ResourceLanguage, type TFunction } from "i18next";

import type { en as english } from "./locales/en";
import type { avatar } from "./locales/en/avatar";
import type { Translated, Widen } from "./translation";

import {
  fallbackLanguage,
  isSourceLanguage,
  type Language,
  type SourceLanguage,
} from "./languages";

// The catalogs without React, for a Node process that speaks to a person and loads no renderer,
// such as the installer (apps/cli).

export {
  directionOf,
  fallbackLanguage,
  isBeta,
  joinList,
  languages,
  matchLanguage,
  pickLanguage,
  type Language,
} from "./languages";

/** A source language's words are complete; a translated one's may lack some. */
type Loaders<T> = {
  [L in Language]: () => Promise<L extends SourceLanguage ? Widen<T> : Translated>;
};

// One chunk per language, so a client downloads only the catalogs it shows.
const catalogs: Loaders<typeof english> = {
  en: () => import("./locales/en").then((module) => module.en),
  tr: () => import("./locales/tr").then((module) => module.tr),
  es: () => import("./locales/es").then((module) => module.es),
  ar: () => import("./locales/ar").then((module) => module.ar),
  "pt-BR": () => import("./locales/pt-BR").then((module) => module.ptBR),
  fr: () => import("./locales/fr").then((module) => module.fr),
  de: () => import("./locales/de").then((module) => module.de),
  it: () => import("./locales/it").then((module) => module.it),
  nl: () => import("./locales/nl").then((module) => module.nl),
  pl: () => import("./locales/pl").then((module) => module.pl),
  id: () => import("./locales/id").then((module) => module.id),
  ja: () => import("./locales/ja").then((module) => module.ja),
  ko: () => import("./locales/ko").then((module) => module.ko),
  "zh-Hans": () => import("./locales/zh-Hans").then((module) => module.zhHans),
  ru: () => import("./locales/ru").then((module) => module.ru),
  uk: () => import("./locales/uk").then((module) => module.uk),
  vi: () => import("./locales/vi").then((module) => module.vi),
  hi: () => import("./locales/hi").then((module) => module.hi),
};

/** The avatar editor's words, the `avatar.*` keys; `addAvatarWords` adds them to the screen's. */
export type AvatarWords = Widen<typeof avatar>;

// Apart from the rest, because the names of every skin are only read while a look is edited.
const avatarWords: Loaders<typeof avatar> = {
  en: () => import("./locales/en/avatar").then((module) => module.avatar),
  tr: () => import("./locales/tr/avatar").then((module) => module.avatar),
  es: () => import("./locales/es/avatar").then((module) => module.avatar),
  ar: () => import("./locales/ar/avatar").then((module) => module.avatar),
  "pt-BR": () => import("./locales/pt-BR/avatar").then((module) => module.avatar),
  fr: () => import("./locales/fr/avatar").then((module) => module.avatar),
  de: () => import("./locales/de/avatar").then((module) => module.avatar),
  it: () => import("./locales/it/avatar").then((module) => module.avatar),
  nl: () => import("./locales/nl/avatar").then((module) => module.avatar),
  pl: () => import("./locales/pl/avatar").then((module) => module.avatar),
  id: () => import("./locales/id/avatar").then((module) => module.avatar),
  ja: () => import("./locales/ja/avatar").then((module) => module.avatar),
  ko: () => import("./locales/ko/avatar").then((module) => module.avatar),
  "zh-Hans": () => import("./locales/zh-Hans/avatar").then((module) => module.avatar),
  ru: () => import("./locales/ru/avatar").then((module) => module.avatar),
  uk: () => import("./locales/uk/avatar").then((module) => module.avatar),
  vi: () => import("./locales/vi/avatar").then((module) => module.avatar),
  hi: () => import("./locales/hi/avatar").then((module) => module.avatar),
};

/** The English words, which hold every key there is. */
export const loadEnglish = catalogs.en;

type Words = readonly (readonly [Language, ResourceLanguage])[];

/** `language`'s words, and the fallback's beside a translated language, which may lack some. */
const load = (
  loaders: Record<Language, () => Promise<object>>,
  language: Language,
): Promise<Words> => {
  const needed: Language[] = isSourceLanguage(language) ? [language] : [language, fallbackLanguage];
  return Promise.all(needed.map(async (each) => [each, { ...(await loaders[each]()) }] as const));
};

/** The words the interface needs in `language`. */
export const loadWords = (language: Language): Promise<Words> => load(catalogs, language);

/** The words the avatar editor needs in `language`. */
export const loadAvatarWords = (language: Language): Promise<Words> => load(avatarWords, language);

/** What every i18next instance of Novogent starts from. */
export async function initOptions(language: Language) {
  const words = await loadWords(language);
  const resources: Resource = Object.fromEntries(
    words.map(([each, translation]) => [each, { translation }]),
  );
  return {
    resources,
    lng: language,
    // A source language has every key (the `locale-parity` validator), so only a translated one
    // reaches it; i18next also falls back for a plural form a translation lacks.
    fallbackLng: fallbackLanguage,
    interpolation: { escapeValue: false }, // React escapes output.
    returnNull: false,
  } as const;
}

/** One language's `t`, for a process that renders no React. */
export async function loadFixedT(language: Language): Promise<{ t: TFunction }> {
  const instance = i18next.createInstance();
  await instance.init(await initOptions(language));
  return { t: instance.getFixedT(language) };
}

export type { Catalog, en } from "./locales/en";
