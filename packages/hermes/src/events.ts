import { z } from "zod";

import { approvalKind, type ApprovalKind } from "./asks";
import { readConnectionOperation, type ConnectionOperation } from "./connectors";
import type { RawGatewayEvent } from "./gateway-module";
import { goalContractSchema, toGoalTerms, type GoalTerms } from "./goal";
import { cacheOf, pendingAdmissionSchema, readPending, type PendingAdmissions } from "./schemas";
import { readInlineDiff, type FileChanges } from "./changes";
import { turnFailure, type TurnFailure } from "./turn-failure";

/** A short, size-capped copy of a tool call's arguments: enough to describe the step. */
export type ToolArgs = Record<string, string | number | boolean | null>;

export type HelperPhase = "requested" | "start" | "progress" | "tool" | "thinking" | "complete";

export interface HelperUpdate {
  phase: HelperPhase;
  id: string;
  goal: string;
  /** The helper that sent this one, when a helper has helpers of its own. */
  parent?: string;
  /** The helpers one call sent off report back together. */
  batch?: string;
  index: number;
  count: number;
  status?: "queued" | "running" | "completed" | "failed" | "error" | "timeout" | "interrupted";
  /** The tool a helper runs now, with the short detail Hermes shows for it. */
  toolName?: string;
  toolDetail?: string;
  summary?: string;
  durationS?: number;
}

/** A switch to a backup model: from which model to which, and why where Hermes's label is known. */
export interface FallbackSwitch {
  usual: string;
  model: string;
  reason?: "limit" | "signIn";
}

/** What a person answered to a clarify call, read from its tool result. */
export interface ClarifyOutcome {
  /** `submitted`, `cancelled`, `timed_out` or `undelivered`. */
  outcome: string;
  answers: { question: string; answer: string | null }[];
}

export interface TodoItem {
  id: string;
  text: string;
  status: "pending" | "in_progress" | "completed" | "cancelled";
}

export interface GoalState {
  title: string;
  status: string;
  turnsUsed: number;
  maxTurns: number;
  pausedReason?: string;
  terms: GoalTerms;
  /** What the last check of the goal said, once one ran. */
  check?: { met: boolean; reason: string };
}

/**
 * A task Hermes runs again and again in the Bot Chat (`/loop`): on a fixed interval, or at a pace
 * the Bot sets from what changed since its last run.
 */
export interface LoopState {
  prompt: string;
  /** `active`, `paused` or `done`. */
  status: string;
  /** Seconds between runs; null when the Bot sets its own pace. */
  intervalSeconds: number | null;
  runs: number;
  /** The runs it stops after (`--times`); 0 when the person set none. */
  times: number;
  /** A condition Hermes judges after each run and stops the loop on; empty for none. */
  until: string;
  /** Unix seconds of the next run; null when none is due. */
  nextRunAt: number | null;
  /** Due, but held while the chat's goal is working. */
  heldByGoal: boolean;
}

/** What a Bot Chat keeps working on by itself: its goal and its loop. */
export interface ControlState {
  goal: GoalState | null;
  loop: LoopState | null;
}

/** A Hermes prompt that waits on a person: an approval or a question, from the event stream. */
export interface PromptEvent {
  kind: "approval" | "clarify";
  promptId: string;
  generation: number;
  choices: string[];
  command?: string;
  /** What an approval is about; a command when absent. */
  approvalKind?: ApprovalKind;
  description?: string;
  question?: string;
  multiSelect?: boolean;
  /** How long Hermes waits for the answer, in seconds. */
  timeoutS?: number;
}

