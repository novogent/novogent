import type { ListedRun } from "@novogent/api/schemas/routines";
import { createContext, useContext } from "react";

import type { AppPage, ChatFileDoor } from "../index.ts";

/** The tabs of the chat's panel, in the order they show. */
export const PANEL_TABS = [
  "info",
  "work",
  "routines",
  "files",
  "topics",
  "pins",
  "asked",
  "finds",
] as const;
export type PanelTab = (typeof PANEL_TABS)[number];

/** A file the chat's panel reads: one of the working folder, or one a chat named. */
export type PanelFile =
  | { kind: "folder"; path: string }
  | { kind: "chat"; door: ChatFileDoor; path: string; name: string; size: number | null };

/** An app the chat's panel shows, at one of its pages (`""` for its home). */
export type PanelApp = { kind: "app"; name: string; page: string };

/** What the panel shows over its tab. */
export type PanelItem = PanelFile | PanelApp;

/**
 * Opens an app or a file from a Bot's chat: a picture in the lightbox, any other in the panel. Null
 * where the page has no panel: a group room, the Files page.
 */
export const PanelFileContext = createContext<((item: PanelItem) => void) | null>(null);

export const usePanelFile = () => useContext(PanelFileContext);

/** The file's name as a person reads it. */
export const panelFileName = (file: PanelFile): string =>
  file.kind === "chat" ? file.name : (file.path.split("/").pop() ?? file.path);

/** The app a page link of a reply opens in the panel, or null for any other page. */
export function panelApp({ kind, path }: Pick<AppPage, "kind" | "path">): PanelApp | null {
  const [, area, name, ...page] = path.split("/");
  return kind === "app" && area === "apps" && name ? { kind, name, page: page.join("/") } : null;
}

/**
 * A routine run the chat's panel reads over its tab: the routine's name, when its result landed,
 * the result the chat holds, and the run itself when the list of runs still reaches it.
 */
export interface PanelRun {
  /** Tells one opening from another, so the panel moves focus to each new one. */
  key: string;
  name: string;
  at: number | null;
  text: string | null;
  run?: ListedRun;
}

/** Opens a routine run beside the chat it shows in. Null where the page has no panel. */
export const PanelRunContext = createContext<((run: PanelRun) => void) | null>(null);

export const usePanelRun = () => useContext(PanelRunContext);

/**
 * The runs of the chat's Bot the chat knows, newest first, so a routine result stored in the chat
 * finds the run it came from. Empty in a topic and where the page reads no runs.
 */
export const ChatRunsContext = createContext<readonly ListedRun[]>([]);

export const useChatRuns = () => useContext(ChatRunsContext);
