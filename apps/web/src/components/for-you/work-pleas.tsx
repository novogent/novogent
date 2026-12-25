import type { MissedRoutines, WorkPlea } from "@novogent/api/schemas/pleas";
import { pleaStanding } from "@novogent/core";
import { useMissed, useRoutineWords, useWorkPlea } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { AlarmClockOff, CirclePause } from "lucide-react";

import { Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

import { RemoveItem } from "./put-off";

/** The stopped Bots people ask this owner about, one card each however many of them asked. */
export function WorkPleas({ pleas }: { pleas: readonly WorkPlea[] }) {
  if (pleas.length === 0) return null;
  return (
    <ul id="for-you-pleas" className="flex flex-col gap-3">
      {pleas.map((plea) => (
        <li key={plea.botId ?? "company"}>
          <PleaCard plea={plea} />
        </li>
      ))}
    </ul>
  );
}

/** A removed plea, named by the Bot that is stopped. */
export function PleaTitle({ plea }: { plea: WorkPlea }) {
  return useWorkPlea(plea, useBotNames()).title;
}

function PleaCard({ plea }: { plea: WorkPlea }) {
  const { t } = useTranslation();
  const botName = useBotNames();
  const { title, lines, resumeLabel, resuming, resume, raisable } = useWorkPlea(plea, botName);
  return (
    <Notice tone="warning" icon={<CirclePause />} data-plea={plea.botId ?? "company"}>
      <h2 className="font-medium">{title}</h2>
      {lines.map((line) => (
        <p key={line} className="mt-0.5 break-words text-ink-2">
          {line}
        </p>
      ))}
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" data-action="let-work" busy={resuming} onClick={resume}>
          {resumeLabel}
        </Button>
        {raisable ? (
          <Link
            to="/company/budget"
            data-action="raise-limit"
            className={buttonVariants({ size: "sm" })}
          >
            {t("shell.forYou.plea.raise")}
          </Link>
        ) : null}
        <RemoveItem size="sm" standing={pleaStanding(plea)} />
      </div>
    </Notice>
  );
}

/** The routines whose time passed while their Bot was stopped, one card for each Bot. */
export function MissedWork({ missed }: { missed: readonly MissedRoutines[] }) {
  if (missed.length === 0) return null;
  return (
    <ul id="for-you-missed" className="flex flex-col gap-3">
      {missed.map((each) => (
        <li key={each.botId}>
          <MissedCard missed={each} />
        </li>
      ))}
    </ul>
  );
}

function MissedCard({ missed: { botId, routines } }: { missed: MissedRoutines }) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const name = useBotNames()(botId);
  const { pending, run, leaving, leaveAll } = useMissed(botId);
  return (
    <Notice icon={<AlarmClockOff />} data-missed={botId}>
      <h2 className="font-medium">{t("shell.forYou.missed.title", { name })}</h2>
      <p className="mt-0.5 text-ink-2">{t("shell.forYou.missed.body")}</p>
      <ul className="mt-2">
        {routines.map((routine) => (
          <li
            key={routine.id}
            className="flex min-h-13 items-center gap-3 py-1 not-first:separator-t"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">{routine.name}</span>
              <span className="text-footnote text-ink-2">
                {t("shell.forYou.missed.due", { when: moment(routine.dueAt) })}
              </span>
            </span>
            <Button
              size="sm"
              data-action="run-now"
              aria-label={t("shell.forYou.repair.runNowFor", { routine: routine.name })}
              busy={pending(routine.id)}
              onClick={() => run(routine.id)}
            >
              {t("shell.forYou.repair.runNow")}
            </Button>
          </li>
        ))}
      </ul>
      <Button size="sm" className="mt-2.5" data-action="leave" busy={leaving} onClick={leaveAll}>
        {t("shell.forYou.repair.leave")}
      </Button>
    </Notice>
  );
}
