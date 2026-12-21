/**
 * What the installer page and the main process say to each other while an installer flow of
 * `@novogent/installer` runs for the Novogent on this computer: the main process runs the flow and
 * sends what it shows as events; the page answers its questions.
 */
import type { en } from "@novogent/i18n";

/** The installer's flows the app runs, in the order the menu lists them. */
export const INSTALL_FLOWS = [
  "onboard",
  "companion",
  "status",
  "start",
  "stop",
  "restart",
  "update",
  "connect",
  "logs",
  "rollback",
  "doctor",
  "repair",
  "uninstall",
] as const;
export type InstallFlow = (typeof INSTALL_FLOWS)[number];

export const isInstallFlow = (value: unknown): value is InstallFlow =>
  (INSTALL_FLOWS as readonly unknown[]).includes(value);

/** Each flow's title in the `desktop.setup` group, for the page and the menu. */
export const FLOW_TITLES = {
  onboard: "flowOnboard",
  companion: "flowCompanion",
  status: "flowStatus",
  start: "flowStart",
  stop: "flowStop",
  restart: "flowRestart",
  update: "flowUpdate",
  connect: "flowConnect",
  logs: "flowLogs",
  rollback: "flowRollback",
  doctor: "flowDoctor",
  repair: "flowRepair",
  uninstall: "flowUninstall",
} as const satisfies Record<InstallFlow, keyof (typeof en)["desktop"]["setup"]>;

export type LineTone = "step" | "info" | "ok" | "warn" | "fail";

export interface QuestionChoice {
  value: string;
  label: string;
  hint: string | null;
}

export type Question =
  | { type: "select"; message: string; choices: QuestionChoice[]; initial: string | null }
  | { type: "confirm"; message: string; initial: boolean }
  | { type: "text"; message: string; initial: string; placeholder: string; folder: boolean }
  | { type: "secret"; message: string };

export type InstallEvent =
  | { kind: "title"; text: string }
  | { kind: "line"; tone: LineTone; text: string }
  | { kind: "note"; title: string | null; body: string }
  | { kind: "address"; title: string; url: string }
  | { kind: "task"; id: number; text: string; state: "running" | "done" | "failed" }
  /** A line a program the flow runs printed (Hermes's installer, a sign-in, a log). */
  | { kind: "output"; text: string }
  | { kind: "question"; id: number; question: Question }
  /**
   * The question was answered or the flow left it; the page puts it away and shows the answer:
   * `value` is null when the flow left it, and empty for a secret, whose value never leaves.
   */
  | { kind: "answered"; id: number; value: string | boolean | null }
  /** `open`: the flow left an installation this window can open. */
  | { kind: "end"; ok: boolean; message: string | null; open: boolean };

export type AnswerResult = { ok: true } | { ok: false; problem: string };

const KINDS: ReadonlySet<unknown> = new Set([
  "title",
  "line",
  "note",
  "address",
  "task",
  "output",
  "question",
  "answered",
  "end",
]);

/** The page's check on what the main process sends; the main process builds every event. */
export function isInstallEvent(value: unknown): value is InstallEvent {
  return typeof value === "object" && value !== null && "kind" in value && KINDS.has(value.kind);
}
