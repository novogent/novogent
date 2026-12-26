import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { cronFields, isMonthDay } from "./cron-line.ts";
import { GROUP_ID_PATTERN } from "./group-id.ts";
import { previewRefSchema } from "./file-ref.ts";
import { modelPickSchema, thinkingSchema } from "./models.ts";
import { routineWaitSchema } from "./repairs.ts";
import { startsWhenSchema, startTroubleSchema } from "./routine-starts.ts";
import { secret } from "./secret.ts";
import { timezoneSchema } from "./time-zone.ts";

/** A day of the week as cron counts it: 0 is Sunday, 6 is Saturday. */
export const weekdaySchema = z.number().int().min(0).max(6);
export type Weekday = z.infer<typeof weekdaySchema>;

const atTimeSchema = z.object({
  kind: z.literal("time"),
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
  days: z.array(weekdaySchema).min(1).max(7),
});
const everySchema = z.object({
  kind: z.literal("every"),
  minutes: z
    .number()
    .int()
    .min(1)
    .max(7 * 24 * 60),
});
const onceSchema = z.object({
  kind: z.literal("once"),
  /** The instant, in milliseconds since the epoch. */
  at: z.number().int().positive(),
});

/** Several times a day, all at the same minute of their hour. */
const atTimesSchema = z.object({
  kind: z.literal("times"),
  hours: z.array(z.number().int().min(0).max(23)).min(2).max(24),
  minute: atTimeSchema.shape.minute,
  days: atTimeSchema.shape.days,
});
const monthSchema = z.object({
  kind: z.literal("month"),
  /** A month without this day is skipped; `last` is the last day of every month. */
  day: z.union([z.number().int().min(1).max(31), z.literal("last")]),
  hour: atTimeSchema.shape.hour,
  minute: atTimeSchema.shape.minute,
});
const yearSchema = z
  .object({
    kind: z.literal("year"),
    month: z.number().int().min(1).max(12),
    /** 29 February comes in leap years only. */
    day: z.number().int().min(1).max(31),
    hour: atTimeSchema.shape.hour,
    minute: atTimeSchema.shape.minute,
  })
  .refine(({ month, day }) => isMonthDay(month, day), "This month has no such day");
const cronSchema = z.object({
  kind: z.literal("cron"),
  /** Five cron fields, read on the routine's clock. */
  line: z
    .string()
    .trim()
    .max(120)
    .refine((line) => cronFields(line) !== null, "Not a cron line of five fields"),
});

/** When a routine runs, in the terms a person picks. */
export const whenSchema = z.discriminatedUnion("kind", [
  atTimeSchema,
  everySchema,
  onceSchema,
  atTimesSchema,
  monthSchema,
  yearSchema,
  cronSchema,
]);
export type When = z.infer<typeof whenSchema>;

/**
 * A routine's schedule as it stands. A schedule set elsewhere (the Hermes CLI, a Bot in its chat)
 * that none of the picked forms says is `other`, with Hermes's own words for it.
 */
export const scheduleSchema = z.discriminatedUnion("kind", [
  ...whenSchema.options,
  z.object({ kind: z.literal("other"), text: z.string() }),
]);
export type Schedule = z.infer<typeof scheduleSchema>;

/** A job id as Hermes makes them (hexadecimal), or a name a person gave one in the CLI. */
export const routineIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[\w.-]+$/, "A routine id is a Hermes job id");

/** A messaging platform a routine also sends its result to, as Hermes names it (`telegram`). */
export const channelIdSchema = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/);

export const routineNameSchema = z.string().trim().min(1).max(80);
export const instructionSchema = z.string().trim().min(1).max(8000);

/**
 * How a routine's results reach people: a card in its Bot's chat (`card`, the default), handed to
 * the Bot, which reviews each one in its chat (`review`, a second model call per run), or only in
 * the list of runs (`list`).
 */
export const routineResultSchema = z.enum(["card", "review", "list"]);
export type RoutineResult = z.infer<typeof routineResultSchema>;

/**
 * When a routine's runs reach the person's devices: only a run that needs them or fails (`needs`),
 * or every run that found something (`every`). Each person chooses for themselves.
 */
export const routineNotifySchema = z.enum(["needs", "every"]);
export type RoutineNotify = z.infer<typeof routineNotifySchema>;

/**
 * What becomes of a time that passed while the routine could not run, because the server was off or
 * the routine was paused: one run when it can run again, which says how late it is, or none.
 */
