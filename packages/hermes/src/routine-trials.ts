import { z } from "zod";

import type { HermesApi } from "./api";
import { assertProfileName } from "./profile-name";
import {
  cronJobSchema,
  HermesRoutines,
  readsFirst,
  routineName,
  RoutineNotFoundError,
  TRIAL_MARK,
  trialOf,
  type CronJob,
  type CronRun,
} from "./routines";

// A trial of a routine is one run of a copy of its job, by whose name Novogent's plugin holds every
// message and every change (hermes-plugin/trial.py). Hermes keeps the run's whole transcript, so
// what was held is read from there and stored nowhere else.

const text = z.string().nullish();

/** What a copy takes over besides the fields every routine shows. */
const sourceSchema = cronJobSchema.extend({
  base_url: text,
  skills: z.array(z.string()).nullish(),
  enabled_toolsets: z.array(z.string()).nullish(),
});

/** The first words of the plugin's answers, by which a held call is known in the transcript. */
export const ANSWERS = {
  send: "Held in the trial: this message was not sent.",
  change: "Held in the trial: this changed nothing.",
  untried: "Not tried in the trial:",
} as const;
type Kind = keyof typeof ANSWERS;
const KINDS: readonly Kind[] = ["send", "change", "untried"];

// The copy runs only when it is told to. A run started by hand leaves its own far time as it is.
const NEVER_MS = 10 * 365 * 24 * 60 * 60_000;
/** A trial nobody closed is deleted by the next one of its Bot after this long. */
const KEPT_MS = 24 * 60 * 60_000;
/** A run Hermes accepted shows as live within this time, or it never began. */
const BEGINS_MS = 2 * 60_000;
const HELD_MAX = 50;
const MESSAGES = 500;

export interface HeldCall {
  kind: "send" | "change";
  tool: string;
  args: Record<string, unknown>;
}

export interface TrialReading {
  id: string;
  running: boolean;
  startedAt: number | null;
  /** Runs that ended; a routine that reads its last report is tried twice. */
  runs: number;
  twice: boolean;
  output: string | null;
  /** Why the run failed, in Hermes's words; null for one that did not, empty when it gave none. */
  failed: string | null;
  held: HeldCall[];
  /** The tools a trial does not run. */
  untried: string[];
}

const record = z.record(z.string(), z.unknown());
const callSchema = z.object({
  id: z.string(),
  function: z.object({ name: z.string(), arguments: z.union([z.string(), record]).nullish() }),
});
const messagesSchema = z.object({
  messages: z.array(
    z.object({
      role: z.string(),
      content: z.unknown().optional(),
      tool_call_id: text,
      tool_calls: z.unknown().optional(),
    }),
  ),
});
const batchSchema = z.object({
  calls: z.array(z.object({ name: z.string(), arguments: record.nullish() })),
});
const answeredSchema = z.object({
  error: z.union([z.string(), z.object({ message: z.string() })]),
});
const entrySchema = answeredSchema.extend({ index: z.number() });

const json = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

/**
 * A tool's answer as Hermes stores it. The answer of a connection or the browser, a refused one too,
 * sits in a block that marks it as outside text, and Hermes may add notes below any answer.
 */
const answerIn = (content: string): unknown => {
  const inside = content.replace(/^<untrusted_tool_result [^\n]*\n[^\n]*\n\n/, "");
  const end = inside.lastIndexOf("\n</untrusted_tool_result>");
  const body = end < 0 ? inside : inside.slice(0, end);
  return json(body) ?? json(body.split("\n", 1)[0] ?? "");
};

const kindOf = (value: unknown): Kind | null => {
  const answer = answeredSchema.safeParse(value).data?.error;
  const words = typeof answer === "string" ? answer : answer?.message;
  return KINDS.find((kind) => words?.startsWith(ANSWERS[kind])) ?? null;
};

/** The answers of a call that carried several, by the place of each. */
function entriesOf(value: unknown): z.infer<typeof entrySchema>[] {
  const entry = entrySchema.safeParse(value);
  if (entry.success) return [entry.data];
  return typeof value === "object" && value !== null ? Object.values(value).flatMap(entriesOf) : [];
}

