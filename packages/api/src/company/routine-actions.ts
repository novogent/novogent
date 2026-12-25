import { isDeepStrictEqual } from "node:util";

import {
  HermesApiError,
  PROFILE_NAME,
  hermesStatus,
  routineChanges,
  routineCheck,
  routineEvents,
  routineHooks,
  routines as hermesRoutines,
  routineTrials,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import { isFolderPath } from "../schemas/folder-path";
import {
  startPreviewSchema,
  startsWhenSchema,
  startTroubleSchema,
} from "../schemas/routine-starts";
import { modelPickSchema } from "../schemas/models";
import {
  channelIdSchema,
  createRoutineInputSchema,
  routineCheckSchema,
  routineChoicesSchema,
  routineIdSchema,
  routineCallSchema,
  routineJobSchema,
  routineSchema,
  schedulerSchema,
  updateRoutineInputSchema,
  whenSchema,
  type Routine,
  type RoutineResult as DeliveryMode,
  type UpdateRoutineInput,
  type Weekday,
  type When,
} from "../schemas/routines";
import { BindingError } from "./bindings";
import { EFFORT } from "./model-picker";
import { jobOf, withJob } from "./routine-jobs";

type Blueprint = hermesRoutines.Blueprint;
type CronJob = hermesRoutines.CronJob;
type CronJobFields = hermesRoutines.CronJobFields;
type CronJobChanges = hermesRoutines.CronJobChanges;
const { HermesRoutines, RoutineNotFoundError, taggedName } = hermesRoutines;

export const EVERY_DAY: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5];
const WEEKENDS: Weekday[] = [0, 6];
export const DAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
export const REASON_MAX = 300;
/** Routines read at once for a list of runs, and the runs each one gives. */
const JOB_READS_AT_ONCE = 4;
const RUNS_PER_ROUTINE = 20;

const routineId = routineIdSchema.refine((id) => id !== "." && id !== "..");
const [time, every, once, times, month, year, cron] = whenSchema.options;
const when = z.discriminatedUnion("kind", [
  time.strict(),
  every.strict(),
  once.strict(),
  times.strict(),
  month.strict(),
  year.strict(),
  cron.strict(),
]);
const [preset, own] = createRoutineInputSchema.shape.from.options;
const check = routineCheckSchema.strict().extend({
  file: routineCheckSchema.shape.file.refine(isFolderPath),
});

/** The verified binding supplies the profile. Only a workspace check can set a job's script. */
export const routineAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list") }),
  z.strictObject({ op: z.literal("recentRuns") }),
  z.strictObject({ op: z.literal("choices") }),
  z.strictObject({ op: z.literal("get"), routineId }),
  z.strictObject({ op: z.literal("runs"), routineId, limit: z.number().int().min(1).max(50) }),
  /** How often routines looked and woke the Bot, and which sessions are runs of a routine. */
  z.strictObject({
    op: z.literal("followed"),
    routines: z.array(routineId).max(hermesRoutines.FOLLOWED_ROUTINES),
    sessions: z.array(z.string().min(1).max(200)).max(hermesRoutines.FOLLOWED_SESSIONS),
    /** In seconds, as Hermes counts. */
    since: z.number().nonnegative(),
    newest: z.number().int().min(1).max(hermesRoutines.FOLLOWED_RUNS),
  }),
  /** The routine whose result started a turn in the Bot's own chat, by its delivery there. */
  z.strictObject({ op: z.literal("resultOf"), key: z.string().regex(/^[0-9a-f]{64}$/) }),
  /** What came in for a routine that starts by itself; the calls of a webhook are the company's. */
  z.strictObject({ op: z.literal("events"), routineId }),
  z.strictObject({ op: z.literal("previewStart"), startsWhen: startsWhenSchema }),
  z.strictObject({
    op: z.literal("setOn"),
    routineId,
    on: z.boolean(),
    /** Leaves out the run whose time passed while the routine was off. */
    skipMissed: z.literal(true).optional(),
  }),
  z.strictObject({ op: z.literal("runNow"), routineId }),
  /** Copies the routine for a trial, starts that copy, reads how it stands, and ends it. */
  z.strictObject({ op: z.literal("prepareTrial"), routineId }),
  z.strictObject({ op: z.literal("runTrial"), routineId }),
  z.strictObject({ op: z.literal("trial"), routineId }),
  z.strictObject({ op: z.literal("endTrial"), routineId }),
  z.strictObject({ op: z.literal("stop"), routineId }),
  z.strictObject({ op: z.literal("remove"), routineId }),
  createRoutineInputSchema
    .omit({ botId: true, notify: true, groupId: true })
    .strict()
    .extend({
      op: z.literal("create"),
      from: z.discriminatedUnion("kind", [preset.strict(), own.strict()]),
      job: routineJobSchema.optional(),
      when,
    }),
  updateRoutineInputSchema
    .omit({ botId: true, groupId: true })
    .strict()
    .extend({
      op: z.literal("update"),
      routineId,
      when: when.optional(),
      model: modelPickSchema.strict().nullable().optional(),
      check: check.nullable().optional(),
    }),
]);
export type RoutineAction = z.infer<typeof routineAction>;

