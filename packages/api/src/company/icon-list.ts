import type { Language } from "@novogent/i18n/catalog";
import { iconCategories } from "@novogent/i18n/icon-categories";

import type { IconList } from "../schemas/icons";
import { iconBody } from "./page-styles";

const lists = new Map<Language, IconList>();

/** Every icon a person can choose, with its drawing and its words in `language`. */
export function iconList(language: Language): IconList {
  let list = lists.get(language);
  if (!list) {
    list = iconCategories.map(({ id, name, icons }) => ({
      id,
      name: name[language],
      icons: Object.entries(icons).flatMap(([icon, words]) => {
        const body = iconBody(icon);
        return body === null ? [] : [{ name: icon, words: words[language], body }];
      }),
    }));
    lists.set(language, list);
  }
  return list;
}