export const routineIfMissedSchema = z.enum(["run", "skip"]);
export type RoutineIfMissed = z.infer<typeof routineIfMissedSchema>;

/** What a Bot decides on a run it checked: take it, or say how it is put right. */
export const reportVerdictSchema = z.enum(["accept", "correct", "rerun", "hand_over", "escalate"]);
export type ReportVerdict = z.infer<typeof reportVerdictSchema>;

/** What a routine runs before its Bot: a file of the working folder, with its arguments. */
export const routineCheckSchema = z.object({
  /** The file's path from the working folder's root, such as `company/bin/ops`. */
  file: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .regex(/^[^\0\n\r]+$/),
  args: z
    .array(
      z
        .string()
        .min(1)
        .max(200)
        .regex(/^[^\0\n\r]+$/),
    )
    .max(24)
    .default([]),
});
export type RoutineCheck = z.input<typeof routineCheckSchema>;

/**
 * The ready jobs that read a person's mail or calendar. Novogent's plugin keeps the runs of each to
 * reading and what its own job needs, whatever a mail says (`hermes-plugin/fence.py`). `look` is a
 * person's own, which only their yes sets up (`looks.start`).
 */
export const routineJobSchema = z.enum([
  "look",
  "mail-important",
  "mail-answers",
  "mail-follow-up",
  "mail-sort",
  "meeting-page",
]);
export type RoutineJob = z.infer<typeof routineJobSchema>;

/** A web page a routine watches: its Bot wakes only for a run that finds the page changed. */
export const routineWatchSchema = z.url({ protocol: /^https?$/ }).max(2000);

/** The group a routine's results also go to. */
export const routineGroupSchema = z.string().regex(GROUP_ID_PATTERN);

export const routineSchema = z.object({
  id: routineIdSchema,
  botId: botIdSchema,
  /** The name a person reads; Hermes's `[bot:<name>]` tag is not part of it. */
  name: z.string(),
  /** What the Bot is asked to do on each run. */
  instruction: z.string(),
  /** The ready job it does, whose runs only read and do that job; absent for any other routine. */
  job: routineJobSchema.optional(),
  schedule: scheduleSchema,
  /** Hermes's own words for the schedule (`30 8 * * 1-5`), for the routine's detail page only. */
  scheduleText: z.string(),
  /** The zone the schedule's clock is read in; null follows the Bot's own zone. */
  timezone: z.string().nullable(),
  /** `done`: a one-off that already ran. */
  status: z.enum(["on", "paused", "done"]),
  /** A run is in flight now. */
  running: z.boolean(),
  nextRunAt: z.number().nullable(),
  /** The newest run; `outcome` is null for a state Novogent does not name. */
  lastRun: z
    .object({
      at: z.number(),
      outcome: z.enum(["ok", "failed", "undelivered", "stopped"]).nullable(),
    })
    .nullable(),
  /**
   * The newest run failed (`run`), or ran but its result did not arrive (`delivery`). One streak
   * of failures is one value, however many runs it spans.
   */
  failing: z
    .object({
      kind: z.enum(["run", "delivery"]),
      /** When the newest failure happened. */
      at: z.number().nullable(),
      times: z.number().int().min(1),
      reason: z.string(),
    })
    .nullable(),
  /**
   * Where results go: `chat` when Hermes hands each result to the Bot (`result` is `review`), and
   * any messaging platforms besides.
   */
  delivery: z.object({ chat: z.boolean(), channels: z.array(z.string()) }),
  result: routineResultSchema,
  /**
   * The group whose people get each result too, for whoever takes part in it by name. `miss` says why
   * the newest one stayed out: the `person` the routine runs for or its `bot` left, or the group is
   * `gone` or did not take it.
   */
  group: z
    .object({ id: routineGroupSchema, miss: z.enum(["person", "bot", "gone"]).nullable() })
    .optional(),
  /**
   * The Bot that checks every result; null when only what goes wrong is checked, by the nearest Bot
   * above this one in the chart, else the main Bot.
   */
  reportsTo: botIdSchema.nullable().default(null),
  /**
   * Where the check of a run stands: a Bot looks into it (`open`), it was corrected and the next run
   * will tell (`following`), or it is left to people (`left`). Null when nothing is open.
   */
  report: z
    .object({
      status: z.enum(["open", "following", "left"]),
      by: botIdSchema,
      note: z.string().nullable(),
    })
    .nullable()
    .default(null),
  /**
   * What runs before the Bot on each run. Its output is handed to the Bot, and when its last line
   * is `{"wakeAgent": false}` the Bot is not woken. `managed` is false for a script set outside
   * Novogent, which the page shows and can only remove. `changed`: the file, or one beside it, is not
   * what an owner set any more, so it does not run until an owner sets the check again.
   */
  check: z
    .object({
      file: z.string(),
      args: z.array(z.string()),
      managed: z.boolean(),
      changed: z.boolean(),
    })
    .nullable(),
  /** Why Novogent keeps it from running now, and until what; absent while nothing does. */
  waits: routineWaitSchema.optional(),
  /** The page read before each run, whose Bot is woken only when it changed. */
  watch: z.string().nullable(),
  /**
   * Whether the Bot is woken only when something changed on the board, in files of the working folder
   * or in goals since its last completed run. What the routine's own runs did does not count.
   */
  onlyAfterChanges: z.boolean().default(false),
  /**
   * What has to come in at a connected app for the Bot to be woken; the schedule is how often it
   * looks. Null for a routine that runs by its time alone.
   */
  startsWhen: startsWhenSchema.nullable().optional(),
  /** The newest looks at that app failed. */
  startTrouble: startTroubleSchema.nullable().optional(),
  ifMissed: routineIfMissedSchema.default("run"),
  /** Whether each run reads what the last one that said something brought. */
  remembers: z.boolean().default(false),
  /** The Bot's other routine whose newest result each run reads first; it may be deleted by now. */
  startsFrom: z.string().nullable().default(null),
  createdAt: z.number().nullable(),
  /**
   * The company review this routine runs while it keeps the name Novogent gave it, so a screen
   * words it in the person's language; null for every other routine and for a renamed review.
   */
  review: z.enum(["weekly_review", "nightly_review", "morning_brief"]).nullable(),
  /** The model every run uses; null runs on the Bot's own model. */
  model: modelPickSchema.nullable(),
  /** How hard every run thinks; `auto` follows the Bot. */
  thinking: thinkingSchema,
});
export type Routine = z.infer<typeof routineSchema>;

