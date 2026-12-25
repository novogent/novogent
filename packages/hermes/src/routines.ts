import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import { assertProfileName } from "./profile-name";
import { turnFailure } from "./turn-failure";

// A Bot's routines are Hermes cron jobs in the Bot's own profile store, read and changed through
// the HTTP API host's `/api/cron/*` routes (Hermes 0.23.4). Field names stay inside this package.

const text = z.string().nullish();

/** A schedule as Hermes stores it: a cron line, an interval in minutes or a one-off instant. */
const cronScheduleSchema = z.object({
  kind: z.string(),
  expr: text,
  minutes: z.number().nullish(),
  run_at: text,
  display: text,
});

/** When a job that has not run since was due; null while its time is still to come. */
export function overdueSince({ next_run_at }: Pick<CronJob, "next_run_at">, now: number) {
  const due = Date.parse(next_run_at ?? "");
  return due <= now ? due : null;
}

/** The string Hermes parses back into this schedule; null for one that runs once or is unreadable. */
function repeating(schedule: z.infer<typeof cronScheduleSchema> | null | undefined): string | null {
  if (schedule?.kind === "cron") return schedule.expr ?? null;
  return schedule?.kind === "interval" && schedule.minutes ? `every ${schedule.minutes}m` : null;
}

/** One job as `/api/cron/jobs` answers it, with the fields Novogent reads. */
export const cronJobSchema = z.object({
  id: z.string().min(1),
  name: text,
  prompt: text,
  schedule: cronScheduleSchema.nullish(),
  schedule_display: text,
  enabled: z.boolean().nullish(),
  state: text,
  created_at: text,
  next_run_at: text,
  last_run_at: text,
  last_status: text,
  last_error: text,
  last_delivery_error: text,
  last_failure: z.object({ at: text, detail: text }).nullish(),
  failure_streak: z.number().nullish(),
  // A hand-edited store may hold a list; Hermes itself joins it with commas.
  deliver: z.union([z.string(), z.array(z.string())]).nullish(),
  /** Where word of a failed run goes instead; unset follows `deliver`, `local` keeps it in the list. */
  failure_deliver: z.union([z.string(), z.array(z.string())]).nullish(),
  timezone: text,
  /** A model pinned for this job's runs; unset runs on the Bot's own model. */
  model: text,
  provider: text,
  /** A thinking level pinned for this job's runs, in Hermes's effort words. */
  reasoning_effort: text,
  /** A file under the profile's `scripts/` that runs before the Bot, and the folder a run starts in. */
  script: text,
  workdir: text,
  /** A web page Hermes reads first; a run whose page is as it was before does not wake the Bot. */
  monitor_url: text,
  /** Jobs of the same profile whose newest result each run reads first; `self` is its own last one. */
  context_from: z.union([z.string(), z.array(z.string())]).nullish(),
  /**
   * Whether a time that passed while nothing ran is made up for with one run. Unset, Hermes makes up
   * for a repeating job without `grace_minutes`, and drops a one-off it finds two minutes late.
   */
  catch_up: z.boolean().nullish(),
  grace_minutes: z.number().nullish(),
  repeat: z.object({ times: z.number().nullish(), completed: z.number().nullish() }).nullish(),
  /** Only the list answer carries it: the run in flight under a live owner. */
  live_execution: z.object({ id: z.string() }).nullish(),
  profile: z.string(),
  /** Seconds since this profile's scheduler last ticked; null when Hermes cannot tell. */
  scheduler_heartbeat_age_s: z.number().nullish(),
});
export type CronJob = z.infer<typeof cronJobSchema>;

// Hermes Bot Mode names a Bot's routines "[bot:<name>] <routine>", so they read the same in
// `hermes cron list` and in Hermes's own apps; Novogent writes the tag and never shows it.
const BOT_TAG = /^\[bot:[a-z0-9][a-z0-9_-]*\]\s*/i;

/**
 * The start of the name of a routine's trial, which the plugin knows its runs by
 * (hermes-plugin/trial.py). Only the readers that stop or name every run see such a job.
 */
export const TRIAL_MARK = "[novogent:trial:";
const TRIAL_TAG = /^\[novogent:trial:([^\]]+)\]\s*/;

