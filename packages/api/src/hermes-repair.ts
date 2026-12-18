import { restartLater } from "@novogent/installer/access";
import { repairable, repairFromServer } from "@novogent/installer/repair";

import type { Context } from "./context";
import { streamFrom } from "./live/stream";
import type { HermesReach, HermesRepairEvent } from "./schemas/settings";

type Language = Parameters<typeof repairFromServer>[1];

// The repair this server runs of its own connection to Hermes: one at a time, its lines outliving
// the page that asked for it, as a backup's do (backups/job.ts).

/** How long the reach check waits for Hermes before it says the server does not reach it. */
const REACH_TIMEOUT_MS = 30_000;
/** How many lines a running repair keeps for a page that comes back while it runs. */
const KEPT = 400;
// The restart waits this long after the repair ends, so its last event reaches the page first.
const RESTART_DELAY_MS = 1_000;

/** What the running repair showed so far; null while none runs. */
let shown: HermesRepairEvent[] | null = null;
const listeners = new Set<(event: HermesRepairEvent) => void>();

function tell(event: HermesRepairEvent): void {
  if (shown) {
    shown.push(event);
    if (shown.length > KEPT) shown.shift();
  }
  for (const listener of listeners) listener(event);
}

// @allow-console
const logError = (line: string) => console.error(line);

async function run(home: string, language: Language): Promise<void> {
  let end: HermesRepairEvent;
  try {
    const result = await repairFromServer(home, language, tell);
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
  shown = null;
  tell(end);
}

/**
 * Starts a repair unless one runs, and yields its lines from its start, until it ends. A person who
 * leaves stops only the lines: the repair goes on.
 */
export async function* followRepair(
  home: string | undefined,
  language: Language,
  signal: AbortSignal | undefined,
): AsyncGenerator<HermesRepairEvent> {
  if (!home || !repairable(home)) {
    yield { type: "failed", problem: "notInstalled" };
    return;
  }
  const events = streamFrom<HermesRepairEvent>(
    (listener) => {
      listeners.add(listener);
      if (!shown) {
        shown = [];
        void run(home, language);
      }
      return () => listeners.delete(listener);
    },
    signal,
    shown ?? [],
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
export async function hermesReach(context: Pick<Context, "hermes" | "installation">) {
  const known = {
    repairable: context.installation ? repairable(context.installation) : false,
    repairing: shown !== null,
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("")), REACH_TIMEOUT_MS);
  });
  try {
    await Promise.race([context.hermes().then((hub) => hub.listBots()), timeout]);
    return { reachable: true, reason: null, ...known } satisfies HermesReach;
  } catch (error) {
    const words = error instanceof Error ? error.message.trim() : "";
    const reason = words ? words.split("\n").slice(0, 6).join("\n") : null;
    return { reachable: false, reason, ...known } satisfies HermesReach;
  } finally {
    clearTimeout(timer);
  }
}