/** Whether Hermes's scheduler is running; while it is not, no routine runs on time. */
export const schedulerSchema = z.object({ running: z.boolean() });
export type Scheduler = z.infer<typeof schedulerSchema>;

export const routineListSchema = z.object({
  routines: z.array(routineSchema),
  offline: z.array(botIdSchema),
  scheduler: schedulerSchema,
});
export type RoutineList = z.infer<typeof routineListSchema>;

/** A decision a run brought to a person; `pending` while nobody has answered it. */
export const runDecisionSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  pending: z.boolean(),
});
export type RunDecision = z.infer<typeof runDecisionSchema>;

/** One run of a routine and what came of it. `output` is the Bot's reply as written (Markdown). */
export const routineRunSchema = z.object({
  id: z.string(),
  startedAt: z.number().nullable(),
  endedAt: z.number().nullable(),
  /**
   * `quiet`: the Bot found nothing worth saying, so nothing was sent. `skipped`: its check found
   * nothing new, so the Bot was not woken. `missed`: no run started when it was due. `stopped`:
   * somebody or Hermes ended it on its way. `cut`: it used up its steps, and its output is how far
   * it came. `undelivered`: it has a result, which did not arrive everywhere it goes. `unchecked`:
   * the Bot found nothing to say, but could not read `source`.
   */
  outcome: z.enum([
    "running",
    "ok",
    "quiet",
    "skipped",
    "failed",
    "missed",
    "stopped",
    "cut",
    "undelivered",
    "unchecked",
    "unknown",
  ]),
  /** The connection an `unchecked` run could not read, as Hermes names it; empty for the web. */
  source: z.string().optional(),
  /** When a run that started 15 minutes or more late was due; for a missed one, its first time. */
  dueAt: z.number().optional(),
  /** How many times in a row passed without a run; only for a missed one. */
  times: z.number().int().min(1).optional(),
  output: z.string().nullable(),
  /** Where the files its `::preview` lines name are read, by the name in the line. */
  previews: z.array(previewRefSchema).optional(),
  reason: z.string().nullable(),
  /**
   * Decisions the run's Bot brought to a person while the run went on (an escalation, a held
   * draft, a review or a takeover request), oldest first.
   */
  decisions: z.array(runDecisionSchema).default([]),
});
export type RoutineRun = z.infer<typeof routineRunSchema>;

