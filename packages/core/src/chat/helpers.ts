import type { HelperRef } from "@novogent/api/schemas/chat";

import type { Helper } from "../chat.ts";

export interface HelperNode {
  helper: Helper;
  /** The helpers this one sent off itself. */
  children: HelperNode[];
}

/** Whether the helper has not come back yet. */
export const helperOut = (helper: Pick<Helper, "status">): boolean =>
  helper.status === "running" || helper.status === "queued";

/** Whether the helper works or waits its turn, unlike one that waits until Hermes continues it. */
export const helperBusy = (helper: Pick<Helper, "status" | "resumes">): boolean =>
  helperOut(helper) && helper.resumes === undefined;

/** What the server finds the helper's steps by; null for a report that does not say. */
export function helperRef({ id, batch, index, reported }: Helper): HelperRef | null {
  if (!reported) return { id };
  return batch ? { batch, index } : null;
}

/**
 * The helpers as they sent each other, in the order they were sent. One whose sender is not among
 * them stands at the top.
 */
export function helperTree(helpers: readonly Helper[]): HelperNode[] {
  const nodes = new Map<string, HelperNode>(
    helpers.map((helper) => [helper.id, { helper, children: [] }]),
  );
  const top: HelperNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.helper.parent === node.helper.id ? undefined : node.helper.parent;
    (nodes.get(parent ?? "")?.children ?? top).push(node);
  }
  // Batches stay in the order they were sent; a batch can start in any order within itself.
  const order = [...new Set(helpers.map((helper) => helper.batch))];
  const sort = (list: HelperNode[]) => {
    list.sort(
      (a, b) =>
        order.indexOf(a.helper.batch) - order.indexOf(b.helper.batch) ||
        a.helper.index - b.helper.index,
    );
    for (const node of list) sort(node.children);
  };
  sort(top);
  return top;
}

/** The finished helpers that report back together: the ones whose batch has nobody out any more. */
export const helpersBack = (helpers: readonly Helper[]): Helper[] => {
  const waited = new Set(helpers.filter(helperOut).map((helper) => helper.batch));
  return helpers.filter((helper) => !helperOut(helper) && !waited.has(helper.batch));
};

/** What the person typed for a helper, and what became of it. */
export interface HelperNote {
  text: string;
  outcome: "taken" | "late" | "failed" | null;
}

/**
 * How a note stands beside its helper: once the helper ended, words that never reached it came too
 * late, those Hermes took and it did not read among them.
 */
export function helperNote(helper: Helper, note: HelperNote): HelperNote {
  if (helperOut(helper)) return note;
  const text = note.outcome === "taken" ? (helper.unread ?? "") : note.text;
  return { text, outcome: text ? "late" : null };
}

/** Seconds a helper has worked by `now`, or took; undefined before it starts. */
export function helperSeconds(helper: Helper, now: number): number | undefined {
  if (!helperBusy(helper)) return helper.seconds;
  return helper.since === undefined ? undefined : Math.max(0, (now - helper.since) / 1000);
}
