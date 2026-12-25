import type { Routine } from "@novogent/api/schemas/routines";
import { JOB_ASKS, LOOK_HOURS, LOOKS_USUAL, type ReadyJob, type SetUpJob } from "@novogent/core";
import { useJobResult, useJobSetup, useLook, useStartedTopic } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field as TextField, Textarea } from "@novogent/ui/components/field";
import { Link, useNavigate } from "@tanstack/react-router";
import { useId, useState, type ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { Markdown } from "@/components/chat/markdown";
import { Notice } from "@/components/states";
import { useSentFrom } from "@/lib/sent-from";
import { useBotNames } from "@/lib/use-bot-names";
import { useMainBot } from "@/lib/use-main-bot";

import { Choices } from "./controls";

/** As many characters of notes as one message carries along. */
const NOTES_MAX = 60_000;

/** The jobs that write in the person's name, whose drafts follow their page. */
const WRITES: ReadonlySet<ReadyJob> = new Set(["mail-answers", "mail-follow-up"]);

/**
 * Sets up a ready job. A look asks for the person's own yes, meeting notes open a chat, and any
 * other job shows a first result, made without sending or changing anything, before it is turned on.
 */
export function JobSheet({
  job,
  bots,
  onClose,
}: {
  job: ReadyJob;
  /** The Bots that can do it now. */
  bots: readonly string[];
  onClose: () => void;
}) {
  if (job === "look") return <LookSheet bots={bots} onClose={onClose} />;
  if (job === "after-meeting") return <NotesSheet bots={bots} onClose={onClose} />;
  return <TrySheet job={job} bots={bots} onClose={onClose} />;
}

/** The Bot that does it, chosen when more than one can; the company's main Bot first. */
export function useBotPick(bots: readonly string[]) {
  const main = useMainBot();
  const [picked, setPicked] = useState<string | null>(null);
  const usual = main && bots.includes(main.id) ? main.id : (bots[0] ?? "");
  return { botId: picked && bots.includes(picked) ? picked : usual, pick: setPicked };
}

export function BotPick({
  label,
  bots,
  value,
  onChange,
}: {
  label: string;
  bots: readonly string[];
  value: string;
  onChange: (botId: string) => void;
}) {
  const botName = useBotNames();
  if (bots.length < 2) return null;
  return (
    <Question label={label}>
      {(id) => (
        <Choices
          labelledBy={id}
          value={value}
          options={bots.map((botId) => ({ value: botId, label: botName(botId) }))}
          onChange={onChange}
        />
      )}
    </Question>
  );
}

function Question({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-2">
      <p id={id} className="text-subhead font-medium">
        {label}
      </p>
      {children(id)}
    </div>
  );
}

function TrySheet({
  job,
  bots,
  onClose,
}: {
  job: SetUpJob;
  bots: readonly string[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const name = t(`readyJobs.jobs.${job}.name`);
  const { options, usual } = JOB_ASKS[job];
  const [answer, setAnswer] = useState(usual);
  const { botId, pick } = useBotPick(bots);
  const setup = useJobSetup();
  const { made, failure } = setup;
  const say = (count: number) =>
    job === "mail-follow-up"
      ? t("readyJobs.days", { count })
      : job === "meeting-page"
        ? t("readyJobs.before", { count })
        : t("readyJobs.every", { count });
  const close = () => {
    setup.leave();
    onClose();
  };
  return (
    <Sheet
      open
      // While it is being made there is nothing yet that closing could delete.
      onOpenChange={(open) => {
        if (!open && !setup.starting) close();
      }}
      title={name}
      description={t(`readyJobs.promise.${job}`)}
    >
      {made ? (
        <Result
          key={made.id}
          routine={made}
          keeping={setup.keeping}
          onKeep={() => setup.keep(onClose)}
          onLeave={close}
          onFailed={setup.leave}
        />
      ) : (
        <div className="space-y-5">
          <Question label={t(`readyJobs.jobs.${job}.ask`)}>
            {(id) => (
              <Choices
                labelledBy={id}
                value={answer}
                options={options.map((value) => ({ value, label: say(value) }))}
                onChange={setAnswer}
              />
            )}
          </Question>
          <BotPick label={t("readyJobs.who")} bots={bots} value={botId} onChange={pick} />
          {WRITES.has(job) ? (
            <p className="text-footnote text-pretty text-ink-2">
              {t("readyJobs.styleHint")}{" "}
              <Link
                to="/settings/profile"
                hash="settings-writing"
                className="font-medium text-accent underline-offset-2 hover:underline"
              >
                {t("readyJobs.styleOpen")}
              </Link>
            </p>
          ) : null}
          {failure ? (
            <Notice tone="danger" role="alert" data-job-failure>
              {failure}
            </Notice>
          ) : null}
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            data-action="try-job"
            busy={setup.starting}
            disabled={!botId}
            onClick={() => setup.start({ job, botId, name, answer })}
          >
            {t("readyJobs.setup.try")}
          </Button>
        </div>
      )}
    </Sheet>
  );
}

function Result({
  routine,
  keeping,
  onKeep,
  onLeave,
  onFailed,
}: {
  routine: Routine;
  keeping: boolean;
  onKeep: () => void;
  onLeave: () => void;
  onFailed: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const { trial, sends, changes, running } = useJobResult(routine, onFailed);
  return (
    <div data-job-result={running ? "running" : "done"} className="space-y-4">
      <div role="status">
        <h3 className="text-body font-medium">
          {t(running ? "readyJobs.setup.trying" : "readyJobs.setup.result")}
        </h3>
        {running ? (
          <p className="mt-0.5 text-footnote text-pretty text-ink-2">
            {t("readyJobs.setup.tryingNote")}
          </p>
        ) : null}
      </div>
      {running ? null : (
        <div className="rounded-xl bg-fill-1 px-4 py-3.5 text-subhead break-words">
          {trial?.output ? (
            <Markdown text={trial.output} at={trial.startedAt} />
          ) : (
            <p className="text-pretty">{t("readyJobs.setup.nothing")}</p>
          )}
        </div>
      )}
      {sends.map(({ words }, at) => (
        <p
          key={at}
          className="max-h-60 overflow-y-auto rounded-xl bg-fill-1 px-4 py-3.5 text-footnote whitespace-pre-wrap break-words"
        >
          {words}
        </p>
      ))}
      {!running && changes.length > 0 ? (
        <div className="text-footnote">
          <p className="font-medium">{t("readyJobs.setup.wouldDo")}</p>
          <ul className="mt-0.5 space-y-0.5 text-ink-2">
            {changes.map((line, at) => (
              <li key={at} className="break-words">
                {line}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {running ? null : (
          <Button variant="primary" data-action="keep-job" busy={keeping} onClick={onKeep}>
            {t("readyJobs.setup.keep")}
          </Button>
        )}
        <Button data-action="leave-job" disabled={keeping} onClick={onLeave}>
          {t("readyJobs.setup.leave")}
        </Button>
      </div>
    </div>
  );
}

function LookSheet({ bots, onClose }: { bots: readonly string[]; onClose: () => void }) {
  const { t } = useTranslation();
  const { botId, pick } = useBotPick(bots);
  const [times, setTimes] = useState(LOOKS_USUAL);
  const { start, starting } = useLook();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("readyJobs.jobs.look.name")}
      description={t("readyJobs.look.question")}
    >
      <div className="space-y-5">
        <ul className="space-y-2 rounded-xl bg-fill-1 px-4 py-3.5 text-subhead text-pretty">
          <li>{t("readyJobs.look.does")}</li>
          <li>{t("readyJobs.look.never")}</li>
          <li>{t("readyJobs.look.cost")}</li>
        </ul>
        <Question label={t("readyJobs.look.often")}>
          {(id) => (
            <Choices
              labelledBy={id}
              value={times}
              options={Object.keys(LOOK_HOURS).map((count) => ({
                value: Number(count),
                label: t("readyJobs.look.times", { count: Number(count) }),
              }))}
              onChange={setTimes}
            />
          )}
        </Question>
        <BotPick label={t("readyJobs.who")} bots={bots} value={botId} onChange={pick} />
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          data-action="start-look"
          busy={starting}
          disabled={!botId}
          onClick={() => start({ botId, times }, onClose)}
        >
          {t("readyJobs.look.yes")}
        </Button>
      </div>
    </Sheet>
  );
}

function NotesSheet({ bots, onClose }: { bots: readonly string[]; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { botId, pick } = useBotPick(bots);
  const [notes, setNotes] = useState("");
  const { busy, send } = useStartedTopic({
    mark: useSentFrom(),
    open: ({ botId: at, topic }) =>
      void navigate({ to: "/bots/$botId", params: { botId: at }, search: { topic } }),
  });
  const given = notes.trim();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("readyJobs.jobs.after-meeting.name")}
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (given && !busy) send({ botId, text: t("readyJobs.after.message"), quoted: given });
        }}
      >
        <TextField label={t("readyJobs.after.notes")} hint={t("readyJobs.after.notesHint")}>
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              aria-describedby={describedBy}
              name="meeting-notes"
              rows={8}
              maxLength={NOTES_MAX}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="max-h-80"
            />
          )}
        </TextField>
        <BotPick label={t("readyJobs.who")} bots={bots} value={botId} onChange={pick} />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          busy={busy}
          disabled={!given || !botId}
        >
          {t("readyJobs.after.send")}
        </Button>
      </form>
    </Sheet>
  );
}
