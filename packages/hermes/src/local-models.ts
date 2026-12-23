import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import type { HermesHub } from "./hub";

// Models that run on the machine Hermes runs on, through Hermes's own local runtime
// (`/api/local-models/*`). Hermes prices every catalog model for this machine, downloads it as a
// job that survives a page reload, and makes a downloaded model the main Bot's model. Novogent
// drives the separate legs (engine, download, switch) rather than Hermes's one-call quickstart:
// a paused quickstart keeps Hermes's setup lock, so it would block every other model until a
// restart, while a paused download blocks nothing.

const M = "/api/local-models";

const statusSchema = z.object({
  runtime_installed: z.boolean(),
  update_available: z.boolean().nullish(),
  server_running: z.boolean().nullish(),
  /** The engine may run and starts with Hermes; off stays off until someone turns it on. */
  enabled: z.boolean().nullish(),
  /** The builds in memory now, or on their way there, by build id. */
  loaded_models: z.record(z.string(), z.unknown()).nullish(),
  active_model_id: z.string().nullish(),
  models: z.array(z.object({ id: z.string(), size_bytes: z.number() })),
});
export type HermesLocalStatus = z.infer<typeof statusSchema>;

const hardwareSchema = z.object({
  uma: z.boolean().nullish(),
  vram_total_bytes: z.number().nullish(),
  vram_usable_bytes: z.number().nullish(),
  ram_total_bytes: z.number().nullish(),
  ram_available_bytes: z.number().nullish(),
  gpu_name: z.string().nullish(),
});
export type HermesHardware = z.infer<typeof hardwareSchema>;

const catalogRowSchema = z.object({
  id: z.string(),
  display_name: z.string(),
  description: z.string().nullish(),
  native_context_label: z.string().nullish(),
  recommended: z.boolean().nullish(),
  downloaded: z.boolean().nullish(),
  downloaded_model_id: z.string().nullish(),
  vision: z.boolean().nullish(),
  needs_engine: z.boolean().nullish(),
  fits: z.boolean(),
  model_id: z.string().nullish(),
  size_bytes: z.number().nullish(),
  spilled: z.boolean().nullish(),
});
export type HermesCatalogModel = z.infer<typeof catalogRowSchema>;

const catalogSchema = z.object({ models: z.array(catalogRowSchema) });

const jobSchema = z.object({
  job_id: z.string(),
  kind: z.string(),
  model_id: z.string().nullish(),
  status: z.enum(["running", "paused", "done", "error"]),
  phase: z.string().nullish(),
  total_bytes: z.number().nullish(),
  done_bytes: z.number().nullish(),
  eta_seconds: z.number().nullish(),
  can_pause: z.boolean().nullish(),
  can_resume: z.boolean().nullish(),
  error: z.string().nullish(),
  started_at: z.number().nullish(),
});
export type HermesLocalJob = z.infer<typeof jobSchema>;

const jobsSchema = z.object({ jobs: z.array(jobSchema) });

export interface HermesLocalModels {
  status: HermesLocalStatus;
  hardware: HermesHardware;
  catalog: HermesCatalogModel[];
  /** Hermes's recent jobs, without the ones a person cancelled here. */
  jobs: HermesLocalJob[];
}

/**
 * Jobs a person cancelled. Hermes has no cancel, only pause, and keeps a paused job until it
 * restarts; Novogent's server owns that `hermes serve` process, so this set lives exactly as long.
 */
const cancelled = new WeakMap<HermesApi, Set<string>>();

function cancelledOf(api: HermesApi): Set<string> {
  let set = cancelled.get(api);
  if (!set) {
    set = new Set();
    cancelled.set(api, set);
  }
  return set;
}

/** What this machine can run, or null when the installed Hermes has no local runtime. */
export async function readLocalModels(hub: HermesHub): Promise<HermesLocalModels | null> {
  const api = hub.api;
  let status: HermesLocalStatus;
  try {
    status = await api.request("GET", `${M}/status`, { schema: statusSchema });
  } catch (error) {
    if (error instanceof HermesApiError && (error.status === 404 || error.status === 405)) {
      return null;
    }
    throw error;
  }
  const [hardware, catalog, jobs] = await Promise.all([
    api.request("GET", `${M}/hardware`, { schema: hardwareSchema }),
    api.request("GET", `${M}/catalog`, { schema: catalogSchema }),
    api.request("GET", `${M}/jobs`, { schema: jobsSchema }),
  ]);
  const hidden = cancelledOf(api);
  return {
    status,
    hardware,
    catalog: catalog.models,
    jobs: jobs.jobs.filter((job) => !hidden.has(job.job_id)),
  };
}

