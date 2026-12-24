import type { Failure } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { LoadError } from "@novogent/ui-native/components/states";

import { BotFace } from "@/components/bot-face";

export { type Failure, failureOf } from "@novogent/core";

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
  return (
    <LoadError
      art={<BotFace botId={botId} size={48} state={failure === "error" ? "error" : "offline"} />}
      message={
        failure === "unreachable"
          ? t("knowledge.unreachable")
          : failure === "offline"
            ? t("knowledge.offline")
            : message
      }
      onRetry={onRetry}
    />
  );
}
