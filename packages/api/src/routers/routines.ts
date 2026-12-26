import type { Access } from "../access/access";
import { holdsBotChat, keepResultPrivate } from "../company/routine-results";
import { askerId, forgetAuthority, recordAuthority, standingOf } from "../access/authority";
import { ownDevice } from "../access/own-device";
import type { HookAction } from "../company/hook-actions";

import { routineHooks, routines as hermesRoutines } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { runHookAction, runRoutineAction } from "../company/ability-dispatch";
import { activeBinding, BindingError } from "../company/bindings";
import { companyZone } from "../company/clock";
import { anothersRoutine } from "../company/origin";
import { callerPlaceAway } from "../company/command-place";
import { countSends } from "../company/earlier-sends";
import { previewFiles } from "../files/previews";
import { FileSeal } from "../files/refs";

import { directoryParts, type CompanySource } from "../company/installations";
import {
  days,
  DAY_NAMES,
  EVERY_DAY,
  PRESET_DAYS,
  REASON_MAX,
  toDelivery,
  type RoutineAction,
  type RoutineResult as ActionResult,
} from "../company/routine-actions";
import { lookDesk, lookerOf, othersLooks } from "../company/looks";
import { namedReview } from "../company/reports";
import { jobOf, plainInstruction } from "../company/routine-jobs";
import { changeBack, editOf, recordEdit, replacedRoutine } from "../company/routine-edits";
import { forgetWorth, noteOpening, setWorth, worthOf } from "../company/worth";
import { CorrectedEnough, NoOpenReport, settleReport } from "../company/routine-reports";

import type { Context } from "../context";
import { protectedProcedure, superadminProcedure, type Caller } from "../index";
import { notifierFor } from "../push/notifier";
import { CALLS_KEPT, countedCall, forgetCalls, listCalls } from "../routines/calls";
import { HOOK_PATH } from "../routines/hook-route";
import { forgetHookSecret, recordHookSecret } from "../routines/hook-secrets";
import { runsTooOften, TOO_OFTEN } from "../routines/least-interval";
import { postGroups, requirePostGroup, saveGroup } from "../routines/group-posts";
import { toTrial } from "../routines/trials";
import { routineTrialSchema } from "../schemas/routine-trials";
import {
  forgetResult,
  groupOf,
  leftDraft,
  readResults,
  reportOf,
  resultOf,
  saveReportsTo,
  saveResult,
  waitOf,
  withDecisions,
  type StoredResults,
} from "../routines/results";
import { forgetWaits, standsStill } from "../waiting/holds";
import { askedToRead, withSources, type Looked } from "../waiting/runs";
import { readHostedApps, repairDesk } from "../waiting/start";
import { routineWorthSchema, setRoutineWorthSchema } from "../schemas/worth";
import { botIdSchema } from "../schemas/bots";
import { cronFields } from "../schemas/cron-line";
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
  hookTriedSchema,
  routineCallSchema,
  saveHookInputSchema,
  savedHookSchema,
  tryHookInputSchema,
  setReportsToInputSchema,
  setRoutineCheckInputSchema,
  settleReportInputSchema,
  updateRoutineInputSchema,
  type ListedRun,
  type Preset,
  type PresetField,
  type Routine,
  type RoutineRun,
  type Schedule,
  type Weekday,
} from "../schemas/routines";
import {
  readyAccountsSchema,
  readyStartsSchema,
  START_APPS,
  startPreviewSchema,
  startsWhenSchema,
  type JobAccount,
  type StartsWhen,
  type StartTrouble,
} from "../schemas/routine-starts";
import { thinkingOf } from "../schemas/models";

export {
  blueprintValues,
  deliverTo,
  pinFields,
  toHermesSchedule,
} from "../company/routine-actions";

type Blueprint = hermesRoutines.Blueprint;
type CronJob = hermesRoutines.CronJob;
type CronRun = hermesRoutines.CronRun;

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

