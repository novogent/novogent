import { z } from "zod";

import { labelSigned, readLabel, submissionAuthor, type WrittenBy } from "./authors";
import { PROFILE_NAME } from "./profile-name";
import { cardWake, deliveryOf } from "./teammates";

/** `hermes gateway attach --json` on success. The ticket travels only inside `protocols`. */
export const attachGrantSchema = z.object({
  url: z.string(),
  protocol: z.string(),
  protocols: z.array(z.string()),
  endpoint: z.object({ profile_id: z.string(), instance_id: z.string() }),
});

export const sessionRefSchema = z.object({ id: z.string(), title: z.string().nullish() });

/** One row of `profiles.list`. */
export const hermesProfileSchema = z.object({
  name: z.string(),
  is_default: z.boolean().nullish(),
  model: z.string().nullish(),
  provider: z.string().nullish(),
  description: z.string().nullish(),
  display_name: z.string().nullish(),
  skill_count: z.number().nullish(),
  canonical_session: sessionRefSchema.nullish(),
  /** The profile has a picture of its own (`assets/avatar.<ext>`). */
  has_avatar: z.boolean().nullish(),
  /** What apps keep on the profile, Bot Mode's name and colour among it; on every row of the list. */
  ui_meta: z.record(z.string(), z.unknown()).nullish(),
});
export type HermesProfile = z.infer<typeof hermesProfileSchema>;

export const installIdSchema = z.string().regex(/^[a-f0-9]{32}$/);
export const profilesListSchema = z.object({
  install_id: installIdSchema,
  profiles: z
    .array(
      hermesProfileSchema.extend({
        name: z.string().regex(PROFILE_NAME),
        path: z.string().min(1),
        is_default: z.boolean(),
        // A shared gateway may omit the history. Without it no rename is proven.
        previous_names: z.array(z.string().regex(PROFILE_NAME)).default([]),
      }),
    )
    .min(1),
});

export const storedRowSchema = z.object({
  role: z.string(),
  content: z.unknown().optional(),
  text: z.unknown().optional(),
});
export type StoredRow = z.infer<typeof storedRowSchema>;

/** `session.create` / `session.resume`: the runtime id to talk to and the stored conversation. */
export const sessionOpenSchema = z.object({
  session_id: z.string(),
  stored_session_id: z.string().nullish(),
  running: z.boolean().nullish(),
  messages: z.array(storedRowSchema).nullish(),
});

/**
 * Where an opened chat runs, from a `session.create` / `session.resume` answer's `info`: its folder
 * and its command place (`local` when commands run on this machine). A chat without a launch
 * policy, a messaging lane or a history mount, reports neither.
 */
export const openedPlaceSchema = z.object({
  info: z.object({ cwd: z.string().nullish(), terminal_backend: z.string().nullish() }).nullish(),
});

export const submitResultSchema = z.object({
  admission_id: z.string().nullish(),
  status: z.string().nullish(),
});

/**
 * `session.steer` and `session.redirect`: whether the running turn took the text. `delivered: false`
 * comes only with a refusal no agent saw; a stop phrase said on a call ends the call instead
 * (`voice_stopped`).
 */
export const steerResultSchema = z.union([
  z.object({
    status: z.enum(["queued", "redirected", "rejected"]),
    delivered: z.literal(false).nullish(),
  }),
  z.object({ voice_stopped: z.literal(true) }),
]);

/** Whether a running turn took words said into it: `refused` when no agent saw them. */
export type Correction = "taken" | "refused" | "declined";

/** What an answer to `session.steer` or `session.redirect` says; null for a turn that ended first. */
export function correctionOf(result: z.infer<typeof steerResultSchema> | null): Correction {
  if (!result) return "refused";
  if (!("status" in result) || result.status !== "rejected") return "taken";
  return result.delivered === false ? "refused" : "declined";
}

/** `prompt.cancel`: the admission's receipt after the call. */
export const admissionStatusSchema = z.object({
  admission_id: z.string(),
  status: z.string(),
  outcome: z.string().nullish(),
});

/** `prompt.receipt` with `include_result`: an admission and, once its turn ended, what the turn said. */
export const turnReceiptSchema = admissionStatusSchema.extend({
  result: z
    .object({ final_response: z.string().nullish(), error: z.string().nullish() })
    .nullish()
    .catch(null),
});

/**
 * One entry of the `pending` list `session.info` carries: a message admitted to the session, still
 * `queued` behind the running turn or already `started`. A finished one leaves the list.
 */
