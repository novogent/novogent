import { useParams } from "@tanstack/react-router";

import { useShownPath } from "./shown-path";

/**
 * True on the chat pages, where the wide frame shows the list of Bots and the rail lights Chats: the
 * home that picks a chat, a Bot's chat and pages, and a group's chat. Making a Bot or a group is not
 * one, and neither is any other page. It reads the page on screen (`useShownPath`), as the params
 * do: mixed with the location, it would hide the list while a route's code loads.
 */
export function useChatPage(): boolean {
  const params = useParams({ strict: false });
  const home = useShownPath() === "/";
  return home || params.botId !== undefined || params.groupId !== undefined;
}