/** A Hermes schedule in the picked forms, or Hermes's own words for one they cannot say. */
export function toSchedule(job: Pick<CronJob, "schedule" | "schedule_display">): Schedule {
  const schedule = job.schedule;
  const other: Schedule = {
    kind: "other",
    // The line Hermes runs by, before any label the job was written with.
    text: schedule?.expr ?? schedule?.display ?? job.schedule_display ?? "",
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
  const line = schedule.expr.trim().split(/\s+/).join(" ");
  const fields = cronFields(line);
  if (!fields) return other;
  const { hours, minutes, monthDays, months, weekdays } = fields;
  const [hour = 0] = hours;
  const [minute = 0] = minutes;
  const cron: Schedule = { kind: "cron", line };
  // A line that leaves an uneven last gap (`*/45`) is not an interval, so it stays a line.
  if (minutes.length > 1) {
    const step = Number(/^\*\/(\d+) \* \* \* \*$/.exec(line)?.[1]);
    if (line === "* * * * *") return { kind: "every", minutes: 1 };
    return step && 60 % step === 0 ? { kind: "every", minutes: step } : cron;
  }
  if (monthDays === null && months === null) {
    const onDays = weekdays ? days(weekdays) : EVERY_DAY;
    if (hours.length === 1) return { kind: "time", hour, minute, days: onDays };
    const step = Number(/^\d+ \*\/(\d+) \* \* \*$/.exec(line)?.[1]);
    if (step && 24 % step === 0) return { kind: "every", minutes: step * 60 };
    if (hours.length === 24 && !weekdays) return { kind: "every", minutes: 60 };
    return { kind: "times", hours, minute, days: onDays };
  }
  if (weekdays || hours.length > 1 || monthDays === null) return cron;
  const day = monthDays === "last" ? monthDays : monthDays.length === 1 ? monthDays[0] : undefined;
  if (day === undefined) return cron;
  if (months === null) return { kind: "month", day, hour, minute };
  const [month] = months;
  return month !== undefined && months.length === 1 && day !== "last"
    ? { kind: "year", month, day, hour, minute }
    : cron;
}

const ms = (iso: string | null | undefined) => {
  const at = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(at) ? null : at;
};

/** Hermes keeps a Python exception's class name at the front of a reason; a person needs the rest. */
export const plainReason = (text: string | null | undefined) =>
  (text ?? "")
    .replace(/^\w*(?:Error|Exception):\s*/, "")
    .trim()
    .slice(0, REASON_MAX);

type LastOutcome = NonNullable<Routine["lastRun"]>["outcome"];
const LAST_OUTCOME: Record<string, LastOutcome> = {
  ok: "ok",
  delivery_queued: "ok",
  error: "failed",
  blocked_config: "failed",
  delivery_failed: "undelivered",
  cancelled: "stopped",
};

/** A Hermes job as the routine every client shows, with what runs before its Bot. */
export function toRoutine(
  botId: string,
  job: CronJob,
  {
    check,
    waits: gated,
    starts,
  }: {
    check: Routine["check"];
    waits?: true;
    starts?: { when: StartsWhen; trouble: StartTrouble | null };
  } = { check: null },
  stored: StoredResults = new Map(),
): Routine {
  const off = job.enabled === false || job.state === "paused";
  const waits = off ? waitOf(stored, botId, job.id) : undefined;
  const status: Routine["status"] =
    job.state === "completed"
      ? "done"
      : // One that waits for something else is still on: it goes on by itself.
        off && (!waits || standsStill(waits))
        ? "paused"
        : "on";
  const reads = hermesRoutines.readsFirst(job);
  const lastAt = ms(job.last_run_at);
  const reason = plainReason(job.last_failure?.detail ?? job.last_error);
  const lastStatus =
    job.last_status === "error" && leftDraft(stored, botId, job.id, { reason, at: lastAt })
      ? "ok"
      : (job.last_status ?? "");
  let failing: Routine["failing"] = null;
  if (lastStatus === "error" || lastStatus === "blocked_config") {
    failing = {
      kind: "run",
      at: ms(job.last_failure?.at) ?? lastAt,
      times: Math.max(1, Math.round(job.failure_streak ?? 1)),
      reason,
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
  const group = groupOf(stored, botId, job.id);
  const ready = jobOf(job.prompt);
  return {
    id: job.id,
    botId,
    name,
    instruction: ready ? plainInstruction(job.prompt) : (job.prompt ?? "").trim(),
    ...(ready ? { job: ready } : {}),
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
    ...(waits ? { waits } : {}),
    nextRunAt: status === "on" && !waits ? ms(job.next_run_at) : null,
    lastRun: lastAt === null ? null : { at: lastAt, outcome: LAST_OUTCOME[lastStatus] ?? null },
    failing,
    delivery,
    ...(group ? { group } : {}),
    result: resultOf(stored, { botId, id: job.id, delivery }),
    ...reportOf(stored, botId, job.id),
    check,
    watch: job.monitor_url || null,
    ifMissed:
      (job.catch_up ?? (job.schedule?.kind !== "once" && job.grace_minutes == null))
        ? "run"
        : "skip",
    onlyAfterChanges: gated ?? false,
    startsWhen: starts?.when ?? null,
    startTrouble: starts?.trouble ?? null,
    remembers: reads.own,
    startsFrom: reads.others[0] ?? null,
    createdAt: ms(job.created_at),
    review: namedReview(job, name),
    model: job.model && job.provider ? { service: job.provider, model: job.model } : null,
    thinking: job.reasoning_effort ? thinkingOf(job.reasoning_effort) : "auto",
  };
}

// The words Hermes asks a scheduled run to answer with when it has nothing to report, and the mark
// it puts first when the run must count as failed (cron/scheduler_prompt.py).
const SILENT = /^[`*_\s]*\[\s*silent\s*\][`*_\s]*$/i;
export const FAILED_MARK = "[CRON_FAILURE]";

export const isSilent = (text: string) => {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  return SILENT.test(text.trim()) || SILENT.test(lines[0] ?? "") || SILENT.test(lines.at(-1) ?? "");
};

/** From here on a run that started after its time is told as late. */
export const LATE_START_MS = 15 * 60_000;

/** The document Hermes keeps of a run whose check let the Bot sleep: it has no prompt and no answer. */
const slept = (document: string) =>
  document.startsWith("# Cron Job:") && !/\*\*Schedule:\*\*|\*\*Mode:\*\* no_agent/.test(document);

/** One Hermes run as the run a person reads: how it went and what the Bot wrote. */
export function toRun(run: CronRun): RoutineRun {
  const startedAt = run.startedAt === null ? null : Math.round(run.startedAt * 1000);
  const dueAt = run.dueAt === null ? null : Math.round(run.dueAt * 1000);
  const late = dueAt !== null && startedAt !== null && startedAt - dueAt >= LATE_START_MS;
  const base = {
    id: run.id,
    startedAt,
    endedAt: run.endedAt === null ? null : Math.round(run.endedAt * 1000),
    ...(late ? { dueAt } : {}),
    decisions: [],
  };
  if (run.running) return { ...base, outcome: "running", output: null, reason: null };
  // A run without a chat carries Hermes's verdict in its title: "FAILED · <reason>".
  const [, titled, detail] =
    /^(FAILED|MISSED|CANCELLED)\s*·\s*(.*)$/s.exec(run.summary ?? "") ?? [];
  if (titled === "MISSED") {
    const times = Number(/^missed ×(\d+)/.exec(detail ?? "")?.[1] ?? 1);
    return {
      ...base,
      outcome: "missed",
      ...(dueAt === null ? {} : { dueAt }),
      times: Math.max(1, times),
      output: null,
      reason: null,
    };
  }
  if (titled === "CANCELLED" || run.outcome === "cancelled")
    return { ...base, outcome: "stopped", output: null, reason: null };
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
  if (titled === "FAILED")
    return { ...base, outcome: "failed", output: null, reason: plainReason(detail) };
  if (run.summary !== null) {
    if (slept(output)) return { ...base, outcome: "skipped", output: null, reason: null };
    return { ...base, outcome: output ? "ok" : "unknown", output: output || null, reason: null };
  }
  const silent = output !== "" && isSilent(output);
  // Hermes calls it completed all the same, so its summary would read as the whole result.
  if (run.cut)
    return { ...base, outcome: "cut", output: silent ? null : output || null, reason: null };
  if (silent) return { ...base, outcome: "quiet", output: null, reason: null };
  if (output)
    return {
      ...base,
      outcome: run.delivery === "failed" ? "undelivered" : "ok",
      output,
      reason: null,
    };
  return {
    ...base,
    outcome:
      run.endReason === "cron_incomplete_no_output" || run.outcome === "failed"
        ? "failed"
        : "unknown",
    output: null,
    reason: null,
  };
}

/** A run without its words: another person's look says how it went, not what it read. */
const unread = <R extends RoutineRun>(run: R): R => ({ ...run, output: null, reason: null });

/** The runs with the pages their results draw, signed for whoever may give the Bot work. */
async function withPages<R extends RoutineRun>(
  context: CompanySource,
  botId: string,
  runs: readonly R[],
): Promise<R[]> {
  if (!runs.some(({ output }) => output && previewFiles(output).length > 0)) return [...runs];
  const seal = await FileSeal.of(context, botId, "work");
  return runs.map((run) => {
    const pages = previewFiles(run.output ?? "").map((file) => ({ file, path: file }));
    return pages.length
      ? { ...run, previews: seal.previews(pages, run.endedAt ?? run.startedAt ?? 0) }
      : run;
  });
}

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

const errors = {
  NOT_FOUND: {},
  NOTHING_TO_SETTLE: {
    status: 409,
    message: "No check of this routine is open. Its newest run went well or was settled.",
  },
  CORRECTED_ENOUGH: {
    status: 409,
    message:
      "This routine was corrected twice and still goes wrong. Bring it to a person with escalate, then settle it with the verdict escalate.",
  },
  ROUTINE_REFUSED: { status: 422, data: z.object({ reason: z.string() }) },
} as const;

type Reply<Op extends RoutineAction["op"]> = Extract<ActionResult, { op: Op }>;

function matches<Op extends RoutineAction["op"]>(
  result: ActionResult,
  op: Op,
): result is Reply<Op> {
  return result.op === op;
}

async function request<T extends RoutineAction>(
  source: CompanySource,
  botId: string,
  action: T,
  signal?: AbortSignal,
): Promise<Reply<T["op"]>> {
  const result = await runRoutineAction(source, botId, action, signal);
  if (result.op === "error") {
    if (result.code === "NOT_FOUND") throw new ORPCError("NOT_FOUND");
    throw new ORPCError("ROUTINE_REFUSED", { status: 422, data: { reason: result.reason } });
  }
  if (!matches<T["op"]>(result, action.op)) throw new BindingError("mismatch");
  return result;
}

/** Never execute against a saved roster. Its IDs only describe coverage during an outage. */
async function acrossBots<T>(
  context: CompanySource,
  botId: string | undefined,
  signal: AbortSignal | undefined,
  read: (id: string, name?: string) => Promise<T>,
  reads: (botId: string) => boolean = () => true,
) {
  const offline: string[] = [];
  if (botId !== undefined) return { parts: [await read(botId)], offline };
  const homes = await directoryParts(context);
  const targets = homes.flatMap(({ current, bots: all }) => {
    const bots = all.filter(({ id }) => reads(id));
    if (current) return bots;
    offline.push(...bots.map((bot) => bot.id));
    return [];
  });
  const parts: T[] = [];
  // Bound simultaneous history reads on a shared connection.
  for (let at = 0; at < targets.length; at += 4) {
    signal?.throwIfAborted();
    const batch = await Promise.all(
      targets.slice(at, at + 4).map(async ({ id, name }) => {
        try {
          return [await read(id, name)];
        } catch (error) {
          signal?.throwIfAborted();
          if (!(error instanceof BindingError) || error.reason !== "unreachable") throw error;
          offline.push(id);
          return [];
        }
      }),
    );
    for (const rows of batch) parts.push(...rows);
  }
  return {
    parts,
    offline: offline.sort(),
  };
}

export async function listRoutines(
  context: CompanySource,
  botId?: string,
  signal?: AbortSignal,
  reads?: (botId: string) => boolean,
) {
  const owners = new Map<string, string>();
  const coverage = await acrossBots(
    context,
    botId,
    signal,
    async (id, name) => {
      const { value } = await request(context, id, { op: "list" }, signal);
      if (name) owners.set(id, name);
      return { botId: id, ...value };
    },
    reads,
  ).catch(async (error: unknown) => {
    signal?.throwIfAborted();
    if (botId === undefined || !(error instanceof BindingError) || error.reason !== "unreachable")
      throw error;
    await activeBinding(context.db, botId);
    return { parts: [], offline: [botId] };
  });
  const stored = await readResults(context.db);
  const routines = coverage.parts.flatMap(({ botId: id, jobs }) =>
    jobs.map((item) => toRoutine(id, item.job, item, stored)),
  );
  return {
    owners,
    listing: {
      routines: routines.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)),
      scheduler: { running: coverage.parts.every((part) => part.scheduler.running) },
      offline: coverage.offline,
    },
  };
}

/** A refusal for a Bot, which reads the message; the reason is what this error carries on clients. */
const refusedToBot = (words: string) =>
  new ORPCError("ROUTINE_REFUSED", { status: 422, message: words, data: { reason: words } });

/** Refuses a schedule by which a Bot would start a model more often than it may. */
async function requireInterval(
  context: Context,
  botId: string,
  action: Extract<RoutineAction, { op: "create" | "update" }>,
  signal?: AbortSignal,
) {
  if (action.op === "create") {
    const gated = Boolean(action.watch || action.startsWhen);
    if (runsTooOften({ when: action.when, gated }, null)) throw refusedToBot(TOO_OFTEN);
    return;
  }
  const { routineId, when, watch, check, startsWhen } = action;
  if (!when && watch === undefined && check === undefined && startsWhen === undefined) return;
  const { value } = await request(context, botId, { op: "get", routineId }, signal);
  const before = toRoutine(botId, value.job, value);
  const page = watch === undefined ? before.watch : watch;
  const file = check === undefined ? before.check : check;
  const starts = startsWhen === undefined ? before.startsWhen : startsWhen;
  const wanted = { when: when ?? before.schedule, gated: Boolean(page || file || starts) };
  const held = {
    when: before.schedule,
    gated: Boolean(before.watch || before.check || before.startsWhen),
  };
  if (runsTooOften(wanted, held)) throw refusedToBot(TOO_OFTEN);
}

const ANOTHERS =
  "Another person set this routine, so this work does not change it. Say in your result what should change.";

/** The routine as it stands now. */
async function current(context: CompanySource, botId: string, id: string, signal?: AbortSignal) {
  const { value } = await request(context, botId, { op: "get", routineId: id }, signal);
  return toRoutine(botId, value.job, value, await readResults(context.db));
}

/**
 * Puts a routine back as it was before a Bot changed it, when `id` is such an entry of the change
 * log; false for any other entry. One changed again since is refused, because that would be lost.
 * Whoever its runs act for stays the same.
 */
export async function undoRoutineEdit(
  context: Context & Caller,
  id: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const replaced = await replacedRoutine(context.db, id);
  if (!replaced) return false;
  const { botId, routineId } = replaced;
  const now = await current(context, botId, routineId, signal);
  const { fields: all, on } = changeBack(id, replaced, editOf(now));
  const { groupId, ...fields } = all;
  if (groupId) await requirePostGroup(context, botId, groupId);
  if (Object.keys(fields).length > 0)
    await request(context, botId, { op: "update", routineId, ...fields }, signal);
  if (groupId !== undefined) await saveGroup(context.db, botId, routineId, groupId);
  if (on !== null)
    await request(
      context,
      botId,
      { op: "setOn", routineId, on, ...(on ? { skipMissed: true as const } : {}) },
      signal,
    );
  await recordEdit(context.db, context.actor, now, await current(context, botId, routineId), id);
  return true;
}

/** Refuses to change, run or read another person's look, which reads their accounts for them alone. */
async function requireOwnLook(context: Context, botId: string, routineId: string): Promise<void> {
  const looker = await lookerOf(context.db, botId, routineId);
  if (looker !== null && looker !== askerId(standingOf(context))) throw new ORPCError("FORBIDDEN");
}

/** Makes or changes a routine, which from then on runs with the rights of whoever asked for it. */
export async function change(
  context: Context & Caller,
  botId: string,
  action: Extract<RoutineAction, { op: "create" | "update" | "setOn" }>,
  signal?: AbortSignal,
  /** The group its results go to too; undefined leaves it as it is. */
  groupId?: string | null,
) {
  const standing = standingOf(context);
  const asker = askerId(standing);
  if (
    context.bot &&
    action.op !== "create" &&
    !(action.op === "setOn" && !action.on) &&
    (await anothersRoutine(context, context.bot, botId, action.routineId))
  )
    throw refusedToBot(ANOTHERS);
  if (action.op !== "create" && !(action.op === "setOn" && !action.on))
    await requireOwnLook(context, botId, action.routineId);
  // A routine that starts from a look reads its newest result.
  if (action.op !== "setOn" && action.startsFrom)
    await requireOwnLook(context, botId, action.startsFrom);
  if (context.bot && action.op !== "setOn") await requireInterval(context, botId, action, signal);
  if (groupId) await requirePostGroup(context, botId, groupId);
  // What a Bot changes is in the change log with its undo.
  const before =
    context.bot && action.op !== "create"
      ? await current(context, botId, action.routineId, signal)
      : null;
  const reviews = asker !== null && (await holdsBotChat(context.db, botId, asker));
  if (action.op !== "setOn" && action.result === "review" && !reviews)
    action = { ...action, result: "card" };
  // Whoever sets what a routine does, or turns it on, is who its runs act for. An existing one
  // changes hands first: a run that starts meanwhile must not carry new words with old rights.
  if (action.op === "update" || (action.op === "setOn" && action.on))
    await recordAuthority(
      context.db,
      { kind: "routine", botId, routineId: action.routineId },
      standing,
    );
  const { value } = await request(context, botId, action, signal);
  let { job } = value;
  if (action.op !== "create" && action.routineId !== job.id) throw new BindingError("mismatch");
  if (action.op === "create")
    await recordAuthority(context.db, { kind: "routine", botId, routineId: job.id }, standing);
  if (
    !reviews &&
    !(action.op === "setOn" && !action.on) &&
    toDelivery(job.profile, job.deliver).chat
  )
    job = (await keepResultPrivate(context, botId, job.id, asker, signal)) ?? job;
  const mode = action.op === "setOn" ? undefined : action.result;
  if (mode !== undefined && (action.op === "update" || mode === "list"))
    await saveResult(context.db, botId, job.id, mode);
  if (groupId !== undefined) await saveGroup(context.db, botId, job.id, groupId);
  const after = toRoutine(botId, job, value, await readResults(context.db));
  if (before) await recordEdit(context.db, context.actor, before, after);
  return after;
}

/** Whoever has a routine run is who it acts for; a Bot takes over none that another person set. */
async function standBehind(context: Context, botId: string, routineId: string): Promise<void> {
  if (context.bot && (await anothersRoutine(context, context.bot, botId, routineId)))
    throw refusedToBot(ANOTHERS);
  await requireOwnLook(context, botId, routineId);
  await recordAuthority(context.db, { kind: "routine", botId, routineId }, standingOf(context));
}

/** Deletes a routine with everything Novogent keeps of it. */
export async function removeRoutine(
  context: Context,
  { botId, routineId }: { botId: string; routineId: string },
  signal?: AbortSignal,
): Promise<{ removed: boolean }> {
  await endTrial(context, botId, routineId, signal).catch(() => undefined);
  const { value } = await request(context, botId, { op: "remove", routineId }, signal);
  await forgetResult(context.db, botId, routineId).catch(() => undefined);
  await forgetAuthority(context.db, { kind: "routine", botId, routineId });
  await forgetHookSecret(context.db, { botId, routineId });
  await forgetCalls(context.db, { botId, routineId });
  await forgetWaits(context.db, botId, routineId);
  await forgetWorth(context.db, botId, routineId);
  await lookDesk(context.db).forget(botId, routineId);
  return value;
}

/** Stops and deletes the routine's trial, if it has one. */
async function endTrial(context: Context, botId: string, routineId: string, signal?: AbortSignal) {
  const { value } = await request(context, botId, { op: "endTrial", routineId }, signal);
  if (value.id !== null)
    await forgetAuthority(context.db, { kind: "routine", botId, routineId: value.id });
  return { ended: value.id !== null };
}

/** Does what a person asked of a routine, whose own word ends a wait; a failed try puts it back. */
async function personTurns<T>(
  context: Context,
  botId: string,
  routineId: string,
  act: "on" | "off" | "run",
  run: (held: boolean) => Promise<T>,
): Promise<T> {
  const { held, restore } = await repairDesk(context).personActs(botId, routineId, act);
  try {
    return await run(held);
  } catch (error) {
    await restore();
    throw error;
  }
}

const botInput = z.object({ botId: botIdSchema });

/** Routines are work given to a Bot, so whoever may give it work reads them. */
const assignable = (access: Access) => (botId: string) => access.may(botId, "assign");

function hookRefusal(status: "missing" | "refused") {
  return status === "missing"
    ? new ORPCError("NOT_FOUND")
    : new ORPCError("ROUTINE_REFUSED", { status: 422, data: { reason: "" } });
}

async function companyHook(
  source: CompanySource,
  botId: string,
  action: Exclude<HookAction, { op: "forward" | "try" }>,
  signal?: AbortSignal,
) {
  if (!routineHooks.JOB_ID.test(action.routineId)) throw new ORPCError("NOT_FOUND");
  const answer = await runHookAction(source, botId, action, signal);
  if (answer.op === "forward" || answer.op === "try") throw new BindingError("mismatch");
  const result = answer.result;
  if (result.status !== "ok") throw hookRefusal(result.status);
  const hook = result.hook;
  return {
    hook: hook && { ...hook, path: `${HOOK_PATH}/${botId}/${action.routineId}` },
    listener: result.listener,
    secret: "secret" in result ? result.secret : null,
  };
}

export const routinesRouter = {
  /** One Bot's routines, oldest first, and whether Hermes's scheduler is running. */
  list: protectedProcedure
    .input(botInput)
    .output(routineListSchema)
    .errors(errors)
    .handler(
      async ({ context, input, signal }) =>
        (await listRoutines(context, input.botId, signal)).listing,
    ),

  /** Each routine names the Bot that owns it, even when two homes use the same job ID. */
  all: protectedProcedure
    .output(routineListSchema)
    .errors(errors)
    .handler(
      async ({ context, signal }) =>
        (await listRoutines(context, undefined, signal, assignable(context.access))).listing,
    ),

  /** A routine's newest runs, newest first, with what each one found. */
  runs: protectedProcedure
    .input(routineRefSchema.extend({ limit: z.number().int().min(1).max(50).default(20) }))
    .output(z.array(routineRunSchema))
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      const { botId, ...fields } = input;
      const { value } = await request(context, botId, { op: "runs", ...fields }, signal);
      // The instruction is only needed to tell a run that looked at nothing from a quiet one.
      const asked = value.some((run) => run.usedTools === false)
        ? await request(context, botId, { op: "get", routineId: fields.routineId }, signal)
        : null;
      const read = await withSources(
        context.db,
        value.map((run) => ({ ...toRun(run), botId })),
        (run) => ({
          usedTools: value.find(({ id }) => id === run.id)?.usedTools ?? null,
          instruction: asked ? askedToRead(asked.value.job) : null,
        }),
      );
      const others = await othersLooks(context.db, askerId(standingOf(context)));
      const hidden = others(botId, fields.routineId);
      return withDecisions(
        context.db,
        await withPages(context, botId, hidden ? read.map(unread) : read),
      );
    }),

  /** How many messages the last run sent, or may have, when it failed; asked before it runs again. */
  sentBefore: protectedProcedure
    .input(routineRefSchema)
    .output(z.object({ sends: z.number().int().nonnegative() }))
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      const { botId, routineId } = input;
      const { value } = await request(context, botId, { op: "runs", routineId, limit: 5 }, signal);
      const last = value.map(toRun).find(({ outcome }) => outcome !== "missed");
      if (last?.outcome !== "failed" || last.startedAt === null) return { sends: 0 };
      const work = { kind: "routine", id: routineId } as const;
      return { sends: await countSends(context.db, work, last.startedAt) };
    }),

  /** Apply the time window and limit once across the selected Bots. */
  recentRuns: protectedProcedure
    .input(recentRunsInputSchema)
    .output(z.array(listedRunSchema))
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      if (input.botId) context.access.require(input.botId, "assign");
      const { parts } = await acrossBots(
        context,
        input.botId,
        signal,
        async (botId) => {
          const { value } = await request(context, botId, { op: "recentRuns" }, signal);
          return { botId, jobs: value };
        },
        assignable(context.access),
      );
      const stored = await readResults(context.db);
      const out: ListedRun[] = [];
      const looked = new Map<string, Looked>();
      for (const { botId, jobs } of parts) {
        for (const item of jobs) {
          const { job } = item;
          const routine = toRoutine(botId, job, item, stored);
          for (const run of item.runs) {
            looked.set(`${botId}\n${run.id}`, {
              usedTools: run.usedTools,
              instruction: askedToRead(job),
            });
            out.push({
              ...toRun(run),
              botId,
              routineId: job.id,
              routine: routine.name,
              result: routine.result,
            });
          }
          // The newest result is the one that stayed out; what it says of itself, its page says too.
          const missed = routine.group?.miss;
          if (missed) {
            const newest = out
              .filter((run) => run.botId === botId && run.routineId === job.id && run.output)
              .toSorted((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))[0];
            if (newest) newest.groupMiss = missed;
          }
        }
      }
      const since = input.since;
      const recent = out
        .filter((run) => since === undefined || (run.endedAt ?? run.startedAt ?? 0) >= since)
        .sort((a, b) => (b.endedAt ?? b.startedAt ?? 0) - (a.endedAt ?? a.startedAt ?? 0))
        .slice(0, input.limit);
      const read = await withSources(
        context.db,
        recent,
        (run) => looked.get(`${run.botId}\n${run.id}`) ?? { usedTools: null, instruction: null },
      );
      const others = await othersLooks(context.db, askerId(standingOf(context)));
      const pages = await Promise.all(
        read.map((run) =>
          withPages(context, run.botId, [others(run.botId, run.routineId) ? unread(run) : run]),
        ),
      );
      return withDecisions(context.db, pages.flat());
    }),

  /** The ready-made routines Hermes offers this Bot, and the channels results can also go to. */
  choices: protectedProcedure
    .input(botInput)
    .output(routineChoicesSchema)
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      const { value } = await request(context, input.botId, { op: "choices" }, signal);
      const { person } = context.access;
      return {
        presets: value.blueprints.map(toPreset),
        channels: value.channels,
        groups: await postGroups(context, input.botId),
        review: person !== null && (await holdsBotChat(context.db, input.botId, person.id)),
      };
    }),

  /** Sets up a routine from a ready-made one or from the person's own words. */
  create: protectedProcedure
    .input(createRoutineInputSchema)
    .output(routineSchema)
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      const { botId, notify, groupId, ...fields } = input;
      // Work runs on the company's clock, wherever the Bot's Hermes or the asking person is.
      const timezone = fields.timezone ?? (await companyZone(context.db));
      const action = { op: "create" as const, ...fields, timezone };
      const made = await change(context, botId, action, signal, groupId);
      if (context.person && notify === "needs") {
        await notifierFor(context.db).setRoutine(context.person.id, botId, made.id, true);
      }
      return made;
    }),

  /** Changes a routine's name, instructions, schedule or where its results go. */
  update: protectedProcedure
    .input(updateRoutineInputSchema)
    .output(routineSchema)
    .errors(errors)
    .handler(({ context, input, signal }) => {
      const { botId, groupId, ...fields } = input;
      return change(context, botId, { op: "update", ...fields }, signal, groupId);
    }),

  /**
   * Sets the file a routine runs before its Bot, with the folder it lies in, as both are now: when a
   * program there changes later, the check does not run until it is set again. The file lies in a
   * folder of its own inside the working folder, never at its root. It runs on the server itself, so
   * only an owner sets it, and a Bot whose own commands run elsewhere may not. Whoever the routine's
   * runs act for stays the same.
   */
  setCheck: superadminProcedure
    .input(setRoutineCheckInputSchema)
    .output(routineSchema)
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      const { botId, routineId, check: file } = input;
      if (await callerPlaceAway(context, signal))
        throw ownDevice(
          `/bots/${botId}/routines`,
          "Your commands run apart from the server, and a check runs on it.",
        );
      const before = context.bot ? await current(context, botId, routineId, signal) : null;
      const { value } = await request(
        context,
        botId,
        { op: "update", routineId, check: { ...file } },
        signal,
      );
      const after = toRoutine(botId, value.job, value, await readResults(context.db));
      if (before) await recordEdit(context.db, context.actor, before, after);
      return after;
    }),

  /**
   * Sets the Bot that checks every result of this routine. Without one, the nearest Bot above its
   * Bot hears only of a run that failed, never came or brought nothing.
   */
  setReportsTo: protectedProcedure
    .input(setReportsToInputSchema)
    .output(routineSchema)
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      const { botId, routineId, to } = input;
      if (to !== null) context.access.require(to, "assign");
      if (context.bot && (await anothersRoutine(context, context.bot, botId, routineId)))
        throw refusedToBot(ANOTHERS);
      await requireOwnLook(context, botId, routineId);
      const { value } = await request(context, botId, { op: "get", routineId }, signal);
      await saveReportsTo(context.db, botId, routineId, to === botId ? null : to);
      return toRoutine(botId, value.job, value, await readResults(context.db));
    }),

  /** What the Bot that checked a run decided. The server watches whether the next run bears it out. */
  settleReport: protectedProcedure
    .input(settleReportInputSchema)
    .output(z.object({ settled: z.literal(true) }))
    .errors(errors)
    .handler(async ({ context, input, errors: refuse }) => {
      await settleReport(context.db, input).catch((error: unknown) => {
        if (error instanceof NoOpenReport) throw refuse.NOTHING_TO_SETTLE();
        if (error instanceof CorrectedEnough) throw refuse.CORRECTED_ENOUGH();
        throw error;
      });
      return { settled: true };
    }),

  /** A person opened a run's result. It says that it was read, never by whom. */
  opened: protectedProcedure
    .input(routineRefSchema.extend({ runId: z.string().min(1).max(200) }))
    .output(z.object({ noted: z.boolean() }))
    .handler(async ({ context, input: { botId, ...run } }) => {
      if (context.bot) return { noted: false };
      await noteOpening(context.db, botId, run);
      return { noted: true };
    }),

  /** Whether a person marked the routine as needed, its time by hand and how many results were read. */
  worth: protectedProcedure
    .input(routineRefSchema)
    .output(routineWorthSchema)
    .handler(({ context, input }) => worthOf(context.db, input.botId, input.routineId)),

  /** Marks the routine as needed, so "Worth a look" never names it, or sets its time by hand. */
  setWorth: protectedProcedure
    .input(setRoutineWorthSchema)
    .output(routineWorthSchema)
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      await current(context, input.botId, input.routineId, signal);
      await setWorth(context.db, input);
      return worthOf(context.db, input.botId, input.routineId);
    }),

  /** Turns a routine on (from now on) or pauses it. */
  setOn: protectedProcedure
    .input(routineRefSchema.extend({ on: z.boolean() }))
    .output(routineSchema)
    .errors(errors)
    .handler(({ context, input, signal }) => {
      const { botId, ...fields } = input;
      return personTurns(context, botId, fields.routineId, fields.on ? "on" : "off", (held) =>
        change(
          context,
          botId,
          { op: "setOn", ...fields, ...(held && fields.on ? { skipMissed: true as const } : {}) },
          signal,
        ),
      );
    }),

  /**
   * Leaves out the run that waits for the plan's limit to end, an account or a sign-in, or takes
   * that back; the routine goes on after it. `saved` is false when no run waits any more.
   */
  skipWaiting: protectedProcedure
    .input(routineRefSchema.extend({ skip: z.boolean() }))
    .output(z.object({ saved: z.boolean() }))
    .handler(async ({ context, input }) => ({
      saved: await repairDesk(context).skip(input.botId, input.routineId, input.skip),
    })),

  /**
   * Runs a routine now, besides its schedule; the result lands in the Bot's chat as usual. Hermes
   * turns a paused one on for it, so whoever runs it stands behind it as if they had turned it on.
   */
  runNow: protectedProcedure
    .input(routineRefSchema)
    .output(z.object({ started: z.boolean() }))
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      const { botId, routineId } = input;
      await requireOwnLook(context, botId, routineId);
      const { value: found } = await request(context, botId, { op: "get", routineId }, signal);
      const { enabled, schedule } = found.job;
      const over = schedule?.kind === "once" && (ms(schedule.run_at) ?? 0) <= Date.now();
      return personTurns(context, botId, routineId, "run", async (held) => {
        // Hermes does not turn on a one-off whose time passed; starting it does that.
        if (enabled === false && over) await standBehind(context, botId, routineId);
        else if (enabled === false)
          await change(
            context,
            botId,
            // This run is the one that waited, so Hermes does not catch up another.
            { op: "setOn", routineId, on: true, ...(held ? { skipMissed: true as const } : {}) },
            signal,
          );
        const { value } = await request(context, botId, { op: "runNow", routineId }, signal);
        return value;
      });
    }),

  /**
   * Runs the routine once as a trial, on or off: it reads as usual, and Novogent's plugin holds every
   * message and every change. Its check, watched page or app start is left out, and commands, code,
   * the browser and helpers do not run. A trial acts for whoever starts it and costs what a run
   * costs. One before it is deleted.
   */
  startTrial: protectedProcedure
    .input(routineRefSchema)
    .output(z.object({ started: z.boolean() }))
    .errors(errors)
    .handler(async ({ context, input: { botId, routineId }, signal }) => {
      if (context.bot && (await anothersRoutine(context, context.bot, botId, routineId)))
        throw refusedToBot(ANOTHERS);
      await requireOwnLook(context, botId, routineId);
      await endTrial(context, botId, routineId, signal);
      const { value } = await request(context, botId, { op: "prepareTrial", routineId }, signal);
      const behind = { kind: "routine", botId, routineId: value.id } as const;
      try {
        await recordAuthority(context.db, behind, standingOf(context));
        await request(context, botId, { op: "runTrial", routineId }, signal);
      } catch (error) {
        await endTrial(context, botId, routineId).catch(() => undefined);
        throw error;
      }
      return { started: true };
    }),

  /**
   * How the routine's trial stands and what it would have sent and changed; null without one. Once
   * the first run of a routine that reads its last report went well, this starts the second.
   */
  trial: protectedProcedure
    .input(routineRefSchema)
    .output(routineTrialSchema.nullable())
    .errors(errors)
    .handler(async ({ context, input: { botId, routineId }, signal }) => {
      await requireOwnLook(context, botId, routineId);
      const { value } = await request(context, botId, { op: "trial", routineId }, signal);
      return value && toTrial(value);
    }),

  /** Stops the routine's trial, or puts away what it found. */
  endTrial: protectedProcedure
    .input(routineRefSchema)
    .output(z.object({ ended: z.boolean() }))
    .errors(errors)
    .handler(({ context, input: { botId, routineId }, signal }) =>
      endTrial(context, botId, routineId, signal),
    ),

  /**
   * Stops a routine's run in flight; its schedule stays. Hermes ends the run at its next check, so
   * it may show as running for a moment longer. `stopped` is false when nothing was running.
   */
  stop: protectedProcedure
    .input(routineRefSchema)
    .output(z.object({ stopped: z.boolean() }))
    .errors(errors)
    .handler(async ({ context, input, signal }) => {
      const { botId, routineId } = input;
      const { value } = await request(context, botId, { op: "stop", routineId }, signal);
      return value;
    }),

  /** Deletes a routine for good, and its webhook; what it already sent stays in the chat. */
  remove: protectedProcedure
    .input(routineRefSchema)
    .output(z.object({ removed: z.boolean() }))
    .errors(errors)
    .handler(({ context, input, signal }) => removeRoutine(context, input, signal)),

  /** The routine's webhook, if it has one, and whether Hermes listens for it. */
  hook: protectedProcedure
    .input(routineRefSchema)
    .output(routineHookSchema)
    .errors(errors)
    .handler(({ context, input, signal }) =>
      companyHook(context, input.botId, { op: "read", routineId: input.routineId }, signal),
    ),

  /**
   * Gives the routine a webhook, or changes how its caller signs, which events start it, what a
   * call has to hold, the most runs an hour and its secret. A secret made here (for a new webhook or `newSecret`) is returned this once. The superadmin only: it opens
   * a path anyone can call, though only a call signed with the secret starts the routine.
   */
  saveHook: superadminProcedure
    .input(saveHookInputSchema)
    .output(savedHookSchema)
    .errors(errors)
    .handler(async ({ context, input: { botId, ...fields }, signal }) => {
      const action = { op: "save", ...fields, port: context.hookPort } as const;
      const saved = await companyHook(context, botId, action, signal);
      if (fields.secret || saved.secret)
        await recordHookSecret(
          context.db,
          { botId, routineId: fields.routineId },
          context.person.id,
        );
      return saved;
    }),

  /** Turns the routine's webhook on or off; off, Hermes refuses its calls and keeps the secret. */
  setHookOn: superadminProcedure
    .input(routineRefSchema.extend({ on: z.boolean() }))
    .output(routineHookSchema)
    .errors(errors)
    .handler(({ context, input: { botId, ...fields }, signal }) =>
      companyHook(context, botId, { op: "setOn", ...fields, port: context.hookPort }, signal),
    ),

  /**
   * What came in for the routine, at its webhook or at the app it waits for, each with what became of
   * it and why. What it held is not kept, so none can be sent again from here.
   */
  calls: protectedProcedure
    .input(routineRefSchema)
    .output(z.object({ calls: z.array(routineCallSchema) }))
    .errors(errors)
    .handler(async ({ context, input: { botId, routineId }, signal }) => {
      const calls = await listCalls(context.db, { botId, routineId });
      const { value } = await request(context, botId, { op: "events", routineId }, signal);
      if (value.length === 0) return { calls };
      return { calls: [...calls, ...value].sort((a, b) => b.at - a.at).slice(0, CALLS_KEPT) };
    }),

  /** The ready starts, and whether the Bot is connected to the app each of them reads. */
  starts: protectedProcedure
    .input(botInput)
    .output(readyStartsSchema)
    .handler(async ({ context, input, signal }) => {
      const read = await readHostedApps(context, input.botId, signal);
      const accounts = read.available ? read.accounts : [];
      return {
        starts: (["mail", "calendar", "row"] as const).map((kind) => ({
          kind,
          app: START_APPS[kind],
          connected: accounts.some(
            ({ app, state }) => app === START_APPS[kind] && state === "active",
          ),
        })),
      };
    }),

  /**
   * The mail account and the calendar of each Bot the caller may give work, for the ready jobs. One
   * whose computer does not answer reads as unknown, and the others still show.
   */
  readyAccounts: protectedProcedure
    .output(readyAccountsSchema)
    .handler(async ({ context, signal }) => {
      const { access } = context;
      const bots = await Promise.all(
        [...access.bots("assign")].map(async (botId) => {
          const read = await readHostedApps(context, botId, signal).catch(() => null);
          const accounts = read?.available ? read.accounts : [];
          const at = (wanted: string): JobAccount => {
            if (!read) return "unknown";
            const states = accounts.filter(({ app }) => app === wanted).map(({ state }) => state);
            if (states.includes("active")) return "ready";
            return states.length > 0 ? "signIn" : "missing";
          };
          return { botId, mail: at(START_APPS.mail), calendar: at(START_APPS.calendar) };
        }),
      );
      return { bots, connects: access.owner };
    }),

  /**
   * What the last seven days would have started, read from the app without a model. The condition in
   * plain words is not judged here. It sets up nothing.
   */
  previewStart: protectedProcedure
    .input(botInput.extend({ startsWhen: startsWhenSchema }))
    .output(startPreviewSchema)
    .errors(errors)
    .handler(async ({ context, input: { botId, startsWhen }, signal }) => {
      const { value } = await request(context, botId, { op: "previewStart", startsWhen }, signal);
      // The titles are strangers' words, and the app may set terms for giving them to a model.
      return context.bot ? { ...value, titles: [] } : value;
    }),

  /** Sends the webhook a signed call with a sample in it, which runs the routine as a real one does. */
  tryHook: superadminProcedure
    .input(tryHookInputSchema)
    .output(hookTriedSchema)
    .errors(errors)
    .handler(async ({ context, input: { botId, ...fields }, signal }) => {
      if (!routineHooks.JOB_ID.test(fields.routineId)) throw new ORPCError("NOT_FOUND");
      const answer = await countedCall(
        context.db,
        { botId, routineId: fields.routineId },
        true,
        (recent) => runHookAction(context, botId, { op: "try", ...fields, recent }, signal),
        (reply) => (reply.op === "try" && reply.result.status === "ok" ? reply.result.fate : null),
      );
      if (answer.op !== "try") throw new BindingError("mismatch");
      if (answer.result.status !== "ok") throw hookRefusal(answer.result.status);
      const { trial, fate } = answer.result;
      return { trial, rule: fate?.rule ?? null };
    }),
};