/** A gateway notification, reduced to what Novogent uses. Unknown types are dropped. */
export type HermesEvent =
  /** `origin` names a turn Hermes started itself, such as `async_delegation_complete`. */
  | { type: "turn.start"; sessionId: string; origin?: string }
  | { type: "text.delta"; sessionId: string; text: string }
  /** The current text segment is sealed; the next delta starts a new one. */
  | { type: "text.break"; sessionId: string }
  | { type: "reasoning.delta"; sessionId: string; text: string }
  | { type: "reasoning.full"; sessionId: string; text: string }
  /** Hermes waits before it asks the model again (a usage limit, a busy provider). */
  | {
      type: "wait";
      sessionId: string;
      seconds: number;
      reason: "limit" | "busy";
      resetsIn?: string;
    }
  | { type: "tool.generating"; sessionId: string; name: string }
  | {
      type: "tool.start";
      sessionId: string;
      toolId: string;
      name: string;
      context?: string;
      args?: ToolArgs;
      label?: string;
      app?: string;
    }
  | { type: "tool.progress"; sessionId: string; toolId: string; message?: string; percent?: number }
  /** What a finished call returned holds text that may try to instruct the Bot. */
  | { type: "tool.risk"; sessionId: string; toolId: string }
  | {
      type: "tool.complete";
      sessionId: string;
      toolId: string;
      name: string;
      ok: boolean;
      summary?: string;
      error?: string;
      durationS?: number;
      imagePath?: string;
      clarify?: ClarifyOutcome;
      /** Hermes's note when the call needed a person's approval. */
      approval?: string;
      /**
       * The decision an `escalate` or `ask_to_take_over` call of Novogent's plugin recorded, or the
       * draft a held send did.
       */
      decision?: string;
      /** The files a file edit changed, from Hermes's diff preview. */
      changes?: FileChanges;
      /** Hermes did not run it: the turn had made this same call so often already. */
      repeated?: number;
      /** Held once: it names something the Bot has not read, which it looks up again. */
      looksAgain?: boolean;
    }
  | { type: "todo"; sessionId: string; items: TodoItem[]; revision: number }
  | ({ type: "helper"; sessionId: string } & HelperUpdate)
  | { type: "status"; sessionId: string; kind: string; text: string }
  /** The model asked did not answer, so a backup model writes the reply instead. */
  | ({ type: "fallback"; sessionId: string } & FallbackSwitch)
  | {
      type: "turn.complete";
      sessionId: string;
      text: string;
      status: "complete" | "error" | "interrupted";
      error?: string;
      /** The cause Hermes named for a failed turn. */
      failure?: TurnFailure;
      recoverable?: boolean;
      warning?: string;
      userRowId?: number;
      assistantRowId?: number;
      contextPercent?: number;
      costUsd?: number;
      /** The admission the turn ran; a queued one taken back also ends with its own `turn.complete`. */
      admissionId?: string;
      outcome?: string;
    }
  | { type: "session.title"; sessionId: string; title: string }
  | {
      type: "session.info";
      sessionId: string;
      model?: string;
      effort?: string;
      askFirst?: boolean;
      running?: boolean;
      /** Present when Hermes sent the session's pending list. */
      pending?: PendingAdmissions;
    }
  | {
      type: "session.usage";
      sessionId: string;
      contextPercent?: number;
      contextUsed?: number;
      contextMax?: number;
      costUsd?: number;
      /** How fast the model writes, in output tokens a second. */
      tokensPerSecond?: number;
      /** The share of the prompt the model read from its cache, over the session. */
      cacheHitPercent?: number;
      /** When the cached prompt goes cold, epoch milliseconds; a past moment means it is cold. */
      cacheWarmUntil?: number;
      model?: string;
      /** The backup model that writes now; null while the Bot's own model does. */
      fallbackModel?: string | null;
    }
  | ({ type: "control"; sessionId: string } & ControlState)
  | { type: "session.reclaimed"; sessionId: string }
  | {
      type: "reaction";
      sessionId: string;
      rowId: number;
      role: string;
      reactions: { emoji: string; author: string }[];
    }
  | { type: "vibe"; sessionId: string; kind: string }
  | { type: "aside"; sessionId: string; taskId: string; text: string; question?: string }
  | { type: "background"; sessionId: string; taskId: string; text: string }
  /** Hermes's background review saved a memory or changed a skill after a turn, in its words. */
  | { type: "learned"; sessionId: string; text: string }
  | { type: "link"; sessionId: string; url: string; label?: string }
  | { type: "notice"; sessionId?: string; key: string; text: string; level: string; ttlMs?: number }
  | { type: "notice.clear"; sessionId?: string; key: string }
  | ({ type: "prompt.open"; sessionId: string } & PromptEvent)
  | { type: "prompt.settled"; sessionId: string; promptId: string }
  | { type: "approvals.cancelled"; sessionId: string; requestIds: string[] }
  | { type: "request.cancel"; requestId: string; reason: string }
  | {
      type: "changed";
      what: "sessions" | "cron" | "groups" | "pairing" | "platforms" | "skills";
      /** For groups: the rooms that moved; absent when every room should re-read. */
      roomIds?: string[];
    }
  /** A connection the Bot opened in its chat (its card), as its newest frame. */
  | { type: "connection"; sessionId: string; operation: ConnectionOperation }
  | { type: "error"; sessionId?: string; message: string };

const MAX_ARG_TEXT = 400;
const MAX_ARGS = 16;

const madeRoutine = z.object({
  action: z.literal("routines.create"),
  input: z.object({ name: z.string() }),
});
const endedLesson = z.object({
  action: z.literal("lessons.finish"),
  input: z.object({ lesson: z.string() }),
});

/**
 * Keeps a call's scalar arguments, cut to a readable length; nested values are left out. The input
 * of a Novogent action is nested, and of it only the name of a routine the Bot made and the id of a
 * lesson it ended stay, for what the chat shows.
 */
export function shortArgs(tool: string, args: unknown): ToolArgs | undefined {
  if (!args || typeof args !== "object" || Array.isArray(args)) return undefined;
  const out: ToolArgs = {};
  let count = 0;
  for (const [key, value] of Object.entries(args as Record<string, unknown>)) {
    if (count >= MAX_ARGS) break;
    if (typeof value === "string") {
      out[key] = value.length > MAX_ARG_TEXT ? `${value.slice(0, MAX_ARG_TEXT)}…` : value;
    } else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      out[key] = value;
    } else if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
      const joined = value.join(", ");
      out[key] = joined.length > MAX_ARG_TEXT ? `${joined.slice(0, MAX_ARG_TEXT)}…` : joined;
    } else {
      continue;
    }
    count += 1;
  }
  const routine = tool === "run_novogent_action" ? madeRoutine.safeParse(args) : null;
  if (routine?.success) out.name = routine.data.input.name.slice(0, MAX_ARG_TEXT);
  const lesson = tool === "run_novogent_action" ? endedLesson.safeParse(args) : null;
  if (lesson?.success) out.lesson = lesson.data.input.lesson.slice(0, MAX_ARG_TEXT);
  return count > 0 ? out : undefined;
}

