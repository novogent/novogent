import type { ListedRun } from "@novogent/api/schemas/routines";
import { createContext, useContext } from "react";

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
