import { createContext, useContext } from "react";

// Two chats can sit side by side on a wide screen. Element ids in a chat (the composer, its
// menus) stay as written in the main pane, which links and the desktop shell find by id, and take
// a suffix in the pane beside it so the page never holds one id twice.
const PaneSuffix = createContext("");

export const PaneIds = PaneSuffix.Provider;

/** An element id unique to this chat pane. */
export function usePaneId(id: string): string {
  const suffix = useContext(PaneSuffix);
  return suffix ? `${id}-${suffix}` : id;
}
