import { useCallWords, useRoutineCalls, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useId } from "react";

/**
 * What came in for a routine that a call or an event starts, the newest first, each with what became
 * of it and why it started nothing. The words of a call are never kept, so there are none to open.
 */
export function RoutineCalls({ botId, routineId }: { botId: string; routineId: string }) {
  const { t } = useTranslation();
  const titleId = useId();
  const words = useCallWords();
  const { moment } = useRoutineWords();
  const list = useRoutineCalls({ botId, routineId });
  if (list.failed)
    return (
      <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-footnote text-ink-2">{t("routines.calls.failed")}</p>
        <Button size="sm" data-action="retry-calls" onClick={list.reread}>
          {t("common.retry")}
        </Button>
      </div>
    );
  if (!list.calls) return null;
  return (
    <div data-routine-calls>
      <p id={titleId} className="text-footnote font-semibold">
        {t("routines.calls.title")}
      </p>
      {list.full ? (
        <p role="status" className="mt-1 text-footnote text-pretty text-danger">
          {t(list.waits ? "routines.calls.fullWaits" : "routines.calls.full")}
        </p>
      ) : null}
      {list.calls.length === 0 ? (
        <p className="mt-1 text-footnote text-ink-2">{t("routines.calls.none")}</p>
      ) : (
        <>
          <ul aria-labelledby={titleId} className="mt-1 divide-y divide-line">
            {list.calls.map((call) => {
              const why = words.why(call);
              return (
                <li key={call.id} data-call={call.outcome} className="py-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <span
                      className={cn(
                        "min-w-0 truncate text-footnote font-medium",
                        why ? "text-ink-2" : null,
                      )}
                    >
                      {words.result(call)}
                    </span>
                    <time
                      dateTime={new Date(call.at).toISOString()}
                      className="shrink-0 text-caption text-ink-2 tabular-nums"
                    >
                      {moment(call.at)}
                    </time>
                  </div>
                  <p className="text-caption text-pretty break-words text-ink-2">
                    {[
                      words.event(call),
                      why,
                      call.times > 1 ? t("routines.calls.times", { count: call.times }) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </li>
              );
            })}
          </ul>
          {list.more ? (
            <Button
              variant="accent"
              size="sm"
              aria-expanded={list.all}
              onClick={() => list.setAll(!list.all)}
              className="-ms-3"
            >
              {list.all ? t("routines.runs.showLess") : t("routines.runs.showAll")}
            </Button>
          ) : null}
          <p className="mt-1 text-caption text-ink-2">{t("routines.calls.note")}</p>
        </>
      )}
    </div>
  );
}
