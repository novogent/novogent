import type { TurnFailure } from "@novogent/api/schemas/turn-failure";
import { useReplyFailure } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { AlertCircle } from "lucide-react";
import { useState } from "react";

import { useBotRights } from "@/components/bot-page/rights";
import { Notice } from "@/components/states";

import { SignInHere } from "./sign-in-here";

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
  const { t } = useTranslation();
  const { may } = useBotRights(botId);
  const [signing, setSigning] = useState<"closed" | "open" | "done">("closed");
  const { fix, why, detail, summarizing, summarized, summarizeFailed, summarize } = useReplyFailure(
    { botId, topic, error, failure },
  );
  return (
    <Notice tone="danger" icon={<AlertCircle />} data-failure={fix ?? "unknown"}>
      <p>{t("chat.failed", { name })}</p>
      {why ? <p className="mt-0.5 text-footnote text-pretty text-ink-2">{why}</p> : null}
      {detail ? <p className="mt-0.5 text-footnote break-words text-ink-2">{detail}</p> : null}
      {(fix === "signIn" || fix === "changeKey") && !may("owner") ? (
        <p className="mt-0.5 text-footnote text-pretty text-ink-2">
          {t(`chat.failure.owner.${fix}`)}
        </p>
      ) : null}
      <p role="status" className="mt-0.5 text-footnote text-ink-2 empty:hidden">
        {signing === "done" ? t("chat.failure.signedIn") : null}
      </p>
      {summarizeFailed ? (
        <p role="status" className="mt-0.5 text-footnote text-ink-2">
          {t("chat.info.summarizeFailed")}
        </p>
      ) : summarized ? (
        <p role="status" className="mt-0.5 text-footnote text-ink-2">
          {t("chat.failure.summarized")}
        </p>
      ) : null}
      {signing === "open" ? (
        <div className="mt-2.5" data-sign-in-here>
          <SignInHere botId={botId} onDone={() => setSigning("done")} />
        </div>
      ) : null}
      <div className="mt-2.5 flex flex-wrap gap-2 empty:hidden">
        {fix === "signIn" && may("owner") && signing !== "done" ? (
          <Button
            size="sm"
            variant="primary"
            data-action="fix"
            aria-expanded={signing === "open"}
            onClick={() => setSigning(signing === "open" ? "closed" : "open")}
          >
            {t("chat.failure.signIn")}
          </Button>
        ) : null}
        {fix === "changeKey" && may("owner") ? (
          <Link
            to="/settings/models"
            data-action="fix"
            className={buttonVariants({ size: "sm", variant: "primary" })}
          >
            {t("chat.failure.changeKey")}
          </Link>
        ) : null}
        {fix && fix !== "summarize" && may("manage") ? (
          <Button size="sm" data-action="switch-model" onClick={onModel}>
            {t("chat.failure.model")}
          </Button>
        ) : null}
        {fix === "summarize" && may("message") && !summarized ? (
          <Button size="sm" data-action="summarize" busy={summarizing} onClick={summarize}>
            {t(summarizing ? "chat.info.summarizing" : "chat.info.summarize")}
          </Button>
        ) : null}
        {onRetry ? (
          <Button size="sm" data-action="retry" onClick={onRetry} disabled={summarizing}>
            {t("chat.tryAgain")}
          </Button>
        ) : null}
      </div>
    </Notice>
  );
}
