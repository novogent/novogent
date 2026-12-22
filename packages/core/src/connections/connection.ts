import type { ConnectionOperation, ConnectionTarget } from "@novogent/api/schemas/connections";

/** What one row of a Bot's connection card asks of the person. */
export type ConnectionRowNeed =
  /** Open the sign-in Hermes made for it. */
  | "sign-in"
  /**
   * Hermes's in-chat sign-in returns only to the server itself, so it is finished on the
   * Connections page.
   */
  | "connections-page"
  /** Type the values the connection asks for, then approve. */
  | "values"
  /** Approve adding or turning it on. */
  | "approve"
  /** Hermes is working on it. */
  | "waiting"
  | "done"
  | "skipped"
  | "failed";

/**
 * `local`: the page runs on the server's own machine, where Hermes's loopback sign-in return
 * works, so a connection's in-chat sign-in can be opened from the card.
 */
export function rowNeed(target: ConnectionTarget, local: boolean): ConnectionRowNeed {
  if (target.state === "connected") return "done";
  if (target.state === "skipped") return "skipped";
  if (target.state === "failed" || target.state === "expired") return "failed";
  if (target.resolved) return "waiting";
  if (target.kind === "connection" && target.action !== "add" && target.action !== "turn-on") {
    return local && target.signInUrl ? "sign-in" : "connections-page";
  }
  if (target.signInUrl) return "sign-in";
  if (target.state === "started") return "waiting";
  if (target.fields.length > 0) return "values";
  return "approve";
}

/**
 * Whether every row is settled, so the card can fold into its receipt. Hermes keeps a row that
 * failed or expired open until it is `resolved`, and the Bot's turn waits for it.
 */
export function isOperationDone(operation: ConnectionOperation): boolean {
  return (
    operation.settled ||
    operation.targets.every(
      ({ state, resolved }) =>
        state === "connected" ||
        state === "skipped" ||
        (resolved && (state === "failed" || state === "expired")),
    )
  );
}

/**
 * Whether Hermes is still connecting a row the person answered (its install or turn-on started).
 * Finishing the card then makes Hermes end that row unconnected while the server connects a moment
 * later, so the card waits for it. A sign-in waiting on the person's browser is not counted.
 */
export function isConnecting(operation: ConnectionOperation): boolean {
  return (
    !operation.settled && operation.targets.some((target) => rowNeed(target, false) === "waiting")
  );
}

/** A newer frame wins; an older one (lower `seq`) never moves the card back. */
export function newerOperation(
  held: ConnectionOperation | null,
  next: ConnectionOperation,
): ConnectionOperation {
  return held && held.id === next.id && held.seq >= next.seq ? held : next;
}

/** Counts for the card's receipt: "2 of 3 connected". */
export function operationCounts(operation: ConnectionOperation): {
  connected: number;
  total: number;
} {
  return {
    connected: operation.targets.filter((target) => target.state === "connected").length,
    total: operation.targets.length,
  };
}