const { schedule, last_failure, repeat, live_execution } = hermesRoutines.cronJobSchema.shape;
const listedJob = hermesRoutines.cronJobSchema.omit({ script: true, workdir: true }).extend({
  id: routineId,
  profile: z.string().regex(PROFILE_NAME),
  schedule: schedule.unwrap().unwrap().strict().nullish(),
  last_failure: last_failure.unwrap().unwrap().strict().nullish(),
  repeat: repeat.unwrap().unwrap().strict().nullish(),
  live_execution: live_execution.unwrap().unwrap().strict().nullish(),
});
const checkedJob = z.strictObject({
  job: listedJob.strict(),
  check: routineSchema.shape.check.unwrap().strict().nullable(),
  /** The run waits for changes here, by Novogent's own script. */
  waits: z.literal(true).optional(),
  /** What has to come in for a run to wake the Bot, by Novogent's own script. */
  starts: z
    .strictObject({ when: startsWhenSchema, trouble: startTroubleSchema.nullable() })
    .optional(),
});
const blueprint = hermesRoutines.blueprintSchema.strict().extend({
  fields: z.array(hermesRoutines.blueprintSchema.shape.fields.element.strict()),
});
const runs = z.array(hermesRoutines.cronRunSchema);
const trialReading = z.strictObject({
  id: routineId,
  running: z.boolean(),
  startedAt: z.number().nullable(),
  runs: z.number().int(),
  twice: z.boolean(),
  output: z.string().nullable(),
  failed: z.string().nullable(),
  held: z.array(
    z.strictObject({
      kind: z.enum(["send", "change"]),
      tool: z.string(),
      args: z.record(z.string(), z.unknown()),
    }),
  ),
  untried: z.array(z.string()),
});