/** The calls of a run that its trial answered itself, each once however often the Bot tried it. */
export function heldCalls(
  messages: z.infer<typeof messagesSchema>["messages"],
): { kind: Kind; tool: string; args: Record<string, unknown> }[] {
  const answers = new Map(
    messages
      .filter(({ role, tool_call_id }) => role === "tool" && tool_call_id)
      .map(({ tool_call_id, content }) => [
        tool_call_id,
        typeof content === "string" ? answerIn(content) : null,
      ]),
  );
  const held = new Map<string, { kind: Kind; tool: string; args: Record<string, unknown> }>();
  const keep = (kind: Kind | null, tool: string, args: Record<string, unknown>) => {
    if (kind) held.set(JSON.stringify([kind, tool, args]), { kind, tool, args });
  };
  for (const { role, tool_calls } of messages) {
    if (role !== "assistant") continue;
    for (const each of z
      .array(callSchema)
      .catch([])
      .parse(tool_calls ?? [])) {
      const { name, arguments: raw } = each.function;
      const args = record.catch({}).parse(typeof raw === "string" ? json(raw) : (raw ?? {}));
      const answer = answers.get(each.id);
      const calls = name === "tool_call" ? batchSchema.safeParse(args).data?.calls : undefined;
      const [only] = calls ?? [];
      if (!calls || !only) keep(kindOf(answer), name, args);
      else if (kindOf(answer)) keep(kindOf(answer), only.name, only.arguments ?? {});
      else
        for (const entry of entriesOf(answer)) {
          const call = calls[entry.index];
          if (call) keep(kindOf(entry), call.name, call.arguments ?? {});
        }
    }
  }
  return [...held.values()];
}

/**
 * Hermes counts a run as failed when every call in it was refused, and a trial refuses what it holds:
 * a run whose turn ended with a reply and a held call did its work.
 */
export const failureOf = (
  run: Pick<CronRun, "turnError" | "outcome" | "output">,
  held: boolean,
): string | null => {
  if (run.turnError !== null) return run.turnError;
  if (held && run.outcome === "failed" && run.output) return null;
  return run.outcome === "failed" || run.outcome === "cancelled" ? "" : null;
};

/** The trials of a Bot's routines. Every other reader of its jobs sees none of them. */
export class HermesTrials {
  private readonly routines: HermesRoutines;

  constructor(private readonly api: HermesApi) {
    this.routines = new HermesRoutines(api);
  }

  /** Copies the routine to a job that waits for {@link run}, in place of an earlier trial of it. */
  async prepare(profile: string, routineId: string, now = Date.now()): Promise<{ id: string }> {
    assertProfileName(profile);
    const jobs = (
      await this.api.request("GET", "/api/cron/jobs", {
        query: { profile },
        schema: z.array(sourceSchema),
      })
    ).filter((job) => job.profile === profile);
    const source = jobs.find((job) => job.id === routineId && trialOf(job) === null);
    if (!source) throw new RoutineNotFoundError(`No routine ${routineId} for ${profile}`);
    for (const job of jobs) {
      const of = trialOf(job);
      const old = now - Date.parse(job.created_at ?? "") > KEPT_MS;
      if (of !== null && (of === routineId || old)) await this.drop(profile, job.id);
    }
    const reads = readsFirst(source);
    const there = new Set(jobs.map(({ id }) => id));
    const pinned = Object.fromEntries(
      (
        [
          "timezone",
          "model",
          "provider",
          "base_url",
          "workdir",
          "skills",
          "enabled_toolsets",
        ] as const
      ).flatMap((key) => (source[key] ? [[key, source[key]]] : [])),
    );
    const created = await this.api.request("POST", "/api/cron/jobs", {
      profile,
      body: {
        ...pinned,
        name: `${TRIAL_MARK}${routineId}] ${routineName(source)}`,
        prompt: source.prompt ?? "",
        schedule: new Date(now + NEVER_MS).toISOString().replace(/\.\d{3}Z$/, "+00:00"),
        deliver: "local",
        catch_up: false,
        context_from: [
          ...(reads.own ? [routineId] : []),
          ...reads.others.filter((id) => there.has(id)),
        ],
      },
      schema: cronJobSchema,
    });
    if (created.profile !== profile) throw new RoutineNotFoundError();
    if (source.reasoning_effort)
      await this.change(profile, created.id, { reasoning_effort: source.reasoning_effort });
    return { id: created.id };
  }

