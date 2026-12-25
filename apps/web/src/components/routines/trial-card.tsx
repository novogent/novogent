import type { Routine } from "@novogent/api/schemas/routines";
import type { useRoutineTrial } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useId, type ReactNode } from "react";

import { Markdown } from "@/components/chat/markdown";

/**
 * What a routine's trial would have done: its messages with their words, what else it would have
 * changed, the steps it could not try and its result, with the way to turn the routine on.
 */
export function TrialCard({
  routine,
  trying,
  onTurnOn,
  heading: Heading,
}: {
  routine: Routine;
  trying: ReturnType<typeof useRoutineTrial>;
  onTurnOn: () => void;
  heading: "h2" | "h3";
}) {
  const { t } = useTranslation();
  const id = useId();
  const { trial, sends, changes, untried } = trying;
  if (!trial) return null;
  const running = trial.status === "running";
  const headline = running
    ? t("routines.trial.running")
    : trial.status === "failed"
      ? t("routines.trial.failed")
      : sends.length > 0
        ? t("routines.trial.wouldSend", { count: sends.length })
        : t("routines.trial.wouldSendNothing");
  return (
    <section
      data-trial={trial.status}
      aria-labelledby={id}
      className="mt-4 rounded-xl bg-fill-1 px-4 py-3.5"
    >
      <Heading id={id} aria-live="polite" className="text-subhead font-semibold compact:text-title">
        {headline}
      </Heading>
      <p className="mt-0.5 text-footnote text-pretty text-ink-2 compact:text-subhead">
        {running
          ? trial.twice
            ? t("routines.trial.runningTwice", { run: trial.runs + 1 })
            : t("routines.trial.runningNote")
          : trial.status === "failed"
            ? trial.reason
              ? t("routines.failing.reason", { reason: trial.reason })
              : t("routines.trial.failedNote")
            : t("routines.trial.doneNote")}
      </p>

      {sends.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {sends.map(({ to, words }, at) => (
            <li key={at} data-trial-send className="rounded-lg bg-elevated px-3.5 py-3">
              <p className="text-footnote font-semibold break-words">
                {t("routines.trial.to", { to })}
              </p>
              <p className="mt-1 max-h-60 overflow-y-auto text-footnote whitespace-pre-wrap break-words select-text compact:text-subhead">
                {words}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {running ? null : (
        <>
          <Lines label={t("routines.trial.changes")} name="changes" lines={changes} />
          <Lines label={t("routines.trial.untried")} name="untried" lines={untried} />
        </>
      )}
      {trial.output ? (
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-footnote font-semibold text-ink-2 compact:text-subhead">
            {t("routines.trial.result")}
          </summary>
          <div className="text-subhead break-words">
            <Markdown text={trial.output} at={trial.startedAt} />
          </div>
        </details>
      ) : trial.quiet ? (
        <p data-trial-quiet className="mt-3 text-footnote text-ink-2 compact:text-subhead">
          {t("routines.runs.quietLine")}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {running ? null : (
          <>
            {routine.status === "paused" ? (
              <Button data-action="trial-turn-on" variant="primary" onClick={onTurnOn}>
                {t("routines.trial.turnOn")}
              </Button>
            ) : null}
            <Button data-action="trial-again" busy={trying.starting} onClick={trying.start}>
              {t("routines.trial.again")}
            </Button>
          </>
        )}
        <Button data-action="trial-close" busy={trying.ending} onClick={trying.end}>
          {t(running ? "routines.trial.stop" : "routines.trial.close")}
        </Button>
      </div>
    </section>
  );
}

function Lines({ label, name, lines }: { label: string; name: string; lines: string[] }) {
  if (lines.length === 0) return null;
  const items: ReactNode[] = lines.map((line, at) => (
    <li key={at} className="break-words">
      {line}
    </li>
  ));
  return (
    <div data-trial-lines={name} className="mt-3 text-footnote compact:text-subhead">
      <p className="font-semibold">{label}</p>
      <ul className="mt-0.5 space-y-0.5 text-ink-2">{items}</ul>
    </div>
  );
}
