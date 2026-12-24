import type { RosterRow } from "@novogent/core";
import { useRowTopicList } from "@novogent/core/queries";
import { useCallback, useState } from "react";

import { useRosterMachine } from "./machines";

/** The topics a Bot's row shows, read once the row has been on screen. */
export function useRowTopics(row: RosterRow, opens: boolean) {
  const machine = useRosterMachine(row.id);
  const [seen, setSeen] = useState(false);
  const topics = useRowTopicList(row, { seen, opens });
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
  return machine?.status ? { ...topics, ref, list: [], open: false } : { ...topics, ref };
}
