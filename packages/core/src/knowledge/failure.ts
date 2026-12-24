import { ORPCError } from "@orpc/client";

/**
 * Why a Bot's memory or abilities could not load: the server is out of reach, the server cannot
 * reach Hermes, Hermes does not know the thing asked for, or something else went wrong.
 */
export type Failure = "offline" | "unreachable" | "notFound" | "error";

export function failureOf(error: unknown): Failure {
  if (!(error instanceof ORPCError)) return "offline";
  if (error.code === "SERVICE_UNAVAILABLE") return "unreachable";
  if (error.code === "NOT_FOUND") return "notFound";
  return "error";
}