/** The routine a job is a trial of; null for a routine. */
export const trialOf = (job: Pick<CronJob, "name">): string | null =>
  TRIAL_TAG.exec(job.name ?? "")?.[1] ?? null;

/** The name Hermes stores for a Bot's routine. */
export const taggedName = (botId: string, name: string) => `[bot:${botId}] ${name.trim()}`;

/** The name a person reads: without Bot Mode's tag, or the start of the instruction when unnamed. */
export function routineName(job: Pick<CronJob, "name" | "prompt">): string {
  return (
    (job.name ?? "").replace(TRIAL_TAG, "").replace(BOT_TAG, "").trim() ||
    (job.prompt ?? "").trim().slice(0, 80)
  );
}

const runRowSchema = z.object({
  id: z.string().min(1),
  source: text,
  title: text,
  preview: text,
  started_at: z.number().nullish(),
  ended_at: z.number().nullish(),
  end_reason: text,
  is_active: z.boolean().nullish(),
  /** The row of Hermes's run ledger this session belongs to, and how that row ended. */
  cron_execution_id: text,
  execution_outcome: z.object({ status: z.string(), delivery_outcome: text }).nullish(),
});
type RunRow = z.infer<typeof runRowSchema>;

/** When the runs in Hermes's ledger were due, which its run history leaves out. */
const dueSchema = z.object({
  runs: z.array(
    z.object({
      id: z.string(),
      status: z.string(),
      due: z.string(),
      finished: z.string().nullable(),
    }),
  ),
});
type DueRun = z.infer<typeof dueSchema>["runs"][number];

/** How many routines, and sessions that may be their runs, one read of {@link HermesRoutines.followed} takes. */
export const FOLLOWED_ROUTINES = 100;
export const FOLLOWED_SESSIONS = 500;
export const FOLLOWED_RUNS = 50;

/** The title Hermes gives a row for times that passed without a run. */
const MISSED_TITLE = /^MISSED\b/;

const seconds = (iso: string | null) => (iso === null ? Number.NaN : Date.parse(iso) / 1000);

/** When a listed run was due, in seconds since the epoch; null for one started off its schedule. */
function dueOf(row: RunRow, due: readonly DueRun[]): number | null {
  const found = row.cron_execution_id
    ? due.find(({ id }) => id === row.cron_execution_id)
    : // A row without a session has no ledger id; it is dated with the moment it was booked.
      due.find(
        ({ status, finished }) =>
          status === "missed" && Math.abs(seconds(finished) - (row.started_at ?? Number.NaN)) < 1,
      );
  const at = found ? seconds(found.due) : Number.NaN;
  return Number.isNaN(at) ? null : at;
}

const runMessagesSchema = z.object({
  messages: z.array(
    z.object({
      role: z.string(),
      content: z.string().nullish(),
      display_kind: text,
      display_metadata: z
        .object({ error: z.unknown(), error_surface: z.unknown() })
        .partial()
        .nullish(),
    }),
  ),
});

/** The service and model a failed run was sent to, which the same report names beside the cause. */
const failedRouteSchema = z.object({ provider: text, model: text }).catch({});

const runFailureSchema = z.strictObject({
  layer: z.string(),
  code: z.string(),
  service: z.string().optional(),
  signsIn: z.boolean().optional(),
  resetsAt: z.number().optional(),
  /** The service as Hermes names it, and the model. */
  provider: z.string().optional(),
  model: z.string().optional(),
});
export type RunFailure = z.infer<typeof runFailureSchema>;

/** The cause Hermes stored with a failed run; null when it stored none. */
export function runFailure(surface: unknown): RunFailure | null {
  const failure = turnFailure(surface);
  if (!failure) return null;
  const { provider, model } = failedRouteSchema.parse(surface);
  return { ...failure, ...(provider ? { provider } : {}), ...(model ? { model } : {}) };
}

/** Messages read of each run: enough for its reply, its failure and whether it used a tool. */
const RUN_MESSAGES = 12;

/**
 * What Hermes asks a Bot whose run used up its steps (`MAX_ITERATIONS_SUMMARY_REQUEST` in
 * `session_rules/turns.py`). The run then counts as completed, so this stored message is the one
 * trace that its reply is how far it came. `pnpm hermes:contract` compares it with Hermes's own.
 */
