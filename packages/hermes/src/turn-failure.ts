import { z } from "zod";

// Why a turn failed, as Hermes 1.1.0 classifies it once beside the error text: `error_surface` of
// `message.complete` (`agent/error_surface.py`). Its `code` is stable; the text is not read.

export const errorSurface = z.object({
  layer: z.string().min(1),
  code: z.string().min(1),
  provider_label: z.string().nullish(),
  auth_kind: z.string().nullish(),
  /** Epoch seconds, when the provider named the end of its limit. */
  resets_at: z.number().finite().nullish(),
});

export interface TurnFailure {
  /** What failed: `auth`, `billing`, `provider`, `endpoint`, `streaming`, `gateway` or `disk`. */
  layer: string;
  /** Hermes's own cause, such as `auth`, `rate_limit` or `context_overflow`. */
  code: string;
  /** The model service's name, as a person knows it. */
  service?: string;
  /** Whether the service is signed in to rather than given a key. */
  signsIn?: boolean;
  /** When the limit ends, in epoch milliseconds. */
  resetsAt?: number;
}

/** The cause in a `message.complete` payload's `error_surface`; null when it carries none. */
export function turnFailure(surface: unknown): TurnFailure | null {
  const read = errorSurface.safeParse(surface);
  if (!read.success) return null;
  const { layer, code, provider_label: service, auth_kind: kind, resets_at: resets } = read.data;
  return {
    layer,
    code,
    ...(service ? { service } : {}),
    ...(kind ? { signsIn: kind === "oauth" } : {}),
    ...(resets != null ? { resetsAt: Math.round(resets * 1000) } : {}),
  };
}

/**
 * How Hermes's own closing lines for a turn that failed or was cut off begin
 * (`agent/turn_failure_copy.py`; for its own restart `gateway/session_settlement_recovery.py`). A
 * chat's row carries `display_kind: "failed_turn"`; the previews of the session list carry the line
 * alone, shortened, and are known by it.
 */
const RESTART_NOTICES = [
  "Gateway restarting: this turn was interrupted",
  "Gateway shutting down: this turn was interrupted",
];
const NOTICES = [
  ...RESTART_NOTICES,
  "Your request was not processed. Send it again",
  "This turn did not complete. Some actions may",
  "An automated delivery was interrupted and was",
  "An earlier request in this chat was interrupted",
  "Hermes restarted before it finished your last",
];

/** Hermes's line for a turn stopped before it had words of its own; it says what it waited for. */
const STOPPED = /^Operation interrupted(?:[.:…]| during retry\b)[^\n]*$/;

/** Whether a stored reply is only Hermes's line for a turn that was stopped, not the Bot's words. */
export const isStopNotice = (text: string | null | undefined): boolean =>
  !!text && STOPPED.test(text.trim());

/** Whether a stored reply is Hermes's line for a turn its own restart or stop cut off. */
export const isRestartNotice = (text: string | null | undefined): boolean =>
  !!text && RESTART_NOTICES.some((notice) => text.trimStart().startsWith(notice));

/** Whether a stored reply's preview is Hermes's line for an unfinished turn, not the Bot's words. */
export const isFailureNotice = (text: string | null | undefined): boolean =>
  !!text && (isStopNotice(text) || NOTICES.some((notice) => text.trimStart().startsWith(notice)));

const failedRow = z.object({
  error: z.string().nullish().catch(null),
  error_surface: z.unknown().optional(),
});

/** What stopped a stored turn, from its `failed_turn` row; null for any other row. */
export function storedFailure(row: {
  display_kind?: string | null | undefined;
  display_metadata?: unknown;
}): { error?: string; failure?: TurnFailure } | null {
  if (row.display_kind !== "failed_turn") return null;
  const meta = failedRow.safeParse(row.display_metadata);
  const failure = meta.success ? turnFailure(meta.data.error_surface) : null;
  return {
    ...(meta.success && meta.data.error ? { error: meta.data.error } : {}),
    ...(failure ? { failure } : {}),
  };
}