/** A run in a list of several routines' runs, with the routine it belongs to. */
export const listedRunSchema = routineRunSchema.extend({
  botId: botIdSchema,
  routineId: routineIdSchema,
  /** The routine's name as a person reads it. */
  routine: z.string(),
  result: routineResultSchema,
  /** Why this newest result stayed out of the routine's group; absent when it did not. */
  groupMiss: z.enum(["person", "bot", "gone"]).optional(),
});
export type ListedRun = z.infer<typeof listedRunSchema>;

export const recentRunsInputSchema = z.object({
  /** One Bot's runs; every Bot's when omitted. */
  botId: botIdSchema.optional(),
  /** Only runs that started or ended at or after this instant, in milliseconds since the epoch. */
  since: z.number().int().nonnegative().optional(),
  limit: z.number().int().min(1).max(300).default(150),
});
export type RecentRunsInput = z.input<typeof recentRunsInputSchema>;

/** A field of a ready-made routine that the person fills in, besides its time and days. */
export const presetFieldSchema = z.object({
  name: z.string(),
  kind: z.enum(["text", "choice"]),
  /** Hermes's own words, shown only for a field Novogent has no words of its own for. */
  label: z.string(),
  help: z.string(),
  default: z.string(),
  options: z.array(z.string()),
  optional: z.boolean(),
});
export type PresetField = z.infer<typeof presetFieldSchema>;

/** A ready-made routine from Hermes's catalog, which writes the Bot's instructions itself. */
export const presetSchema = z.object({
  key: z.string(),
  title: z.string(),
  description: z.string(),
  fields: z.array(presetFieldSchema),
  /** The default time of day; null when Hermes fixes the rhythm and there is no time to pick. */
  time: z.object({ hour: z.number().int(), minute: z.number().int() }).nullable(),
  /** Which days the person picks: any set, or one day for a weekly routine. */
  days: z.enum(["any", "one"]),
  defaultDays: z.array(weekdaySchema),
});
export type Preset = z.infer<typeof presetSchema>;

/** What the new-routine sheet offers for one Bot. */
export const routineChoicesSchema = z.object({
  presets: z.array(presetSchema),
  /** Connected messaging platforms that can carry results too. */
  channels: z.array(z.object({ id: channelIdSchema, name: z.string() })),
  /** The groups the caller and the Bot are both in, which can get results too. */
  groups: z.array(z.object({ id: routineGroupSchema, name: z.string() })),
  /** Whether the Bot can review results in the caller's chat: Hermes delivers to the Bot Chat alone. */
  review: z.boolean(),
});
export type RoutineChoices = z.infer<typeof routineChoicesSchema>;

export const routineRefSchema = z.object({ botId: botIdSchema, routineId: routineIdSchema });

export const createRoutineInputSchema = z.object({
  botId: botIdSchema,
  name: routineNameSchema,
  when: whenSchema,
  /** The zone the time is read in; the company's without one. */
  timezone: timezoneSchema.optional(),
  channels: z.array(channelIdSchema).max(8).default([]),
  /**
   * A group the caller and the Bot are both in, which gets each result too. Only the Bots the result
   * mentions there answer it. A failure never goes there.
   */
  groupId: routineGroupSchema.optional(),
  result: routineResultSchema.default("card"),
  /** Read this page first, and wake the Bot only when it changed since the last run. */
  watch: routineWatchSchema.optional(),
  /**
   * Wake the Bot only when something changed on the board, in files or in goals since the last
   * completed run: for a review or a summary of the company's own work. Its own work does not count.
   * It takes the place of a check and goes with no `watch`, nor with a routine that runs once.
   */
  onlyAfterChanges: z.boolean().optional(),
  /**
   * Wake the Bot only when something new came in at an app it is connected to: new mail, a calendar
   * event, a table row or an item of a list. `when` is then how often it looks, every 10 minutes for
   * most. What is there when it is set counts as seen. `routines.previewStart` tells what the last
   * week would have started. It goes with no `watch` or `onlyAfterChanges`, nor with one run.
   */
  startsWhen: startsWhenSchema.optional(),
  /** `run` without one, so that a reminder comes late rather than never. */
  ifMissed: routineIfMissedSchema.optional(),
  /**
   * Whether each run reads the last report, so it can say only what is new. On without one for a
   * routine that repeats and waits for no page or app; one that runs once has no last report.
   */
  remembers: z.boolean().optional(),
  /** Another routine of the same Bot whose newest result each run reads first. */
  startsFrom: routineIdSchema.optional(),
  /**
   * The ready job this is, with its instruction in `from`. Its runs then read and do that job alone:
   * they send nothing, open no address and run no command. It stays so whoever edits it.
   */
  job: routineJobSchema.exclude(["look"]).optional(),
  /** For the person setting it up; everyone else keeps their own choice. */
  notify: routineNotifySchema.default("needs"),
  from: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("preset"),
      key: z.string().regex(/^[\w:.-]{1,80}$/),
      values: z.record(z.string().regex(/^\w{1,40}$/), z.string().trim().max(500)).default({}),
    }),
    z.object({ kind: z.literal("own"), instruction: instructionSchema }),
  ]),
});
export type CreateRoutineInput = z.input<typeof createRoutineInputSchema>;

