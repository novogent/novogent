import type { ComputerControl, ComputerStatus } from "@novogent/api/schemas/computer";

/**
 * What a Bot's computer screen shows, from the API's status: one state, so every client words it
 * the same way.
 */
export type ComputerView =
  /** This Hermes has no computers for its Bots. */
  | { kind: "unavailable" }
  /** The server cannot have one (it is not Linux). */
  | { kind: "unsupported" }
  | { kind: "needs-setup"; canSetUp: boolean }
  | { kind: "setting-up"; asking: boolean; line: string | null }
  | {
      kind: "setup-failed";
      canSetUp: boolean;
      command: string | null;
      needsRoot: boolean;
      line: string | null;
    }
  /** `blocked`: starting it would be refused for now (the server is short of memory). */
  | { kind: "off"; blocked: boolean; justSetUp: boolean }
  | { kind: "on"; control: ComputerControl };

export function computerView(status: ComputerStatus): ComputerView {
  if (status.availability === "unavailable") return { kind: "unavailable" };
  if (!status.supported) return { kind: "unsupported" };
  const setup = status.setup;
  if (setup && (setup.phase === "running" || setup.phase === "password")) {
    return { kind: "setting-up", asking: setup.phase === "password", line: setup.line };
  }
  if (!status.installed) {
    return setup?.phase === "failed"
      ? {
          kind: "setup-failed",
          canSetUp: status.canSetUp,
          command: setup.command,
          needsRoot: setup.needsRoot,
          line: setup.line,
        }
      : { kind: "needs-setup", canSetUp: status.canSetUp };
  }
  if (status.running) return { kind: "on", control: status.control };
  return { kind: "off", blocked: status.blocker !== null, justSetUp: setup?.phase === "done" };
}

/** The Bot page's Computer tile: its note's key under `computer.tile`, and whether it is lit. */
export function computerTileNote(status: ComputerStatus): { key: string; live: boolean } {
  const view = computerView(status);
  switch (view.kind) {
    case "unavailable":
    case "unsupported":
      return { key: "computer.tile.unavailable", live: false };
    case "needs-setup":
    case "setup-failed":
      return { key: "computer.tile.notSetUp", live: false };
    case "setting-up":
      return { key: "computer.tile.settingUp", live: false };
    case "off":
      return { key: "computer.tile.off", live: false };
    case "on":
      return {
        key:
          view.control === "you" || view.control === "you-elsewhere"
            ? "computer.tile.yours"
            : view.control === "someone"
              ? "computer.tile.inUse"
              : "computer.tile.on",
        live: true,
      };
  }
}

/**
 * The small sign of the computer in a chat header: only while it is on or being set up, so a chat
 * whose Bot never uses one shows nothing. Its words' key is under `computer.chip`.
 */
export function computerChip(status: ComputerStatus): { key: string; yours: boolean } | null {
  const view = computerView(status);
  if (view.kind === "setting-up") return { key: "computer.chip.settingUp", yours: false };
  if (view.kind !== "on") return null;
  if (view.control === "you" || view.control === "you-elsewhere") {
    return { key: "computer.chip.yours", yours: true };
  }
  return {
    key: view.control === "someone" ? "computer.chip.inUse" : "computer.chip.on",
    yours: false,
  };
}

/** The person holds the computer, here or in another page. */
export const isYours = (control: ComputerControl) =>
  control === "you" || control === "you-elsewhere";

/**
 * Sent to the Bot Chat when the person gives the computer back and asks the Bot to go on. Text
 * for a Bot stays English; the Bot answers in the person's language.
 */
export const CARRY_ON_MESSAGE =
  "I'm done on your computer and gave it back to you. Carry on where you left off.";
