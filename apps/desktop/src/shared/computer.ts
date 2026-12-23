/**
 * What the app's own window about Bots on this computer and the main process say to each other. Only
 * that window's preload knows these channels; no page of a workspace has them.
 */
export const COMPUTER_CHANNELS = {
  state: "novogent-computer:state",
  changed: "novogent-computer:changed",
  allow: "novogent-computer:allow",
  stop: "novogent-computer:stop",
} as const;

/**
 * Whether a workspace's Bots may be asked to work here: `closed` by its rule, `here` when they run
 * on this computer already, `plain` when its address does not prove which machine answers, `away`
 * while it says nothing or nobody is signed in there.
 */
export type Standing = "open" | "closed" | "here" | "plain" | "away";

export interface ComputerWorkspace {
  id: string;
  host: string;
  standing: Standing;
  /** The Bots this person answered about. */
  bots: { id: string; name: string | null; allowed: boolean }[];
}

export interface ComputerRun {
  id: number;
  at: number;
  /** The workspace's host when there are several, else null. */
  host: string | null;
  bot: string | null;
  command: string;
  /** What ran for it, word for word. */
  script: string;
  /** The exit code; null while it runs. */
  result: number | null;
}

export interface ComputerState {
  language: string;
  /** The `desktop.work` group in the person's language. */
  strings: Record<string, string>;
  /** Whether this computer has the shell a Bot's commands need. */
  shell: boolean;
  workspaces: ComputerWorkspace[];
  running: number;
  /** Newest first. */
  runs: ComputerRun[];
}
