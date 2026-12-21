import { randomBytes } from "node:crypto";

import {
  HermesApiError,
  hermesStatus,
  routineCheck,
  routineHooks,
  routines as hermesRoutines,
  type HermesHub,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { botIdOf, profileName } from "../company/identity";
import { namedReview } from "../company/reports";
import type { Context } from "../context";
import { protectedProcedure, superadminProcedure } from "../index";
import { notifierFor } from "../push/notifier";
import { HOOK_PATH } from "../routines/hook-route";
import {
  forgetResult,
  readResults,
  resultOf,
  saveResult,
  withDecisions,
  type StoredResults,
} from "../routines/results";
import { botIdSchema } from "../schemas/bots";
import {
  createRoutineInputSchema,
  listedRunSchema,
  recentRunsInputSchema,
  routineChoicesSchema,
  routineListSchema,
  routineRefSchema,
  routineHookSchema,
  routineRunSchema,
  routineSchema,
  saveHookInputSchema,
  savedHookSchema,
  updateRoutineInputSchema,
  type ListedRun,
  type RoutineHook,
  type Preset,
  type PresetField,
  type Routine,
  type RoutineResult,
  type RoutineRun,
  type Schedule,
  type UpdateRoutineInput,
  type Weekday,
  type When,
} from "../schemas/routines";
import { thinkingOf } from "../schemas/models";
import { EFFORT } from "../company/model-picker";

type Blueprint = hermesRoutines.Blueprint;
type CronJob = hermesRoutines.CronJob;
type CronJobFields = hermesRoutines.CronJobFields;
type CronRun = hermesRoutines.CronRun;
const { HermesRoutines, RoutineNotFoundError, taggedName } = hermesRoutines;

const EVERY_DAY: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5];
const WEEKENDS: Weekday[] = [0, 6];
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const REASON_MAX = 300;
/** Routines read at once for a list of runs, and the runs each one gives. */
const JOB_READS_AT_ONCE = 4;
const RUNS_PER_ROUTINE = 20;

const days = (list: readonly number[]): Weekday[] =>
  [...new Set(list.map((d) => (((d % 7) + 7) % 7) as Weekday))].sort((a, b) => a - b);
const sameDays = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((d, i) => d === b[i]);

function parseDow(field: string): Weekday[] | null {
  if (field === "*" || field === "?") return EVERY_DAY;
  const out: number[] = [];
  for (const part of field.split(",")) {
    const range = /^(\d)(?:-(\d))?$/.exec(part);
    if (!range) return null;
    const from = Number(range[1]);
    const to = range[2] === undefined ? from : Number(range[2]);
    for (let d = from; d <= to; d += 1) out.push(d);
  }
  return out.length ? days(out) : null;
}

const whole = (field: string | undefined) =>
  field !== undefined && /^\d{1,2}$/.test(field) ? Number(field) : null;

/** A Hermes schedule in the picked forms, or Hermes's own words for one they cannot say. */
export function toSchedule(job: Pick<CronJob, "schedule" | "schedule_display">): Schedule {
  const schedule = job.schedule;
  const other: Schedule = {
    kind: "other",
    text: schedule?.display ?? job.schedule_display ?? schedule?.expr ?? "",
  };
  if (!schedule) return other;
  if (schedule.kind === "interval" && schedule.minutes) {
    return { kind: "every", minutes: Math.round(schedule.minutes) };
  }
  if (schedule.kind === "once" && schedule.run_at) {
    const at = Date.parse(schedule.run_at);
    return Number.isNaN(at) ? other : { kind: "once", at };
  }
  if (schedule.kind !== "cron" || !schedule.expr) return other;
  const [minute, hour, dom, month, dow, ...rest] = schedule.expr.trim().split(/\s+/);
  if (rest.length || dom !== "*" || month !== "*" || dow === undefined) return other;
  const onDays = parseDow(dow);
  if (!onDays) return other;
  const m = whole(minute);
  const h = whole(hour);
  if (m !== null && h !== null && m < 60 && h < 24) {
    return { kind: "time", hour: h, minute: m, days: onDays };
  }
  if (!sameDays(onDays, EVERY_DAY)) return other;
  const everyMinutes = /^\*\/(\d+)$/.exec(minute ?? "");
  if (everyMinutes && hour === "*") return { kind: "every", minutes: Number(everyMinutes[1]) };
  const everyHours = /^\*\/(\d+)$/.exec(hour ?? "");
  if (m !== null && everyHours) return { kind: "every", minutes: Number(everyHours[1]) * 60 };
  return other;
}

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
  }
}

