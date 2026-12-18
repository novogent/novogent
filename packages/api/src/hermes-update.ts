import { hermesUpdater, type HermesHub } from "@novogent/hermes";
import { restartLater } from "@novogent/installer/access";
import { repairable, repairFromServer } from "@novogent/installer/repair";

import type { Context } from "./context";
import { streamFrom } from "./live/stream";
import type { HermesUpdateEvent, HermesUpdateInfo } from "./schemas/settings";

type Language = Parameters<typeof repairFromServer>[1];
type Progress = Extract<HermesUpdateEvent, { type: "progress" }>;
type Ending = Exclude<HermesUpdateEvent, Progress>;
type Run = hermesUpdater.HermesUpdateRun;

// The update of the company's Hermes that the owner starts on Settings, Server: Hermes runs
// `hermes update` apart from the API host it restarts, and this server follows it, one at a time,
// its progress outliving the page that asked for it, as a repair's does (hermes-repair.ts).

const POLL_MS = 1_500;
/** How long an update may show no sign of life (its API host restarting) before it counts as lost. */
const LOST_AFTER_MS = 15 * 60_000;
/** How many of the run's lines a progress carries. */
const KEPT = 60;
// The restart waits this long after the update ends, so its last event reaches the page first.
const RESTART_DELAY_MS = 1_000;
const RUN_HEADER = "=== hermes-update started";

/** The running update: its action once Hermes started it, and what it showed last. */
let current: { actionId: string | null; last: HermesUpdateEvent | null } | null = null;
const listeners = new Set<(event: HermesUpdateEvent) => void>();

function tell(event: HermesUpdateEvent): void {
  if (current) current.last = event;
  for (const listener of listeners) listener(event);
}

// @allow-console
const logError = (line: string) => console.error(line);

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The lines of the latest run in Hermes's update log, its own header left out. */
function runLines(lines: readonly string[]): string[] {
  let start = 0;
  for (let index = lines.length - 1; index >= 0; index--) {
    if (lines[index]?.startsWith(RUN_HEADER)) {
      start = index + 1;
      break;
    }
  }
  return lines
    .slice(start)
    .filter((line) => line.trim())
    .slice(-KEPT);
}

function progressOf(run: Run, lines: string[]): Progress {
  const waiting = run.waiting_for_idle === true;
  const working = waiting
    ? [...new Set((run.active_work ?? []).flatMap((work) => (work.profile ? [work.profile] : [])))]
    : [];
  return {
    type: "progress",
    phase: run.cancelling ? "cancelling" : waiting ? "waiting" : "updating",
    lines,
    working,
    waitLeftS:
      waiting && typeof run.wait_remaining_s === "number"
        ? Math.max(0, Math.round(run.wait_remaining_s))
        : null,
    canCancel: run.can_cancel === true,
    canStopWork: waiting,
  };
}

/** Hermes's own words on how the run ended: what it left for a person, else its last lines. */
function hermesWords(run: Run | null, lines: readonly string[]): string | null {
  const reason = run?.receipt?.user_action?.reason?.trim();
  if (reason) return reason;
  const last = lines.slice(-6).join("\n").trim();
  return last || null;
}

/** How an update is followed; the defaults are the server's. */
export interface UpdateOptions {
  pollMs?: number;
  lostAfterMs?: number;
  /** Runs once Hermes is updated, with the version it reports; its event ends the update. */
  fit: (version: string | null, note: string | null) => Promise<Ending>;
}

/**
 * Starts Hermes's update (or joins the one running), follows it until it ends and tells each change
 * of its progress. `onAction` learns the run's action, which stopping its waiting work and
 * cancelling it name.
 */
export async function updateHermes(
  hub: HermesHub,
  report: (event: HermesUpdateEvent) => void,
  options: UpdateOptions & { onAction?: (actionId: string) => void },
): Promise<Ending> {
  const pollMs = options.pollMs ?? POLL_MS;
  const lostAfterMs = options.lostAfterMs ?? LOST_AFTER_MS;
  const start = await hermesUpdater.startUpdate(hub);
  if (!start.started) return { type: "failed", problem: "refused", message: start.message };
  const { actionId } = start;
  options.onAction?.(actionId);

  let lines: string[] = [];
  let last: Run | null = null;
  let shown = "";
  let alive = Date.now();
  for (;;) {
    await pause(pollMs);
    let run: Run;
    try {
      run = await hermesUpdater.readUpdateRun(hub, actionId);
    } catch {
      // The update restarts the API host it runs under; the next call starts that host afresh.
      if (Date.now() - alive > lostAfterMs)
        return { type: "failed", problem: "lost", message: hermesWords(last, lines) };
      continue;
    }
    last = run;
    const fresh = runLines(run.lines ?? []);
    if (run.running || fresh.join("\n") !== lines.join("\n")) alive = Date.now();
    lines = fresh;
    if (run.cancelled) return { type: "cancelled" };

    const receipt = run.receipt?.action_id === actionId ? run.receipt : null;
    const outcome =
      receipt?.outcome && receipt.outcome !== "running"
        ? receipt.outcome
        : !run.running && typeof run.exit_code === "number"
          ? run.exit_code === 0
            ? "success"
            : "failed"
          : null;
    if (outcome === "success" || outcome === "partial") {
      const version = receipt?.post_version?.trim() || null;
      return options.fit(version, outcome === "partial" ? hermesWords(run, []) : null);
    }
    if (outcome) return { type: "failed", problem: "failed", message: hermesWords(run, lines) };
    if (Date.now() - alive > lostAfterMs)
      return { type: "failed", problem: "lost", message: hermesWords(run, lines) };

    const progress = progressOf(run, lines);
    const key = JSON.stringify(progress);
    if (key !== shown) {
      shown = key;
      report(progress);
    }
  }
}

