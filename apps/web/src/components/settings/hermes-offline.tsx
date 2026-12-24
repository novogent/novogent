import type { MaintenanceRisk } from "@novogent/api/schemas/settings";
import {
  type RepairLine,
  useHermesOffline,
  useRepair,
  useRepairOffer,
  useRiskText,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";

export { useRepair } from "@novogent/core/queries";

const TONE: Record<Extract<RepairLine, { type: "line" }>["tone"], string> = {
  step: "text-ink",
  info: "text-ink-2",
  ok: "text-ink",
  warn: "text-warning",
  fail: "text-danger",
  output: "font-mono text-caption text-ink-3",
};

/** A repair's steps as they run, then how it ended. */
export function RepairProgress({ repair }: { repair: ReturnType<typeof useRepair> }) {
  const { t } = useTranslation();
  const { ending } = repair;
  return (
    <>
      {repair.lines.length > 0 ? (
        <ol
          aria-live="polite"
          className="max-h-72 space-y-1 overflow-y-auto rounded-lg bg-fill-1 px-3 py-2.5 text-footnote"
        >
          {repair.lines.map((line, index) =>
            line.type === "note" ? (
              <li key={index} className="space-y-0.5 py-1">
                {line.title ? <p className="font-medium text-ink">{line.title}</p> : null}
                <pre className="font-mono text-caption break-words whitespace-pre-wrap text-ink-2">
                  {line.body}
                </pre>
              </li>
            ) : (
              <li key={index} data-tone={line.tone} className={cn("break-words", TONE[line.tone])}>
                {line.text}
              </li>
            ),
          )}
        </ol>
      ) : null}
      {ending ? (
        <p
          data-ending={ending}
          className={cn(
            "text-subhead text-pretty",
            ending === "restarting" ? "text-ink" : "text-danger",
          )}
        >
          {t(`settings.repair.${ending}`)}
        </p>
      ) : null}
    </>
  );
}

/**
 * What a page that needs Hermes shows when the server can't reach it: the failure and Try again,
 * and for the company's owner on an installation the repair of the connection, with Hermes's own
 * words on the cause and the repair's steps as they run.
 */
export function MaintenanceWarning({ risk }: { risk: MaintenanceRisk }) {
  const text = useRiskText(risk);
  return <p className="text-footnote text-pretty text-ink-2">{text}</p>;
}

export function HermesOffline({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const { repair, repairable, reason, risk, busy } = useHermesOffline();

  return (
    <div id="hermes-offline" role="alert" className="card space-y-4 px-5 py-6">
      <p className="text-subhead text-pretty text-ink-2">{t("settings.hermesOffline")}</p>
      {repairable ? (
        <p className="text-footnote text-pretty text-ink-2">{t("settings.repair.intro")}</p>
      ) : null}
      {reason ? (
        <details className="rounded-lg bg-fill-1 px-3 text-footnote">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink-2 select-none hover:text-ink">
            {t("settings.repair.reason")}
          </summary>
          <pre className="pb-3 font-mono text-caption break-words whitespace-pre-wrap text-ink-2">
            {reason}
          </pre>
        </details>
      ) : null}
      {risk ? <MaintenanceWarning risk={risk} /> : null}
      <RepairProgress repair={repair} />
      <div className="flex flex-wrap gap-2">
        {repairable || busy ? (
          <Button
            id="hermes-repair"
            variant="primary"
            disabled={busy}
            onClick={() => void repair.start()}
          >
            {busy ? t("settings.repair.running") : t("settings.repair.start")}
          </Button>
        ) : null}
        <Button onClick={onRetry}>{t("common.retry")}</Button>
      </div>
    </div>
  );
}

/**
 * The way from a screen that can't reach Hermes to its repair on Settings, Server: only for the
 * company's owner, and only when the server answers and says it can repair the connection.
 */
export function HermesRepairLink({
  size = "md",
  className,
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const { t } = useTranslation();
  if (!useRepairOffer()) return null;
  return (
    <Link
      to="/settings/server"
      data-hermes-repair-link
      className={cn(buttonVariants({ variant: "accent", size }), className)}
    >
      {t("settings.repair.start")}
    </Link>
  );
}