  /** Starts the prepared trial. */
  async run(profile: string, routineId: string): Promise<void> {
    const job = await this.find(profile, routineId);
    if (!job) throw new RoutineNotFoundError();
    await this.routines.fire(profile, job.id);
  }

  /**
   * How the trial stands; null when the routine has none. A routine that reads its last report is
   * run once more after a good first run, with that one's result as its last report.
   */
  async read(profile: string, routineId: string, now = Date.now()): Promise<TrialReading | null> {
    const job = await this.find(profile, routineId);
    if (!job) return null;
    const { own, others } = readsFirst(job);
    // The copy names the routine itself until its own first result takes that place.
    const twice = own || others.includes(routineId);
    const runs = await this.routines.recentRuns(job, 2);
    const ended = runs.filter((run) => !run.running && run.endedAt !== null);
    const [newest] = ended;
    let running = Boolean(job.live_execution) || ended.length < runs.length;
    if (!running && !newest) running = now - Date.parse(job.created_at ?? "") < BEGINS_MS;
    const read = !running && newest ? await this.heldIn(profile, newest.id) : [];
    const failed = newest ? failureOf(newest, read.length > 0) : "";
    if (!running && newest && twice && failed === null && ended.length === 1) {
      if (!own) {
        await this.change(profile, job.id, {
          context_from: ["self", ...others.filter((id) => id !== routineId)],
        });
        await this.routines.fire(profile, job.id);
        running = true;
      } else running = now - (newest.endedAt ?? 0) * 1000 < BEGINS_MS;
    }
    const done = !running && newest !== undefined;
    const calls = done ? read : [];
    return {
      id: job.id,
      running,
      startedAt: ended.at(-1)?.startedAt ?? runs.at(-1)?.startedAt ?? null,
      runs: ended.length,
      twice,
      output: done ? newest.output : null,
      failed: running ? null : failed,
      held: calls
        .flatMap((call) => (call.kind === "untried" ? [] : [{ ...call, kind: call.kind }]))
        .slice(0, HELD_MAX),
      untried: [...new Set(calls.filter(({ kind }) => kind === "untried").map(({ tool }) => tool))],
    };
  }

  /** Stops the routine's trial and deletes it; its id, or null when there was none. */
  async end(profile: string, routineId: string): Promise<string | null> {
    const job = await this.find(profile, routineId);
    if (job) await this.drop(profile, job.id);
    return job?.id ?? null;
  }

  private async find(profile: string, routineId: string): Promise<CronJob | null> {
    const jobs = await this.routines.everyJob(profile);
    return jobs.find((job) => trialOf(job) === routineId) ?? null;
  }

  private async drop(profile: string, id: string): Promise<void> {
    await this.routines.cancelRun(profile, id).catch(() => false);
    await this.api.request("DELETE", `/api/cron/jobs/${encodeURIComponent(id)}`, {
      profile,
      schema: z.unknown(),
    });
  }

  private change(profile: string, id: string, updates: Record<string, unknown>) {
    return this.api.request("PUT", `/api/cron/jobs/${encodeURIComponent(id)}`, {
      profile,
      body: { updates },
      schema: cronJobSchema,
    });
  }

  private async heldIn(profile: string, session: string) {
    const { messages } = await this.api.request(
      "GET",
      `/api/sessions/${encodeURIComponent(session)}/messages`,
      {
        profile,
        query: { order: "latest", limit: MESSAGES, include_compacted: true },
        schema: messagesSchema,
      },
    );
    return heldCalls(messages);
  }
}
