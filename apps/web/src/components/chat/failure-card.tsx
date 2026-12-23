import { failureFix, type TurnFailure } from "@novogent/api/schemas/turn-failure";
import { dateFormat } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AlertCircle } from "lucide-react";

import { useBotRights } from "@/components/bot-page/rights";
import { Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

/**
 * A reply that failed: what happened in plain words, the action that fits the cause Hermes named,
 * for whoever may do it, and Try again. A cause Novogent does not know shows Hermes's own line.
 */
export function FailureCard({
  botId,
  topic,
  name,
  error,
  failure,
  onRetry,
  onModel,
}: {
  botId: string;
  topic: string | null;
  name: string;
  /** Hermes's own words for the failure. */
  error: string | undefined;
  /** The cause Hermes named; absent when it named none. */
  failure: TurnFailure | undefined;
  onRetry?: () => void;
  /** Opens the model picker. */
  onModel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { may } = useBotRights(botId);
  const summarize = useMutation(orpc.bots.summarize.mutationOptions());
  const fix = failureFix(failure);
  const service = failure?.service ?? t("chat.failure.service");
  const resetsAt = failure?.resetsAt;
  const why =
    fix === "limit" && resetsAt !== undefined && resetsAt > Date.now()
      ? t("chat.failure.why.limitUntil", {
          service,
          when: dateFormat(i18n.language, {
            weekday: "short",
            hour: "numeric",
            minute: "2-digit",
          }).format(new Date(resetsAt)),
        })
      : fix
        ? t(`chat.failure.why.${fix}`, { service })
        : null;
  const line = error?.split("\n")[0]?.slice(0, 160);
  const summarized = summarize.data?.summarized === true;
  return (
    <Notice tone="danger" icon={<AlertCircle />} data-failure={fix ?? "unknown"}>
      <p>{t("chat.failed", { name })}</p>
      {why ? <p className="mt-0.5 text-footnote text-pretty text-ink-2">{why}</p> : null}
      {!fix && line ? (
        <p className="mt-0.5 text-footnote break-words text-ink-2">
          {t("chat.failedDetail", { message: line })}
        </p>
      ) : null}
      {summarize.isError || summarize.data?.summarized === false ? (
        <p role="status" className="mt-0.5 text-footnote text-ink-2">
          {t("chat.info.summarizeFailed")}
        </p>
      ) : summarized ? (
        <p role="status" className="mt-0.5 text-footnote text-ink-2">
          {t("chat.failure.summarized")}
        </p>
      ) : null}
      <div className="mt-2.5 flex flex-wrap gap-2 empty:hidden">
        {(fix === "signIn" || fix === "changeKey") && may("owner") ? (
          <Link
            to="/settings/models"
            data-action="fix"
            className={buttonVariants({ size: "sm", variant: "primary" })}
          >
            {t(`chat.failure.${fix}`)}
          </Link>
        ) : null}
        {fix && fix !== "summarize" && may("manage") ? (
          <Button size="sm" data-action="switch-model" onClick={onModel}>
            {t("chat.failure.model")}
          </Button>
        ) : null}
        {fix === "summarize" && may("message") && !summarized ? (
          <Button
            size="sm"
            data-action="summarize"
            busy={summarize.isPending}
            onClick={() => summarize.mutate(topic ? { botId, topic } : { botId })}
          >
            {t(summarize.isPending ? "chat.info.summarizing" : "chat.info.summarize")}
          </Button>
        ) : null}
        {onRetry ? (
          <Button size="sm" data-action="retry" onClick={onRetry} disabled={summarize.isPending}>
            {t("chat.tryAgain")}
          </Button>
        ) : null}
      </div>
    </Notice>
  );
}