export const STEP_LIMIT_REQUEST =
  "You've reached the maximum number of tool-calling iterations allowed. Please provide a final response summarizing what you've found and accomplished so far, without calling any more tools.";

/** One run of a job: when it ran, how it ended and the reply that was its result. */
export const cronRunSchema = z.strictObject({
  id: runRowSchema.shape.id,
  startedAt: z.number().nullable(),
  endedAt: z.number().nullable(),
  running: z.boolean(),
  endReason: z.string().nullable(),
  /** The last thing the Bot wrote in the run; null when it wrote nothing (or the run is not a chat). */
  output: z.string().nullable(),
  /** Whether Hermes ended it at its step limit, so that `output` is how far it came. */
  cut: z.boolean(),
  /** Hermes's reason when the run's own turn failed. */
  turnError: z.string().nullable(),
  /** The cause Hermes stored with that failure. */
  failure: runFailureSchema.nullable(),
  /** Whether the Bot used a tool in the run; null for a run that is not a chat. */
  usedTools: z.boolean().nullable(),
  /** Hermes's one-line title or preview, for runs that are not chats (script-only jobs). */
  summary: z.string().nullable(),
  /** Hermes's verdict once the run ended (`completed`, `failed`, `cancelled`), and its delivery's. */
  outcome: z.string().nullable(),
  delivery: z.string().nullable(),
  /** When the run was due, or the first time that passed without one; null off the schedule. */
  dueAt: z.number().nullable(),
});
export type CronRun = z.infer<typeof cronRunSchema>;

const blueprintFieldSchema = z.object({
  name: z.string().min(1),
  type: z.string(),
  label: z.string(),
  default: z.union([z.string(), z.number()]).nullish(),
  options: z.array(z.union([z.string(), z.number()])).default([]),
  optional: z.boolean().nullish(),
  help: text,
});

/** A Hermes automation blueprint: a ready routine whose slots a form fills. */
export const blueprintSchema = z.object({
  key: z.string().min(1),
  title: z.string(),
  description: z.string(),
  fields: z.array(blueprintFieldSchema),
  /** Cron template with `{slot}` placeholders, e.g. `{minute} {hour} * * 1-5`. */
  schedule: z.string(),
  scheduleHuman: text,
});
export type Blueprint = z.infer<typeof blueprintSchema>;

const deliveryTargetSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  home_target_set: z.boolean().nullish(),
});
export type DeliveryTarget = z.infer<typeof deliveryTargetSchema>;

/** What a new or changed job says, in Hermes's own create and update fields. */
export interface CronJobFields {
  name?: string;
  prompt?: string;
  /** A schedule string Hermes parses: `30 8 * * 1-5`, `every 2h`, an ISO instant. */
  schedule?: string;
  /** Comma-separated delivery targets, e.g. `bot-chat:ada,telegram`. */
  deliver?: string;
  failure_deliver?: string;
  /** IANA zone the schedule's wall clock is read in; empty clears the pin. */
  timezone?: string;
  /** The model and its provider pinned for every run; empty clears the pin. */
  model?: string;
  provider?: string;
  /** Hermes's effort word (`low`, `high`, `max`) pinned for every run; empty clears the pin. */
  reasoning_effort?: string;
  /** A file under the profile's `scripts/` that runs before the Bot; empty clears it. */
  script?: string;
  /** The folder a run starts in. */
  workdir?: string;
  /** Whether a time that passed while nothing ran is made up for with one run. */
  catch_up?: boolean;
  /** Jobs whose newest result each run reads first, `self` for its own; an empty list clears it. */
  context_from?: string[];
}

/** What Hermes takes on a change alone: its create route has no field for a page to watch. */
export interface CronJobChanges extends CronJobFields {
  /** The page whose change wakes the Bot; empty clears it. */
  monitor_url?: string;
}

