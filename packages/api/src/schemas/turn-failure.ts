import { z } from "zod";

/** Why a reply failed, by Hermes's own cause code; its English error text is never parsed. */
export const turnFailureSchema = z.object({
  layer: z.string(),
  code: z.string(),
  /** The model service's name. */
  service: z.string().optional(),
  /** Whether the service is signed in to rather than given a key. */
  signsIn: z.boolean().optional(),
  /** When the service's limit ends, in epoch milliseconds. */
  resetsAt: z.number().optional(),
});
export type TurnFailure = z.infer<typeof turnFailureSchema>;

/** What helps after a failed reply, beside sending it again. */
export type FailureFix = "signIn" | "changeKey" | "credit" | "limit" | "model" | "summarize";

const FIXES: Record<string, FailureFix> = {
  auth: "signIn",
  auth_permanent: "signIn",
  billing: "credit",
  billing_unverified: "credit",
  free_plan_limit: "limit",
  rate_limit: "limit",
  upstream_rate_limit: "limit",
  usage_window: "limit",
  model_not_found: "model",
  model_entitlement: "model",
  region_blocked: "model",
  upstream_blocked: "model",
  provider_policy_blocked: "model",
  data_policy_denied: "model",
  context_overflow: "summarize",
  payload_too_large: "summarize",
  long_context_tier: "summarize",
};

/** The fix for a failure's cause; null for a cause that sending again answers, or an unknown one. */
export function failureFix(failure: TurnFailure | undefined): FailureFix | null {
  const fix = failure && Object.hasOwn(FIXES, failure.code) ? FIXES[failure.code] : undefined;
  if (!fix) return null;
  return fix === "signIn" && failure?.signsIn === false ? "changeKey" : fix;
}
