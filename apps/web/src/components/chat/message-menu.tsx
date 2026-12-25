import { conversationPlace } from "@novogent/api/schemas/conversation";
import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { Ellipsis } from "lucide-react";
import { createContext, useContext } from "react";

import { deferPopup } from "@/components/deferred-popup";

/** The conversation whose messages carry the menu. Null where a message stands outside its chat. */
export interface MessagePlace {
  /** Its name as the server keeps it: a Bot's id, `topicView` or `groupView`. */
  chat: string;
  /** Goes to a stored message of it. */
  show?: (rowId: number) => void;
  /** The message a reply longer than the screen answers; null for any other. */
  questionOf?: (rowId: number) => number | null;
}

export const MessagePlaceContext = createContext<MessagePlace | null>(null);

/** A message as its menu needs it. */
export interface MenuMessage {
  /** Its stored row; null in a group, whose messages have none. */
  rowId: number | null;
  role: "user" | "assistant";
  text: string;
}

const Menu = deferPopup("menu", () =>
  import("./message-menu-popup").then((module) => module.MessageMenuPopup),
);

/** The "…" at the end of a message's actions, with what is done less often. */
export function MessageMenu({ message }: { message: MenuMessage }) {
  const { t } = useTranslation();
  const place = useContext(MessagePlaceContext);
  if (!place) return null;
  // In a Bot's chat a message without a row is not stored yet.
  if (message.rowId === null && conversationPlace(place.chat)?.kind !== "group") return null;
  return (
    <Menu
      place={place}
      message={message}
      trigger={{
        "data-message-menu": String(message.rowId ?? ""),
        "aria-label": t("chat.actions.more"),
        title: t("chat.actions.more"),
        className: iconButtonVariants({ size: "sm" }),
        children: <Ellipsis aria-hidden />,
      }}
    />
  );
}
