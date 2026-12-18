import type { DecisionView } from "@novogent/api/schemas/company";
import type { ComputerStatus } from "@novogent/api/schemas/computer";

import { isYours } from "./state.ts";

/**
 * Where a Bot's request to have its computer taken over stands for the person reading it, so every
 * client offers the same next action: take it over, turn the computer on first, go back to it and
 * give it back, leave it to whoever has it, or nothing once it is settled.
 */
export type TakeoverState =
  | { kind: "loading" }
  /** Waiting, with the computer on and the Bot at it: take it over. */
  | { kind: "waiting" }
  /** Waiting, with the computer off; `blocked` when starting it would be refused for now. */
  | { kind: "off"; blocked: boolean }
  /** Waiting, but this Hermes has no computer for the Bot, or it is not set up. */
  | { kind: "unavailable" }
  /** This person has the computer, in this page or another. */
  | { kind: "yours" }
  /** Someone else has the computer; their name when they took it for this request. */
  | { kind: "someone"; name: string | null }
  /** Settled: the computer was handed back, by the named person. */
  | { kind: "handed-back"; by: string | null }
  /** Settled: the named person said nobody can do the step now. */
  | { kind: "declined"; by: string | null };

export function takeoverState(
  view: Pick<DecisionView, "status" | "choice" | "settledBy"> | undefined,
  computer: ComputerStatus | undefined,
): TakeoverState {
  if (!view) return { kind: "loading" };
  if (view.status === "settled") {
    const by = view.settledBy?.name ?? null;
    return view.choice === "declined" ? { kind: "declined", by } : { kind: "handed-back", by };
  }
  if (!computer) return { kind: "loading" };
  if (computer.availability === "unavailable" || !computer.supported || !computer.installed)
    return { kind: "unavailable" };
  if (!computer.running) return { kind: "off", blocked: computer.blocker !== null };
  if (isYours(computer.control)) return { kind: "yours" };
  if (computer.control === "someone")
    return { kind: "someone", name: computer.ask?.takenBy ?? null };
  return { kind: "waiting" };
}
