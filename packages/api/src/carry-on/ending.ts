import type { CarryStep } from "@novogent/db/schema/carry-on";

import type { HistoryItem } from "../schemas/chat";
import { mayReachOutside } from "./reach";

/**
 * How the newest turn of a chat ended, by its stored history. `cut`: Hermes closed it for the Bot;
 * `restarted` when its line names the restart, otherwise the line says only that it did not
 * complete. `open`: nothing stored ends it yet.
 */
export type Ending =
  | {
      kind: "cut";
      id: string;
      /** Epoch milliseconds. */
      at: number;
      restarted: boolean;
      /** The Bot's last step, when that may have reached somebody outside. */
      step: CarryStep | null;
    }
  | { kind: "ended" }
  | { kind: "open" };

/** A step by its tool and name, without its arguments. */
export const carryStep = ({
  tool,
  label,
  app,
}: {
  tool: string;
  label?: string | undefined;
  app?: string | undefined;
}): CarryStep => ({
  tool,
  ...(label ? { label } : {}),
  ...(app ? { app } : {}),
});

/** Reads the ending from the newest items of the history, oldest first. */
export function endingOf(items: readonly HistoryItem[]): Ending {
  const last = items.at(-1);
  if (last?.kind !== "message" || last.role !== "assistant") return { kind: "open" };
  const { failed } = last;
  const restarted = failed?.restarted === true;
  // A turn that failed for a cause of its own names it.
  const caused = !restarted && (failed?.error || failed?.failure);
  if (last.via !== "failed" || caused) return { kind: "ended" };
  const before = items.slice(0, -1).findLast((item) => item.kind !== "compaction");
  return {
    kind: "cut",
    id: last.id,
    at: (last.at ?? 0) * 1000,
    restarted,
    step: before?.kind === "step" && mayReachOutside(before) ? carryStep(before) : null,
  };
}
