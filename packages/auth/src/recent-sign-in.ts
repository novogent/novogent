import type { GenericEndpointContext } from "@better-auth/core";
import { BASE_ERROR_CODES } from "@better-auth/core/error";
import { APIError } from "better-auth/api";

/**
 * Refuses a session older than better-auth's `freshAge` with `SESSION_NOT_FRESH`, for what would
 * outlive a stolen session. A call without a session is left to the endpoint.
 */
export function requireRecentSignIn(
  ctx: Pick<GenericEndpointContext, "context">,
  session: { session: { createdAt: Date } } | null,
): void {
  if (!session) return;
  const freshAge = ctx.context.sessionConfig.freshAge * 1000;
  if (freshAge !== 0 && Date.now() - session.session.createdAt.getTime() >= freshAge)
    throw APIError.from("FORBIDDEN", BASE_ERROR_CODES.SESSION_NOT_FRESH);
}