export const pendingAdmissionSchema = z.object({
  admission_id: z.string(),
  status: z.string(),
  /** The submission id its `prompt.submit` gave, which names the person who wrote it. */
  input_id: z.string().nullish(),
  text: z.string().nullish(),
  /** Handed to the running turn as a steer; it never runs on its own. */
  steering: z.boolean().nullish(),
  /** Hermes admitted it for an automation (a teammate's message, a result coming back). */
  automation: z.boolean().nullish(),
  /** `hidden` for text meant for the model, which no app shows as a message. */
  display_kind: z.string().nullish(),
  /** Stamped on a started turn; `prompt.resolve_unknown` names it for a lost one. */
  execution_generation: z.number().int().nullish(),
});

/** `session.resume`'s view of the turn: whether one runs and the admissions pending on it. */
export const sessionPendingSchema = z.object({
  running: z.boolean().nullish(),
  pending: z.array(pendingAdmissionSchema).nullish(),
});

/** A message the person sent to run after the current turn, as Hermes holds it in its queue. */
export interface QueuedPrompt {
  id: string;
  /** The message without its author label. */
  text: string;
  author?: WrittenBy;
}

/**
 * A turn that was running when its gateway stopped uncleanly. Hermes cannot tell which of its steps
 * ran, so it holds every message queued behind it until the turn is resolved.
 */
export interface LostPrompt {
  id: string;
  generation: number;
}

/** The queue, oldest first, the ids already running, and the turns lost in a gateway restart. */
export interface PendingAdmissions {
  queued: QueuedPrompt[];
  started: string[];
  lost: LostPrompt[];
}

/**
 * The pending entries split into the queue, the running ids and the lost turns. The queue holds
 * only the person's messages: what an automation or Hermes itself queued shows once it runs.
 */
export function readPending(pending: z.infer<typeof pendingAdmissionSchema>[]): PendingAdmissions {
  return {
    queued: pending
      .filter(
        (entry) =>
          entry.status === "queued" &&
          !entry.steering &&
          !entry.automation &&
          entry.display_kind !== "hidden",
      )
      .map((entry) => {
        const text = labelSigned(entry.text ?? "", entry.input_id);
        const label = readLabel(text);
        return label
          ? { id: entry.admission_id, text: label.text, author: { name: label.name } }
          : { id: entry.admission_id, text };
      }),
    started: pending
      .filter((entry) => entry.status === "started")
      .map((entry) => entry.admission_id),
    lost: pending.flatMap((entry) =>
      entry.status === "unknown" && entry.execution_generation != null
        ? [{ id: entry.admission_id, generation: entry.execution_generation }]
        : [],
    ),
  };
}

type PendingEntry = z.infer<typeof pendingAdmissionSchema>;

/**
 * The entries of the turn running now, earliest first; a message steered into it is not one. Hermes
 * runs queued messages of one author as one turn, each listed as started under the same generation.
 * None when no turn runs, and when entries of two turns read as running.
 */
function runningTurn(pending: PendingEntry[]): PendingEntry[] {
  const started = pending.filter((entry) => entry.status === "started" && !entry.steering);
  return new Set(started.map((entry) => entry.execution_generation)).size === 1 ? started : [];
}

/**
 * The submission id of the person's message that started the running turn: its earliest. Hermes
 * also joins messages Novogent sent for two people, and a turn of both is nobody's. A teammate's
 * delivery, a routine's result and the note that a card ended name the turn only when they run
 * alone; Hermes lists one into the Bot Chat as its own.
 */
export function turnInput(pending: PendingEntry[]): string | null {
  const turn = runningTurn(pending);
  const inputs = turn.filter((entry) => !entry.automation);
  const [only] = turn;
  if (inputs.length === 0) {
    if (!only || turn.length > 1) return null;
    return deliveryOf(only.input_id) ? (only.input_id ?? null) : cardWake(only);
  }
  if (inputs.length > 1 && inputs.some((entry) => deliveryOf(entry.input_id))) return null;
  const authors = new Set(inputs.map((entry) => submissionAuthor(entry.input_id)));
  return authors.size === 1 ? (inputs[0]?.input_id ?? null) : null;
}

/** The admission the running turn runs for, as Hermes names it to stop that turn: its earliest. */
export function turnAdmission(pending: PendingEntry[]): string | null {
  return runningTurn(pending)[0]?.admission_id ?? null;
}

const signedRowSchema = z.object({ submission_id: z.string() });

/**
 * One display row of `session.transcript`: a message, a tool call or a compaction marker. A message
 * stored without its author's label reads with it, so every reader sees one form.
 */
