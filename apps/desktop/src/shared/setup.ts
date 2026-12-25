import type { InstallFlow } from "./install.ts";
import type { TileLook } from "./tile.ts";

/**
 * What the address page and the main process say to each other. `first`: no company in the app
 * yet; `add`: another company, in a window of its own; `change`: a new address for the company
 * in this window; `offline`: the company in this window did not answer; `crashed`: its page ended
 * twice within a minute.
 */
/** Another workspace of the app, which the page can open in its place. */
export interface SetupWorkspace extends TileLook {
  id: string;
}

export type SetupMode = "first" | "add" | "change" | "offline" | "crashed";

export interface SetupState {
  language: string;
  mode: SetupMode;
  /**
   * The host Back returns to (the company in front for `add`, this window's company for
   * `change`) or the one this page is about (`offline`, `crashed`); null when there is none.
   */
  host: string | null;
  /** An address to start the field with, from a `novogent://connect` link. */
  prefill: string;
  /**
   * The first run asks whether Novogent opens when the person signs in to this computer, checked
   * to start with, and applies the answer once the company connects; null where it does not ask.
   */
  openAtLogin: boolean | null;
  /** An installer flow the page runs as it opens, from the menu's "This computer's Novogent". */
  flow: InstallFlow | null;
  /** Novogent is installed on this computer, so the page offers to open it rather than install it. */
  installedHere: boolean;
  /**
   * The app already has the Novogent on this computer, so the page for another workspace offers to
   * create one there in place of opening it.
   */
  createHere: boolean;
  /** The window's company is the Novogent on this computer, so the offline page offers its repair. */
  localHere: boolean;
  /** The app's workspaces but this window's own. */
  workspaces: SetupWorkspace[];
  /** The `desktop.setup` group in the person's language, with the words it borrows. */
  strings: Record<string, string>;
}

/**
 * How long the offline page waits before it asks its company again: soon at first, for a server
 * that is starting, then every 10 s.
 */
export const retryDelay = (attempt: number): number => Math.min(1_000 * 2 ** attempt, 10_000);

export type ConnectProblem = "empty" | "invalid" | "insecure" | "unreachable" | "not-novogent";

export type ConnectResult = { ok: true } | { ok: false; problem: ConnectProblem; host: string };
