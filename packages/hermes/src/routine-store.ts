import { z } from "zod";

import { routineName, taggedName } from "./routines";

// Routines that arrive in a file somebody else made: a template's or a Bot's own `cron/jobs.json`.
// Only what to do and when comes in. The author's scripts, model and endpoint, delivery targets,
// folders and toolsets stay behind.

const text = z.string().nullish();

// Each kind keeps the one field Hermes schedules by, so a label that says otherwise never travels.
const scheduleSchema = z.union([
  z.string().trim().min(1).max(200),
  z.object({ kind: z.literal("cron"), expr: z.string().trim().min(1).max(200) }),
  z.object({ kind: z.literal("interval"), minutes: z.number().positive() }),
  z.object({ kind: z.literal("once"), run_at: z.string().trim().min(1).max(64) }),
]);

const authoredJobSchema = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/),
  name: text,
  prompt: text,
  schedule: scheduleSchema.nullish(),
  timezone: text,
  reasoning_effort: text,
  skills: z.array(z.string()).nullish(),
  skill: text,
  repeat: z.object({ times: z.number().int().positive().nullish() }).nullish(),
  grace_minutes: z.number().nonnegative().nullish(),
  catch_up: z.boolean().nullish(),
});
export type AuthoredJob = z.infer<typeof authoredJobSchema>;

const cronStoreSchema = z.union([z.object({ jobs: z.array(z.unknown()) }), z.array(z.unknown())]);

/** Each job of a cron store that may come in; a job it cannot read is left out. */
export function authoredJobs(raw: unknown): AuthoredJob[] {
  const parsed = cronStoreSchema.safeParse(raw);
  if (!parsed.success) return [];
  const rows = Array.isArray(parsed.data) ? parsed.data : parsed.data.jobs;
  return rows.flatMap((row) => {
    const job = authoredJobSchema.safeParse(row);
    return job.success ? [job.data] : [];
  });
}

/** The jobs of a store's text; text that is no JSON holds none. */
export function readJobStore(content: string): AuthoredJob[] {
  try {
    return authoredJobs(JSON.parse(content));
  } catch {
    return [];
  }
}

/** The routine's name without Bot Mode's tag. */
export const jobName = (job: AuthoredJob): string =>
  routineName({ name: job.name ?? null, prompt: job.prompt ?? null });

/** When the job runs, in the words Hermes writes for its schedule; null when it has none. */
export function scheduleOf({ schedule }: AuthoredJob): string | null {
  if (!schedule) return null;
  if (typeof schedule === "string") return schedule;
  switch (schedule.kind) {
    case "cron":
      return schedule.expr;
    case "interval":
      return `every ${schedule.minutes}m`;
    case "once":
      return `once at ${schedule.run_at}`;
  }
}

/** The skills a run loads. */
export const jobSkills = (job: AuthoredJob): string[] => [
  ...new Set([...(job.skills ?? []), ...(job.skill ? [job.skill] : [])]),
];

/** The job as it is written into a store, under `name` and without the fields that never travel. */
export function jobRecord(job: AuthoredJob, name: string): Record<string, unknown> {
  const skills = jobSkills(job);
  return Object.fromEntries(
    Object.entries({
      id: job.id,
      name,
      prompt: job.prompt,
      schedule: job.schedule,
      schedule_display: scheduleOf(job),
      timezone: job.timezone,
      reasoning_effort: job.reasoning_effort,
      skills: skills.length > 0 ? skills : null,
      repeat: job.repeat ? { times: job.repeat.times ?? null } : null,
      grace_minutes: job.grace_minutes,
      catch_up: job.catch_up,
    }).filter(([, value]) => value !== null && value !== undefined),
  );
}

/**
 * The store an imported Bot starts with: its routines as Hermes's `pause_job` leaves them, so
 * nothing runs until a person turns one on. A job that only ran a script has nothing left to do.
 * Always written from the rows read here: Hermes repairs text that JSON.parse refuses. Hermes's own
 * store holds every schedule as a record, and it cannot resume a job without one.
 */
export function pausedStore(content: string, profile: string): string {
  const jobs = readJobStore(content)
    .filter(
      (job) =>
        typeof job.schedule === "object" &&
        job.schedule !== null &&
        (job.prompt?.trim() || jobSkills(job).length > 0),
    )
    .map((job) => ({
      ...jobRecord(job, taggedName(profile, jobName(job))),
      enabled: false,
      state: "paused",
      paused_reason: "Came with an imported Bot; review it, then resume.",
    }));
  return JSON.stringify({ jobs }, null, 2);
}
