import type { Matter } from "@novogent/api/schemas/following";
import type { PlacedWait } from "@novogent/api/schemas/waits";

import { restoreTarget, type CardMove } from "./board.ts";

/** One change to a part of a matter; the clients send them one after another. */
export type MatterStep =
  | { kind: "routine"; id: string; on: boolean }
  | { kind: "removeRoutine"; id: string }
  | { kind: "card"; id: string; to: CardMove; until?: number }
  | { kind: "wait"; wait: PlacedWait; canceled: boolean };

/** The steps of a press, and those that take it back; null when nothing does. */
export interface MatterChange {
  steps: MatterStep[];
  undo: MatterStep[] | null;
}

type Card = Matter["cards"][number];

/** A task a Bot would go on with by itself; one that waits for a person stands still already. */
const goesOn = ({ status }: Card) =>
  status === "todo" || status === "ready" || status === "running";

const back = ({ id, status, until }: Card): MatterStep => {
  const to = restoreTarget(status);
  return { kind: "card", id, to, ...(to === "scheduled" && until ? { until } : {}) };
};

/** Turns off everything of a matter that goes on by itself; null when nothing does. */
export function pauseMatter({ routines, cards }: Matter): MatterChange | null {
  const on = routines.filter(({ status }) => status === "on");
  const open = cards.filter(goesOn);
  if (on.length + open.length === 0) return null;
  return {
    steps: [
      ...on.map(({ id }) => ({ kind: "routine" as const, id, on: false })),
      ...open.map(({ id }) => ({ kind: "card" as const, id, to: "scheduled" as const })),
    ],
    undo: [...on.map(({ id }) => ({ kind: "routine" as const, id, on: true })), ...open.map(back)],
  };
}

/** Has a paused matter go on; null for one that is not paused. */
export function resumeMatter(matter: Matter): MatterChange | null {
  if (matter.over !== null || pauseMatter(matter)) return null;
  const steps: MatterStep[] = [
    ...matter.routines
      .filter(({ status }) => status === "paused")
      .map(({ id }) => ({ kind: "routine" as const, id, on: true })),
    ...matter.cards
      .filter(({ status }) => status === "scheduled")
      .map(({ id }) => ({ kind: "card" as const, id, to: "ready" as const })),
  ];
  return steps.length > 0 ? { steps, undo: null } : null;
}

/**
 * Ends a matter: its routines are deleted, its open tasks go to the archive and the waits the
 * reader decides about end. A deleted routine does not come back, so it has no `undo` then.
 */
export function endMatter({ routines, cards, waits }: Matter): MatterChange | null {
  const open = cards.filter(({ status }) => status !== "done" && status !== "archived");
  const mine = waits.filter((wait) => wait.mine && wait.state === "waiting");
  if (routines.length + open.length + mine.length === 0) return null;
  return {
    steps: [
      ...routines.map(({ id }) => ({ kind: "removeRoutine" as const, id })),
      ...open.map(({ id }) => ({ kind: "card" as const, id, to: "archived" as const })),
      ...mine.map((wait) => ({ kind: "wait" as const, wait, canceled: true })),
    ],
    undo:
      routines.length > 0
        ? null
        : [
            ...open.map(back),
            ...mine.map((wait) => ({ kind: "wait" as const, wait, canceled: false })),
          ],
  };
}