const ms = (iso: string | null | undefined) => {
  const at = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(at) ? null : at;
};

/** Hermes keeps a Python exception's class name at the front of a reason; a person needs the rest. */
const plainReason = (text: string | null | undefined) =>
  (text ?? "")
    .replace(/^\w*(?:Error|Exception):\s*/, "")
    .trim()
    .slice(0, REASON_MAX);

const tokens = (deliver: CronJob["deliver"]) =>
  (Array.isArray(deliver) ? deliver : (deliver ?? "").split(","))
    .map((token) => token.trim())
    .filter(Boolean);

const NOT_CHANNELS = new Set(["local", "origin", "all"]);

function toDelivery(profile: string, deliver: CronJob["deliver"]): Routine["delivery"] {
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
  result: RoutineResult = "card",
): string {
  const extra = [...new Set(channels)];
  if (result === "review") return [`bot-chat:${profile}`, ...extra].join(",");
  return extra.length ? extra.join(",") : "local";
}

type LastOutcome = NonNullable<Routine["lastRun"]>["outcome"];
const LAST_OUTCOME: Record<string, LastOutcome> = {
  ok: "ok",
  delivery_queued: "ok",
  error: "failed",
  blocked_config: "failed",
  delivery_failed: "undelivered",
  cancelled: "stopped",
};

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

/** A Hermes job as the routine every client shows. */
export function toRoutine(
  botId: string,
  job: CronJob,
  check: Routine["check"] = null,
  stored: StoredResults = new Map(),
): Routine {
  const status: Routine["status"] =
    job.state === "completed"
      ? "done"
      : job.enabled === false || job.state === "paused"
        ? "paused"
        : "on";
  const lastAt = ms(job.last_run_at);
  const lastStatus = job.last_status ?? "";
  let failing: Routine["failing"] = null;
  if (lastStatus === "error" || lastStatus === "blocked_config") {
    failing = {
      kind: "run",
      at: ms(job.last_failure?.at) ?? lastAt,
      times: Math.max(1, Math.round(job.failure_streak ?? 1)),
      reason: plainReason(job.last_failure?.detail ?? job.last_error),
    };
  } else if (lastStatus === "delivery_failed") {
    failing = {
      kind: "delivery",
      at: lastAt,
      times: 1,
      reason: plainReason(job.last_delivery_error),
    };
  }
  const name = hermesRoutines.routineName(job);
  const delivery = toDelivery(job.profile, job.deliver);
  return {
    id: job.id,
    botId,
    name,
    instruction: (job.prompt ?? "").trim(),
    schedule: toSchedule(job),
    scheduleText:
      job.schedule?.expr ??
      job.schedule?.display ??
      job.schedule_display ??
      job.schedule?.run_at ??
      "",
    timezone: job.timezone || null,
    status,
    running: Boolean(job.live_execution),
    nextRunAt: status === "on" ? ms(job.next_run_at) : null,
    lastRun: lastAt === null ? null : { at: lastAt, outcome: LAST_OUTCOME[lastStatus] ?? null },
    failing,
    delivery,
    result: resultOf(stored, { botId, id: job.id, delivery }),
    check,
    createdAt: ms(job.created_at),
    review: namedReview(job, name),
    model: job.model && job.provider ? { service: job.provider, model: job.model } : null,
    thinking: job.reasoning_effort ? thinkingOf(job.reasoning_effort) : "auto",
  };
}

