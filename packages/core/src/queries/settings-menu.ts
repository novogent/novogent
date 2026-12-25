import {
  MENU_GROUPS_MAX,
  menuLayoutSchema,
  type MenuLayout,
  type MenuState,
} from "@novogent/api/schemas/menu";
import { useTranslation } from "@novogent/i18n";
import { useRef, useState } from "react";

import {
  keepLacked,
  knownMenu,
  menuStep,
  placeMenuGroup,
  placeMenuPage,
  type MenuSpot,
} from "../index.ts";
import { useMenuChanges } from "./menu.ts";

/** A page the menu can show, by its address and the name a person reads. */
export interface MenuChoice {
  id: string;
  title: string;
}

/** A group while it is edited; `key` stays its own while its place and name change. */
export type MenuDraftGroup = MenuLayout[number] & { key: number };

/**
 * The person's menu while they arrange it. It keeps the revision it was opened on, so a change a
 * Bot or another device made meanwhile is refused instead of overwritten. `lacks` names the pages this
 * client does not have, which keep their place in the menu.
 */
export function useMenuDraft(
  initial: MenuState,
  choices: readonly MenuChoice[],
  onClose: () => void,
  lacks: readonly string[] = [],
) {
  const { t } = useTranslation();
  const [{ revision, canUndo, layout }] = useState(initial);
  const changes = useMenuChanges(onClose);
  const { busy } = changes;
  const [groups, setGroups] = useState<readonly MenuDraftGroup[]>(() =>
    knownMenu(
      initial.layout.map((group, key) => ({ ...group, key })),
      new Set(choices.map(({ id }) => id)),
    ),
  );
  const nextKey = useRef(groups.length);
  const [notice, setNotice] = useState("");
  const [invalid, setInvalid] = useState<number | null>(null);
  const titles = new Map(choices.map(({ id, title }) => [id, title]));
  const shown = new Set(groups.flatMap((group) => group.items));
  const named = groups.map(({ title }, index) => ({
    index,
    name: title === null ? t("menuEditor.main") : title.trim() || t("menuEditor.untitled"),
  }));
  const canAdd = groups.length < MENU_GROUPS_MAX;

  function change(next: readonly MenuDraftGroup[]) {
    setInvalid(null);
    setGroups(next);
  }

  return {
    groups,
    /** The groups' names, for the menus that list them. */
    named,
    shown,
    canAdd,
    canUndo,
    busy,
    /** What the last change did, for a screen reader. */
    notice,
    /** The group whose name cannot be saved; 0 for a menu that cannot be saved as a whole. */
    invalid,
    rename: (index: number, title: string) =>
      change(groups.map((group, at) => (at === index ? { ...group, title } : group))),
    /** Adds a group, empty or starting with `page`; its index, or null when it cannot. */
    addGroup: (page?: string): number | null => {
      if (busy || !canAdd) return null;
      const added = [...groups, { title: "", items: [], key: nextKey.current++ }];
      change(page ? placeMenuPage(added, page, { group: groups.length, before: null }) : added);
      return groups.length;
    },
    /** Takes a group away; its pages go to the main list. */
    removeGroup: (index: number) => {
      const [main, ...rest] = groups;
      const removed = groups[index];
      if (!main || !removed || index === 0) return;
      setNotice(t("menuEditor.ungrouped", { name: named[index]?.name }));
      change([
        { ...main, items: [...main.items, ...removed.items] },
        ...rest.filter((group) => group !== removed),
      ]);
    },
    moveGroup: (from: number, before: number) => {
      const group = groups[from];
      const next = placeMenuGroup(groups, from, before);
      if (busy || !group || next === groups) return;
      setNotice(
        t("menuEditor.movedGroup", { name: named[from]?.name, position: next.indexOf(group) }),
      );
      change(next);
    },
    /** Puts a page in a place of the menu, or off it. */
    movePage: (id: string, spot: MenuSpot | null) => {
      const title = titles.get(id);
      const next = placeMenuPage(groups, id, spot);
      if (busy || title === undefined || next === groups) return;
      setNotice(
        spot
          ? t("menuEditor.placed", {
              name: title,
              group: named[spot.group]?.name,
              position: (next[spot.group]?.items.indexOf(id) ?? 0) + 1,
            })
          : t("menuEditor.hidden", { name: title }),
      );
      change(next);
    },
    /** Where a page's menu can send it: a step up or down, and the groups it is not in. */
    movesOf: (id: string) => ({
      up: menuStep(groups, id, "up"),
      down: menuStep(groups, id, "down"),
      groups: named.filter(({ index }) => !groups[index]?.items.includes(id)),
    }),
    /** Saves the menu; the group whose name stops it, or null once it is on its way. */
    save: (): number | null => {
      const result = menuLayoutSchema.safeParse(
        keepLacked(groups, layout, lacks).map(({ title, items }) => ({ title, items })),
      );
      if (result.success) {
        changes.save(revision, result.data);
        return null;
      }
      const [index, field] = result.error.issues[0]?.path ?? [];
      const at = typeof index === "number" && index > 0 && field === "title" ? index : 0;
      setInvalid(at);
      return at;
    },
    undo: () => changes.undo(revision),
    reset: () => changes.save(revision, null),
  };
}
