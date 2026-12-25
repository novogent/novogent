import { useReadyJobs, type ListedJob } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { ListSkeleton, LoadError } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

import { JobSheet } from "./job-sheet";

/** The app whose account each kind of job reads, as a Bot's Connections page opens it. */
const APP = { mail: "gmail", calendar: "googlecalendar" } as const;

/**
 * The ready jobs, one a row: named by what comes out of it, with an example of a result and whether
 * it can start now. Choosing one asks what it needs and shows a first result before anything stays.
 */
export function ReadyJobs() {
  const { t } = useTranslation();
  const { jobs, pending, failed, retry } = useReadyJobs();
  const [chosen, setChosen] = useState<ListedJob["key"] | null>(null);
  const open = jobs.find(({ key }) => key === chosen);
  if (pending) return <ListSkeleton label={t("common.loading")} rows={4} />;
  if (failed) return <LoadError message={t("readyJobs.loadError")} onRetry={retry} />;
  return (
    <>
      <ul id="ready-jobs" className="card overflow-hidden">
        {jobs.map((job) => (
          <JobRow key={job.key} job={job} onChoose={() => setChosen(job.key)} />
        ))}
      </ul>
      {open?.state?.state === "ready" ? (
        <JobSheet job={open.key} bots={open.state.bots} onClose={() => setChosen(null)} />
      ) : null}
    </>
  );
}

function JobRow({ job, onChoose }: { job: ListedJob; onChoose: () => void }) {
  const { t, i18n } = useTranslation();
  const botName = useBotNames();
  const { key, state, done } = job;
  const name = t(`readyJobs.jobs.${key}.name`);
  const first = done[0];
  const lacks =
    state?.state === "connect" || state?.state === "askOwner"
      ? t(
          state.account === "mail"
            ? state.signIn
              ? "readyJobs.state.signInMail"
              : "readyJobs.state.needsMail"
            : state.signIn
              ? "readyJobs.state.signInCalendar"
              : "readyJobs.state.needsCalendar",
        )
      : null;
  const line = first
    ? t("readyJobs.state.done", {
        bots: new Intl.ListFormat(i18n.language).format([
          ...new Set(done.map(({ botId }) => botName(botId))),
        ]),
      })
    : state?.state === "ready"
      ? t("readyJobs.state.ready")
      : state?.state === "askOwner"
        ? `${lacks}. ${t("readyJobs.state.askOwner")}`
        : (lacks ?? t("readyJobs.state.unread"));
  return (
    <li
      data-job={key}
      data-state={first ? "done" : state?.state}
      className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-3.5 not-first:separator-t"
    >
      <div className="min-w-55 flex-1">
        <h3 className="text-body font-medium text-pretty">{name}</h3>
        <p className="mt-0.5 text-footnote text-pretty text-ink-2">
          {t(`readyJobs.jobs.${key}.example`)}
        </p>
        <p className="mt-1 text-footnote font-medium text-pretty">{line}</p>
      </div>
      {first ? (
        <Link
          to="/bots/$botId/routines/$routineId"
          params={first}
          aria-label={`${t("readyJobs.show")}: ${name}`}
          className={buttonVariants({ variant: "secondary" })}
        >
          {t("readyJobs.show")}
        </Link>
      ) : state?.state === "ready" ? (
        <Button
          data-action="choose-job"
          aria-label={`${t("readyJobs.choose")}: ${name}`}
          onClick={onChoose}
        >
          {t("readyJobs.choose")}
        </Button>
      ) : state?.state === "connect" ? (
        <Link
          to="/bots/$botId/connections"
          params={{ botId: state.botId }}
          search={{ app: APP[state.account] }}
          aria-label={`${t("readyJobs.connect")}: ${name}`}
          className={buttonVariants({ variant: "secondary" })}
        >
          {t("readyJobs.connect")}
        </Link>
      ) : null}
    </li>
  );
}
