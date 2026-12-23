import { z } from "zod";

// Why a turn failed, as Hermes 1.0.8 classifies it once beside the error text: `error_surface` of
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
