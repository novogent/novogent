import { realpathSync } from "node:fs";

import { restartLater } from "@novogent/installer/access";
import { repairable, repairFromServer } from "@novogent/installer/repair";

import type { Context } from "./context";
import { streamFrom } from "./live/stream";
import type { HermesReach, HermesRepairEvent } from "./schemas/settings";

type Language = Parameters<typeof repairFromServer>[1];

/** Path aliases for an installation share its jobs. An absent home cannot join any. */
export function installationHome(home: string | undefined) {
  if (!home) return undefined;
  try {
    return realpathSync(home);
  } catch {
    return undefined;
  }
}

/** How long the reach check waits for Hermes before it says the server does not reach it. */
const REACH_TIMEOUT_MS = 30_000;
/** How many lines a running repair keeps for a page that comes back while it runs. */
const KEPT = 400;
// The restart waits this long after the repair ends, so its last event reaches the page first.
const RESTART_DELAY_MS = 1_000;

interface Repair {
  shown: HermesRepairEvent[];
  listeners: Set<(event: HermesRepairEvent) => void>;
}

// @allow-console
const logError = (line: string) => console.error(line);

export function createRepairs(install: {
  repairable: typeof repairable;
  repairFromServer: typeof repairFromServer;
}) {
  const jobs = new Map<string, Repair>();

  async function run(home: string, language: Language, job: Repair): Promise<void> {
    const tell = (event: HermesRepairEvent) => {
      job.shown.push(event);
      if (job.shown.length > KEPT) job.shown.shift();
      for (const listener of job.listeners) listener(event);
    };
    let end: HermesRepairEvent;
    try {
      const result = await install.repairFromServer(home, language, tell);
      end = result
        ? { type: "done", reachable: result.reachable, restarts: result.restart }
        : { type: "failed", problem: "failed" };
      if (result?.restart)
        setTimeout(
          () => void restartLater(home).catch((error: unknown) => logError(String(error))),
          RESTART_DELAY_MS,
        );
    } catch (error) {
      const words = error instanceof Error ? error.message : String(error);
      logError(`Repairing Hermes failed: ${words}`);
      // The owner sees what stopped it, as the command's own failure says it in a terminal.
      tell({ type: "line", tone: "fail", text: words });
      end = { type: "failed", problem: "failed" };
    }
    jobs.delete(home);
    tell(end);
  }

  /**
   * Starts a repair unless one runs, and yields its lines from its start, until it ends. A person who
   * leaves stops only the lines: the repair goes on.
   */
  async function* followRepair(
    installation: string | undefined,
    language: Language,
    signal: AbortSignal | undefined,
  ): AsyncGenerator<HermesRepairEvent> {
    const home = installationHome(installation);
    const current = home ? jobs.get(home) : undefined;
    if (!home || (!current && !install.repairable(home))) {
      yield { type: "failed", problem: "notInstalled" };
      return;
    }
    const job: Repair = current ?? { shown: [], listeners: new Set() };
    const events = streamFrom<HermesRepairEvent>(
      (listener) => {
        job.listeners.add(listener);
        if (!current) {
          jobs.set(home, job);
          void run(home, language, job);
        }
        return () => job.listeners.delete(listener);
      },
      signal,
      job.shown,
    );
    for await (const event of events) {
      yield event;
      if (event.type === "done" || event.type === "failed") return;
    }
  }

  /**
   * Whether the server reaches its Hermes now, asked the way every Bot list is, with Hermes's own
   * words when it does not.
   */
  async function hermesReach(context: Pick<Context, "hermes" | "installation">) {
    const known = () => {
      const home = installationHome(context.installation);
      return {
        repairable: home !== undefined && install.repairable(home),
        repairing: home !== undefined && jobs.has(home),
      };
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("")), REACH_TIMEOUT_MS);
    });
    try {
      await Promise.race([context.hermes().then((hub) => hub.listBots()), timeout]);
      return { reachable: true, reason: null, ...known() } satisfies HermesReach;
    } catch (error) {
      const words = error instanceof Error ? error.message.trim() : "";
      const reason = words ? words.split("\n").slice(0, 6).join("\n") : null;
      return { reachable: false, reason, ...known() } satisfies HermesReach;
    } finally {
      clearTimeout(timer);
    }
  }

  return { followRepair, hermesReach };
}

export const { followRepair, hermesReach } = createRepairs({ repairable, repairFromServer });