const nullishString = z.string().nullish();
const textPayload = z.object({ text: z.string().nullish() });
const labelSchema = z.object({
  kind: z.string().nullish(),
  app: z.string().nullish(),
  text: z.string().nullish(),
});

const toolStart = z.object({
  tool_id: z.string(),
  name: z.string(),
  context: nullishString,
  args: z.unknown().optional(),
  preview: nullishString,
  labels: z.array(labelSchema).nullish(),
});
const toolProgress = z.object({
  tool_id: z.string(),
  message: nullishString,
  percent: z.number().nullish(),
});
/** Hermes scans what a call brought from outside; its `findings` are left unread, as is the text. */
const toolOutputRisk = z.object({ tool_id: z.string(), risk: z.string().min(1) });
/** What Hermes answers for a call it refuses as a repeat; its limits on searches and helpers name others. */
const refusedRepeat = z.object({
  guardrail: z.object({
    code: z.enum([
      "repeated_exact_failure_steer",
      "idempotent_no_progress_steer",
      "repeated_successful_call_steer",
    ]),
    count: z.number().int().min(2),
  }),
});
/** What its file tools answer for the same search or read again; the count holds the refused call. */
const refusedLookup = z.object({
  guardrail_refusal: z.literal(true),
  already_searched: z.number().int().min(2).optional(),
  already_read: z.number().int().min(2).optional(),
});

/** How often the call was made before it was refused; null when it was not refused as a repeat. */
function repeatFrom(result: unknown): number | null {
  const said = typeof result === "string" ? safeJson(result) : result;
  const read = refusedRepeat.safeParse(said);
  if (read.success) return read.data.guardrail.count - 1;
  const lookup = refusedLookup.safeParse(said);
  const count = lookup.data?.already_searched ?? lookup.data?.already_read;
  return count === undefined ? null : count - 1;
}

const toolComplete = z.object({
  tool_id: z.string(),
  name: z.string(),
  is_error: z.boolean().nullish(),
  summary: nullishString,
  duration_s: z.number().nullish(),
  result: z.unknown().optional(),
  image_path: nullishString,
  inline_diff: nullishString,
  todos: z.array(z.unknown()).nullish(),
  revision: z.number().nullish(),
});
const todoPayload = z.object({ todos: z.array(z.unknown()), revision: z.number() });
const todoItem = z.object({
  id: z.union([z.string(), z.number()]).nullish(),
  content: z.string().nullish(),
  text: z.string().nullish(),
  status: z.string().nullish(),
});
const helperPayload = z.object({
  goal: z.string().nullish(),
  task_count: z.number().nullish(),
  task_index: z.number().nullish(),
  subagent_id: nullishString,
  delegation_id: nullishString,
  parent_id: nullishString,
  tool_name: nullishString,
  tool_preview: nullishString,
  text: nullishString,
  status: nullishString,
  summary: nullishString,
  duration_seconds: z.number().nullish(),
});
const statusPayload = z.object({ kind: z.string(), text: z.string() });
const usage = z
  .object({
    context_percent: z.number().nullish(),
    cost_usd: z.number().nullish(),
    avg_tps: z.number().nullish(),
    cache_hit_pct: z.number().nullish(),
    /** Epoch seconds; absent while Hermes cannot tell. */
    cache_warm_until: z.number().nullish(),
    model: nullishString,
  })
  .passthrough();
