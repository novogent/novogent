import type { AppRouterClient } from "@novogent/api/routers/index";
import type { Group, GroupsEvent } from "@novogent/api/schemas/groups";
import { useCallback, useEffect, useMemo, useState } from "react";

import { followLive } from "../live-feed.ts";
import { readMarks } from "../roster.ts";
import { groupsByActivity, groupUnread } from "./lines.ts";

/** Where a device keeps what the person saw of each group; the web passes localStorage. */
export interface GroupsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface GroupsState {
  /** `unavailable`: this Hermes cannot run group chats. */
  status: "loading" | GroupsEvent["status"];
  /** The groups that open. */
  groups: Group[];
  /** Groups that lost a Bot, which the person may only delete; nothing here opens or is unread. */
  closed: Group[];
  /** Groups whose newest reply came after the person last looked. */
  unread: ReadonlySet<string>;
  markSeen: (groupId: string) => void;
}

const SEEN_KEY = "novogent:groups:seen";

function readSeen(storage: GroupsStorage | undefined): Record<string, number> {
  try {
    return readMarks(storage?.getItem(SEEN_KEY) ?? null);
  } catch {
    return {};
  }
}

/**
 * The company's group chats for any React client, newest activity first, with what is unread on
 * this device. The group on screen (`viewing`) reads as seen whenever it moves.
 */
export function useGroups({
  client,
  storage,
  viewing = null,
}: {
  client: AppRouterClient;
  storage?: GroupsStorage;
  viewing?: string | null;
}): GroupsState {
  const [event, setEvent] = useState<GroupsEvent | null>(null);
  const [seen, setSeen] = useState<Record<string, number>>(() => readSeen(storage));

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

  const markSeen = useCallback(
    (groupId: string) => {
      const seq = groups.find((group) => group.id === groupId)?.seq;
      if (seq === undefined) return;
      setSeen((current) => {
        if ((current[groupId] ?? -1) >= seq) return current;
        const next = { ...current, [groupId]: seq };
        try {
          storage?.setItem(SEEN_KEY, JSON.stringify(next));
        } catch {
          // Storage refused: the marks last for this visit.
        }
        return next;
      });
    },
    [groups, storage],
  );

  // A group first met starts as read; the one on screen reads as seen as it moves.
  useEffect(() => {
    for (const group of groups) {
      if (seen[group.id] === undefined || group.id === viewing) markSeen(group.id);
    }
  }, [groups, seen, viewing, markSeen]);

  const unread = useMemo(
    () => new Set(groups.filter((group) => groupUnread(group, seen[group.id])).map((g) => g.id)),
    [groups, seen],
  );

  return { status: event?.status ?? "loading", groups, closed, unread, markSeen };
}
