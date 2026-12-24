import { LIVE_CLOSE } from "@novogent/api/schemas/computer";

/**
 * The live view of a Bot's computer as a page holds it: connecting, live, or dropped and trying
 * again with a growing pause; or stopped for a reason trying again would not change.
 */
export type LiveState =
  | { phase: "connecting"; attempt: number }
  | { phase: "live" }
  | { phase: "reconnecting"; attempt: number }
  /** The computer is off; the view comes back when it is started. */
  | { phase: "off" }
  | { phase: "ended"; why: "signed-out" | "refused" | "unavailable" };

export const LIVE_START: LiveState = { phase: "connecting", attempt: 0 };

/** A finger held this long presses the right button. */
export const LONG_PRESS_MS = 550;
/** How far a finger moves for one step of the wheel. */
export const SCROLL_STEP = 30;
/** A finger that moved less than this is still a tap. */
export const MOVE_SLOP = 10;

/** The pause before attempt `attempt` (0 first): half a second, doubling, at most 8 s. */
export function reconnectDelay(attempt: number): number {
  return Math.min(8000, 500 * 2 ** Math.max(0, attempt));
}

/** Where the view stands after its socket closed with `code`. */
export function liveAfterClose(state: LiveState, code: number): LiveState {
  switch (code) {
    case LIVE_CLOSE.off:
      return { phase: "off" };
    case LIVE_CLOSE.signedOut:
      return { phase: "ended", why: "signed-out" };
    case LIVE_CLOSE.refused:
      return { phase: "ended", why: "refused" };
    case LIVE_CLOSE.unavailable:
      return { phase: "ended", why: "unavailable" };
    // Asked to come again (a new viewer, or someone else took over): straight back, no pause.
    case LIVE_CLOSE.again:
    case LIVE_CLOSE.takenOver:
      return { phase: "connecting", attempt: 0 };
    default: {
      const attempt = state.phase === "reconnecting" ? state.attempt + 1 : 0;
      return { phase: "reconnecting", attempt };
    }
  }
}

/** Whether the page should open the socket again after `state`, and after how long. */
export function retryAfter(state: LiveState): number | null {
  if (state.phase === "connecting") return state.attempt === 0 ? 0 : reconnectDelay(state.attempt);
  if (state.phase === "reconnecting") return reconnectDelay(state.attempt);
  return null;
}
