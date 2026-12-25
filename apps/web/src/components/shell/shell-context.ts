import type { ChatWidth, SpeechLanguage } from "@novogent/api/schemas/appearance";
import type {
  AccessRequestsState,
  GroupsState,
  RosterFilter,
  RosterLayout,
  RosterState,
} from "@novogent/core";
import type { GiveStart, Naming } from "@novogent/core/queries";
import { createContext, useContext } from "react";

import type { MentionMember } from "@/components/chat/mention";

/** The width the person gave the chat's side panel, kept in their appearance; null for the usual one. */
export interface PanelWidth {
  width: number | null;
  set: (width: number | null) => void;
}

/** The page rail and the list of chats, both out of sight or not, kept in the person's appearance. */
export interface ColumnsChoice {
  hidden: boolean;
  set: (hidden: boolean) => void;
}

/** How wide a chat's messages and composer run in a wide window, kept in the person's appearance. */
export interface ChatWidthChoice {
  width: ChatWidth;
  set: (width: ChatWidth) => void;
}

/** Whether a working Bot's steps show open, kept in the person's appearance; folded by default. */
export interface StepsOpen {
  open: boolean;
  set: (open: boolean) => void;
}

/** Whether the lookout's side notes show beside the person's chats, kept in their appearance; off by default. */
export interface LookoutChoice {
  on: boolean;
  set: (on: boolean) => void;
}

/** The language the person speaks to Bots, kept in their appearance. */
export interface SpeechLanguageState {
  /** Their choice; null follows the language the app shows them in. */
  setting: SpeechLanguage | null;
  /** The language their recordings and calls are heard in. */
  spoken: SpeechLanguage;
  set: (setting: SpeechLanguage | null) => void;
}

/** The clock the person reads times on, kept in their appearance. */
export interface TimeZoneState {
  /** Their choice; null is the zone of the device they are on. */
  setting: string | null;
  set: (setting: string | null) => void;
}

export interface ShellState {
  roster: RosterState;
  layout: RosterLayout;
  /** The group chats, for the roster's group rows and the group screens. */
  groups: GroupsState;
  /** People waiting to message a Bot from Telegram or WhatsApp, live for the superadmin only. */
  access: AccessRequestsState;
  /** The Bot whose chat or page is open. */
  selectedId: string | null;
  naming: Naming | null;
  setNaming: (naming: Naming | null) => void;
  /** True right after a keyboard walk: the selection then moves without gliding. */
  keyboardMove: boolean;
  /** At least 900 px wide: the rail and, on the chat pages, the sidebar sit beside the pane. */
  wide: boolean;
  /** Where a chat's side panel is drawn, on the island's ground beside the page; null when narrow. */
  side: HTMLElement | null;
  /** Which Bots the list shows: all, those working, or those waiting for the person. */
  listFilter: RosterFilter;
  setListFilter: (filter: RosterFilter) => void;
  panelWidth: PanelWidth;
  columns: ColumnsChoice;
  chatWidth: ChatWidthChoice;
  stepsOpen: StepsOpen;
  lookout: LookoutChoice;
  /** Whether a finished reply puts a likely next message in the empty box; off by default. */
  suggestNext: LookoutChoice;
  speechLanguage: SpeechLanguageState;
  timeZone: TimeZoneState;
  /**
   * Opens Give a task over whatever page is open, for a Bot when one is named and filled in with
   * what was taken from a chat.
   */
  giveTask: (botId?: string, start?: GiveStart) => void;
  /** Opens the same personal menu sheet from Settings and from a search. */
  editMenu: () => void;
  /** The company's Bots as words may mention them, by name or by profile name. */
  mentions: readonly MentionMember[];
}

export const ShellContext = createContext<ShellState | null>(null);

/** The app frame's shared state: the live roster, the selection, the search and section naming. */
export function useShell(): ShellState {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error("useShell is used outside the app frame");
  return shell;
}

// A menu returns focus to its trigger when it closes, unless the chosen item moved focus on purpose
// (a field it opened takes the keyboard). It lives with the frame, which loads before any menu.
let keepFocusUntil = 0;

/** The menus closing right now leave focus where the chosen item put it; the window covers a submenu closing before its parent. */
export function keepFocusAfterMenu(): void {
  keepFocusUntil = Date.now() + 1_000;
}

/** A menu popup's `finalFocus`: back to the trigger unless an item just kept focus elsewhere. */
export const menuFinalFocus = () => Date.now() > keepFocusUntil;