export const routineResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("list"),
    value: z.strictObject({ jobs: z.array(checkedJob), scheduler: schedulerSchema.strict() }),
  }),
  z.strictObject({
    op: z.literal("recentRuns"),
    value: z.array(checkedJob.extend({ runs: runs.max(RUNS_PER_ROUTINE) })),
  }),
  z.strictObject({
    op: z.literal("choices"),
    value: z.strictObject({
      blueprints: z.array(blueprint),
      channels: z.array(routineChoicesSchema.shape.channels.element.strict()),
    }),
  }),
  z.strictObject({ op: z.literal("get"), value: checkedJob }),
  z.strictObject({ op: z.literal("create"), value: checkedJob }),
  z.strictObject({ op: z.literal("update"), value: checkedJob }),
  z.strictObject({ op: z.literal("setOn"), value: checkedJob }),
  z.strictObject({
    op: z.literal("followed"),
    value: z.strictObject({
      since: z.number(),
      routines: z.array(
        z.strictObject({
          id: routineId,
          looked: z.number().int(),
          woke: z.number().int(),
          runs: runs.max(hermesRoutines.FOLLOWED_RUNS),
        }),
      ),
      made: z.record(z.string(), z.string()),
    }),
  }),
  z.strictObject({
    op: z.literal("resultOf"),
    value: z.strictObject({ routineId: routineId.nullable() }),
  }),
  z.strictObject({ op: z.literal("events"), value: z.array(routineCallSchema).max(50) }),
  z.strictObject({ op: z.literal("previewStart"), value: startPreviewSchema.strict() }),
  z.strictObject({ op: z.literal("runNow"), value: z.strictObject({ started: z.literal(true) }) }),
  z.strictObject({ op: z.literal("prepareTrial"), value: z.strictObject({ id: routineId }) }),
  z.strictObject({
    op: z.literal("runTrial"),
    value: z.strictObject({ started: z.literal(true) }),
  }),
  z.strictObject({ op: z.literal("trial"), value: trialReading.nullable() }),
  z.strictObject({
    op: z.literal("endTrial"),
    value: z.strictObject({ id: routineId.nullable() }),
  }),
  z.strictObject({ op: z.literal("stop"), value: z.strictObject({ stopped: z.boolean() }) }),
  z.strictObject({ op: z.literal("remove"), value: z.strictObject({ removed: z.literal(true) }) }),
  z.strictObject({ op: z.literal("runs"), value: runs.max(50) }),
  z.strictObject({
    op: z.literal("error"),
    code: z.enum(["NOT_FOUND", "ROUTINE_REFUSED"]),
    reason: z.string().max(REASON_MAX),
  }),
]);
export type RoutineResult = z.infer<typeof routineResult>;

export const days = (list: readonly number[]): Weekday[] =>
  [...new Set(list.map((d) => (((d % 7) + 7) % 7) as Weekday))].sort((a, b) => a - b);
export const sameDays = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((d, i) => d === b[i]);

function dowField(list: readonly number[]): string {
  const d = days(list);
  if (!d.length || sameDays(d, EVERY_DAY)) return "*";
  if (sameDays(d, WEEKDAYS)) return "1-5";
  return d.join(",");
}

/** The schedule string Hermes parses for a picked schedule. */
export function toHermesSchedule(when: When): string {
  switch (when.kind) {
    case "time":
      return `${when.minute} ${when.hour} * * ${dowField(when.days)}`;
    case "every":
      return when.minutes % 60 === 0 ? `every ${when.minutes / 60}h` : `every ${when.minutes}m`;
    case "once":
      // An instant with its offset; Hermes reads it as is, whatever zone the job keeps.
      return new Date(when.at).toISOString().replace(/\.\d{3}Z$/, "+00:00");
    case "times": {
      const hours = [...new Set(when.hours)].sort((a, b) => a - b);
      return `${when.minute} ${hours.join(",")} * * ${dowField(when.days)}`;
    }
    case "month":
      return `${when.minute} ${when.hour} ${when.day === "last" ? "L" : when.day} * *`;
    case "year":
      return `${when.minute} ${when.hour} ${when.day} ${when.month} *`;
    case "cron":
      return when.line.trim().split(/\s+/).join(" ");
  }
}

const tokens = (deliver: CronJob["deliver"]) =>
  (Array.isArray(deliver) ? deliver : (deliver ?? "").split(","))
    .map((token) => token.trim())
    .filter(Boolean);

const NOT_CHANNELS = new Set(["local", "origin", "all"]);

