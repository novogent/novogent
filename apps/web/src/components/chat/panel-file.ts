import type { AppPage } from "@novogent/core";
import { createContext, useContext, type MouseEvent } from "react";

/** How the server reads a file a chat named, by where it came from. */
export type ChatFileDoor =
  /** A picture a step produced, a reply handed over or a person attached (`files.image`). */
  | "image"
  /** A file a Bot's reply handed over (`files.deliverable`). */
  | "deliverable"
  /** A file a person sent with a message (`files.attachment`). */
  | "attachment";

/** A file the chat's panel reads: one of the working folder, or one a chat named. */
export type PanelFile =
  | { kind: "folder"; path: string }
  | { kind: "chat"; door: ChatFileDoor; path: string; name: string; size: number | null };

/** An app the chat's panel shows, at one of its pages (`""` for its home). */
export type PanelApp = { kind: "app"; name: string; page: string };

/** What the panel shows over its tab. */
export type PanelItem = PanelFile | PanelApp;

/**
 * Opens an app or a file from a Bot's chat: a picture in the lightbox, any other in the panel (the side panel
 * when wide, the drawer elsewhere). Null where the page has no panel: a group room, the Files page.
 */
export const PanelFileContext = createContext<((item: PanelItem) => void) | null>(null);

export const usePanelFile = () => useContext(PanelFileContext);

/**
 * A plain click on a file's or an app's link opens it beside the chat; a modified or middle click keeps the
 * link's own behaviour (a new tab, the Files page).
 */
export function openBeside<Item extends PanelItem>(
  event: MouseEvent<HTMLAnchorElement>,
  open: ((item: Item) => void) | null,
  file: Item,
): void {
  if (!open || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open(file);
}

/** The file's name as a person reads it. */
export const panelFileName = (file: PanelFile): string =>
  file.kind === "chat" ? file.name : (file.path.split("/").pop() ?? file.path);

/** The app a page link of a reply opens in the panel, or null for any other page. */
export function panelApp({ kind, path }: Pick<AppPage, "kind" | "path">): PanelApp | null {
  const [, area, name, ...page] = path.split("/");
  return kind === "app" && area === "apps" && name ? { kind, name, page: page.join("/") } : null;
}
