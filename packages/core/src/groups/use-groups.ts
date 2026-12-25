import type { AppRouterClient } from "@novogent/api/routers/index";
import type { Group, GroupsEvent } from "@novogent/api/schemas/groups";
import { groupView } from "@novogent/api/schemas/group-id";
import { useEffect, useMemo, useState } from "react";

import { followLive } from "../live-feed.ts";
import { useSeen, useSeenWhileOpen } from "../react/use-seen.ts";
import { groupsByActivity, groupUnread } from "./lines.ts";

export interface GroupsState {
  /** `unavailable`: this Hermes cannot run group chats. */
  status: "loading" | GroupsEvent["status"];
  /** The groups that open. */
  groups: Group[];
  /** Groups that lost a Bot, which the person may only delete; nothing here opens or is unread. */
  closed: Group[];
  /** Groups whose newest reply came after the person last looked. */
  unread: ReadonlySet<string>;
}

/**
 * The company's group chats for any React client, newest activity first, with what is unread
 * for this person. The group on screen (`viewing`) reads as seen whenever it moves.
 */
export function useGroups({
  client,
  viewing = null,
}: {
  client: AppRouterClient;
  viewing?: string | null;
}): GroupsState {
  const [event, setEvent] = useState<GroupsEvent | null>(null);
  const { marks, store } = useSeen(client);

  useEffect(
    () =>
      followLive(client, (signal) => {
        if (signal.type === "groups") setEvent(signal.groups);
        else if (signal.type === "drop")
          setEvent((current) => (current ? { ...current, status: "unreachable" } : current));
      }),
    [client],
  );

  const { groups, closed } = useMemo(() => {
    const listed = groupsByActivity(event?.groups ?? []);
    return {
      groups: listed.filter((group) => !group.closed),
      closed: listed.filter((group) => group.closed),
    };
  }, [event]);

  // A group first met starts as read; the one on screen reads as seen as it moves.
  useEffect(() => {
    if (marks) store.meet(groups.map(({ id, seq }) => ({ chat: groupView(id), at: seq })));
  }, [groups, marks, store]);
  useSeenWhileOpen(
    store,
    viewing ? groupView(viewing) : null,
    groups.find(({ id }) => id === viewing)?.seq,
  );

  const unread = useMemo(
    () =>
      new Set(
        groups
          .filter(
            (group) => group.id !== viewing && groupUnread(group, marks?.[groupView(group.id)]),
          )
          .map(({ id }) => id),
      ),
    [groups, marks, viewing],
  );

  return { status: event?.status ?? "loading", groups, closed, unread };
}