export function toDelivery(profile: string, deliver: CronJob["deliver"]): Routine["delivery"] {
  const list = tokens(deliver);
  const chat = list.some((token) => {
    const lower = token.toLowerCase();
    return lower === "bot-chat" || lower === `bot-chat:${profile}` || lower === "origin";
  });
  const channels = list.filter(
    (token) => /^[a-z][a-z0-9_]*$/.test(token) && !NOT_CHANNELS.has(token),
  );
  return { chat, channels: channels.filter((token) => token !== "bot-chat") };
}

/**
 * Hermes's delivery for a result mode: a routine the Bot reviews hands each result to the Bot's
 * chat as a turn; a card or list routine keeps it in Hermes (`local`), where Novogent reads it.
 * Channels are extra places that receive the result too.
 */
export function deliverTo(
  profile: string,
  channels: readonly string[],
  result: DeliveryMode = "card",
): string {
  const extra = [...new Set(channels)];
  if (result === "review") return [`bot-chat:${profile}`, ...extra].join(",");
  return extra.length ? extra.join(",") : "local";
}

/** The model and thinking pins a routine update writes; empty clears Hermes's pin. */
export function pinFields(input: Pick<UpdateRoutineInput, "model" | "thinking">): CronJobFields {
  return {
    ...(input.model !== undefined
      ? { model: input.model?.model ?? "", provider: input.model?.service ?? "" }
      : {}),
    ...(input.thinking
      ? { reasoning_effort: input.thinking === "auto" ? "" : EFFORT[input.thinking] }
      : {}),
  };
}

export const PRESET_DAYS: Record<string, Weekday[]> = {
  everyday: EVERY_DAY,
  weekdays: WEEKDAYS,
  weekends: WEEKENDS,
};

const presetOf = (list: readonly Weekday[]) =>
  Object.entries(PRESET_DAYS).find(([, value]) => sameDays(days(list), value))?.[0];

