import type { AppRouterClient } from "@novogent/api/routers/index";
import type { Group, GroupsEvent } from "@novogent/api/schemas/groups";
import { groupView } from "@novogent/api/schemas/group-id";
import { MARKED_UNREAD } from "@novogent/api/schemas/seen";
import { useEffect, useMemo, useRef, useState } from "react";

import { followLive } from "../live-feed.ts";
import { useSeen, useSeenWhileOpen } from "../react/use-seen.ts";
import { groupsByActivity, groupUnread, namesReader } from "./lines.ts";

export interface GroupsState {
  /** `unavailable`: this Hermes cannot run group chats. */
  status: "loading" | GroupsEvent["status"];
  /** The groups that open. */
  groups: Group[];
  /** Groups that lost a Bot, which the person may only delete; nothing here opens or is unread. */
  closed: Group[];
  /** Groups whose newest reply came after the person last looked. */
  unread: ReadonlySet<string>;
  /** Those of them where somebody named the person. */
  named: ReadonlySet<string>;
}

/**
 * The company's group chats for any React client, newest activity first, with what is unread
 * for this person. The group on screen (`viewing`) reads as seen whenever it moves.
 */
export function useGroups({
  client,
  viewing = null,
  me = null,
}: {
  client: AppRouterClient;
  viewing?: string | null;
  /** The person's own id, by which a message names them. */
  me?: string | null;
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

  // The server marks a group as unread for whoever a message names. One on their screen reads as seen
  // once for each such message, so a mark they set by hand while it is open stays.
  const open = viewing ? groups.find(({ id }) => id === viewing) : undefined;
  const naming = open ? namesReader(open, me) : null;
  const read = useRef<{ group: string | null; naming: string | null }>({
    group: null,
    naming: null,
  });
  const marked = open !== undefined && marks?.[groupView(open.id)] === MARKED_UNREAD;
  useEffect(() => {
    if (!open || read.current.group !== open.id) {
      read.current = { group: open?.id ?? null, naming };
      return;
    }
    if (!marked || naming === null || read.current.naming === naming) return;
    read.current = { group: open.id, naming };
    store.read(groupView(open.id), open.seq);
  }, [open, naming, marked, store]);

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

  const named = useMemo(
    () =>
      new Set(
        groups
          .filter((group) => unread.has(group.id) && namesReader(group, me))
          .map(({ id }) => id),
      ),
    [groups, unread, me],
  );

  return { status: event?.status ?? "loading", groups, closed, unread, named };
}