// The words Hermes asks a scheduled run to answer with when it has nothing to report, and the mark
// it puts first when the run must count as failed (cron/scheduler_prompt.py).
const SILENT = /^[`*_\s]*\[\s*silent\s*\][`*_\s]*$/i;
const FAILED_MARK = "[CRON_FAILURE]";

const isSilent = (text: string) => {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  return SILENT.test(text.trim()) || SILENT.test(lines[0] ?? "") || SILENT.test(lines.at(-1) ?? "");
};

/** One Hermes run as the run a person reads: how it went and what the Bot wrote. */
export function toRun(run: CronRun): RoutineRun {
  const base = {
    id: run.id,
    startedAt: run.startedAt === null ? null : Math.round(run.startedAt * 1000),
    endedAt: run.endedAt === null ? null : Math.round(run.endedAt * 1000),
    decisions: [],
  };
  if (run.running) return { ...base, outcome: "running", output: null, reason: null };
  if (run.turnError !== null) {
    return { ...base, outcome: "failed", output: null, reason: plainReason(run.turnError) };
  }
  const output = run.output?.trim() ?? "";
  if (output.startsWith(FAILED_MARK)) {
    return {
      ...base,
      outcome: "failed",
      output: null,
      reason: plainReason(output.slice(FAILED_MARK.length)),
    };
  }
  if (run.summary !== null) {
    // A script-only run: Hermes titles a failed one "FAILED · <reason>".
    const failed = /^(?:FAILED|MISSED|CANCELLED)\s*·\s*(.*)$/s.exec(run.summary);
    return failed
      ? { ...base, outcome: "failed", output: null, reason: plainReason(failed[1]) }
      : { ...base, outcome: output ? "ok" : "unknown", output: output || null, reason: null };
  }
  if (output && isSilent(output)) return { ...base, outcome: "quiet", output: null, reason: null };
  if (output) return { ...base, outcome: "ok", output, reason: null };
  return {
    ...base,
    outcome: run.endReason === "cron_incomplete_no_output" ? "failed" : "unknown",
    output: null,
    reason: null,
  };
}

const PRESET_DAYS: Record<string, Weekday[]> = {
  everyday: EVERY_DAY,
  weekdays: WEEKDAYS,
  weekends: WEEKENDS,
};

const presetOf = (list: readonly Weekday[]) =>
  Object.entries(PRESET_DAYS).find(([, value]) => sameDays(days(list), value))?.[0];