const clarifyResult = z.object({
  outcome: z.string(),
  responses: z.array(
    z.object({
      question: z.string(),
      user_response: z.union([z.string(), z.array(z.string())]).nullish(),
    }),
  ),
});
const approvalNote = z.object({ approval: z.string() });
/** Hermes's own words in place of a reply, for a turn stopped before it began; `status` says so. */
const STOPPED_BEFORE_START = "Stopped before this turn started. Your message was not processed.";
const turnStart = z.object({ display_kind: nullishString });
const turnComplete = z.object({
  text: z.unknown().optional(),
  content: z.unknown().optional(),
  status: z.enum(["complete", "error", "interrupted"]).nullish(),
  error: nullishString,
  failure_reason: nullishString,
  error_surface: z.unknown().optional(),
  recoverable: z.boolean().nullish(),
  warning: nullishString,
  usage: usage.nullish(),
  persisted_turn: z
    .object({
      user_row_id: z.number().nullish(),
      final_assistant_row_id: z.number().nullish(),
    })
    .nullish(),
  admission_id: nullishString,
  outcome: nullishString,
});
const titlePayload = z.object({ title: z.string() });
const infoPayload = z.object({
  model: nullishString,
  reasoning_effort: nullishString,
  yolo: z.boolean().nullish(),
  running: z.boolean().nullish(),
  pending: z.array(pendingAdmissionSchema).nullish(),
});
const usagePayload = z.object({
  usage: usage
    .extend({ context_used: z.number().nullish(), context_max: z.number().nullish() })
    .nullish(),
  context_tokens: z.number().nullish(),
  context_length: z.number().nullish(),
  model: nullishString,
  fallback_model: nullishString,
});
/** `session.control.read`'s and `session.control.update`'s `control` object. */
export const controlSchema = z.object({
  goal: z
    .object({
      title: z.string(),
      status: z.string(),
      turns_used: z.number(),
      max_turns: z.number(),
      paused_reason: nullishString,
      contract: goalContractSchema.nullish(),
      subgoals: z.array(z.string()).nullish(),
      last_verdict: nullishString,
      last_reason: nullishString,
    })
    .nullish(),
  loop: z
    .object({
      prompt: z.string(),
      status: z.string(),
      mode: z.string(),
      interval_seconds: z.number().nullish(),
      times: z.number().nullish(),
      until: nullishString,
      ticks_fired: z.number().nullish(),
      next_due_at: z.number().nullish(),
      deferred_by_goal: z.boolean().nullish(),
    })
    .nullish(),
});
const controlPayload = z.object({ control: controlSchema });

/** Hermes's control object as Novogent's goal and loop. */
export function toControl(control: z.infer<typeof controlSchema>): ControlState {
  const { goal, loop } = control;
  return {
    goal: goal
      ? {
          title: goal.title,
          status: goal.status,
          turnsUsed: goal.turns_used,
          maxTurns: goal.max_turns,
          ...(goal.paused_reason ? { pausedReason: goal.paused_reason } : {}),
          terms: toGoalTerms(goal.title, goal.contract, goal.subgoals),
          ...(goal.last_reason
            ? { check: { met: goal.last_verdict === "done", reason: goal.last_reason } }
            : {}),
        }
      : null,
    loop: loop
      ? {
          prompt: loop.prompt,
          status: loop.status,
          // A self-paced loop stores an interval of 0; its live delay is not a cadence.
          intervalSeconds:
            loop.mode === "interval" && loop.interval_seconds ? loop.interval_seconds : null,
          runs: loop.ticks_fired ?? 0,
          times: loop.times ?? 0,
          until: loop.until ?? "",
          nextRunAt: loop.next_due_at || null,
          heldByGoal: loop.deferred_by_goal ?? false,
        }
      : null,
  };
}
const reactionPayload = z.object({
  row_id: z.number(),
  role: z.string(),
  reactions: z.array(z.object({ emoji: z.string(), author: z.string() })),
});
const vibePayload = z.object({ kind: z.string() });
const sidePayload = z.object({ task_id: z.string(), text: z.string(), question: nullishString });
const previewPayload = z.object({ url: z.string(), label: z.string().optional() });
const reviewPayload = z.object({ text: z.string() });

/** Hermes's review line without its leading symbol and its "Self-improvement review:" label. */
function learnedText(text: string): string {
  const bare = text.replace(/^[^\p{L}\p{N}]+/u, "");
  const colon = bare.indexOf(": ");
  return (colon > 0 && colon < 60 ? bare.slice(colon + 2) : bare).trim();
}
const noticePayload = z.object({
  text: z.string(),
  level: z.string(),
  key: nullishString,
  id: nullishString,
  ttl_ms: z.number().nullish(),
});
const noticeClear = z.object({ key: z.string() });
const promptPayload = z.object({
  prompt_id: z.string(),
  execution_generation: z.number(),
  choices: z.array(z.string()).nullish(),
  command: nullishString,
  approval_kind: approvalKind,
  description: nullishString,
  question: nullishString,
  multi_select: z.boolean().nullish(),
  timeout_s: z.number().nullish(),
});
const settledPayload = z.object({ prompt_id: z.string() });
const connectionOwner = z.object({ owner: z.object({ type: z.string() }).nullish() });
const approvalsCancelled = z.object({ request_ids: z.array(z.string()) });
const requestCancel = z.object({ id: z.string(), reason: z.string().nullish() });
/** The rooms that moved; without `room_ids` something process-wide moved and every room re-reads. */
const groupsChanged = z.object({ room_ids: z.array(z.string()).nullish() }).passthrough();
const errorPayload = z.object({ message: z.string() });

const asText = (value: unknown) => (typeof value === "string" ? value : "");

const TODO_STATUS = new Set(["pending", "in_progress", "completed", "cancelled"]);

/** Hermes's todo snapshot as plan items; an unknown status reads as pending. */
export function toTodoItems(todos: unknown[]): TodoItem[] {
  const items: TodoItem[] = [];
  todos.forEach((todo, index) => {
    const parsed = todoItem.safeParse(todo);
    if (!parsed.success) return;
    const text = (parsed.data.content ?? parsed.data.text ?? "").trim();
    if (!text) return;
    const status = parsed.data.status ?? "pending";
    items.push({
      id: parsed.data.id != null ? String(parsed.data.id) : String(index),
      text,
      status: (TODO_STATUS.has(status) ? status : "pending") as TodoItem["status"],
    });
  });
  return items;
}

