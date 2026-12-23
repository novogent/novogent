import i18next, {
  type FormatFunction,
  type FormatterModule,
  type Resource,
  type ResourceLanguage,
  type TFunction,
} from "i18next";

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
  fa: () => import("./locales/fa").then((module) => module.fa),
  ur: () => import("./locales/ur").then((module) => module.ur),
  he: () => import("./locales/he").then((module) => module.he),
  sw: () => import("./locales/sw").then((module) => module.sw),
  ha: () => import("./locales/ha").then((module) => module.ha),
  am: () => import("./locales/am").then((module) => module.am),
  yo: () => import("./locales/yo").then((module) => module.yo),
  ro: () => import("./locales/ro").then((module) => module.ro),
  el: () => import("./locales/el").then((module) => module.el),
  hu: () => import("./locales/hu").then((module) => module.hu),
  cs: () => import("./locales/cs").then((module) => module.cs),
  sv: () => import("./locales/sv").then((module) => module.sv),
  "pt-PT": () => import("./locales/pt-PT").then((module) => module.ptPT),
  bg: () => import("./locales/bg").then((module) => module.bg),
  da: () => import("./locales/da").then((module) => module.da),
  fi: () => import("./locales/fi").then((module) => module.fi),
  sk: () => import("./locales/sk").then((module) => module.sk),
  hr: () => import("./locales/hr").then((module) => module.hr),
  lt: () => import("./locales/lt").then((module) => module.lt),
  sl: () => import("./locales/sl").then((module) => module.sl),
  lv: () => import("./locales/lv").then((module) => module.lv),
  et: () => import("./locales/et").then((module) => module.et),
  mt: () => import("./locales/mt").then((module) => module.mt),
  ga: () => import("./locales/ga").then((module) => module.ga),
  nb: () => import("./locales/nb").then((module) => module.nb),
  "sr-Latn": () => import("./locales/sr-Latn").then((module) => module.srLatn),
  sq: () => import("./locales/sq").then((module) => module.sq),
  bs: () => import("./locales/bs").then((module) => module.bs),
  mk: () => import("./locales/mk").then((module) => module.mk),
  be: () => import("./locales/be").then((module) => module.be),
  is: () => import("./locales/is").then((module) => module.is),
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
  fa: () => import("./locales/fa/avatar").then((module) => module.avatar),
  ur: () => import("./locales/ur/avatar").then((module) => module.avatar),
  he: () => import("./locales/he/avatar").then((module) => module.avatar),
  sw: () => import("./locales/sw/avatar").then((module) => module.avatar),
  ha: () => import("./locales/ha/avatar").then((module) => module.avatar),
  am: () => import("./locales/am/avatar").then((module) => module.avatar),
  yo: () => import("./locales/yo/avatar").then((module) => module.avatar),
  ro: () => import("./locales/ro/avatar").then((module) => module.avatar),
  el: () => import("./locales/el/avatar").then((module) => module.avatar),
  hu: () => import("./locales/hu/avatar").then((module) => module.avatar),
  cs: () => import("./locales/cs/avatar").then((module) => module.avatar),
  sv: () => import("./locales/sv/avatar").then((module) => module.avatar),
  "pt-PT": () => import("./locales/pt-PT/avatar").then((module) => module.avatar),
  bg: () => import("./locales/bg/avatar").then((module) => module.avatar),
  da: () => import("./locales/da/avatar").then((module) => module.avatar),
  fi: () => import("./locales/fi/avatar").then((module) => module.avatar),
  sk: () => import("./locales/sk/avatar").then((module) => module.avatar),
  hr: () => import("./locales/hr/avatar").then((module) => module.avatar),
  lt: () => import("./locales/lt/avatar").then((module) => module.avatar),
  sl: () => import("./locales/sl/avatar").then((module) => module.avatar),
  lv: () => import("./locales/lv/avatar").then((module) => module.avatar),
  et: () => import("./locales/et/avatar").then((module) => module.avatar),
  mt: () => import("./locales/mt/avatar").then((module) => module.avatar),
  ga: () => import("./locales/ga/avatar").then((module) => module.avatar),
  nb: () => import("./locales/nb/avatar").then((module) => module.avatar),
  "sr-Latn": () => import("./locales/sr-Latn/avatar").then((module) => module.avatar),
  sq: () => import("./locales/sq/avatar").then((module) => module.avatar),
  bs: () => import("./locales/bs/avatar").then((module) => module.avatar),
  mk: () => import("./locales/mk/avatar").then((module) => module.avatar),
  be: () => import("./locales/be/avatar").then((module) => module.avatar),
  is: () => import("./locales/is/avatar").then((module) => module.avatar),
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

/**
 * How a value stands in a text: `{{count, number}}` grouped, and any other number in the language's
 * own digits, as `Intl` writes the dates and amounts beside it. A port is part of an address, which
 * keeps 0 to 9.
 */
const inText: FormatFunction = (value: unknown, format, language, options) => {
  if (typeof value !== "number" || !language) return value as string;
  if (format === "number") return numberFormat(language, true).format(value);
  return options?.interpolationkey === "port"
    ? String(value)
    : numberFormat(language, false).format(value);
};

const numberFormats = new Map<string, Intl.NumberFormat>();

function numberFormat(language: string, useGrouping: boolean): Intl.NumberFormat {
  const key = `${language} ${useGrouping}`;
  const known = numberFormats.get(key) ?? new Intl.NumberFormat(language, { useGrouping });
  numberFormats.set(key, known);
  return known;
}

/** The formatter each instance `use`s: i18next replaces an `interpolation.format` with its own. */
export const numbersInText: FormatterModule = {
  type: "formatter",
  init: () => {},
  add: () => {},
  addCached: () => {},
  format: inText,
};

/** What every i18next instance of Novogent starts from, beside `numbersInText`. */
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
    // React escapes output.
    interpolation: { escapeValue: false, alwaysFormat: true },
    returnNull: false,
  } as const;
}

/** One language's `t`, for a process that renders no React. */
export async function loadFixedT(language: Language): Promise<{ t: TFunction }> {
  const instance = i18next.createInstance();
  await instance.use(numbersInText).init(await initOptions(language));
  return { t: instance.getFixedT(language) };
}

export type { Catalog, en } from "./locales/en";
