import { randomUUID } from "node:crypto";
import { HermesApiError, localModels, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { modelCommand, ModelRefusal } from "./model-command";
import {
  localJobIdSchema,
  localModelIdSchema,
  localModelsOverviewSchema,
  type LocalJob,
  type LocalModelsOverview,
} from "../schemas/local-models";

const okSchema = z.object({ ok: z.boolean() });
const jobResultSchema = z.object({ jobId: localJobIdSchema.nullable() });

const KINDS: Record<string, LocalJob["kind"]> = {
  "runtime-install": "engine",
  "model-download": "download",
  "model-activate": "switch",
};

/** Hermes's failure text as the one plain reason a person can act on. */
export function jobErrorOf(raw: string | null | undefined): LocalJob["error"] {
  if (raw === null || raw === undefined) return null;
  if (/no space|ENOSPC|disk (is )?full|not enough (disk|storage|space)/i.test(raw))
    return "storage";
  if (/needs ~|VRAM\+RAM|could not start|out of memory|OOM|cannot allocate/i.test(raw)) {
    return "memory";
  }
  // A gated or private model on Hugging Face: Hermes downloads without a sign-in.
  if (/HTTP Error 40[13]|Unauthorized|Forbidden|gated|restricted/i.test(raw)) return "signIn";
  if (
    /hugging ?face|urlopen|timed? ?out|connection|resolve|network|unreachable|HTTP Error 5|SSL|getaddrinfo/i.test(
      raw,
    )
  ) {
    return "network";
  }
  if (/already running/i.test(raw)) return "busy";
  return "other";
}

export function toLocalJob(job: localModels.HermesLocalJob): LocalJob {
  return {
    id: job.job_id,
    kind: KINDS[job.kind] ?? "other",
    modelId: job.model_id ?? null,
    status: job.status,
    doneBytes: Math.max(0, job.done_bytes ?? 0),
    totalBytes: job.total_bytes && job.total_bytes > 0 ? job.total_bytes : null,
    etaSeconds:
      job.status === "running" && typeof job.eta_seconds === "number"
        ? Math.max(0, job.eta_seconds)
        : null,
    canPause: job.can_pause === true,
    canResume: job.can_resume === true,
    error: job.status === "error" ? (jobErrorOf(job.error) ?? "other") : null,
    startedAt: typeof job.started_at === "number" ? new Date(job.started_at * 1000) : null,
  };
}

export function toLocalOverview(
  found: localModels.HermesLocalModels | null,
  canChange: boolean,
): LocalModelsOverview {
  if (!found) {
    return {
      supported: false,
      hardware: null,
      engine: { installed: false, updateAvailable: false, running: false, on: false },
      active: null,
      models: [],
      jobs: [],
      canChange,
    };
  }
  const { status, hardware, catalog, jobs } = found;
  return {
    supported: true,
    hardware: {
      gpu: hardware.gpu_name ?? null,
      graphicsMemory: Math.max(0, hardware.vram_usable_bytes ?? 0),
      memoryTotal: Math.max(0, hardware.ram_total_bytes ?? 0),
      memoryFree: Math.max(0, hardware.ram_available_bytes ?? 0),
      unified: hardware.uma === true,
    },
    engine: {
      installed: status.runtime_installed,
      updateAvailable: status.update_available === true,
      running: status.server_running === true,
      on: status.enabled === true,
    },
    active: status.active_model_id ?? null,
    models: catalog.map((row) => ({
      id: row.id,
      name: row.display_name,
      description: row.description ?? "",
      sizeBytes: Math.max(0, row.size_bytes ?? 0),
      fits: row.fits,
      spills: row.spilled === true,
      recommended: row.recommended === true,
      variant: row.downloaded_model_id ?? row.model_id ?? null,
      downloaded: row.downloaded === true,
      loaded:
        row.downloaded_model_id != null &&
        Object.hasOwn(status.loaded_models ?? {}, row.downloaded_model_id),
      needsNewerEngine: row.needs_engine === true,
      vision: row.vision === true,
      context: row.native_context_label ?? null,
    })),
    jobs: jobs.map(toLocalJob),
    canChange,
  };
}

/** Hermes's refusals of a download or a switch, as the client's translated errors know them. */
async function refusals<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof HermesApiError)) throw error;
    if (error.managed) throw new ModelRefusal("HERMES_MANAGED");
    if (error.status === 404) throw new ModelRefusal("MODEL_UNKNOWN");
    if (error.status === 409) throw new ModelRefusal("MODEL_TOO_BIG");
    throw error;
  }
}