export const updateRoutineInputSchema = routineRefSchema.extend({
  name: routineNameSchema.optional(),
  instruction: instructionSchema.optional(),
  when: whenSchema.optional(),
  timezone: timezoneSchema.optional(),
  channels: z.array(channelIdSchema).max(8).optional(),
  /** The group that gets each result too, as in `create`; null for none. */
  groupId: routineGroupSchema.nullable().optional(),
  result: routineResultSchema.optional(),
  /** null runs it on the Bot's own model again. */
  model: modelPickSchema.nullable().optional(),
  thinking: thinkingSchema.optional(),
  /** The page whose change wakes the Bot; null watches none, so every run wakes it. */
  watch: routineWatchSchema.nullable().optional(),
  /** Wake the Bot only when something changed here since the last completed run, as in `create`. */
  onlyAfterChanges: z.boolean().optional(),
  /** What has to come in for the Bot to be woken, as in `create`; null runs it by its time alone. */
  startsWhen: startsWhenSchema.nullable().optional(),
  ifMissed: routineIfMissedSchema.optional(),
  /** Whether each run reads the last report, so it can say only what is new. */
  remembers: z.boolean().optional(),
  /** Another routine of the same Bot whose newest result each run reads first; null for none. */
  startsFrom: routineIdSchema.nullable().optional(),
  /** null removes the check, so every run wakes the Bot; `routines.setCheck` sets one. */
  check: z.null().optional(),
});
export type UpdateRoutineInput = z.input<typeof updateRoutineInputSchema>;

export const setReportsToInputSchema = routineRefSchema.extend({
  to: botIdSchema.nullable(),
});

export const settleReportInputSchema = routineRefSchema.extend({
  verdict: reportVerdictSchema,
  /** What was found and done. The next check of this routine reads it. */
  note: z.string().trim().min(1).max(2000),
});

/** A check runs on the server itself, outside the Bot's own place for commands: an owner's to set. */
export const setRoutineCheckInputSchema = routineRefSchema.extend({ check: routineCheckSchema });
export type SetRoutineCheckInput = z.input<typeof setRoutineCheckInputSchema>;

/** How the service that calls a routine's webhook signs it; Hermes refuses any other signature. */
export const hookSignerSchema = z.enum(["standard", "github", "gitlab", "linear"]);
export type HookSigner = z.infer<typeof hookSignerSchema>;

/**
 * Hermes's webhook listener: answering, starting, waiting for messaging to restart (Hermes does not
 * restart it while a Bot is busy), or never turned on.
 */
export const hookListenerSchema = z.enum(["listening", "starting", "waiting", "off"]);

/** The most conditions on a call, and the most words one of them lists. */
export const HOOK_RULES_MAX = 10;
export const HOOK_VALUES_MAX = 10;
/** The most runs a routine's calls or events may start within an hour. */
export const RUNS_PER_HOUR_MAX = 1800;
export const runsPerHourSchema = z.int().min(1).max(RUNS_PER_HOUR_MAX);

/** One condition on a call. `has`: one of the values is in it; `is`: it is one; `not`: none is in it. */
export const hookRuleSchema = z.object({
  /** The field's path in the call, such as `issue.title`; without one, anywhere in the call. */
  field: z
    .string()
    .trim()
    .regex(/^[\w-]{1,64}(?:\.[\w-]{1,64}){0,9}$/)
    .optional(),
  test: z.enum(["has", "is", "not"]),
  values: z.array(z.string().trim().min(1).max(200)).min(1).max(HOOK_VALUES_MAX),
});
export type HookRule = z.infer<typeof hookRuleSchema>;

