import type {
  App,
  Clipboard,
  ContextMenuParams,
  Menu,
  MenuItemConstructorOptions as Item,
  WebContents,
} from "electron";

import { PICTURE_SCHEME } from "../shared/channels.ts";
import type { Translate } from "./strings.ts";

/** How many spellings a misspelled word offers. */
const SPELLINGS = 5;

/** What was pressed, as Chromium reports it. */
export type Pressed = Pick<
  ContextMenuParams,
  | "x"
  | "y"
  | "linkURL"
  | "srcURL"
  | "mediaType"
  | "hasImageContents"
  | "isEditable"
  | "selectionText"
  | "misspelledWord"
  | "dictionarySuggestions"
> & {
  editFlags: Pick<ContextMenuParams["editFlags"], "canCut" | "canCopy" | "canPaste">;
};

/** The page's own editing commands. */
type Commands = Pick<
  WebContents,
  "cut" | "copy" | "paste" | "selectAll" | "replaceMisspelling" | "copyImageAt" | "downloadURL"
>;

/**
 * The menu a right-click opens on text, a link, a picture or a field; empty anywhere else. A
 * picture from this computer is only drawn, so the page may copy it and no download reaches it.
 */
export function contextTemplate(
  pressed: Pressed,
  contents: Commands,
  copyText: (text: string) => void,
  t: Translate,
): Item[] {
  const { x, y, linkURL, srcURL, isEditable, editFlags } = pressed;
  const groups: Item[][] = [];
  if (isEditable && pressed.misspelledWord)
    groups.push(
      pressed.dictionarySuggestions.slice(0, SPELLINGS).map((word) => ({
        label: word,
        click: () => contents.replaceMisspelling(word),
      })),
    );
  if (linkURL)
    groups.push([{ id: "copy-link", label: t("menu.copyLink"), click: () => copyText(linkURL) }]);
  if (pressed.mediaType === "image" && pressed.hasImageContents)
    groups.push([
      { id: "copy-image", label: t("menu.copyImage"), click: () => contents.copyImageAt(x, y) },
      ...(srcURL && !srcURL.startsWith(`${PICTURE_SCHEME}:`)
        ? [
            {
              id: "save-image",
              label: t("menu.saveImage"),
              click: () => contents.downloadURL(srcURL),
            },
          ]
        : []),
    ]);
  const copy: Item = {
    id: "copy",
    label: t("menu.copy"),
    enabled: editFlags.canCopy,
    click: () => contents.copy(),
  };
  const all: Item = {
    id: "select-all",
    label: t("menu.selectAll"),
    click: () => contents.selectAll(),
  };
  if (isEditable)
    groups.push(
      [
        {
          id: "cut",
          label: t("menu.cut"),
          enabled: editFlags.canCut,
          click: () => contents.cut(),
        },
        copy,
        {
          id: "paste",
          label: t("menu.paste"),
          enabled: editFlags.canPaste,
          click: () => contents.paste(),
        },
      ],
      [all],
    );
  else if (pressed.selectionText.trim()) groups.push([copy, all]);
  return groups
    .filter((group) => group.length > 0)
    .flatMap((group, index): Item[] => (index > 0 ? [{ type: "separator" }, ...group] : group));
}

/**
 * Opens the menu in every window of the app. Where the page shows a menu of its own it cancels the
 * press, and Chromium then reports none here.
 */
export function showContextMenus(
  { app, Menu: menus, clipboard }: { app: App; Menu: typeof Menu; clipboard: Clipboard },
  t: () => Translate,
): void {
  app.on("web-contents-created", (_created, contents) => {
    contents.on("context-menu", (_event, pressed) => {
      const copyText = (text: string) => clipboard.writeText(text);
      const template = contextTemplate(pressed, contents, copyText, t());
      if (template.length === 0) return;
      menus
        .buildFromTemplate(template)
        .popup({ x: pressed.x, y: pressed.y, sourceType: pressed.menuSourceType });
    });
  });
}
