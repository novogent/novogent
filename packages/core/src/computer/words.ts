import type { AvailableComputer } from "@novogent/api/schemas/computer";

import { KEYSYM } from "./keys.ts";
import type { LiveState } from "./live.ts";
import type { RfbClient } from "./rfb.ts";
import { pressKey } from "./stream.ts";

type Standing = Pick<AvailableComputer, "running" | "control">;

/** Who has the computer, as its page's heading. */
export function computerStateKey({ running, control }: Standing) {
  if (!running) return "computer.state.off";
  switch (control) {
    case "bot":
      return "computer.state.bot";
    case "you":
      return "computer.state.you";
    case "you-elsewhere":
      return "computer.state.youElsewhere";
    case "someone":
      return "computer.state.someone";
  }
}

/** The tag on the picture in the Bot's chat. */
export const computerCardTagKey = ({ control }: Standing) =>
  control === "bot"
    ? "computer.live.live"
    : control === "someone"
      ? "computer.state.someone"
      : "computer.state.you";

/** The live view's title: who has the screen. */
export const liveTitleKey = ({ control }: Standing) =>
  control === "you"
    ? "computer.live.you"
    : control === "you-elsewhere"
      ? "computer.live.youElsewhere"
      : control === "someone"
        ? "computer.live.someone"
        : "computer.live.title";

/** The line under it: whether the picture is live, or why it is not. */
export function liveLineKey({ running, control }: Standing, live: LiveState) {
  if (!running) return "computer.live.off";
  switch (live.phase) {
    case "live":
      return control === "bot" ? "computer.live.live" : "computer.live.waits";
    case "reconnecting":
      return "computer.live.reconnecting";
    case "off":
      return "computer.live.off";
    case "ended":
      return live.why === "signed-out"
        ? "computer.live.signedOut"
        : live.why === "refused"
          ? "computer.live.refused"
          : "computer.live.unavailable";
    case "connecting":
      return "computer.live.connecting";
  }
}

/**
 * A real paste into the screen: the text on its clipboard, then Ctrl+V in its browser. False when
 * the text is too long to send.
 */
export function pasteInto(session: RfbClient, text: string): boolean {
  if (!session.clipboard(text)) return false;
  session.key(KEYSYM.control, true);
  pressKey(session, KEYSYM.v);
  session.key(KEYSYM.control, false);
  return true;
}