/**
 * Whether a tool result reports a failure: its error text, `undefined` for a failed status or a
 * non-zero exit without one, or `false`. A live step and a stored one are judged alike by it.
 */
export function toolFailure(raw: unknown): string | undefined | false {
  const result = typeof raw === "string" ? safeJson(raw) : raw;
  if (!result || typeof result !== "object") return false;
  const record = result as Record<string, unknown>;
  const error = typeof record.error === "string" && record.error.trim() ? record.error : undefined;
  const status = typeof record.status === "string" ? record.status : undefined;
  const exit = typeof record.exit_code === "number" ? record.exit_code : undefined;
  if (error) return error;
  if (status === "error" || status === "failed" || status === "blocked") return undefined;
  if (exit !== undefined && exit !== 0) return undefined;
  return false;
}

const HELPER_PHASES: Record<string, HelperPhase> = {
  "subagent.spawn_requested": "requested",
  "subagent.start": "start",
  "subagent.progress": "progress",
  "subagent.tool": "tool",
  "subagent.thinking": "thinking",
  "subagent.complete": "complete",
};

const HELPER_STATUS = new Set([
  "queued",
  "running",
  "completed",
  "failed",
  "error",
  "timeout",
  "interrupted",
]);

/**
 * A wait line Hermes writes while it holds a request: an hourglass sign, the reason, then
 * "retrying in 30s (attempt 1/5)". The sign is matched as any leading symbol.
 */
const WAIT_LINE = /^[^\p{L}\p{N}\s]+\s*(.*?)retrying in (\d+)s \(attempt/u;

function waitFrom(
  text: string,
): { seconds: number; reason: "limit" | "busy"; resetsIn?: string } | null {
  const match = WAIT_LINE.exec(text.trim());
  if (!match) return null;
  const resets = /resets in ([^,]+),/.exec(match[1] ?? "");
  return {
    seconds: Number(match[2]),
    reason: /limit/i.test(match[1] ?? "") ? "limit" : "busy",
    ...(resets?.[1] ? { resetsIn: resets[1].trim() } : {}),
  };
}

/**
 * The line Hermes writes when a backup model takes over: "Model fallback: a via x could not respond
 * (rate limit: the service's words); using b via y." It names both models in no other field.
 */
const FALLBACK_LINE =
  /Model fallback: (\S+) via \S+ could not respond \(([^:)]+).*\); using (\S+) via \S/su;
/** Its line for the way back, a status of the general kind; the mark on the replies just ends. */
const RESTORED_LINE = /^\W*Primary model restored: /u;
const FALLBACK_REASONS: Record<string, NonNullable<FallbackSwitch["reason"]>> = {
  "rate limit": "limit",
  "upstream model rate limit": "limit",
  "billing or quota exhausted": "limit",
  "authentication failed": "signIn",
  "authentication permanently failed": "signIn",
};

function fallbackFrom(text: string): FallbackSwitch | null {
  const [, usual, why, model] = FALLBACK_LINE.exec(text) ?? [];
  if (!usual || !why || !model) return null;
  const label = why.trim();
  const reason = Object.hasOwn(FALLBACK_REASONS, label) ? FALLBACK_REASONS[label] : undefined;
  return { usual, model, ...(reason ? { reason } : {}) };
}

const escalated = z.object({
  ok: z.literal(true),
  result: z.object({ id: z.string().min(1).max(64) }),
});

/** Novogent's plugin tools whose result names the decision record they made. */
const RECORDING_TOOLS: ReadonlySet<string> = new Set([
  "escalate",
  "ask_to_take_over",
  "ask_review",
]);

/**
 * The decision an escalation, a takeover request or a review recorded, from the result of
 * Novogent's plugin tool that made it (parsed or as text); undefined when the call was refused.
 */
function decisionFrom(result: unknown): string | undefined {
  const value = typeof result === "string" ? safeJson(result) : result;
  const p = escalated.safeParse(value);
  return p.success ? p.data.result.id : undefined;
}

/** The start of the message with which Novogent's plugin holds such a call (`sources.py`). */
const CHECK_MARK = "[Novogent check]";

/** Whether a call was held once for what the Bot has not read, from its `toolFailure`. */
export const looksAgain = (failure: string | undefined | false): boolean =>
  typeof failure === "string" && failure.startsWith(CHECK_MARK);

const DRAFT_MARK = /\[Novogent draft ([\w-]{1,64})\]/;

/** The draft a held send recorded, named in the block message Novogent's plugin returned for it. */
function draftFrom(result: unknown): string | undefined {
  const raw = typeof result === "string" ? result : JSON.stringify(result ?? null);
  return DRAFT_MARK.exec(raw)?.[1];
}