export const transcriptRowSchema = z
  .object({
    role: z.string(),
    text: z.string().nullish(),
    content: z.unknown().optional(),
    timestamp: z.number().nullish(),
    row_id: z.number().nullish(),
    row_kind: z.string().nullish(),
    tool_call_id: z.string().nullish(),
    name: z.string().nullish(),
    context: z.string().nullish(),
    args: z.record(z.string(), z.unknown()).nullish(),
    labels: z
      .array(z.object({ text: z.string().nullish(), app: z.string().nullish() }).passthrough())
      .nullish(),
    reasoning: z.string().nullish(),
    display_kind: z.string().nullish(),
    display_metadata: z.unknown().optional(),
    compacted_messages: z.number().nullish(),
  })
  .transform((row) => {
    const signed = row.role === "user" ? signedRowSchema.safeParse(row.display_metadata) : null;
    if (!signed?.success) return row;
    const read = <T>(text: T) =>
      typeof text === "string" ? labelSigned(text, signed.data.submission_id) : text;
    return { ...row, text: read(row.text), content: read(row.content) };
  });
export type TranscriptRow = z.infer<typeof transcriptRowSchema>;

export const transcriptSchema = z.object({
  rows: z.array(transcriptRowSchema),
  next_cursor: z.string().nullish(),
});

/** A page of stored rows; `nextCursor` reads the next older page, null at the start. */
export interface TranscriptPage {
  rows: TranscriptRow[];
  nextCursor: string | null;
}

/**
 * One background command a turn started (`process.list`); `session_id` is the process's id. Hermes
 * keeps listing a command after it exits, with `status: "exited"`, until the session ends.
 */
export const hermesProcessSchema = z.object({
  session_id: z.string(),
  command: z.string().nullish(),
  status: z.enum(["running", "exited"]),
});
export type HermesProcess = z.infer<typeof hermesProcessSchema>;

export const processListSchema = z.object({ processes: z.array(hermesProcessSchema).nullish() });

/** `message.react`: the row it changed and every reaction on it now, one per author. */
export const messageReactSchema = z.object({
  row_id: z.number(),
  reactions: z.array(z.object({ emoji: z.string(), author: z.string() })),
});

/** `image.attach_bytes`: the staged image the next submit names in `attachments`. */
export const attachedImageSchema = z.object({
  attached: z.boolean(),
  path: z.string().nullish(),
  mime: z.string().nullish(),
  name: z.string().nullish(),
  message: z.string().nullish(),
});

/** `file.attach`: the staged file and the `@file:` reference the next message carries. */
export const fileAttachSchema = z.object({
  attached: z.boolean(),
  name: z.string(),
  path: z.string(),
  ref_text: z.string(),
});

/** The part of `session.info` a chat shows: model, effort, ask-first and usage. */
export const chatInfoSchema = z.object({
  model: z.string().nullish(),
  reasoning_effort: z.string().nullish(),
  yolo: z.boolean().nullish(),
  running: z.boolean().nullish(),
  usage: z
    .object({
      context_percent: z.number().nullish(),
      context_used: z.number().nullish(),
      context_max: z.number().nullish(),
      cost_usd: z.number().nullish(),
      /** Output tokens a second over the agent's model calls; absent before its first call. */
      avg_tps: z.number().nullish(),
      /** The share of the prompt read from the model's cache; absent with no cache read yet. */
      cache_hit_pct: z.number().nullish(),
      /** When the cached prompt goes cold, epoch seconds; absent while Hermes cannot tell. */
      cache_warm_until: z.number().nullish(),
    })
    .nullish(),
});
export type ChatInfo = z.infer<typeof chatInfoSchema>;

/**
 * The prompt cache as Hermes's usage reports it: how much of the prompt came from it, and until
 * when it stays warm, in epoch milliseconds (Hermes sends seconds; a past moment, 0 included,
 * means cold). Each is left out while Hermes has nothing to say.
 */
export function cacheOf(
  usage: { cache_hit_pct?: number | null; cache_warm_until?: number | null } | null | undefined,
): { cacheHitPercent?: number; cacheWarmUntil?: number } {
  return {
    ...(usage?.cache_hit_pct != null ? { cacheHitPercent: usage.cache_hit_pct } : {}),
    ...(usage?.cache_warm_until != null ? { cacheWarmUntil: usage.cache_warm_until * 1000 } : {}),
  };
}

/** `commands.catalog`: every command as [name, description], with where each one runs. */
export const commandsCatalogSchema = z.object({
  pairs: z.array(z.tuple([z.string(), z.string()])).nullish(),
  commands: z
    .record(
      z.string(),
      z.object({ argument_mode: z.string().nullish(), desktop: z.string().nullish() }),
    )
    .nullish(),
  categories: z
    .array(
      z.object({ name: z.string(), pairs: z.array(z.tuple([z.string(), z.string()])).nullish() }),
    )
    .nullish(),
});
export type CommandsCatalog = z.infer<typeof commandsCatalogSchema>;

/** `command.dispatch`: send `message` as a prompt, show `output`, or put `message` in the composer. */
export const commandResultSchema = z.object({
  type: z.string(),
  output: z.string().nullish(),
  message: z.string().nullish(),
  notice: z.string().nullish(),
  display: z.string().nullish(),
});
export type CommandResult = z.infer<typeof commandResultSchema>;
