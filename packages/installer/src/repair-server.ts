import type { Language } from "@novogent/i18n/catalog";

import { layoutOf } from "./layout";
import { repair, type RepairResult } from "./repair";
import { relayLines } from "./run";
import { readInstallation } from "./state";
import { createTranslate } from "./strings";
import { NeedsAnswer, type Ui } from "./ui";

// The server's side of repairing its own connection to Hermes (Settings, Server): the steps of
// `novogent repair`, unattended, where every message becomes a line for the page.

export { sharedCompanions } from "./impact";
export { sharesRuntime } from "./workspaces";
export type { RepairResult } from "./repair";

/** One thing a repair shows: a message in the person's words, a program's own line, or a note. */
export type RepairLine =
  | { type: "line"; tone: "step" | "info" | "ok" | "warn" | "fail" | "output"; text: string }
  | { type: "note"; title: string | null; body: string };

/** Whether `home` holds an installation this server can repair; a container's holds none. */
export const repairable = (home: string): boolean => readInstallation(layoutOf(home)) !== null;

/**
 * Runs `repair` for the installation at `home` without restarting the server, telling each line
 * as it comes. A question takes its default: asking for the repair is the answer to them. An abort
 * stops the program the repair runs.
 */
export async function repairFromServer(
  home: string,
  language: Language,
  tell: (line: RepairLine) => void,
  signal?: AbortSignal,
): Promise<RepairResult | null> {
  const t = await createTranslate(language, "app");
  const line = (tone: Extract<RepairLine, { type: "line" }>["tone"]) => (text: string) =>
    tell({ type: "line", tone, text });
  const ui: Ui = {
    attended: false,
    t,
    intro: line("step"),
    outro: line("ok"),
    step: line("step"),
    info: line("info"),
    ok: line("ok"),
    warn: line("warn"),
    fail: line("fail"),
    note: (body, title) => tell({ type: "note", title: title ?? null, body }),
    address: (url, title) => tell({ type: "line", tone: "info", text: `${title}: ${url}` }),
    select: (message, choices, initial) => {
      const value = initial ?? choices[0]?.value;
      return value === undefined
        ? Promise.reject(new NeedsAnswer(message))
        : Promise.resolve(value);
    },
    confirm: (_message, initial) => Promise.resolve(initial),
    text: (message, options) =>
      options?.initial
        ? Promise.resolve(options.initial)
        : Promise.reject(new NeedsAnswer(message)),
    secret: (message) => Promise.reject(new NeedsAnswer(message)),
    // A task's closing words say how it ended either way, so they carry no verdict of their own.
    task: async (text, work, done) => {
      tell({ type: "line", tone: "step", text });
      const result = await work();
      if (done) tell({ type: "line", tone: "info", text: done(result) });
      return result;
    },
    attach: (command, args, options = {}) => {
      if (signal?.aborted) return Promise.resolve(130);
      const { child, exit } = relayLines(command, args, options, line("output"));
      const stop = () => child.kill();
      signal?.addEventListener("abort", stop);
      return exit.finally(() => signal?.removeEventListener("abort", stop));
    },
  };
  return repair(ui, home, { restart: false });
}
