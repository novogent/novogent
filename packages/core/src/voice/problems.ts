import type { CallProblem } from "./call.ts";

/** What can go wrong turning speech into text in the composer, in the person's terms. */
export type DictationProblem =
  | "micDenied"
  | "micMissing"
  | "micBusy"
  | "micInsecure"
  | "micFailed"
  | "notSetUp"
  /** Nothing in the recording was words. */
  | "nothingHeard"
  | "tooLong"
  | "notHeard"
  /** A voice note did not reach the Bot. */
  | "noteNotSent";

/** The code an API failure carries (the oRPC error's), if any. */
export function errorCode(error: unknown): string | null {
  if (!error || typeof error !== "object" || !("code" in error)) return null;
  return typeof error.code === "string" ? error.code : null;
}

/** A failed transcription or speech request in the person's terms. */
export function voiceProblem<P extends CallProblem | DictationProblem>(
  error: unknown,
  fallback: P,
): P | "notSetUp" {
  return errorCode(error) === "VOICE_NOT_SET_UP" ? "notSetUp" : fallback;
}

/**
 * A refused microphone by the error name the platform gives (the web's `DOMException` names), or
 * `micInsecure` on a page where the platform lends no microphone at all.
 */
export function micProblemOf(name: string | null, secure: boolean): CallProblem & DictationProblem {
  if (!secure) return "micInsecure";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "micDenied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "micMissing";
    case "NotReadableError":
    case "AbortError":
      return "micBusy";
    default:
      return "micFailed";
  }
}