// Hermes's scheduler writes its heartbeat every 60 s; it reads one older than three ticks and
// 20 s as a stopped ticker (`hermes_cli/cron.py` `_ticker_age_is_fresh`).
const TICKER_STALE_S = 60 * 3 + 20;
// Run now executes the job inside the API host and answers when the run ends; the caller is
// answered as soon as Hermes accepted it, and the request itself may last as long as a run.
const TRIGGER_ACCEPT_MS = 4_000;
const TRIGGER_TIMEOUT_MS = 60 * 60_000;
const RUN_READS_AT_ONCE = 5;
/** Finished runs kept per Hermes, so a list of every routine's runs reads each run's messages once. */
const FINISHED_RUNS_KEPT = 3_000;

/** A finished run never changes, so its reading is kept for as long as the Hermes connection lives. */
const finishedRuns = new WeakMap<HermesApi, Map<string, CronRun>>();

function keptRuns(api: HermesApi): Map<string, CronRun> {
  let kept = finishedRuns.get(api);
  if (!kept) {
    kept = new Map();
    finishedRuns.set(api, kept);
  }
  return kept;
}

/** What a job's runs read first: its own last result, and the newest results of other jobs. */
export function readsFirst(job: Pick<CronJob, "id" | "context_from">): {
  own: boolean;
  others: string[];
} {
  const refs = [job.context_from ?? []].flat();
  const isOwn = (ref: string) => ref.toLowerCase() === "self" || ref === job.id;
  return { own: refs.some(isOwn), others: refs.filter((ref) => !isOwn(ref)) };
}

/** Hermes numbers the rows that have no session by their place in the list, so its id moves on. */
const runKey = (profile: string, row: RunRow) =>
  `${profile}\n${row.id}\n${row.source === "cron" ? "" : (row.started_at ?? "")}`;

const verdictOf = (row: RunRow): Pick<CronRun, "outcome" | "delivery"> => ({
  outcome: row.execution_outcome?.status ?? null,
  delivery: row.execution_outcome?.delivery_outcome ?? null,
});

const jobPath = (id: string, action?: string) =>
  `/api/cron/jobs/${encodeURIComponent(id)}${action ? `/${action}` : ""}`;

/**
 * Whether Hermes's scheduler is running: the gateway that ticks every profile's jobs is up (from
 * `/api/status`), and none of `jobs` reports a ticker that stopped writing its heartbeat.
 */
export function schedulerRunning(gatewayRunning: boolean, jobs: readonly CronJob[]): boolean {
  if (!gatewayRunning) return false;
  return !jobs.some(
    (job) =>
      job.scheduler_heartbeat_age_s != null && job.scheduler_heartbeat_age_s > TICKER_STALE_S,
  );
}

/** A job a Bot does not hold, or one that no longer exists. */
export class RoutineNotFoundError extends Error {
  override name = "RoutineNotFoundError";
}

/**
 * A Bot's routines on the company Hermes. Every call names the Bot's profile, and a job is acted
 * on only after the Bot's own list holds it: Hermes treats `?profile=` as a hint and would
 * otherwise find a job with the same id in another profile.
 */
export class HermesRoutines {
  constructor(private readonly api: HermesApi) {}

  /** The routines in one profile's store, or in every profile's when `profile` is omitted. */
  async list(profile?: string): Promise<CronJob[]> {
    return (await this.everyJob(profile)).filter((job) => trialOf(job) === null);
  }

  /** The routines and their trials. */
  async everyJob(profile?: string): Promise<CronJob[]> {
    // "all" is not a profile name, so this call passes the scope as a plain query value.
    if (profile !== undefined) assertProfileName(profile);
    const jobs = await this.api.request("GET", "/api/cron/jobs", {
      query: { profile: profile ?? "all" },
      schema: z.array(cronJobSchema),
    });
    return profile === undefined ? jobs : jobs.filter((job) => job.profile === profile);
  }

  /** One of a profile's jobs; throws {@link RoutineNotFoundError} when the profile does not hold it. */
  async get(profile: string, id: string): Promise<CronJob> {
    const job = (await this.list(profile)).find((candidate) => candidate.id === id);
    if (!job) throw new RoutineNotFoundError(`No routine ${id} for ${profile}`);
    return job;
  }

  /** Creates a job, then applies `then`, which Hermes takes on a change alone. */
  async create(
    profile: string,
    fields: CronJobFields & { schedule: string },
    then: CronJobChanges = {},
  ): Promise<CronJob> {
    const created = await this.api.request("POST", "/api/cron/jobs", {
      profile,
      body: fields,
      schema: cronJobSchema,
    });
    return this.finishNew(profile, created, then);
  }

