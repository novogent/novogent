import type { Topic } from "@novogent/api/schemas/topics";
import type { RosterRow } from "@novogent/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { useRefreshTopics, useTopics } from "@/components/topics/use-topics";

import { useRosterMachine } from "./machines";

/** Another Bot's topics change here through the person's own actions, which refresh them at once. */
const OTHERS_STALE_MS = 5 * 60_000;

const NONE: Topic[] = [];

/** Whether the person opened or closed a Bot's topics, kept while the page lives. */
const chosen = new Map<string, boolean>();

/**
 * The topics a Bot's row shows. They are read once the row has been on screen, because the server
 * asks Hermes for each Bot's, and again when a chat of the Bot's beside its main one starts or ends.
 * `opens` is whether they stand open until the person says otherwise.
 */
export function useRowTopics(row: RosterRow, opens: boolean) {
  const machine = useRosterMachine(row.id);
  const refresh = useRefreshTopics();
  const [seen, setSeen] = useState(false);
  const [choice, setChoice] = useState(() => chosen.get(row.id) ?? null);

  const ref = useCallback(
    (node: Element | null) => {
      if (!node || seen) return;
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
      });
      observer.observe(node);
      return () => observer.disconnect();
    },
    [seen],
  );

  const reachable = row.face !== "offline";
  const topics = useTopics(row.id, {
    enabled: seen && reachable && (row.can.message || row.can.share),
    ...(opens ? {} : { staleTime: OTHERS_STALE_MS }),
  });

  const chats = row.now.work.filter((work) => work.kind === "chat");
  const atWork = reachable ? JSON.stringify(chats.map((work) => work.title)) : null;
  const before = useRef(atWork);
  useEffect(() => {
    if (atWork === null || before.current === atWork) return;
    before.current = atWork;
    void refresh(row.id);
  }, [atWork, refresh, row.id]);

  const list =
    (row.can.message || row.can.share) && !machine?.status ? (topics.data ?? NONE) : NONE;
  const open = list.length > 0 && (choice ?? opens);
  return {
    ref,
    list,
    open,
    toggle: () => {
      chosen.set(row.id, !open);
      setChoice(!open);
    },
  };
}
