import { HermesApiError, localModels } from "@novogent/hermes";
import { z } from "zod";

import { protectedProcedure, superadminProcedure } from "../index";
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
      engine: { installed: false, updateAvailable: false, running: false },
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
      needsNewerEngine: row.needs_engine === true,
      vision: row.vision === true,
      context: row.native_context_label ?? null,
    })),
    jobs: jobs.map(toLocalJob),
    canChange,
  };
}

const refused = {
  MODEL_UNKNOWN: { status: 404 },
  MODEL_TOO_BIG: { status: 409 },
  /** A package manager manages this Hermes, so its settings cannot be changed from here. */
  HERMES_MANAGED: { status: 409 },
} as const;

/** Hermes's refusals of a download or a switch, as the client's translated errors know them. */
async function refusals<T>(
  run: () => Promise<T>,
  errors: Record<keyof typeof refused, () => Error>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof HermesApiError)) throw error;
    if (error.managed) throw errors.HERMES_MANAGED();
    if (error.status === 404) throw errors.MODEL_UNKNOWN();
    if (error.status === 409) throw errors.MODEL_TOO_BIG();
    throw error;
  }
}

export const localModelsRouter = {
  /** This computer, the engine, the catalog priced for this machine, and the jobs under way. */
  overview: protectedProcedure.output(localModelsOverviewSchema).handler(async ({ context }) => {
    const found = await localModels.readLocalModels(await context.hermes());
    return toLocalOverview(found, context.person?.superadmin === true);
  }),

  /** Installs, or updates, the engine that runs models on this computer. */
  installEngine: superadminProcedure.output(jobResultSchema).handler(async ({ context }) => {
    return { jobId: await localModels.installEngine(await context.hermes()) };
  }),

  /** Downloads this machine's build of a catalog model; null when it is on disk already. */
  download: superadminProcedure
    .input(z.object({ modelId: localModelIdSchema }))
    .output(jobResultSchema)
    .errors(refused)
    .handler(async ({ context, input, errors }) => {
      const hub = await context.hermes();
      return { jobId: await refusals(() => localModels.downloadModel(hub, input.modelId), errors) };
    }),

  pause: superadminProcedure
    .input(z.object({ jobId: localJobIdSchema }))
    .output(okSchema)
    .handler(async ({ context, input }) => {
      await localModels.pauseJob(await context.hermes(), input.jobId);
      return { ok: true };
    }),

  resume: superadminProcedure
    .input(z.object({ jobId: localJobIdSchema }))
    .output(okSchema)
    .handler(async ({ context, input }) => {
      await localModels.resumeJob(await context.hermes(), input.jobId);
      return { ok: true };
    }),

  /** Stops a download; what it fetched is kept, so downloading the model again continues it. */
  cancel: superadminProcedure
    .input(z.object({ jobId: localJobIdSchema }))
    .output(okSchema)
    .handler(async ({ context, input }) => {
      await localModels.cancelJob(await context.hermes(), input.jobId);
      return { ok: true };
    }),

  /** Makes a downloaded model the main Bot's model. */
  use: superadminProcedure
    .input(z.object({ variant: localModelIdSchema }))
    .output(jobResultSchema)
    .errors(refused)
    .handler(async ({ context, input, errors }) => {
      const hub = await context.hermes();
      return { jobId: await refusals(() => localModels.useLocalModel(hub, input.variant), errors) };
    }),
};
