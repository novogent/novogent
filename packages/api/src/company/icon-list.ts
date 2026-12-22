import { iconCategories, iconWords } from "@novogent/i18n/icon-categories";
import { fallbackLanguage, isSourceLanguage, type Language } from "@novogent/i18n/languages";

import type { IconList } from "../schemas/icons";
import { iconBody } from "./page-styles";

const lists = new Map<Language, IconList>();

const textOf = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** Every icon a person can choose, with its drawing and its words in `language`, else in English. */
export async function iconList(language: Language): Promise<IconList> {
  let list = lists.get(language);
  if (!list) {
    const source = isSourceLanguage(language) ? language : fallbackLanguage;
    const translated = (await iconWords[language]?.()) ?? {};
    list = iconCategories.map(({ id, name, icons }) => {
      const own = translated[id];
      const ownIcons = typeof own?.icons === "object" ? own.icons : {};
      return {
        id,
        name: textOf(own?.name) ?? name[source],
        icons: Object.entries(icons).flatMap(([icon, words]) => {
          const body = iconBody(icon);
          return body === null
            ? []
            : [{ name: icon, words: textOf(ownIcons[icon]) ?? words[source], body }];
        }),
      };
    });
    lists.set(language, list);
  }
  return list;
}
