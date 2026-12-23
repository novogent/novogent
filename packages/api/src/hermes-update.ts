import { hermesUpdater, type HermesHub } from "@novogent/hermes";
import { restartLater } from "@novogent/installer/access";
import { ORPCError } from "@orpc/server";
import { repairable, repairFromServer, sharesRuntime } from "@novogent/installer/repair";

import type { Context } from "./context";
import { isTested, untestedHermes } from "./hermes-compatibility";
import { installationHome } from "./hermes-repair";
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

type UpdateContext = Pick<Context, "hermes" | "installation">;
type Action = { hub: HermesHub; actionId: string };

interface Update {
  action: PromiseWithResolvers<Action | null>;
  last: HermesUpdateEvent;
  listeners: Set<(event: HermesUpdateEvent) => void>;
}

const updates = new Map<string, Update>();

/** Whether this server follows an update of Hermes now; Novogent's own waits for it. */
export const hermesUpdating = (): boolean => updates.size > 0;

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
function fitter(hub: HermesHub, home: string, language: Language, tell: (event: Progress) => void) {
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

interface UpdateStart {
  language: Language;
  /** The person takes a Hermes this Novogent was not tested with. */
  untested?: boolean;
}

async function run(
  context: UpdateContext,
  home: string,
  options: UpdateStart,
  job: Update,
): Promise<void> {
  const tell = (event: HermesUpdateEvent) => {
    job.last = event;
    for (const listener of job.listeners) listener(event);
  };
  let end: Ending;
  try {
    const hub = await context.hermes();
    if (installationHome(context.installation) !== home) {
      throw new Error("The installation changed before the update started.");
    }
    // Hermes installs its newest release, which may be out since the page last checked.
    const offer = options.untested ? null : await hermesUpdater.readUpdate(hub, true);
    end =
      offer?.update_available && !isTested(offer.source_version)
        ? { type: "failed", problem: "untested", message: null }
        : await updateHermes(hub, tell, {
            fit: fitter(hub, home, options.language, tell),
            onAction: (actionId) => job.action.resolve({ hub, actionId }),
          });
  } catch (error) {
    const words = error instanceof Error ? error.message : String(error);
    logError(`Updating Hermes failed: ${words}`);
    end = { type: "failed", problem: "failed", message: words };
  }
  job.action.resolve(null);
  updates.delete(home);
  tell(end);
}

/**
 * Follows the running update from where it stands, until it ends; with `start` it starts one when
 * none runs. A person who leaves stops only the following: the update goes on.
 */
export async function* followUpdate(
  context: UpdateContext,
  options: UpdateStart & { start: boolean },
  signal: AbortSignal | undefined,
): AsyncGenerator<HermesUpdateEvent> {
  const home = installationHome(context.installation);
  const current = home ? updates.get(home) : undefined;
  if (!current && !options.start) return;
  if (!home || (!current && !repairable(home))) {
    yield { type: "failed", problem: "notInstalled", message: null };
    return;
  }
  if (!current && sharesRuntime(home)) throw new ORPCError("CONFLICT");
  const job: Update = current ?? {
    last: {
      type: "progress",
      phase: "starting",
      lines: [],
      working: [],
      waitLeftS: null,
      canCancel: false,
      canStopWork: false,
    },
    action: Promise.withResolvers<Action | null>(),
    listeners: new Set(),
  };
  const events = streamFrom<HermesUpdateEvent>((listener) => {
    job.listeners.add(listener);
    listener(job.last);
    if (!current) {
      // Reserve before connecting, so concurrent starts and choices refer to this run.
      updates.set(home, job);
      void run(context, home, options, job);
    }
    return () => job.listeners.delete(listener);
  }, signal);
  for await (const event of events) {
    yield event;
    if (event.type !== "progress") return;
  }
}

async function choose(
  context: UpdateContext,
  apply: (hub: HermesHub, actionId: string) => Promise<boolean>,
): Promise<boolean> {
  const home = installationHome(context.installation);
  if (!home) return false;
  const job = updates.get(home);
  if (!job) return false;
  const action = await job.action.promise;
  if (!action) return false;
  const hub = await context.hermes();
  if (
    hub !== action.hub ||
    installationHome(context.installation) !== home ||
    updates.get(home) !== job ||
    job.last.type !== "progress" ||
    job.last.phase === "fitting"
  )
    return false;
  return apply(hub, action.actionId);
}

/** Stops the work the running update waits for, so it goes ahead now; false when none waits. */
export function stopWorkForUpdate(context: UpdateContext): Promise<boolean> {
  return choose(context, hermesUpdater.stopWorkAndUpdate);
}

/** Cancels the running update before it changes anything; false when that is past. */
export function cancelUpdate(context: UpdateContext): Promise<boolean> {
  return choose(context, hermesUpdater.cancelUpdate);
}

/**
 * Whether a newer Hermes exists, whether this Novogent was tested with it, who updates it, whether
 * an update runs now, and what an installed Hermes newer than the tested ones breaks.
 */
export async function updateInfo(context: UpdateContext): Promise<HermesUpdateInfo> {
  const hub = await context.hermes();
  const found = await hermesUpdater.readUpdate(hub);
  const current = found.current_version?.trim() || null;
  const target = found.source_version?.trim() || null;
  const home = installationHome(context.installation);
  const installed = home ? repairable(home) : false;
  const way =
    found.can_apply === false || (home && sharesRuntime(home))
      ? "elsewhere"
      : installed
        ? "here"
        : "notInstalled";
  return {
    current,
    available: found.update_available,
    behind: typeof found.behind === "number" && found.behind > 0 ? found.behind : null,
    target,
    tested: isTested(target),
    untested: await untestedHermes(hub, current),
    way,
    hermesSays: way === "elsewhere" ? found.message?.trim() || null : null,
    updating: home !== undefined && updates.has(home),
  };
}