/**
 * Fits this installation to the updated Hermes as a repair does (Hermes's Node may have moved, its
 * gateway service and the server's settings follow it), then restarts the server, which loads the
 * new Hermes's own gateway client.
 */
function fitter(hub: HermesHub, home: string, language: Language) {
  return async (version: string | null, note: string | null): Promise<Ending> => {
    const shown: string[] = [];
    const progress = (): Progress => ({
      type: "progress",
      phase: "fitting",
      lines: shown.slice(-KEPT),
      working: [],
      waitLeftS: null,
      canCancel: false,
      canStopWork: false,
    });
    tell(progress());
    const result = await repairFromServer(home, language, (line) => {
      shown.push(
        line.type === "line" ? line.text : [line.title, line.body].filter(Boolean).join("\n"),
      );
      tell(progress());
    });
    if (!result) return { type: "failed", problem: "notInstalled", message: null };
    const found =
      version ?? (await hermesUpdater.readUpdate(hub).catch(() => null))?.current_version ?? null;
    if (result.restart)
      setTimeout(
        () => void restartLater(home).catch((error: unknown) => logError(String(error))),
        RESTART_DELAY_MS,
      );
    return { type: "done", version: found, note, restarts: result.restart };
  };
}

async function run(hub: HermesHub, home: string, language: Language): Promise<void> {
  let end: Ending;
  try {
    end = await updateHermes(hub, tell, {
      fit: fitter(hub, home, language),
      onAction: (actionId) => {
        if (current) current.actionId = actionId;
      },
    });
  } catch (error) {
    const words = error instanceof Error ? error.message : String(error);
    logError(`Updating Hermes failed: ${words}`);
    end = { type: "failed", problem: "failed", message: words };
  }
  current = null;
  tell(end);
}

/**
 * Follows the running update from where it stands, until it ends; with `start` it starts one when
 * none runs. A person who leaves stops only the following: the update goes on.
 */
export async function* followUpdate(
  context: Pick<Context, "hermes" | "installation">,
  options: { language: Language; start: boolean },
  signal: AbortSignal | undefined,
): AsyncGenerator<HermesUpdateEvent> {
  const home = context.installation;
  if (!current && !options.start) return;
  if (!current && (!home || !repairable(home))) {
    yield { type: "failed", problem: "notInstalled", message: null };
    return;
  }
  const hub = current ? null : await context.hermes();
  const events = streamFrom<HermesUpdateEvent>(
    (listener) => {
      listeners.add(listener);
      if (!current && hub && home) {
        const starting: Progress = {
          type: "progress",
          phase: "starting",
          lines: [],
          working: [],
          waitLeftS: null,
          canCancel: false,
          canStopWork: false,
        };
        current = { actionId: null, last: starting };
        listener(starting);
        void run(hub, home, options.language);
      }
      return () => listeners.delete(listener);
    },
    signal,
    current?.last ? [current.last] : [],
  );
  for await (const event of events) {
    yield event;
    if (event.type !== "progress") return;
  }
}

/** Stops the work the running update waits for, so it goes ahead now; false when none waits. */
export async function stopWorkForUpdate(context: Pick<Context, "hermes">): Promise<boolean> {
  const actionId = current?.actionId;
  if (!actionId) return false;
  return hermesUpdater.stopWorkAndUpdate(await context.hermes(), actionId);
}

/** Cancels the running update before it changes anything; false when that is past. */
export async function cancelUpdate(context: Pick<Context, "hermes">): Promise<boolean> {
  const actionId = current?.actionId;
  if (!actionId) return false;
  return hermesUpdater.cancelUpdate(await context.hermes(), actionId);
}

/** Whether a newer Hermes exists, who updates it and whether an update runs now. */
export async function updateInfo(
  context: Pick<Context, "hermes" | "installation">,
): Promise<HermesUpdateInfo> {
  const found = await hermesUpdater.readUpdate(await context.hermes());
  const installed = context.installation ? repairable(context.installation) : false;
  const way = found.can_apply === false ? "elsewhere" : installed ? "here" : "notInstalled";
  return {
    current: found.current_version?.trim() || null,
    available: found.update_available,
    behind: typeof found.behind === "number" && found.behind > 0 ? found.behind : null,
    way,
    hermesSays: way === "elsewhere" ? found.message?.trim() || null : null,
    updating: current !== null,
  };
}