  /**
   * Creates a job from a Hermes blueprint, then applies what the blueprint's slots cannot say
   * (name, exact days, time zone).
   */
  async createFromBlueprint(
    profile: string,
    blueprint: string,
    values: Record<string, string>,
    then: CronJobChanges,
  ): Promise<CronJob> {
    const created = await this.api.request("POST", "/api/cron/blueprints/instantiate", {
      profile,
      body: { blueprint, values },
      schema: cronJobSchema,
    });
    return this.finishNew(profile, created, then);
  }

  /**
   * The second step of a new job. When it fails the job is removed again, so a routine never exists
   * other than the person set it.
   */
  private async finishNew(
    profile: string,
    created: CronJob,
    then: CronJobChanges,
  ): Promise<CronJob> {
    // Never update or roll back a namesake when Hermes answered for a different profile.
    if (created.profile !== profile) throw new RoutineNotFoundError();
    if (Object.keys(then).length === 0) return created;
    try {
      const updated = await this.update(profile, created.id, then);
      if (updated.profile !== profile || updated.id !== created.id)
        throw new RoutineNotFoundError();
      return updated;
    } catch (error) {
      await this.remove(profile, created.id).catch(() => undefined);
      throw error;
    }
  }

  async update(profile: string, id: string, fields: CronJobChanges): Promise<CronJob> {
    await this.get(profile, id);
    return this.api.request("PUT", jobPath(id), {
      profile,
      body: { updates: fields },
      schema: cronJobSchema,
    });
  }

  /**
   * Turns a job on or off. Hermes runs a job once when it is turned on after a time that passed
   * meanwhile; `skipMissed` leaves that run out by giving the job its own schedule again, from which
   * Hermes works out the next time.
   */
  async setEnabled(
    profile: string,
    id: string,
    enabled: boolean,
    skipMissed = false,
  ): Promise<CronJob> {
    await this.get(profile, id);
    const job = await this.api.request("POST", jobPath(id, enabled ? "resume" : "pause"), {
      profile,
      schema: cronJobSchema,
    });
    const schedule = enabled && skipMissed ? repeating(job.schedule) : null;
    return schedule ? this.update(profile, id, { schedule }) : job;
  }

  /**
   * Leaves out a run that came due while the profile was stopped, before Hermes makes up for it: a
   * repeating job goes on at its next time, and one that runs once is turned off instead of dropped.
   */
  async leaveOut(profile: string, id: string): Promise<void> {
    const schedule = repeating((await this.get(profile, id)).schedule);
    if (schedule) await this.update(profile, id, { schedule });
    else await this.setEnabled(profile, id, false);
  }

  /**
   * Starts a run now, outside the schedule. Resolves once Hermes accepted it; a run already in
   * flight (409) counts as started.
   */
  async trigger(profile: string, id: string): Promise<void> {
    await this.get(profile, id);
    await this.fire(profile, id);
  }

  /** The same for a job just read from a profile's list. */
  async fire(profile: string, id: string): Promise<void> {
    const run = this.api.request("POST", jobPath(id, "trigger"), {
      profile,
      schema: z.unknown(),
      timeoutMs: TRIGGER_TIMEOUT_MS,
    });
    const accepted = new Promise<"accepted">((resolve) => {
      setTimeout(() => resolve("accepted"), TRIGGER_ACCEPT_MS).unref?.();
    });
    try {
      await Promise.race([run, accepted]);
    } catch (error) {
      if (error instanceof HermesApiError && error.status === 409) return;
      throw error;
    }
    // A run that outlives the wait settles later; its outcome is read from the job, not here.
    run.catch(() => undefined);
  }

  /**
   * Stops the profile's routine runs in flight; their schedules stay. Hermes ends an agent run at
   * its next check and books it `cancelled`, with no failure notice. Returns the jobs it stopped.
   */
  async cancelRuns(profile: string): Promise<string[]> {
    const live = (await this.everyJob(profile)).filter((job) => job.live_execution);
    const stopped = await Promise.all(
      live.map(async (job) => ((await this.cancelRun(profile, job.id)) ? job.id : null)),
    );
    return stopped.filter((id): id is string => id !== null);
  }

