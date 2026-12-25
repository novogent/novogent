import type { StartsWhen } from "@novogent/api/schemas/routine-starts";
import type { Routine } from "@novogent/api/schemas/routines";
import { describeWhen } from "@novogent/core";
import { useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Link } from "@tanstack/react-router";

import { RoutineCalls } from "./routine-calls";

/** What a routine waits for at an app, how often it looks, whether it can, and what came in. */
export function RoutineStart({
  routine,
  startsWhen,
  botName,
  heading: Heading,
  headingClass,
}: {
  routine: Routine;
  startsWhen: StartsWhen;
  botName: string;
  heading: "h2" | "h3";
  headingClass: string;
}) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const { startTrouble: trouble, waits, botId } = routine;
  return (
    <section aria-labelledby="routine-start">
      <Heading id="routine-start" className={headingClass}>
        {t("routines.starts.detail.title")}
      </Heading>
      <div
        data-routine-start={startsWhen.kind}
        className="space-y-3 rounded-xl bg-fill-1 px-4 py-3"
      >
        <div className="space-y-0.5 text-footnote text-pretty text-ink-2">
          <p className="text-body font-medium break-words text-ink">{words.schedule(routine)}</p>
          {startsWhen.condition ? (
            <p className="break-words">
              {t("routines.starts.detail.only", { condition: startsWhen.condition })}
            </p>
          ) : null}
          <p>
            {t("routines.starts.looks")}: {describeWhen(routine.schedule, words.words)}.{" "}
            {t("routines.starts.looksNote", { name: botName })}
          </p>
          <p>
            {t("routines.starts.detail.perHour", { count: startsWhen.perHour })}{" "}
            {t("routines.starts.detail.paused")}
          </p>
        </div>
        {/* A paused one says it at the top of the page already. */}
        {trouble && !waits ? (
          <p role="status" data-start-trouble={trouble.cause} className="text-footnote text-danger">
            {t(`routines.starts.trouble.${trouble.cause}`)}{" "}
            <Link
              to="/bots/$botId/connections"
              params={{ botId }}
              className="font-medium text-ink underline underline-offset-2"
            >
              {t("routines.starts.connect")}
            </Link>
          </p>
        ) : null}
        <RoutineCalls botId={botId} routineId={routine.id} />
      </div>
    </section>
  );
}