const hhmm = (hour: number, minute: number) =>
  `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

/** The values Hermes's blueprint form takes, from what the person picked. */
export function blueprintValues(
  blueprint: Blueprint,
  picked: { values: Record<string, string>; when: When; deliver: string },
): Record<string, string> {
  const out: Record<string, string> = {};
  const { when } = picked;
  for (const field of blueprint.fields) {
    const fallback = field.default == null ? undefined : String(field.default);
    if (field.name === "deliver") out.deliver = picked.deliver;
    else if (field.type === "time") {
      const value = when.kind === "time" ? hhmm(when.hour, when.minute) : fallback;
      if (value) out[field.name] = value;
    } else if (field.type === "weekdays") {
      const value = (when.kind === "time" && presetOf(when.days)) || fallback;
      if (value) out[field.name] = value;
    } else if (field.name === "day") {
      const only = when.kind === "time" && when.days.length === 1 ? when.days[0] : undefined;
      const named = only === undefined ? "" : (DAY_NAMES[only] ?? "");
      const options = field.options.map(String);
      const value = named && options.includes(named) ? named : fallback;
      if (value) out.day = value;
    } else {
      const value = picked.values[field.name];
      if (value) out[field.name] = value;
    }
  }
  return out;
}

/** The job field that sets the page a routine watches, or clears it for null. */
const watchField = (watch: string | null | undefined): CronJobChanges =>
  watch === undefined ? {} : { monitor_url: watch ?? "" };

/** The job fields that set a routine's check, or clear it for null. */
async function checkFields(
  hub: HermesHub,
  profile: string,
  check: { file: string; args: string[] } | null | undefined,
): Promise<CronJobFields> {
  if (check === undefined) return {};
  if (check === null) return { script: "" };
  return routineCheck.writeCheck(hub, profile, check);
}

const refuseGate = (words: string) => {
  throw new routineCheck.CheckRefused(words);
};

/** What the job waits for at a connected app; null for any other. */
async function startsOf(hub: HermesHub, job: Pick<CronJob, "profile" | "script">) {
  if (!routineEvents.isEventsScript(job.script)) return null;
  const folder = (await routineChanges.scriptsFolders(hub)).get(job.profile);
  const read = folder ? await routineEvents.readEvents(folder, job.script) : null;
  const when = startsWhenSchema.safeParse(read?.spec).data;
  return read && when ? { when, state: read.state } : null;
}

/** The fields that make a routine start by itself; the same start again keeps what it saw. */
async function startFields(
  hub: HermesHub,
  profile: string,
  input: UpdateGate,
  before: CronJob | null,
): Promise<CronJobFields> {
  const startsWhen = startsWhenSchema.parse(input.startsWhen);
  if ((input.when?.kind ?? before?.schedule?.kind) === "once")
    refuseGate("A routine that runs once does not wait for something to come in.");
  if (input.watch === undefined ? before?.monitor_url : input.watch)
    refuseGate("It watches a page. Take that away first.");
  if (input.onlyAfterChanges) refuseGate("It cannot wait for changes here as well.");
  const { script } = before ?? {};
  const own = routineEvents.isEventsScript(script) || routineChanges.isChangesScript(script);
  if (script && !own) refuseGate("It runs a check first. Take that away first.");
  const held = before && (await startsOf(hub, before));
  return held && isDeepStrictEqual(held.when, startsWhen)
    ? {}
    : routineEvents.writeEvents(hub, profile, startsWhen);
}

type UpdateGate = Pick<UpdateRoutineInput, "onlyAfterChanges" | "watch" | "when" | "startsWhen">;

/**
 * The fields that make a routine wait for changes here or for something at a connected app, or stop
 * waiting; a new one has no `before`.
 */
async function waitFields(
  hub: HermesHub,
  profile: string,
  input: UpdateGate,
  before: CronJob | null,
): Promise<CronJobFields> {
  if (input.startsWhen) return startFields(hub, profile, input, before);
  const waits = routineChanges.isChangesScript(before?.script);
  const once = (input.when?.kind ?? before?.schedule?.kind) === "once";
  if (routineEvents.isEventsScript(before?.script)) {
    if (input.onlyAfterChanges) return routineChanges.writeChanges(hub, profile);
    return input.startsWhen === null || once || input.watch ? { script: "" } : {};
  }
  if (input.onlyAfterChanges) {
    if (once) throw new routineCheck.CheckRefused("A routine that runs once has no last run.");
    if (input.watch === undefined ? before?.monitor_url : input.watch)
      throw new routineCheck.CheckRefused("It watches a page. Take that away first.");
    if (before?.script && !waits)
      throw new routineCheck.CheckRefused("It runs a check first. Take that away first.");
    return waits ? {} : routineChanges.writeChanges(hub, profile);
  }
  // A reminder must come whether or not something changed, and a watched page is its own reason to run.
  return waits && (input.onlyAfterChanges === false || once || input.watch) ? { script: "" } : {};
}

async function connectedChannels(routines: hermesRoutines.HermesRoutines, profile: string) {
  const targets = await routines.deliveryTargets(profile);
  return targets
    .filter((target) => target.home_target_set !== false)
    .filter(
      (target) => channelIdSchema.safeParse(target.id).success && !NOT_CHANNELS.has(target.id),
    )
    .map((target) => ({ id: target.id, name: target.name }));
}

async function checkChannels(
  routines: hermesRoutines.HermesRoutines,
  profile: string,
  channels: readonly string[],
) {
  if (!channels.length) return;
  const connected = new Set((await connectedChannels(routines, profile)).map((c) => c.id));
  const missing = channels.find((channel) => !connected.has(channel));
  if (missing) {
    throw new routineCheck.CheckRefused("");
  }
}

const inMs = (seconds: number) => Math.round(seconds * 1000);
const troubleOf = (trouble: routineEvents.EventState["trouble"]) =>
  trouble ? { ...trouble, at: inMs(trouble.at) } : null;

/** Check ownership before looking up script files, then leave script and workspace paths on the host. */
async function jobsWithChecks(hub: HermesHub, profile: string, jobs: CronJob[]) {
  if (jobs.some((job) => job.profile !== profile)) throw new RoutineNotFoundError();
  const checks = await routineCheck.checksOf(hub, jobs);
  return Promise.all(
    jobs.map(async (job) => {
      const check = checks.get(job) ?? null;
      const waits = check === null && routineChanges.isChangesScript(job.script);
      const starts = check === null ? await startsOf(hub, job) : null;
      return {
        job: listedJob.parse(job),
        check,
        ...(waits ? { waits: true as const } : {}),
        ...(starts
          ? { starts: { when: starts.when, trouble: troubleOf(starts.state.trouble) } }
          : {}),
      };
    }),
  );
}

async function applyRoutine(
  hub: HermesHub,
  profile: string,
  input: RoutineAction,
): Promise<RoutineResult> {
  const routines = new HermesRoutines(hub.api);
  const trials = new routineTrials.HermesTrials(hub.api);
  const one = async (job: CronJob, expectedId?: string) => {
    if (expectedId !== undefined && job.id !== expectedId) throw new RoutineNotFoundError();
    const [item] = await jobsWithChecks(hub, profile, [job]);
    if (!item) throw new RoutineNotFoundError();
    return item;
  };

  const dropCheck = async (script: string | null | undefined) => {
    if (!script) return;
    await routines
      .list(profile)
      .then((jobs) => routineCheck.dropUnusedCheck(hub, profile, script, jobs))
      .catch(() => undefined);
  };
  const { op } = input;
  switch (op) {
    case "list": {
      const jobs = await routines.list(profile);
      const { gateway_running } = await hermesStatus.readStatus(hub);
      return {
        op,
        value: {
          jobs: await jobsWithChecks(hub, profile, jobs),
          scheduler: { running: hermesRoutines.schedulerRunning(gateway_running, jobs) },
        },
      };
    }
    case "recentRuns": {
      const jobs = await jobsWithChecks(hub, profile, await routines.list(profile));
      const value: Extract<RoutineResult, { op: "recentRuns" }>["value"] = [];
      for (let at = 0; at < jobs.length; at += JOB_READS_AT_ONCE) {
        const batch = jobs.slice(at, at + JOB_READS_AT_ONCE);
        // A routine whose history Hermes cannot read leaves the others listed.
        value.push(
          ...(await Promise.all(
            batch.map(async (item) => ({
              ...item,
              runs: await routines.recentRuns(item.job, RUNS_PER_ROUTINE).catch(() => []),
            })),
          )),
        );
      }
      return { op, value };
    }
    case "choices": {
      // Concurrent first reads can deadlock the API host's Python imports.
      const blueprints = await routines.blueprints(profile);
      return { op, value: { blueprints, channels: await connectedChannels(routines, profile) } };
    }
    case "get":
      return {
        op,
        value: await one(await routines.get(profile, input.routineId), input.routineId),
      };
    case "runs":
      return { op, value: await routines.runs(profile, input.routineId, input.limit) };
    case "followed": {
      const { op: _, ...asked } = input;
      return { op, value: await routines.followed(profile, asked) };
    }
    case "resultOf":
      return { op, value: { routineId: await routines.resultOf(profile, input.key) } };
    case "events": {
      const starts = await startsOf(hub, await routines.get(profile, input.routineId));
      const kind = starts?.when.kind;
      const calls = (starts?.state.calls ?? []).map((call) => ({
        ...call,
        event: null,
        start: kind,
        id: `event-${call.id}`,
        at: inMs(call.at),
        rule: null,
        trial: false,
      }));
      return { op, value: calls.reverse() };
    }
    case "previewStart": {
      const found = await routineEvents.previewEvents(hub, profile, input.startsWhen);
      return {
        op,
        value:
          "trouble" in found
            ? { trouble: found.trouble, count: null, titles: [], more: false }
            : { trouble: null, ...found },
      };
    }
    case "setOn": {
      const job = await routines.setEnabled(profile, input.routineId, input.on, input.skipMissed);
      // It was paused over these, and one more must not pause it again at once.
      if (input.on && routineEvents.isEventsScript(job.script))
        await routineEvents.forgetTrouble(hub, profile, job.script);
      return { op, value: await one(job, input.routineId) };
    }
    case "runNow":
      await routines.trigger(profile, input.routineId);
      return { op, value: { started: true } };
    case "prepareTrial":
      return { op, value: await trials.prepare(profile, input.routineId) };
    case "runTrial":
      await trials.run(profile, input.routineId);
      return { op, value: { started: true } };
    case "trial":
      return { op, value: await trials.read(profile, input.routineId) };
    case "endTrial":
      return { op, value: { id: await trials.end(profile, input.routineId) } };
    case "stop":
      await routines.get(profile, input.routineId);
      return { op, value: { stopped: await routines.cancelRun(profile, input.routineId) } };
    case "remove": {
      const { script } = await routines.get(profile, input.routineId);
      await routines.remove(profile, input.routineId);
      await dropCheck(script);
      if (routineHooks.JOB_ID.test(input.routineId)) {
        await routineHooks.removeHook(hub, profile, input.routineId).catch(() => undefined);
      }
      return { op, value: { removed: true } };
    }
    case "create": {
      await checkChannels(routines, profile, input.channels);
      const deliver = deliverTo(profile, input.channels, input.result);
      const { from } = input;
      const template =
        from.kind === "preset"
          ? (await routines.blueprints(profile)).find((candidate) => candidate.key === from.key)
          : null;
      if (template === undefined) throw new RoutineNotFoundError();
      const waiting = await waitFields(hub, profile, input, null);
      const fields = {
        ...waiting,
        name: taggedName(profile, input.name),
        schedule: toHermesSchedule(input.when),
        deliver,
        ...(input.timezone ? { timezone: input.timezone } : {}),
        // Hermes drops a one-off it finds more than two minutes late unless it is told otherwise.
        catch_up: input.ifMissed !== "skip",
        context_from: [
          ...(input.when.kind !== "once" && (input.remembers ?? !(input.watch || input.startsWhen))
            ? ["self"]
            : []),
          ...(input.startsFrom ? [input.startsFrom] : []),
        ],
      };
      const make = async () => {
        if (from.kind === "own")
          return routines.create(
            profile,
            { ...fields, prompt: withJob(input.job ?? null, from.instruction) },
            watchField(input.watch),
          );
        if (!template) throw new RoutineNotFoundError();
        const values = blueprintValues(template, {
          values: from.values,
          when: input.when,
          deliver,
        });
        return routines.createFromBlueprint(profile, from.key, values, {
          ...fields,
          ...watchField(input.watch),
        });
      };
      const job = await make().catch(async (error: unknown) => {
        await dropCheck(waiting.script);
        throw error;
      });
      return { op, value: await one(job) };
    }
    case "update": {
      // Hermes refuses a list that names a deleted job, so one that is gone leaves it here.
      const readsAfter = async (job: CronJob) => {
        const { own, others } = hermesRoutines.readsFirst(job);
        const there = new Set((await routines.list(profile)).map(({ id }) => id));
        const from =
          input.startsFrom === undefined
            ? others.filter((id) => there.has(id))
            : input.startsFrom && input.startsFrom !== job.id
              ? [input.startsFrom]
              : [];
        return [...((input.remembers ?? own) ? ["self"] : []), ...from];
      };
      if (input.channels) await checkChannels(routines, profile, input.channels);
      const delivering = input.channels !== undefined || input.result !== undefined;
      const once = input.when?.kind === "once" && input.ifMissed === undefined;
      const reading = input.remembers !== undefined || input.startsFrom !== undefined;
      const gated =
        input.check !== undefined ||
        input.onlyAfterChanges !== undefined ||
        input.startsWhen !== undefined ||
        Boolean(input.watch);
      const rewording = input.instruction !== undefined;
      const before =
        !gated && !delivering && !reading && !rewording && input.when?.kind !== "once"
          ? null
          : await routines.get(profile, input.routineId);
      const waiting = await waitFields(
        hub,
        profile,
        input,
        // A check that goes in the same change is no longer in the way.
        before && input.check === null ? { ...before, script: null } : before,
      );
      let deliver: string | undefined;
      let quietFailures = false;
      if (before && delivering) {
        const delivery = toDelivery(profile, before.deliver);
        // Card and list differ only in the company's stored preference.
        const result = input.result ?? (delivery.chat ? "review" : "card");
        deliver = deliverTo(profile, input.channels ?? delivery.channels, result);
        // A failure's own address would still reach the chat the result was taken out of.
        quietFailures =
          result !== "review" && tokens(before.failure_deliver).some((token) => token !== "local");
      }
      const fields: CronJobChanges = {
        ...(input.name !== undefined ? { name: taggedName(profile, input.name) } : {}),
        // What a ready job may do stays with it, whatever its new words are.
        ...(before && input.instruction !== undefined
          ? { prompt: withJob(jobOf(before.prompt), input.instruction) }
          : {}),
        ...(input.when ? { schedule: toHermesSchedule(input.when) } : {}),
        ...(input.timezone ? { timezone: input.timezone } : {}),
        ...(deliver !== undefined ? { deliver } : {}),
        ...(quietFailures ? { failure_deliver: "local" } : {}),
        ...(input.ifMissed ? { catch_up: input.ifMissed === "run" } : {}),
        ...(once && before?.catch_up == null ? { catch_up: true } : {}),
        ...(before && reading ? { context_from: await readsAfter(before) } : {}),
        ...pinFields(input),
        ...watchField(input.watch),
        ...(await checkFields(hub, profile, input.check)),
        ...waiting,
      };
      const job = await routines
        .update(profile, input.routineId, fields)
        .catch(async (error: unknown) => {
          await dropCheck(waiting.script);
          throw error;
        });
      const value = await one(job, input.routineId);
      if (before && before.script !== job.script) await dropCheck(before.script);
      return { op, value };
    }
  }
}

function refused(reason = ""): RoutineResult {
  return { op: "error", code: "ROUTINE_REFUSED", reason };
}

/** Keep only Hermes's structured refusal, never response bodies or backend diagnostics. */
export function refusalReason(error: HermesApiError): string {
  const reason =
    typeof error.detail === "object" ? (error.reason.split(/[\r\n]/)[0] ?? "").trim() : "";
  if (
    /https?:\/\/|(?:^|[\s"'])(?:\/|[a-z]:\\)|\b(?:token|secret|password|authorization|api[_ -]?key)\b/i.test(
      reason,
    )
  ) {
    return "";
  }
  return reason.slice(0, REASON_MAX);
}

/** Run the same closed action on a local or companion home without consulting the company database. */
export async function executeRoutine(
  hub: HermesHub,
  profile: string,
  action: RoutineAction,
): Promise<RoutineResult> {
  const parsed = routineAction.safeParse(action);
  if (!parsed.success || !PROFILE_NAME.test(profile)) return refused();
  try {
    return routineResult.parse(await applyRoutine(hub, profile, parsed.data));
  } catch (error) {
    if (
      error instanceof RoutineNotFoundError ||
      (error instanceof HermesApiError && error.status === 404)
    ) {
      return { op: "error", code: "NOT_FOUND", reason: "" };
    }
    if (error instanceof routineCheck.CheckRefused) return refused(error.message);
    if (error instanceof HermesApiError && (error.status === 400 || error.status === 422)) {
      return refused(refusalReason(error));
    }
    throw new BindingError("unreachable");
  }
}