// Two model engines may return the same job ID. Expose a handle only on the hub that issued it.
const jobs = new WeakMap<HermesHub, Map<string, string>>();
function jobHandle(hub: HermesHub, raw: string) {
  let map = jobs.get(hub);
  if (!map) {
    map = new Map();
    jobs.set(hub, map);
  }
  const key = map.get(raw) ?? randomUUID();
  map.set(raw, key);
  return key;
}
function jobId(hub: HermesHub, handle: string) {
  for (const [id, key] of jobs.get(hub) ?? []) if (key === handle) return id;
  throw new ModelRefusal("MODEL_UNKNOWN");
}

export const engineActions = {
  localOverview: modelCommand(
    "localOverview",
    z.object({}),
    localModelsOverviewSchema,
    async (hub) => {
      const previous = new Map(jobs.get(hub));
      const found = await localModels.readLocalModels(hub);
      const view = toLocalOverview(found, false);
      const current = new Set(view.jobs.map((job) => job.id));
      for (const [id, key] of previous)
        if (!current.has(id) && jobs.get(hub)?.get(id) === key) jobs.get(hub)?.delete(id);
      return { ...view, jobs: view.jobs.map((job) => ({ ...job, id: jobHandle(hub, job.id) })) };
    },
  ),

  localInstallEngine: modelCommand(
    "localInstallEngine",
    z.object({}),
    jobResultSchema,
    async (hub) => {
      const id = await localModels.installEngine(hub);
      return { jobId: id === null ? null : jobHandle(hub, id) };
    },
  ),

  localDownload: modelCommand(
    "localDownload",
    z.object({ modelId: localModelIdSchema }),
    jobResultSchema,
    async (hub, input) => {
      const id = await refusals(() => localModels.downloadModel(hub, input.modelId));
      return { jobId: id === null ? null : jobHandle(hub, id) };
    },
  ),

  localPause: modelCommand(
    "localPause",
    z.object({ jobId: localJobIdSchema }),
    okSchema,
    async (hub, input) => {
      await localModels.pauseJob(hub, jobId(hub, input.jobId));
      return { ok: true };
    },
  ),

  localResume: modelCommand(
    "localResume",
    z.object({ jobId: localJobIdSchema }),
    okSchema,
    async (hub, input) => {
      await localModels.resumeJob(hub, jobId(hub, input.jobId));
      return { ok: true };
    },
  ),

  localCancel: modelCommand(
    "localCancel",
    z.object({ jobId: localJobIdSchema }),
    okSchema,
    async (hub, input) => {
      await localModels.cancelJob(hub, jobId(hub, input.jobId));
      return { ok: true };
    },
  ),

  localRemove: modelCommand(
    "localRemove",
    z.object({ variant: localModelIdSchema }),
    okSchema,
    async (hub, input) => {
      await refusals(() => localModels.deleteLocalModel(hub, input.variant));
      return { ok: true };
    },
  ),

  localUnload: modelCommand(
    "localUnload",
    z.object({ variant: localModelIdSchema }),
    okSchema,
    async (hub, input) => {
      await localModels.unloadLocalModel(hub, input.variant);
      return { ok: true };
    },
  ),

  localSetEngine: modelCommand(
    "localSetEngine",
    z.object({ on: z.boolean() }),
    okSchema,
    async (hub, input) => {
      await refusals(() => localModels.setEngineOn(hub, input.on));
      return { ok: true };
    },
  ),

  localUse: modelCommand(
    "localUse",
    z.object({ variant: localModelIdSchema }),
    jobResultSchema,
    async (hub, input) => {
      const id = await refusals(() => localModels.useLocalModel(hub, input.variant));
      return { jobId: id === null ? null : jobHandle(hub, id) };
    },
  ),
};