/** Installs or updates the engine that runs local models; a job. */
export async function installEngine(hub: HermesHub): Promise<string> {
  const result = await hub.api.request("POST", `${M}/runtime/install`, {
    body: {},
    schema: z.object({ job_id: z.string() }),
  });
  return result.job_id;
}

/**
 * Downloads this machine's build of a catalog model; null when it is on disk already. A download
 * of it under way is joined, and one paused or cancelled earlier is resumed, so no byte is fetched
 * twice.
 */
export async function downloadModel(hub: HermesHub, modelId: string): Promise<string | null> {
  const api = hub.api;
  const { jobs } = await api.request("GET", `${M}/jobs`, { schema: jobsSchema });
  const earlier = jobs.find(
    (job) =>
      job.kind === "model-download" &&
      job.model_id === modelId &&
      (job.status === "running" || job.status === "paused"),
  );
  if (earlier) {
    if (earlier.status === "paused") await resumeJob(hub, earlier.job_id);
    else cancelledOf(api).delete(earlier.job_id);
    return earlier.job_id;
  }
  const result = await api.request("POST", `${M}/download`, {
    body: { model_id: modelId },
    schema: z.object({ job_id: z.string().nullish() }),
  });
  return result.job_id ?? null;
}

export async function pauseJob(hub: HermesHub, jobId: string): Promise<void> {
  await hub.api.request("POST", `${M}/download/pause`, {
    body: { job_id: jobId },
    schema: z.unknown(),
  });
}

export async function resumeJob(hub: HermesHub, jobId: string): Promise<void> {
  cancelledOf(hub.api).delete(jobId);
  await hub.api.request("POST", `${M}/download/resume`, {
    body: { job_id: jobId },
    schema: z.unknown(),
  });
}

/** Stops a download and forgets it here; what was fetched stays on disk for a later download. */
export async function cancelJob(hub: HermesHub, jobId: string): Promise<void> {
  cancelledOf(hub.api).add(jobId);
  await pauseJob(hub, jobId).catch((error: unknown) => {
    // Hermes forgot it already (a restart): nothing is left to stop.
    if (!(error instanceof HermesApiError && error.status === 404)) throw error;
  });
}

/** Hermes waits up to two minutes for the engine to stop, to start or to let a model go. */
const ENGINE_TIMEOUT_MS = 130_000;

/** Deletes a downloaded build from the disk. Bots set to it keep the setting and miss the model. */
export async function deleteLocalModel(hub: HermesHub, variantId: string): Promise<void> {
  await hub.api.request("DELETE", `${M}/models/${encodeURIComponent(variantId)}`, {
    schema: z.unknown(),
  });
}

/** Takes a model out of memory; the next message to a Bot that uses it loads it again. */
export async function unloadLocalModel(hub: HermesHub, variantId: string): Promise<void> {
  try {
    await hub.api.request("POST", `${M}/eject`, {
      body: { model_id: variantId },
      schema: z.unknown(),
      timeoutMs: ENGINE_TIMEOUT_MS,
    });
  } catch (error) {
    // The engine is not running, so nothing is in memory.
    if (!(error instanceof HermesApiError && error.status === 409)) throw error;
  }
}

/** Turns the engine on or off for every Bot of this Hermes; off frees all its memory and stays. */
export async function setEngineOn(hub: HermesHub, on: boolean): Promise<void> {
  await hub.api.request("POST", `${M}/server`, {
    body: { action: on ? "start" : "stop" },
    schema: z.unknown(),
    timeoutMs: ENGINE_TIMEOUT_MS,
  });
}

/** Makes a downloaded model the main Bot's model and starts the local server; a job. */
export async function useLocalModel(hub: HermesHub, variantId: string): Promise<string> {
  const result = await hub.api.request("POST", `${M}/activate`, {
    body: { model_id: variantId },
    schema: z.object({ job_id: z.string() }),
  });
  return result.job_id;
}
