import type { SpeechLanguage } from "@novogent/api/schemas/appearance";
import type {
  AccessRequestsState,
  AppearanceState,
  GroupsState,
  RosterFilter,
  RosterLayout,
  RosterState,
} from "@novogent/core";
import type { Naming } from "@novogent/core/queries";
import { createContext, useContext } from "react";

import type { SidePull } from "@/components/side-sheet";

/** What every screen of the open workspace shares. */
export interface ShellState {
  roster: RosterState;
  layout: RosterLayout;
  /** The group chats, for the roster's group rows and the group screens. */
  groups: GroupsState;
  /** People waiting to message a Bot from Telegram or WhatsApp. */
  access: AccessRequestsState;
  /** The person's choices, kept in their account: theme, words, steps, side notes, speech, zone. */
  appearance: AppearanceState;
  /** The language the person's recordings and calls are heard in. */
  spoken: SpeechLanguage;
  /** The Bot whose chat or page is open, and the group. */
  selectedId: string | null;
  selectedGroup: string | null;
  naming: Naming | null;
  setNaming: (naming: Naming | null) => void;
  /** Which Bots the list shows: all, those working, or those waiting for the person. */
  listFilter: RosterFilter;
  setListFilter: (filter: RosterFilter) => void;
  /** An iPad's width: the menu and, on the chat pages, the list stand beside the open page. */
  wide: boolean;
  /** Opens the menu over the page; it stands beside it when `wide`. */
  openMenu: () => void;
  closeMenu: () => void;
  /** How far a finger has pulled the menu out. */
  menuPull: SidePull;
  /** Opens Give a task over whatever page is open, for a Bot when one is named. */
  giveTask: (botId?: string) => void;
  /** Opens the search over everything. */
  search: () => void;
}

export const ShellContext = createContext<ShellState | null>(null);

/** The open workspace's shared state: the live roster, the groups, the choices and the sheets. */
export function useShell(): ShellState {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error("useShell is used outside the signed-in app");
  return shell;
}
