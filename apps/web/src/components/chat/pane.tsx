import { createContext, useContext } from "react";

import { columnsPlace, type ChatColumn, type ChatPlace } from "./columns";

// Several chats can sit side by side on a wide screen. Element ids in a chat (the composer, its
// menus) stay as written in the first column, which links and the desktop shell find by id, and
// take a suffix in the others so the page never holds one id twice.
interface Pane {
  suffix: string;
  /** Where a chat opens in this column, the others staying as they are. */
  place: (chat: ChatColumn) => ChatPlace;
}

const PaneContext = createContext<Pane | null>(null);

export const PaneProvider = PaneContext.Provider;

/** The id suffix of the column at that place. */
export const paneSuffix = (index: number): string =>
  index === 0 ? "" : index === 1 ? "beside" : `beside-${index}`;

/** An element id unique to this chat pane. */
export function usePaneId(id: string): string {
  const suffix = useContext(PaneContext)?.suffix;
  return suffix ? `${id}-${suffix}` : id;
}

const alone = (chat: ChatColumn): ChatPlace => columnsPlace(chat);

/** Where a chat opens from here: in its own column of the chat page, elsewhere as the whole page. */
export function useChatPlace(): (chat: ChatColumn) => ChatPlace {
  return useContext(PaneContext)?.place ?? alone;
}
