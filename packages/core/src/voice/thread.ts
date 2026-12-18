import type { TimelineEntry } from "../chat/timeline.ts";

import { withoutCallMarks } from "./spoken.ts";

/**
 * The thread as a person reads it after a call: a Bot's replies keep their words and lose the call
 * marks. Entries without one come back as they were, so memoized rows stay put.
 */
export function threadWithoutCallMarks(entries: TimelineEntry[]): TimelineEntry[] {
  let changed = false;
  const out = entries.map((entry) => {
    if (
      entry.kind !== "turn" ||
      !entry.groups.some((group) => group.kind === "text" && group.text.includes("::"))
    )
      return entry;
    changed = true;
    return {
      ...entry,
      groups: entry.groups.map((group) =>
        group.kind === "text"
          ? { ...group, text: withoutCallMarks(group.text, group.streaming) }
          : group,
      ),
    };
  });
  return changed ? out : entries;
}