/** The answers of a clarify call (its tool result, parsed or as text), or undefined when it is not one. */
export function clarifyFrom(result: unknown): ClarifyOutcome | undefined {
  const value = typeof result === "string" ? safeJson(result) : result;
  const p = clarifyResult.safeParse(value);
  if (!p.success) return undefined;
  return {
    outcome: p.data.outcome,
    answers: p.data.responses.map((r) => ({
      question: r.question,
      answer: Array.isArray(r.user_response)
        ? r.user_response.join(", ")
        : (r.user_response ?? null),
    })),
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const CHANGED: Record<string, Extract<HermesEvent, { type: "changed" }>["what"]> = {
  "sessions.changed": "sessions",
  "cron.changed": "cron",
  "groups.changed": "groups",
  "pairing.changed": "pairing",
  "platforms.changed": "platforms",
  "skills.changed": "skills",
};

export function normalizeEvent(raw: RawGatewayEvent): HermesEvent | null {
  const sessionId = raw.session_id ?? "";
  const payload = raw.payload ?? {};

  const changed = CHANGED[raw.type];
  if (changed) {
    const room = raw.type === "groups.changed" ? groupsChanged.safeParse(payload) : null;
    return {
      type: "changed",
      what: changed,
      ...(room?.success && room.data.room_ids ? { roomIds: room.data.room_ids } : {}),
    };
  }
  const phase = HELPER_PHASES[raw.type];
  if (phase) {
    const p = helperPayload.safeParse(payload);
    if (!p.success || !sessionId) return null;
    const id = p.data.subagent_id ?? p.data.delegation_id ?? `${p.data.task_index ?? 0}`;
    return {
      type: "helper",
      sessionId,
      phase,
      id,
      goal: p.data.goal ?? "",
      ...(p.data.parent_id ? { parent: p.data.parent_id } : {}),
      ...(p.data.delegation_id ? { batch: p.data.delegation_id } : {}),
      index: p.data.task_index ?? 0,
      count: p.data.task_count ?? 1,
      ...(p.data.status && HELPER_STATUS.has(p.data.status)
        ? { status: p.data.status as NonNullable<HelperUpdate["status"]> }
        : {}),
      // Only a tool line says what a helper does; thinking and progress lines are spinner text.
      ...(phase === "tool" && p.data.tool_name ? { toolName: p.data.tool_name } : {}),
      ...(phase === "tool" && (p.data.tool_preview ?? p.data.text)
        ? { toolDetail: p.data.tool_preview ?? p.data.text ?? "" }
        : {}),
      ...(p.data.summary ? { summary: p.data.summary } : {}),
      ...(p.data.duration_seconds != null ? { durationS: p.data.duration_seconds } : {}),
    };
  }

  // Everything below belongs to a session, except notices, cancels and errors.
  switch (raw.type) {
    case "notification.show": {
      const p = noticePayload.safeParse(payload);
      if (!p.success) return null;
      return {
        type: "notice",
        ...(sessionId ? { sessionId } : {}),
        key: p.data.key ?? p.data.id ?? p.data.text,
        text: p.data.text,
        level: p.data.level,
        ...(p.data.ttl_ms != null ? { ttlMs: p.data.ttl_ms } : {}),
      };
    }
    case "notification.clear": {
      const p = noticeClear.safeParse(payload);
      return p.success
        ? { type: "notice.clear", ...(sessionId ? { sessionId } : {}), key: p.data.key }
        : null;
    }
    case "request.cancel": {
      const p = requestCancel.safeParse(payload);
      return p.success
        ? { type: "request.cancel", requestId: p.data.id, reason: p.data.reason ?? "" }
        : null;
    }
    case "error": {
      const p = errorPayload.safeParse(payload);
      return p.success
        ? { type: "error", ...(sessionId ? { sessionId } : {}), message: p.data.message }
        : null;
    }
  }
  if (!sessionId) return null;

  switch (raw.type) {
    case "message.start": {
      const p = turnStart.safeParse(payload);
      const origin = p.success ? p.data.display_kind : null;
      return { type: "turn.start", sessionId, ...(origin ? { origin } : {}) };
    }
    case "message.delta": {
      const p = textPayload.safeParse(payload);
      if (!p.success) return null;
      // A null text marks a segment boundary.
      if (p.data.text == null) return { type: "text.break", sessionId };
      return p.data.text ? { type: "text.delta", sessionId, text: p.data.text } : null;
    }
    case "message.interim":
      return { type: "text.break", sessionId };
    case "reasoning.delta": {
      const p = textPayload.safeParse(payload);
      return p.success && p.data.text
        ? { type: "reasoning.delta", sessionId, text: p.data.text }
        : null;
    }
    case "thinking.delta": {
      // Spinner text, except the wait lines Hermes writes while it holds a request.
      const p = textPayload.safeParse(payload);
      const wait = p.success && p.data.text ? waitFrom(p.data.text) : null;
      return wait ? { type: "wait", sessionId, ...wait } : null;
    }
    case "reasoning.available": {
      const p = textPayload.safeParse(payload);
      return p.success && p.data.text
        ? { type: "reasoning.full", sessionId, text: p.data.text }
        : null;
    }
    case "tool.generating": {
      const p = z.object({ name: z.string() }).safeParse(payload);
      return p.success ? { type: "tool.generating", sessionId, name: p.data.name } : null;
    }
    case "tool.start": {
      const p = toolStart.safeParse(payload);
      if (!p.success) return null;
      const label = p.data.labels?.find((each) => each.text);
      const args = shortArgs(p.data.name, p.data.args);
      return {
        type: "tool.start",
        sessionId,
        toolId: p.data.tool_id,
        name: p.data.name,
        ...(p.data.context ? { context: p.data.context } : {}),
        ...(args ? { args } : {}),
        ...(label?.text ? { label: label.text } : {}),
        ...(label?.app ? { app: label.app } : {}),
      };
    }
    case "tool.progress": {
      const p = toolProgress.safeParse(payload);
      return p.success
        ? {
            type: "tool.progress",
            sessionId,
            toolId: p.data.tool_id,
            ...(p.data.message ? { message: p.data.message } : {}),
            ...(p.data.percent != null ? { percent: p.data.percent } : {}),
          }
        : null;
    }
    case "tool.output_risk": {
      const p = toolOutputRisk.safeParse(payload);
      return p.success && p.data.risk !== "low"
        ? { type: "tool.risk", sessionId, toolId: p.data.tool_id }
        : null;
    }
    case "tool.complete": {
      const p = toolComplete.safeParse(payload);
      if (!p.success) return null;
      const failure = toolFailure(p.data.result);
      const clarify = p.data.name === "clarify" ? clarifyFrom(p.data.result) : undefined;
      const decision = RECORDING_TOOLS.has(p.data.name)
        ? decisionFrom(p.data.result)
        : draftFrom(p.data.result);
      const note = approvalNote.safeParse(
        typeof p.data.result === "string" ? safeJson(p.data.result) : p.data.result,
      );
      const changes = p.data.inline_diff ? readInlineDiff(p.data.inline_diff) : null;
      const repeated = repeatFrom(p.data.result);
      return {
        type: "tool.complete",
        sessionId,
        toolId: p.data.tool_id,
        name: p.data.name,
        ok: p.data.is_error != null ? !p.data.is_error && failure === false : failure === false,
        ...(clarify ? { clarify } : {}),
        ...(note.success ? { approval: note.data.approval } : {}),
        ...(decision ? { decision } : {}),
        // The words of a held call are for the Bot; a person reads Novogent's own line.
        ...(looksAgain(failure)
          ? { looksAgain: true }
          : typeof failure === "string"
            ? { error: failure }
            : {}),
        ...(p.data.summary ? { summary: p.data.summary } : {}),
        ...(p.data.duration_s != null ? { durationS: p.data.duration_s } : {}),
        ...(p.data.image_path ? { imagePath: p.data.image_path } : {}),
        ...(changes ? { changes } : {}),
        ...(repeated !== null ? { repeated } : {}),
      };
    }
    case "todo.updated": {
      const p = todoPayload.safeParse(payload);
      return p.success
        ? { type: "todo", sessionId, items: toTodoItems(p.data.todos), revision: p.data.revision }
        : null;
    }
    case "status.update": {
      const p = statusPayload.safeParse(payload);
      if (!p.success) return null;
      if (p.data.kind === "fallback") {
        const taken = fallbackFrom(p.data.text);
        return taken ? { type: "fallback", sessionId, ...taken } : null;
      }
      if (RESTORED_LINE.test(p.data.text)) return null;
      return { type: "status", sessionId, kind: p.data.kind, text: p.data.text };
    }
    case "message.complete": {
      const p = turnComplete.safeParse(payload);
      if (!p.success) return null;
      const said = asText(p.data.text) || asText(p.data.content);
      const turn = p.data.persisted_turn;
      const failure = turnFailure(p.data.error_surface);
      return {
        type: "turn.complete",
        sessionId,
        text: said === STOPPED_BEFORE_START ? "" : said,
        status: p.data.status ?? "complete",
        // A cause code is no sentence for a person; `failure` carries it.
        ...(p.data.error && p.data.error !== (failure?.code ?? p.data.failure_reason)
          ? { error: p.data.error }
          : {}),
        ...(failure ? { failure } : {}),
        ...(p.data.recoverable != null ? { recoverable: p.data.recoverable } : {}),
        ...(p.data.warning ? { warning: p.data.warning } : {}),
        ...(turn?.user_row_id != null ? { userRowId: turn.user_row_id } : {}),
        ...(turn?.final_assistant_row_id != null
          ? { assistantRowId: turn.final_assistant_row_id }
          : {}),
        ...(p.data.usage?.context_percent != null
          ? { contextPercent: p.data.usage.context_percent }
          : {}),
        ...(p.data.usage?.cost_usd != null ? { costUsd: p.data.usage.cost_usd } : {}),
        ...(p.data.admission_id ? { admissionId: p.data.admission_id } : {}),
        ...(p.data.outcome ? { outcome: p.data.outcome } : {}),
      };
    }
    case "session.title": {
      const p = titlePayload.safeParse(payload);
      return p.success ? { type: "session.title", sessionId, title: p.data.title } : null;
    }
    case "session.info": {
      const p = infoPayload.safeParse(payload);
      if (!p.success) return null;
      return {
        type: "session.info",
        sessionId,
        ...(p.data.model ? { model: p.data.model } : {}),
        ...(p.data.reasoning_effort ? { effort: p.data.reasoning_effort } : {}),
        ...(p.data.yolo != null ? { askFirst: !p.data.yolo } : {}),
        ...(p.data.running != null ? { running: p.data.running } : {}),
        ...(p.data.pending ? { pending: readPending(p.data.pending) } : {}),
      };
    }
    case "session.usage": {
      const p = usagePayload.safeParse(payload);
      if (!p.success) return null;
      const percent =
        p.data.usage?.context_percent ??
        (p.data.context_tokens != null && p.data.context_length
          ? (100 * p.data.context_tokens) / p.data.context_length
          : undefined);
      const used = p.data.usage?.context_used ?? p.data.context_tokens;
      const max = p.data.usage?.context_max ?? p.data.context_length;
      return {
        type: "session.usage",
        sessionId,
        ...(percent != null ? { contextPercent: percent } : {}),
        ...(used != null ? { contextUsed: used } : {}),
        ...(max != null ? { contextMax: max } : {}),
        ...(p.data.usage?.cost_usd != null ? { costUsd: p.data.usage.cost_usd } : {}),
        ...(p.data.usage?.avg_tps != null ? { tokensPerSecond: p.data.usage.avg_tps } : {}),
        ...cacheOf(p.data.usage),
        ...(p.data.model ? { model: p.data.model } : {}),
        ...(p.data.fallback_model !== undefined
          ? { fallbackModel: p.data.fallback_model || null }
          : {}),
      };
    }
    case "session.control.update": {
      const p = controlPayload.safeParse(payload);
      if (!p.success) return null;
      return { type: "control", sessionId, ...toControl(p.data.control) };
    }
    case "session.reclaimed":
      return { type: "session.reclaimed", sessionId };
    case "message.reaction": {
      const p = reactionPayload.safeParse(payload);
      return p.success
        ? {
            type: "reaction",
            sessionId,
            rowId: p.data.row_id,
            role: p.data.role,
            reactions: p.data.reactions,
          }
        : null;
    }
    case "reaction": {
      const p = vibePayload.safeParse(payload);
      return p.success ? { type: "vibe", sessionId, kind: p.data.kind } : null;
    }
    case "btw.complete":
    case "background.complete": {
      const p = sidePayload.safeParse(payload);
      if (!p.success) return null;
      return raw.type === "btw.complete"
        ? {
            type: "aside",
            sessionId,
            taskId: p.data.task_id,
            text: p.data.text,
            ...(p.data.question ? { question: p.data.question } : {}),
          }
        : { type: "background", sessionId, taskId: p.data.task_id, text: p.data.text };
    }
    case "review.summary": {
      const p = reviewPayload.safeParse(payload);
      const text = p.success ? learnedText(p.data.text) : "";
      return text ? { type: "learned", sessionId, text } : null;
    }
    case "preview.open": {
      const p = previewPayload.safeParse(payload);
      return p.success
        ? {
            type: "link",
            sessionId,
            url: p.data.url,
            ...(p.data.label ? { label: p.data.label } : {}),
          }
        : null;
    }
    case "approval.request":
    case "clarify.request": {
      const p = promptPayload.safeParse(payload);
      if (!p.success) return null;
      return {
        type: "prompt.open",
        sessionId,
        kind: raw.type === "approval.request" ? "approval" : "clarify",
        promptId: p.data.prompt_id,
        generation: p.data.execution_generation,
        choices: p.data.choices ?? [],
        ...(p.data.command ? { command: p.data.command } : {}),
        ...(p.data.approval_kind ? { approvalKind: p.data.approval_kind } : {}),
        ...(p.data.description ? { description: p.data.description } : {}),
        ...(p.data.question ? { question: p.data.question } : {}),
        ...(p.data.multi_select != null ? { multiSelect: p.data.multi_select } : {}),
        ...(p.data.timeout_s != null ? { timeoutS: p.data.timeout_s } : {}),
      };
    }
    case "connection.request":
    case "connection.update": {
      // An account-wide update belongs to the Connections page, not to a chat.
      const owner = connectionOwner.safeParse(payload);
      if (owner.success && owner.data.owner?.type === "account") return null;
      const operation = readConnectionOperation(payload);
      return operation ? { type: "connection", sessionId, operation } : null;
    }
    case "approval.settled":
    case "clarify.settled": {
      const p = settledPayload.safeParse(payload);
      return p.success ? { type: "prompt.settled", sessionId, promptId: p.data.prompt_id } : null;
    }
    case "approval.cancelled": {
      const p = approvalsCancelled.safeParse(payload);
      return p.success
        ? { type: "approvals.cancelled", sessionId, requestIds: p.data.request_ids }
        : null;
    }
    default:
      return null;
  }
}
