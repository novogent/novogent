import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";

import { LoadError } from "@/components/states";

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

/** What went wrong and the one thing to do about it, in the Bot's face. */
export function LoadProblem({
  botId,
  failure,
  message,
  onRetry,
}: {
  botId: string;
  failure: Failure;
  /** Shown for a failure that is not about reaching the server or Hermes. */
  message: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const text =
    failure === "unreachable"
      ? t("knowledge.unreachable")
      : failure === "offline"
        ? t("knowledge.offline")
        : message;
  return (
    <LoadError
      botId={botId}
      face={failure === "error" ? "error" : "offline"}
      message={text}
      onRetry={onRetry}
    />
  );
}