const hhmm = (hour: number, minute: number) =>
  `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

const isOwnField = (field: Blueprint["fields"][number]) =>
  field.name !== "deliver" &&
  field.type !== "time" &&
  field.type !== "weekdays" &&
  field.name !== "day";

/** A Hermes blueprint as a ready-made routine to fill in. */
export function toPreset(blueprint: Blueprint): Preset {
  const fields: PresetField[] = blueprint.fields.filter(isOwnField).flatMap((field) => {
    if (field.type !== "text" && field.type !== "enum") return [];
    return [
      {
        name: field.name,
        kind: field.type === "enum" && field.options.length ? "choice" : "text",
        label: field.label,
        help: field.help ?? "",
        default: field.default == null ? "" : String(field.default),
        options: field.options.map(String),
        optional: field.optional ?? false,
      },
    ];
  });
  const timeField = blueprint.fields.find((field) => field.type === "time");
  const time = /^(\d{1,2}):(\d{2})$/.exec(String(timeField?.default ?? ""));
  const weekdays = blueprint.fields.find((field) => field.type === "weekdays");
  const day = blueprint.fields.find((field) => field.name === "day");
  const templateDow = blueprint.schedule.trim().split(/\s+/)[4] ?? "*";
  const defaultDays =
    PRESET_DAYS[String(weekdays?.default ?? "")] ??
    (day && DAY_NAMES.includes(String(day.default))
      ? [DAY_NAMES.indexOf(String(day.default)) as Weekday]
      : (parseDow(templateDow) ?? EVERY_DAY));
  return {
    key: blueprint.key,
    title: blueprint.title,
    description: blueprint.description,
    fields,
    time: timeField
      ? { hour: Math.min(23, Number(time?.[1] ?? 8)), minute: Math.min(59, Number(time?.[2] ?? 0)) }
      : null,
    days: day && !weekdays ? "one" : "any",
    defaultDays,
  };
}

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

/** Hermes's reason for refusing a schedule, an instruction or a value, as one short line. */
function refusalReason(error: HermesApiError): string {
  const detail = error.detail;
  const text =
    detail && typeof detail === "object" && "detail" in detail && typeof detail.detail === "string"
      ? detail.detail
      : "";
  return (text.split("\n")[0] ?? "").trim().slice(0, REASON_MAX);
}

const errors = {
  NOT_FOUND: {},
  ROUTINE_REFUSED: { status: 422, data: z.object({ reason: z.string() }) },
} as const;

/** Runs `work`, turning Hermes's refusals into the errors these procedures declare. */
async function hermesCall<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof RoutineNotFoundError) throw new ORPCError("NOT_FOUND");
    if (error instanceof routineCheck.CheckRefused) {
      throw new ORPCError("ROUTINE_REFUSED", { status: 422, data: { reason: error.message } });
    }
    if (error instanceof HermesApiError) {
      if (error.status === 404) throw new ORPCError("NOT_FOUND");
      if (error.status === 400 || error.status === 422) {
        throw new ORPCError("ROUTINE_REFUSED", {
          status: 422,
          data: { reason: refusalReason(error) },
        });
      }
    }
    throw error;
  }
}

function routineSource(context: Context, hub: HermesHub, botId?: string) {
  const routines = new HermesRoutines(hub.api);
  /** Whether the scheduler runs, judged from Hermes's status and the jobs just read. */
  const scheduler = async (jobs: readonly CronJob[]) => ({
    running: hermesRoutines.schedulerRunning(
      (await hermesStatus.readStatus(hub)).gateway_running,
      jobs,
    ),
  });
  /** Jobs as routines, each with the check its script stands for and how it shows its results. */
  const shown = async (jobs: readonly CronJob[]): Promise<Routine[]> => {
    const owners = jobs.map((job) => {
      const owner = botIdOf(hub, job.profile);
      if (botId !== undefined && owner !== botId) throw new ORPCError("NOT_FOUND");
      return { job, owner };
    });
    const checks = await routineCheck.checksOf(hub, jobs);
    const stored = await readResults(context.db);
    return owners.map(({ job, owner }) => toRoutine(owner, job, checks.get(job) ?? null, stored));
  };
  return { routines, scheduler, shown };
}

async function routinesOf(context: Context, botId: string) {
  const hub = await context.hermes(botId);
  const profile = profileName(hub, botId);
  const source = routineSource(context, hub, botId);
  const one = async (job: CronJob, expectedId?: string, result?: RoutineResult) => {
    if (job.profile !== profile || (expectedId !== undefined && expectedId !== job.id)) {
      throw new ORPCError("NOT_FOUND");
    }
    if (result !== undefined) await saveResult(context.db, botId, job.id, result);
    const [item] = await source.shown([job]);
    if (!item) throw new ORPCError("NOT_FOUND");
    return item;
  };
  return { ...source, hub, profile, one };
}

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

async function connectedChannels(routines: hermesRoutines.HermesRoutines, profile: string) {
  const targets = await routines.deliveryTargets(profile);
  return targets
    .filter((target) => target.home_target_set !== false)
    .filter((target) => /^[a-z][a-z0-9_]{0,31}$/.test(target.id) && !NOT_CHANNELS.has(target.id))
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
    throw new ORPCError("ROUTINE_REFUSED", { status: 422, data: { reason: "" } });
  }
}

const botInput = z.object({ botId: botIdSchema });

/** When this server last asked Hermes to start its webhook listener, and what Hermes said. */
const opened = new WeakMap<HermesHub, { at: number; result: routineHooks.Opening }>();
/** A listener Hermes is starting gets this long before it counts as waiting for a restart. */
const STARTING_MS = 60_000;

async function listenerState(hub: HermesHub): Promise<RoutineHook["listener"]> {
  const listener = await routineHooks.readListener(hub);
  if (listener.enabled && (await routineHooks.listening(listener))) return "listening";
  if (!listener.enabled) return "off";
  const last = opened.get(hub);
  return last?.result === "starting" && Date.now() - last.at < STARTING_MS ? "starting" : "waiting";
}

async function openListener(context: Context, hub: HermesHub, profile: string) {
  const result = await routineHooks.openListener(hub, profile, context.hookPort);
  opened.set(hub, { at: Date.now(), result });
}

/** The routine's webhook as a client sees it; its secret never leaves Hermes after it is made. */
async function hookOf(hub: HermesHub, botId: string, routineId: string): Promise<RoutineHook> {
  const hook = await routineHooks.readHook(hub, profileName(hub, botId), routineId);
  return {
    hook: hook && {
      on: hook.on,
      signer: hook.signer,
      events: hook.events,
      path: `${HOOK_PATH}/${botId}/${routineId}`,
    },
    listener: await listenerState(hub),
  };
}

/** A routine Hermes holds for this Bot, whose id can name a webhook. */
async function hookableRoutine(context: Context, botId: string, routineId: string) {
  if (!routineHooks.JOB_ID.test(routineId)) throw new ORPCError("NOT_FOUND");
  const { hub, profile, routines } = await routinesOf(context, botId);
  await hermesCall(() => routines.get(profile, routineId));
  return { hub, profile };
}

async function hookCall<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await hermesCall(work);
  } catch (error) {
    if (error instanceof routineHooks.HookRefused) {
      throw new ORPCError("ROUTINE_REFUSED", { status: 422, data: { reason: "" } });
    }
    throw error;
  }
}

export const routinesRouter = {
  /** One Bot's routines, oldest first, and whether Hermes's scheduler is running. */
  list: protectedProcedure
    .input(botInput)
    .output(routineListSchema)
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { profile, routines, scheduler, shown } = await routinesOf(context, input.botId);
      const jobs = await hermesCall(() => routines.list(profile));
      return {
        routines: (await shown(jobs)).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)),
        scheduler: await scheduler(jobs),
      };
    }),

  /** Every Bot's routines, grouped by nothing: each routine names its Bot. */
  all: protectedProcedure.output(routineListSchema).handler(async ({ context }) => {
    const { routines, scheduler, shown } = routineSource(context, await context.hermes());
    const jobs = await routines.list();
    return {
      routines: (await shown(jobs)).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)),
      scheduler: await scheduler(jobs),
    };
  }),

  /** A routine's newest runs, newest first, with what each one found. */
  runs: protectedProcedure
    .input(routineRefSchema.extend({ limit: z.number().int().min(1).max(50).default(20) }))
    .output(z.array(routineRunSchema))
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { profile, routines } = await routinesOf(context, input.botId);
      const runs = await hermesCall(async () =>
        (await routines.runs(profile, input.routineId, input.limit)).map((run) => ({
          ...toRun(run),
          botId: input.botId,
        })),
      );
      // The output schema leaves out the Bot each run was read with.
      return withDecisions(context.db, runs);
    }),

  /**
   * The newest runs of every routine, or of one Bot's, newest first, each with its routine: what
   * the list of runs and a Bot's chat show. Each routine gives at most its last twenty runs.
   */
  recentRuns: protectedProcedure
    .input(recentRunsInputSchema)
    .output(z.array(listedRunSchema))
    .errors(errors)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const { routines, shown } = routineSource(context, hub, input.botId);
      const profile = input.botId === undefined ? undefined : profileName(hub, input.botId);
      const jobs = await hermesCall(() => routines.list(profile));
      const listed = await shown(jobs);
      const out: ListedRun[] = [];
      for (let at = 0; at < jobs.length; at += JOB_READS_AT_ONCE) {
        const batch = jobs.slice(at, at + JOB_READS_AT_ONCE);
        const read = await Promise.all(
          batch.map(async (job, i) => {
            const routine = listed[at + i];
            if (!routine) throw new ORPCError("NOT_FOUND");
            // One routine Hermes cannot read leaves the others listed.
            const runs = await routines.recentRuns(job, RUNS_PER_ROUTINE).catch(() => []);
            return runs.map((run): ListedRun => ({
              ...toRun(run),
              botId: routine.botId,
              routineId: job.id,
              routine: routine.name,
              result: routine.result,
            }));
          }),
        );
        out.push(...read.flat());
      }
      const since = input.since;
      const recent = out
        .filter((run) => since === undefined || (run.endedAt ?? run.startedAt ?? 0) >= since)
        .sort((a, b) => (b.endedAt ?? b.startedAt ?? 0) - (a.endedAt ?? a.startedAt ?? 0))
        .slice(0, input.limit);
      return withDecisions(context.db, recent);
    }),

  /** The ready-made routines Hermes offers this Bot, and the channels results can also go to. */
  choices: protectedProcedure
    .input(botInput)
    .output(routineChoicesSchema)
    .handler(async ({ context, input }) => {
      const { profile, routines } = await routinesOf(context, input.botId);
      // One after the other: two first calls at once can deadlock the API host's module imports
      // (Hermes 0.23.4 answered 500 "deadlock detected by _ModuleLock").
      const blueprints = await routines.blueprints(profile);
      const channels = await connectedChannels(routines, profile);
      return { presets: blueprints.map(toPreset), channels };
    }),

  /** Sets up a routine from a ready-made one or from the person's own words. */
  create: protectedProcedure
    .input(createRoutineInputSchema)
    .output(routineSchema)
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { hub, profile, routines, one } = await routinesOf(context, input.botId);
      await checkChannels(routines, profile, input.channels);
      const deliver = deliverTo(profile, input.channels, input.result);
      const from = input.from;
      const job = await hermesCall(async () => {
        const fields: CronJobFields & { schedule: string } = {
          name: taggedName(profile, input.name),
          schedule: toHermesSchedule(input.when),
          deliver,
          ...(input.timezone ? { timezone: input.timezone } : {}),
          ...(await checkFields(hub, profile, input.check)),
        };
        if (from.kind === "own") {
          return routines.create(profile, { ...fields, prompt: from.instruction });
        }
        const blueprint = (await routines.blueprints(profile)).find((b) => b.key === from.key);
        if (!blueprint) throw new ORPCError("NOT_FOUND");
        const values = blueprintValues(blueprint, {
          values: from.values,
          when: input.when,
          deliver,
        });
        // The follow-up update says the delivery again for a blueprint without a deliver slot.
        return routines.createFromBlueprint(profile, from.key, values, fields);
      });
      const made = await one(job, undefined, input.result === "list" ? "list" : undefined);
      // The person who sets it up hears only what needs them unless they chose every run.
      if (context.person && input.notify === "needs") {
        await notifierFor(context.db).setRoutine(context.person.id, input.botId, made.id, true);
      }
      return made;
    }),

  /** Changes a routine's name, instructions, schedule or where its results go. */
  update: protectedProcedure
    .input(updateRoutineInputSchema)
    .output(routineSchema)
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { hub, profile, routines, one } = await routinesOf(context, input.botId);
      if (input.channels) await checkChannels(routines, profile, input.channels);
      const delivering = input.channels !== undefined || input.result !== undefined;
      return hermesCall(async () => {
        const before =
          input.check === undefined && !delivering
            ? null
            : await routines.get(profile, input.routineId);
        let deliver: string | undefined;
        if (before && delivering) {
          const delivery = toDelivery(profile, before.deliver);
          const result =
            input.result ??
            resultOf(await readResults(context.db), {
              botId: input.botId,
              id: input.routineId,
              delivery,
            });
          deliver = deliverTo(profile, input.channels ?? delivery.channels, result);
        }
        const fields: CronJobFields = {
          ...(input.name !== undefined ? { name: taggedName(profile, input.name) } : {}),
          ...(input.instruction !== undefined ? { prompt: input.instruction } : {}),
          ...(input.when ? { schedule: toHermesSchedule(input.when) } : {}),
          ...(input.timezone ? { timezone: input.timezone } : {}),
          ...(deliver !== undefined ? { deliver } : {}),
          ...pinFields(input),
          ...(await checkFields(hub, profile, input.check)),
        };
        const job = await routines.update(profile, input.routineId, fields);
        const updated = await one(job, input.routineId, input.result);
        if (before?.script && before.script !== job.script) {
          const jobs = await routines.list(profile);
          await routineCheck
            .dropUnusedCheck(hub, profile, before.script, jobs)
            .catch(() => undefined);
        }
        return updated;
      });
    }),

  /** Turns a routine on (from now on) or pauses it. */
  setOn: protectedProcedure
    .input(routineRefSchema.extend({ on: z.boolean() }))
    .output(routineSchema)
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { profile, routines, one } = await routinesOf(context, input.botId);
      return hermesCall(async () =>
        one(await routines.setEnabled(profile, input.routineId, input.on), input.routineId),
      );
    }),

  /** Runs a routine now, besides its schedule; the result lands in the Bot's chat as usual. */
  runNow: protectedProcedure
    .input(routineRefSchema)
    .output(z.object({ started: z.boolean() }))
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { profile, routines } = await routinesOf(context, input.botId);
      await hermesCall(() => routines.trigger(profile, input.routineId));
      return { started: true };
    }),

  /** Deletes a routine for good, and its webhook; what it already sent stays in the chat. */
  remove: protectedProcedure
    .input(routineRefSchema)
    .output(z.object({ removed: z.boolean() }))
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { hub, profile, routines } = await routinesOf(context, input.botId);
      await hermesCall(() => routines.remove(profile, input.routineId));
      await forgetResult(context.db, input.botId, input.routineId).catch(() => undefined);
      if (routineHooks.JOB_ID.test(input.routineId)) {
        await routineHooks.removeHook(hub, profile, input.routineId).catch(() => undefined);
      }
      return { removed: true };
    }),

  /** The routine's webhook, if it has one, and whether Hermes listens for it. */
  hook: protectedProcedure
    .input(routineRefSchema)
    .output(routineHookSchema)
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { hub } = await hookableRoutine(context, input.botId, input.routineId);
      return hermesCall(() => hookOf(hub, input.botId, input.routineId));
    }),

  /**
   * Gives the routine a webhook, or changes how its caller signs, which events start it and its
   * secret. A secret made here (for a new webhook or `newSecret`) is returned this once. The superadmin only: it opens
   * a path anyone can call, though only a call signed with the secret starts the routine.
   */
  saveHook: superadminProcedure
    .input(saveHookInputSchema)
    .output(savedHookSchema)
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { hub, profile } = await hookableRoutine(context, input.botId, input.routineId);
      return hookCall(async () => {
        const existing = await routineHooks.readHook(hub, profile, input.routineId);
        const made =
          !input.secret && (!existing || input.newSecret)
            ? randomBytes(32).toString("base64url")
            : null;
        await openListener(context, hub, profile);
        const secret = input.secret ?? made;
        await routineHooks.saveHook(hub, profile, input.routineId, {
          signer: input.signer,
          events: input.events,
          ...(secret ? { secret } : {}),
        });
        return { ...(await hookOf(hub, input.botId, input.routineId)), secret: made };
      });
    }),

  /** Turns the routine's webhook on or off; off, Hermes refuses its calls and keeps the secret. */
  setHookOn: superadminProcedure
    .input(routineRefSchema.extend({ on: z.boolean() }))
    .output(routineHookSchema)
    .errors(errors)
    .handler(async ({ context, input }) => {
      const { hub, profile } = await hookableRoutine(context, input.botId, input.routineId);
      return hookCall(async () => {
        await routineHooks.setHookOn(hub, profile, input.routineId, input.on);
        if (input.on) await openListener(context, hub, profile);
        return hookOf(hub, input.botId, input.routineId);
      });
    }),
};