  /** Stops one job's run in flight; false when none was. */
  async cancelRun(profile: string, id: string): Promise<boolean> {
    const { cancelled } = await this.api.request("POST", jobPath(id, "cancel"), {
      profile,
      schema: z.object({ cancelled: z.boolean().nullish() }),
    });
    return cancelled === true;
  }

  /**
   * The job whose result Hermes delivered into the profile's own Bot Chat under `key`, null when
   * none of its newest runs did. Hermes reads no delivery back, so Novogent's plugin serves this.
   */
  async resultOf(profile: string, key: string): Promise<string | null> {
    assertProfileName(profile);
    const { routine } = await this.api.request("POST", "/api/plugins/novogent/routines/result-of", {
      body: { profile, key },
      schema: z.object({ routine: z.string().nullable() }),
    });
    return routine;
  }

  async remove(profile: string, id: string): Promise<void> {
    await this.get(profile, id);
    await this.api.request("DELETE", jobPath(id), { profile, schema: z.unknown() });
  }

  /**
   * The routine a run in flight belongs to, from the run's session id: Hermes lists a routine run
   * with no title, and only a job with a run in flight (`live_execution`) can own it. That marker
   * can outlive its run, so the job's newest run must be this session. Null when none matches.
   */
  async routineOfRun(profile: string, sessionId: string): Promise<CronJob | null> {
    const live = (await this.everyJob(profile)).filter((job) => job.live_execution);
    const owners = await Promise.all(
      live.slice(0, RUN_READS_AT_ONCE).map(async (job) => {
        const { runs } = await this.api.request("GET", jobPath(job.id, "runs"), {
          profile,
          query: { limit: 1 },
          schema: z.object({ runs: z.array(runRowSchema) }),
        });
        return runs.some((run) => run.id === sessionId) ? job : null;
      }),
    );
    return owners.find((job) => job !== null) ?? null;
  }

  /** A job's newest runs, newest first, each with what the Bot wrote as its result. */
  async runs(profile: string, id: string, limit: number): Promise<CronRun[]> {
    await this.get(profile, id);
    return this.runsOf(profile, id, limit);
  }

  /**
   * The newest runs of a job just read from a profile's list, newest first: the job is already
   * known to belong to that profile, so it is not looked up again.
   */
  async recentRuns(job: Pick<CronJob, "id" | "profile">, limit: number): Promise<CronRun[]> {
    assertProfileName(job.profile);
    return this.runsOf(job.profile, job.id, limit);
  }

  private async runsOf(profile: string, id: string, limit: number): Promise<CronRun[]> {
    const { runs } = await this.api.request("GET", jobPath(id, "runs"), {
      profile,
      query: { limit },
      schema: z.object({ runs: z.array(runRowSchema) }),
    });
    return this.readRows(profile, id, runs);
  }

  /**
   * How often each routine looked and how often that woke its Bot since then, with the newest runs
   * that did, and which of the sessions are runs of which routine. `since` is later than asked for
   * when Hermes no longer holds every run since. Novogent's plugin reads it, for no route does.
   */
  async followed(
    profile: string,
    asked: { routines: string[]; sessions: string[]; since: number; newest: number },
  ) {
    assertProfileName(profile);
    const read = await this.api.request("POST", "/api/plugins/novogent/routines/followed", {
      body: { profile, ...asked },
      schema: z.object({
        since: z.number(),
        routines: z.array(
          z.object({
            id: z.string(),
            looked: z.number().int(),
            woke: z.number().int(),
            runs: z.array(runRowSchema),
          }),
        ),
        made: z.record(z.string(), z.string()),
      }),
    });
    const routines: { id: string; looked: number; woke: number; runs: CronRun[] }[] = [];
    for (const each of read.routines)
      routines.push({ ...each, runs: await this.readRows(profile, each.id, each.runs) });
    return { ...read, routines };
  }

