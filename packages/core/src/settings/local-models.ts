import type { LocalJob, LocalModel, LocalModelsOverview } from "@novogent/api/schemas/local-models";

// Models on the computer the company's Hermes runs on: what fits, what each catalog row offers
// the person now, and how far a download has come. Every client shows the same states.

/** Hermes's estimate in three words: it runs; it runs slower, partly from system memory; no. */
export type Fit = "fits" | "tight" | "tooBig";

export function fitOf(model: Pick<LocalModel, "fits" | "spills">): Fit {
  if (!model.fits) return "tooBig";
  return model.spills ? "tight" : "fits";
}

/** What a catalog row offers the person now. */
export type ModelOffer =
  | { kind: "tooBig" }
  | { kind: "needsNewerEngine" }
  | { kind: "download" }
  | { kind: "downloading"; job: LocalJob }
  | { kind: "paused"; job: LocalJob }
  | { kind: "failed"; job: LocalJob }
  | { kind: "use" }
  | { kind: "switching"; job: LocalJob }
  | { kind: "inUse" };

const live = (job: LocalJob) => job.status === "running" || job.status === "paused";

/** The newest job of `kind` for `id`, a live one first. Hermes lists running jobs first. */
export function jobFor(
  jobs: readonly LocalJob[],
  kind: LocalJob["kind"],
  id: string | null,
): LocalJob | undefined {
  const mine = jobs.filter((job) => job.kind === kind && job.modelId === id);
  return mine.find(live) ?? mine[0];
}

export function offerOf(model: LocalModel, overview: LocalModelsOverview): ModelOffer {
  if (model.downloaded) {
    if (model.variant && overview.active === model.variant) return { kind: "inUse" };
    const switching = jobFor(overview.jobs, "switch", model.variant);
    if (switching?.status === "running") return { kind: "switching", job: switching };
    return { kind: "use" };
  }
  const download = jobFor(overview.jobs, "download", model.id);
  if (download?.status === "running") return { kind: "downloading", job: download };
  if (download?.status === "paused") return { kind: "paused", job: download };
  if (!model.fits) return { kind: "tooBig" };
  if (model.needsNewerEngine) return { kind: "needsNewerEngine" };
  if (download?.status === "error") return { kind: "failed", job: download };
  return { kind: "download" };
}

/** The engine's own job while it installs, or its last failure. */
export function engineJob(overview: LocalModelsOverview): LocalJob | undefined {
  return jobFor(overview.jobs, "engine", null);
}

/** How far a job has come, 0 to 1, or null when Hermes has not said how big it is yet. */
export function progressOf(job: Pick<LocalJob, "doneBytes" | "totalBytes">): number | null {
  if (!job.totalBytes) return null;
  return Math.min(1, Math.max(0, job.doneBytes / job.totalBytes));
}

export type TimeLeft =
  | { kind: "underMinute" }
  | { kind: "minutes"; count: number }
  | { kind: "hours"; count: number };

export function timeLeftOf(seconds: number | null): TimeLeft | null {
  if (seconds === null) return null;
  if (seconds < 60) return { kind: "underMinute" };
  const minutes = Math.round(seconds / 60);
  return minutes < 90
    ? { kind: "minutes", count: minutes }
    : { kind: "hours", count: Math.round(minutes / 60) };
}

/**
 * What a person asked for on this screen and the steps it still needs: the engine first when it
 * is missing, then the download, then (when the main Bot had no model) the switch to it.
 */
export interface SetupIntent {
  modelId: string;
  /** Switch the main Bot to it once it is downloaded. */
  use: boolean;
  /** Jobs that had settled before the person asked; an old failure does not stop a new try. */
  settled: readonly string[];
}

/** An intent for `modelId` that ignores every job that had already settled in `overview`. */
export function intentFor(
  modelId: string,
  use: boolean,
  overview: LocalModelsOverview,
): SetupIntent {
  return { modelId, use, settled: overview.jobs.filter((job) => !live(job)).map((job) => job.id) };
}

export type SetupStep =
  | { kind: "installEngine" }
  | { kind: "download"; modelId: string }
  | { kind: "use"; variant: string }
  | { kind: "wait" }
  | { kind: "done" }
  | { kind: "stopped" };

/** The next step of an intent, from what Hermes reports now. */
export function nextStep(intent: SetupIntent, overview: LocalModelsOverview): SetupStep {
  const model = overview.models.find((m) => m.id === intent.modelId);
  if (!model) return { kind: "stopped" };
  const jobs = overview.jobs.filter((job) => !intent.settled.includes(job.id));
  if (model.downloaded) {
    if (!intent.use || overview.active === model.variant) return { kind: "done" };
    const switching = jobFor(jobs, "switch", model.variant);
    if (switching?.status === "running") return { kind: "wait" };
    if (switching?.status === "error") return { kind: "stopped" };
    if (switching?.status === "done") return { kind: "done" };
    return model.variant ? { kind: "use", variant: model.variant } : { kind: "stopped" };
  }
  if (!overview.engine.installed) {
    const engine = jobFor(jobs, "engine", null);
    if (engine?.status === "running") return { kind: "wait" };
    if (engine && engine.status !== "done") return { kind: "stopped" };
    return engine?.status === "done" ? { kind: "wait" } : { kind: "installEngine" };
  }
  const download = jobFor(jobs, "download", model.id);
  if (download?.status === "running") return { kind: "wait" };
  // Paused, failed or (until Hermes rescans) just finished: nothing to start on its own.
  if (download) return download.status === "done" ? { kind: "wait" } : { kind: "stopped" };
  return { kind: "download", modelId: model.id };
}