/** A routine's webhook: a web address another service calls to start the routine. */
export const routineHookSchema = z.object({
  hook: z
    .object({
      on: z.boolean(),
      signer: hookSignerSchema,
      /** Event types the routine starts for; empty starts it for every call. */
      events: z.array(z.string()),
      /** What a call has to hold to start the routine, all of them. */
      rules: z.array(hookRuleSchema),
      /** The most runs its calls start within an hour; a later call starts nothing. */
      perHour: runsPerHourSchema,
      /** The address's path on this server; a client puts its own server address in front. */
      path: z.string(),
    })
    .nullable(),
  listener: hookListenerSchema,
});
export type RoutineHook = z.infer<typeof routineHookSchema>;

/** An event type as GitHub, GitLab and Linear name them (`pull_request`, `Issue Hook`, `Issue`). */
export const hookEventSchema = z
  .string()
  .trim()
  .regex(/^[\w .:-]{1,64}$/);

export const saveHookInputSchema = routineRefSchema.extend({
  signer: hookSignerSchema,
  events: z.array(hookEventSchema).max(20).default([]),
  /** What a call has to hold, every one of them; left out, the conditions stay as they are. */
  rules: z.array(hookRuleSchema).max(HOOK_RULES_MAX).optional(),
  /** The most runs an hour, 30 for a new webhook; left out, it stays as it is. */
  perHour: runsPerHourSchema.optional(),
  /**
   * The secret the calling service made (Linear and Standard Webhooks services make their own,
   * `whsec_…` included). Without it a new webhook, or `newSecret`, gets one made here.
   */
  secret: secret(
    z
      .string()
      .trim()
      .regex(/^[\x21-\x7e]{16,256}$/),
  ).optional(),
  newSecret: z.boolean().default(false),
});
export type SaveHookInput = z.input<typeof saveHookInputSchema>;

/** The object in a pasted JSON text, or null when it is none. */
export function sampleOf(text: string): Record<string, unknown> | null {
  try {
    return z.record(z.string(), z.unknown()).safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

export const tryHookInputSchema = routineRefSchema.extend({
  /** Which event the trial call is; a webhook that takes only some events ignores the others. */
  event: hookEventSchema.default("test"),
  /** What the service would send: a JSON object. */
  sample: z
    .string()
    .max(100_000)
    .refine((text) => sampleOf(text) !== null),
});
/**
 * `off`: Hermes does not listen yet or the webhook is off, so nothing was sent. `ignored`: not for
 * this event. `skipped`: the call misses a condition. `limited`: the hour already had its most runs.
 */
export const hookTrialSchema = z.enum(["started", "ignored", "skipped", "limited", "off"]);
export const hookTriedSchema = z.object({
  trial: hookTrialSchema,
  /** The condition a `skipped` call missed. */
  rule: hookRuleSchema.nullable(),
});

/**
 * What became of one event that could start a routine, a webhook's call or something a routine
 * looks for, without a word of what it held.
 */
export const routineCallSchema = z.object({
  id: z.string(),
  at: z.number(),
  /** The kind of event, as the service names it. */
  event: z.string().nullable(),
  /** What the routine looks for at an app it is connected to; absent for a webhook's call. */
  start: z.enum(["mail", "calendar", "row", "item"]).optional(),
  /**
   * It started a run, joined one with others, did not match (`skipped`), came twice, was refused,
   * never reached Hermes, or came after the most runs of its hour (`limited`).
   */
  outcome: z.enum([
    "started",
    "joined",
    "skipped",
    "repeated",
    "refused",
    "undelivered",
    "limited",
  ]),
  /** Why it started nothing. */
  reason: z
    .enum([
      "event",
      "rule",
      "condition",
      "signature",
      "off",
      "busy",
      "form",
      "signIn",
      "unreadable",
    ])
    .nullable(),
  /** The condition it missed, as it was then. */
  rule: hookRuleSchema.nullable(),
  /** Sent from the routine's page to try it. */
  trial: z.boolean(),
  /** Equal ones in a row are told as one. */
  times: z.number(),
});
export type RoutineCall = z.infer<typeof routineCallSchema>;

export const savedHookSchema = routineHookSchema.extend({
  /** A secret made here, shown this once; null when none was made. */
  secret: secret(z.string().nullable()),
});
