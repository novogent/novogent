import type { SpeechLanguage } from "@novogent/api/schemas/appearance";
import type { Section } from "@novogent/api/schemas/roster";
import type { AccessRequestsState, GroupsState, RosterFilter, RosterState } from "@novogent/core";
import { createContext, useContext } from "react";

import type { MentionMember } from "@/components/chat/mention";

/** A section being named in place: a new one, with the Bots to file on it, or a rename. */
export type Naming =
  | { mode: "new"; botIds: string[] }
  | { mode: "rename"; id: string; name: string };

/** The width the person gave the chat's side panel, kept in their appearance; null for the usual one. */
export interface PanelWidth {
  width: number | null;
  set: (width: number | null) => void;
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

/** The person's order and folds of the roster's sections, kept in their appearance. */
export interface RosterLayout {
  /** The sections in the person's order. */
  sections: Section[];
  /** How many of them come before the Bots on no section. */
  looseAt: number;
  /** Folded sections, and `LOOSE_PLACE` for the Bots on no section. */
  folded: ReadonlySet<string>;
  setFolded: (id: string, folded: boolean) => void;
  /** Moves a section, or `LOOSE_PLACE`, to place `to` of the whole order. */
  move: (id: string, to: number) => void;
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
  stepsOpen: StepsOpen;
  lookout: LookoutChoice;
  speechLanguage: SpeechLanguageState;
  timeZone: TimeZoneState;
  /** Opens Give a task over whatever page is open, for a Bot when one is named. */
  giveTask: (botId?: string) => void;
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
