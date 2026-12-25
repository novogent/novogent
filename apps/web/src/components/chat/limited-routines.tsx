import { useLimitedRoutines, useRoutineWords, useSkipWaiting } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";

import { useBotRights } from "@/components/bot-page/rights";

/**
 * The Bot's routines that wait for the same limit as the reply above them, each with the run it
 * would have made and a way to leave that run out. Only for whoever may give the Bot work.
 */
export function LimitedRoutines({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { may } = useBotRights(botId);
  const words = useRoutineWords();
  const skipping = useSkipWaiting();
  const routines = useLimitedRoutines(botId, may("assign"));
  if (!may("assign") || routines.length === 0) return null;
  return (
    <div data-limited-routines className="mt-3">
      <p className="text-footnote text-ink-2">{t("routines.waits.alsoLimited")}</p>
      <ul>
        {routines.map((routine) => {
          const name = words.name(routine);
          const { dueAt = null, skip = false } = routine.waits ?? {};
          return (
            <li
              key={routine.id}
              className="flex min-h-11 items-center gap-3 py-1 not-first:separator-t"
            >
              <span className={cn("min-w-0 flex-1", skip && "text-ink-2 line-through")}>
                <span className="block truncate font-medium">{name}</span>
                {dueAt !== null ? (
                  <span className="block truncate text-footnote text-ink-2 tabular-nums">
                    {words.moment(dueAt)}
                  </span>
                ) : null}
              </span>
              <Button
                size="sm"
                data-action={skip ? "keep-run" : "skip-run"}
                aria-label={t(skip ? "routines.waits.keepFor" : "routines.waits.skipFor", {
                  routine: name,
                })}
                busy={skipping.pending(routine)}
                onClick={() => skipping.set(routine, !skip)}
              >
                {t(skip ? "routines.waits.keep" : "routines.waits.skip")}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
