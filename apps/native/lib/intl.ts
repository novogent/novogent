// What hermes-engine leaves out of Intl and the shared code asks for: a tag's script and region
// (packages/i18n picks the language with it), plural forms and lists in a sentence. Each polyfill
// stands back when the engine has the real thing. Locale comes first, because the others use it.
import "@formatjs/intl-locale/polyfill.js";
import "@formatjs/intl-pluralrules/polyfill.js";
import "@formatjs/intl-listformat/polyfill.js";
import { fallbackLanguage, type Language } from "@novogent/i18n";

import ownNames from "./language-names.json";

// hermes-engine has no Intl.DisplayNames either. A language is then called what it calls itself,
// which is how the lists that choose one name it.
if (!("DisplayNames" in Intl))
  Object.assign(Intl, {
    DisplayNames: class {
      of(code: string) {
        return (ownNames as Record<string, string>)[code] ?? code;
      }
    },
  });

const data: Record<Language, () => Promise<unknown>[]> = {
  en: () => [
    import("@formatjs/intl-pluralrules/locale-data/en.js"),
    import("@formatjs/intl-listformat/locale-data/en.js"),
  ],
  tr: () => [
    import("@formatjs/intl-pluralrules/locale-data/tr.js"),
    import("@formatjs/intl-listformat/locale-data/tr.js"),
  ],
  es: () => [
    import("@formatjs/intl-pluralrules/locale-data/es.js"),
    import("@formatjs/intl-listformat/locale-data/es.js"),
  ],
  ar: () => [
    import("@formatjs/intl-pluralrules/locale-data/ar.js"),
    import("@formatjs/intl-listformat/locale-data/ar.js"),
  ],
  "pt-BR": () => [
    import("@formatjs/intl-pluralrules/locale-data/pt.js"),
    import("@formatjs/intl-listformat/locale-data/pt.js"),
  ],
  fr: () => [
    import("@formatjs/intl-pluralrules/locale-data/fr.js"),
    import("@formatjs/intl-listformat/locale-data/fr.js"),
  ],
  de: () => [
    import("@formatjs/intl-pluralrules/locale-data/de.js"),
    import("@formatjs/intl-listformat/locale-data/de.js"),
  ],
  it: () => [
    import("@formatjs/intl-pluralrules/locale-data/it.js"),
    import("@formatjs/intl-listformat/locale-data/it.js"),
  ],
  nl: () => [
    import("@formatjs/intl-pluralrules/locale-data/nl.js"),
    import("@formatjs/intl-listformat/locale-data/nl.js"),
  ],
  pl: () => [
    import("@formatjs/intl-pluralrules/locale-data/pl.js"),
    import("@formatjs/intl-listformat/locale-data/pl.js"),
  ],
  id: () => [
    import("@formatjs/intl-pluralrules/locale-data/id.js"),
    import("@formatjs/intl-listformat/locale-data/id.js"),
  ],
  ja: () => [
    import("@formatjs/intl-pluralrules/locale-data/ja.js"),
    import("@formatjs/intl-listformat/locale-data/ja.js"),
  ],
  ko: () => [
    import("@formatjs/intl-pluralrules/locale-data/ko.js"),
    import("@formatjs/intl-listformat/locale-data/ko.js"),
  ],
  "zh-Hans": () => [
    import("@formatjs/intl-pluralrules/locale-data/zh.js"),
    import("@formatjs/intl-listformat/locale-data/zh-Hans.js"),
  ],
  ru: () => [
    import("@formatjs/intl-pluralrules/locale-data/ru.js"),
    import("@formatjs/intl-listformat/locale-data/ru.js"),
  ],
  uk: () => [
    import("@formatjs/intl-pluralrules/locale-data/uk.js"),
    import("@formatjs/intl-listformat/locale-data/uk.js"),
  ],
  vi: () => [
    import("@formatjs/intl-pluralrules/locale-data/vi.js"),
    import("@formatjs/intl-listformat/locale-data/vi.js"),
  ],
  hi: () => [
    import("@formatjs/intl-pluralrules/locale-data/hi.js"),
    import("@formatjs/intl-listformat/locale-data/hi.js"),
  ],
  fa: () => [
    import("@formatjs/intl-pluralrules/locale-data/fa.js"),
    import("@formatjs/intl-listformat/locale-data/fa.js"),
  ],
  ur: () => [
    import("@formatjs/intl-pluralrules/locale-data/ur.js"),
    import("@formatjs/intl-listformat/locale-data/ur.js"),
  ],
  he: () => [
    import("@formatjs/intl-pluralrules/locale-data/he.js"),
    import("@formatjs/intl-listformat/locale-data/he.js"),
  ],
  sw: () => [
    import("@formatjs/intl-pluralrules/locale-data/sw.js"),
    import("@formatjs/intl-listformat/locale-data/sw.js"),
  ],
  ha: () => [
    import("@formatjs/intl-pluralrules/locale-data/ha.js"),
    import("@formatjs/intl-listformat/locale-data/ha.js"),
  ],
  am: () => [
    import("@formatjs/intl-pluralrules/locale-data/am.js"),
    import("@formatjs/intl-listformat/locale-data/am.js"),
  ],
  yo: () => [
    import("@formatjs/intl-pluralrules/locale-data/yo.js"),
    import("@formatjs/intl-listformat/locale-data/yo.js"),
  ],
  ro: () => [
    import("@formatjs/intl-pluralrules/locale-data/ro.js"),
    import("@formatjs/intl-listformat/locale-data/ro.js"),
  ],
  el: () => [
    import("@formatjs/intl-pluralrules/locale-data/el.js"),
    import("@formatjs/intl-listformat/locale-data/el.js"),
  ],
  hu: () => [
    import("@formatjs/intl-pluralrules/locale-data/hu.js"),
    import("@formatjs/intl-listformat/locale-data/hu.js"),
  ],
  cs: () => [
    import("@formatjs/intl-pluralrules/locale-data/cs.js"),
    import("@formatjs/intl-listformat/locale-data/cs.js"),
  ],
  sv: () => [
    import("@formatjs/intl-pluralrules/locale-data/sv.js"),
    import("@formatjs/intl-listformat/locale-data/sv.js"),
  ],
  "pt-PT": () => [
    import("@formatjs/intl-pluralrules/locale-data/pt-PT.js"),
    import("@formatjs/intl-listformat/locale-data/pt-PT.js"),
  ],
  bg: () => [
    import("@formatjs/intl-pluralrules/locale-data/bg.js"),
    import("@formatjs/intl-listformat/locale-data/bg.js"),
  ],
  da: () => [
    import("@formatjs/intl-pluralrules/locale-data/da.js"),
    import("@formatjs/intl-listformat/locale-data/da.js"),
  ],
  fi: () => [
    import("@formatjs/intl-pluralrules/locale-data/fi.js"),
    import("@formatjs/intl-listformat/locale-data/fi.js"),
  ],
  sk: () => [
    import("@formatjs/intl-pluralrules/locale-data/sk.js"),
    import("@formatjs/intl-listformat/locale-data/sk.js"),
  ],
  hr: () => [
    import("@formatjs/intl-pluralrules/locale-data/hr.js"),
    import("@formatjs/intl-listformat/locale-data/hr.js"),
  ],
  lt: () => [
    import("@formatjs/intl-pluralrules/locale-data/lt.js"),
    import("@formatjs/intl-listformat/locale-data/lt.js"),
  ],
  sl: () => [
    import("@formatjs/intl-pluralrules/locale-data/sl.js"),
    import("@formatjs/intl-listformat/locale-data/sl.js"),
  ],
  lv: () => [
    import("@formatjs/intl-pluralrules/locale-data/lv.js"),
    import("@formatjs/intl-listformat/locale-data/lv.js"),
  ],
  et: () => [
    import("@formatjs/intl-pluralrules/locale-data/et.js"),
    import("@formatjs/intl-listformat/locale-data/et.js"),
  ],
  mt: () => [
    import("@formatjs/intl-pluralrules/locale-data/mt.js"),
    import("@formatjs/intl-listformat/locale-data/mt.js"),
  ],
  ga: () => [
    import("@formatjs/intl-pluralrules/locale-data/ga.js"),
    import("@formatjs/intl-listformat/locale-data/ga.js"),
  ],
  nb: () => [
    import("@formatjs/intl-pluralrules/locale-data/nb.js"),
    import("@formatjs/intl-listformat/locale-data/nb.js"),
  ],
  "sr-Latn": () => [
    import("@formatjs/intl-pluralrules/locale-data/sr.js"),
    import("@formatjs/intl-listformat/locale-data/sr-Latn.js"),
  ],
  sq: () => [
    import("@formatjs/intl-pluralrules/locale-data/sq.js"),
    import("@formatjs/intl-listformat/locale-data/sq.js"),
  ],
  bs: () => [
    import("@formatjs/intl-pluralrules/locale-data/bs.js"),
    import("@formatjs/intl-listformat/locale-data/bs.js"),
  ],
  mk: () => [
    import("@formatjs/intl-pluralrules/locale-data/mk.js"),
    import("@formatjs/intl-listformat/locale-data/mk.js"),
  ],
  be: () => [
    import("@formatjs/intl-pluralrules/locale-data/be.js"),
    import("@formatjs/intl-listformat/locale-data/be.js"),
  ],
  is: () => [
    import("@formatjs/intl-pluralrules/locale-data/is.js"),
    import("@formatjs/intl-listformat/locale-data/is.js"),
  ],
};

/** Loads the plural forms and list words of `language`, and of the one its missing texts show in. */
export const loadIntl = (language: Language) =>
  Promise.all([...data[language](), ...data[fallbackLanguage]()]);