  private async readRows(profile: string, id: string, runs: RunRow[]): Promise<CronRun[]> {
    const kept = keptRuns(this.api);
    const asks = (row: RunRow) =>
      !kept.has(runKey(profile, row)) &&
      Boolean(row.cron_execution_id || MISSED_TITLE.test(row.title ?? ""));
    // Without the answer the runs are listed all the same, and it is asked for again the next time.
    const due = runs.some(asks) ? await this.dueTimes(profile, id).catch(() => null) : [];
    const out: CronRun[] = [];
    for (let at = 0; at < runs.length; at += RUN_READS_AT_ONCE) {
      const batch = runs.slice(at, at + RUN_READS_AT_ONCE);
      out.push(...(await Promise.all(batch.map((row) => this.readRun(profile, row, due)))));
    }
    return out;
  }

  /** Hermes keeps when a run was due in its ledger alone, so Novogent's plugin serves it. */
  private async dueTimes(profile: string, id: string): Promise<DueRun[]> {
    const { runs } = await this.api.request("POST", "/api/plugins/novogent/routines/due", {
      body: { profile, routine: id },
      schema: dueSchema,
    });
    return runs;
  }

  /** The blueprint catalog a profile offers: Hermes's built-ins and its plugins' own. */
  async blueprints(profile: string): Promise<Blueprint[]> {
    const { blueprints } = await this.api.request("GET", "/api/cron/blueprints", {
      profile,
      schema: z.object({ blueprints: z.array(blueprintSchema) }),
    });
    return blueprints;
  }

  /** Where a profile's routines can deliver: connected messaging platforms and every Bot Chat. */
  async deliveryTargets(profile: string): Promise<DeliveryTarget[]> {
    const { targets } = await this.api.request("GET", "/api/cron/delivery-targets", {
      profile,
      schema: z.object({ targets: z.array(deliveryTargetSchema) }),
    });
    return targets;
  }

  private async readRun(
    profile: string,
    row: RunRow,
    due: readonly DueRun[] | null,
  ): Promise<CronRun> {
    const kept = keptRuns(this.api);
    const key = runKey(profile, row);
    const known = kept.get(key);
    // A delivery settles after its run ended, so the verdict is the one just read.
    if (known) return { ...known, ...verdictOf(row) };
    const run = await this.readRunNow(profile, row, due ? dueOf(row, due) : null);
    if (due && !run.running && run.endedAt !== null) {
      kept.set(key, run);
      if (kept.size > FINISHED_RUNS_KEPT) kept.delete(kept.keys().next().value as string);
    }
    return run;
  }

  private async readRunNow(profile: string, row: RunRow, dueAt: number | null): Promise<CronRun> {
    const base = {
      id: row.id,
      startedAt: row.started_at ?? null,
      endedAt: row.ended_at ?? null,
      running: row.ended_at == null && row.is_active === true,
      endReason: row.end_reason ?? null,
      ...verdictOf(row),
      dueAt,
    };
    // Script-only runs are not chats: Hermes lists them with a title and a preview only.
    if (row.source !== "cron") {
      return {
        ...base,
        output: row.preview ?? null,
        cut: false,
        turnError: null,
        failure: null,
        usedTools: null,
        summary: row.title ?? row.preview ?? null,
      };
    }
    const { messages } = await this.api.request(
      "GET",
      `/api/sessions/${encodeURIComponent(row.id)}/messages`,
      { profile, query: { order: "latest", limit: RUN_MESSAGES }, schema: runMessagesSchema },
    );
    // Hermes returns the newest messages oldest first, and a Bot writes between its steps as well.
    const reply = messages.findLast(
      (message) => message.role === "assistant" && (message.content ?? "").trim().length > 0,
    );
    const failed = messages.findLast(
      (message) => message.role === "assistant" && message.display_kind === "failed_turn",
    );
    const error = failed?.display_metadata?.error;
    const asked = messages.findLast((message) => message.role === "user");
    return {
      ...base,
      output: reply?.content?.trim() ?? null,
      cut: asked?.content?.trim() === STEP_LIMIT_REQUEST,
      turnError: failed ? (typeof error === "string" && error.trim()) || "" : null,
      failure: runFailure(failed?.display_metadata?.error_surface),
      // A run longer than what is read holds steps between its prompt and its reply.
      usedTools:
        messages.length >= RUN_MESSAGES || messages.some((message) => message.role === "tool"),
      summary: null,
    };
  }
}
