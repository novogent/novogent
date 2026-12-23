import { z } from "zod";

// Models that run on the computer the company's Hermes runs on.

export const localModelIdSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,199}$/);
export const localJobIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const localHardwareSchema = z.object({
  /** The graphics card's name, when there is one Hermes can read. */
  gpu: z.string().nullable(),
  /** Graphics memory a model can use, in bytes; 0 without a card. */
  graphicsMemory: z.number().nonnegative(),
  memoryTotal: z.number().nonnegative(),
  memoryFree: z.number().nonnegative(),
  /** Graphics and system memory are one pool (Apple silicon and similar). */
  unified: z.boolean(),
});
export type LocalHardware = z.infer<typeof localHardwareSchema>;

export const localModelSchema = z.object({
  /** The catalog id, the same on every machine. */
  id: localModelIdSchema,
  name: z.string(),
  /** Hermes's own one-line description, in English. */
  description: z.string(),
  sizeBytes: z.number().nonnegative(),
  /** Hermes's estimate: this machine can run it. */
  fits: z.boolean(),
  /** It runs, but partly from system memory, so it is slower. */
  spills: z.boolean(),
  recommended: z.boolean(),
  /** The build for this machine that is on disk, or that a download would fetch. */
  variant: localModelIdSchema.nullable(),
  downloaded: z.boolean(),
  /** It is in the computer's memory now. */
  loaded: z.boolean(),
  /** The installed engine is too old for it. */
  needsNewerEngine: z.boolean(),
  vision: z.boolean(),
  /** Its full context window, as Hermes writes it ("256K"). */
  context: z.string().nullable(),
});
export type LocalModel = z.infer<typeof localModelSchema>;

export const LOCAL_JOB_KINDS = ["engine", "download", "switch", "other"] as const;
export const LOCAL_JOB_ERRORS = [
  "storage",
  "memory",
  "signIn",
  "network",
  "busy",
  "other",
] as const;

export const localJobSchema = z.object({
  id: localJobIdSchema,
  kind: z.enum(LOCAL_JOB_KINDS),
  /** The catalog id for a download, the build for a switch, null for the engine. */
  modelId: z.string().nullable(),
  status: z.enum(["running", "paused", "done", "error"]),
  doneBytes: z.number().nonnegative(),
  totalBytes: z.number().nonnegative().nullable(),
  /** Seconds left while it moves, when Hermes can tell. */
  etaSeconds: z.number().nonnegative().nullable(),
  canPause: z.boolean(),
  canResume: z.boolean(),
  error: z.enum(LOCAL_JOB_ERRORS).nullable(),
  startedAt: z.date().nullable(),
});
export type LocalJob = z.infer<typeof localJobSchema>;

export const localModelsOverviewSchema = z.object({
  /** The installed Hermes can run models on this computer. */
  supported: z.boolean(),
  hardware: localHardwareSchema.nullable(),
  engine: z.object({
    installed: z.boolean(),
    updateAvailable: z.boolean(),
    running: z.boolean(),
    /** It may run. Off stays off until someone turns it on. */
    on: z.boolean(),
  }),
  /** The build the main Bot thinks with, when it is a local one. */
  active: z.string().nullable(),
  models: z.array(localModelSchema),
  jobs: z.array(localJobSchema),
  /** The signed-in person may change these (the superadmin); everyone else reads them. */
  canChange: z.boolean(),
});
export type LocalModelsOverview = z.infer<typeof localModelsOverviewSchema>;

export const LOCAL_MODEL_ERROR_CODES = [
  "MODEL_UNKNOWN",
  "MODEL_TOO_BIG",
  "HERMES_MANAGED",
  "SETUP_BUSY",
] as const;
