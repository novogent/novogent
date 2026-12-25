import type { MeetingNotes } from "@novogent/api/schemas/meetings";
import { dateFormat } from "@novogent/core";
import { useMeeting, useMeetingWords, useWhen } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useNavigate } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { useId, type ReactNode } from "react";

import { BotSubpage } from "@/components/connections/bot-subpage";
import { InlineConfirm } from "@/components/messaging/confirm";
import { ListGroup, Row } from "@/components/settings/list";
import { EmptyState, Loaded, Notice } from "@/components/states";

import { CallCard } from "./call-card";

type View = ReturnType<typeof useMeeting>;

/** One call: where it stands while it runs, then its notes, its tasks and what was said. */
export function MeetingScreen({ botId, id }: { botId: string; id: string }) {
  const { t } = useTranslation();
  const { stamp } = useWhen();
  const view = useMeeting(botId, id);
  const { query, name } = view;
  const words = useMeetingWords(name);
  const held = query.data;
  return (
    <BotSubpage
      botId={botId}
      title={held ? words.title(held) : t("meetings.title")}
      intro={held ? <p>{stamp(held.startedAt)}</p> : null}
      back={{ to: "/bots/$botId/meetings", params: { botId } }}
    >
      {view.gone ? (
        <EmptyState id="meeting-gone">{t("meetings.gone")}</EmptyState>
      ) : (
        <Loaded query={query} failed={t("meetings.loadOne")} rows={4}>
          {(meeting) => (
            <div className="space-y-6">
              {meeting.state === "ended" ? (
                <Outcome meeting={meeting} view={view} />
              ) : (
                <CallCard meeting={meeting} now={view.now} name={name} />
              )}
              {meeting.words ? <Said meeting={meeting} view={view} /> : null}
              {meeting.state === "ended" ? <Remove botId={botId} view={view} /> : null}
            </div>
          )}
        </Loaded>
      )}
    </BotSubpage>
  );
}

/** Why the call ended, and the notes or what keeps them. */
function Outcome({ meeting, view }: { meeting: MeetingNotes; view: View }) {
  const { t } = useTranslation();
  const words = useMeetingWords(view.name);
  const { again } = view;
  return (
    <>
      {meeting.notes === "done" ? (
        <Notes meeting={meeting} view={view} />
      ) : (
        <Notice
          data-notes={meeting.notes}
          {...(meeting.notes === "failed"
            ? { tone: "warning" as const, icon: <CircleAlert /> }
            : {})}
          action={
            meeting.notes === "failed" && meeting.words ? (
              <Button
                size="sm"
                data-action="write-again"
                busy={again.isPending}
                onClick={() => again.mutate(meeting.id)}
              >
                {t("meetings.again")}
              </Button>
            ) : null
          }
        >
          <p role="status">{words.stage(meeting, view.now)}</p>
          {meeting.notes === "failed" && meeting.words ? <p>{words.trouble(meeting)}</p> : null}
        </Notice>
      )}
      <p className="px-1 text-footnote text-pretty text-ink-2">{words.reason(meeting)}</p>
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="card space-y-2 p-4">
      <h2 id={id} className="font-heading text-title">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Notes({ meeting, view }: { meeting: MeetingNotes; view: View }) {
  const { t } = useTranslation();
  const { summary, decisions, tasks } = meeting;
  return (
    <div id="meeting-notes" className="space-y-6">
      <Part title={t("meetings.summary")}>
        <p className="text-body text-pretty whitespace-pre-line select-text" dir="auto">
          {summary}
        </p>
      </Part>
      {decisions.length > 0 ? (
        <Part title={t("meetings.decisions")}>
          <ul className="list-disc space-y-1.5 ps-5 text-body text-pretty select-text">
            {decisions.map((line) => (
              <li key={line} dir="auto">
                {line}
              </li>
            ))}
          </ul>
        </Part>
      ) : null}
      {tasks.length > 0 ? <Tasks meeting={meeting} view={view} /> : null}
    </div>
  );
}

/** The tasks of the call; a press makes a card of each one that somebody here can take on. */
function Tasks({ meeting, view: { add, addable, name } }: { meeting: MeetingNotes; view: View }) {
  const { t } = useTranslation();
  const words = useMeetingWords(name);
  return (
    <div id="meeting-tasks" className="space-y-3">
      <ListGroup title={t("meetings.tasks.title")} footer={t("meetings.tasks.footer")}>
        {meeting.tasks.map((task, place) => (
          <Row
            key={place}
            title={task.text}
            subtitle={words.task(task)}
            wrap
            {...(task.cardId
              ? { detail: t("meetings.tasks.added") }
              : {
                  trailing: (
                    <Button
                      size="sm"
                      data-action="add-task"
                      aria-label={`${t("meetings.tasks.add")}: ${task.text}`}
                      disabled={add.isPending}
                      onClick={() => add.mutate([place])}
                    >
                      {t("meetings.tasks.add")}
                    </Button>
                  ),
                })}
          />
        ))}
      </ListGroup>
      {addable.length > 1 ? (
        <Button
          variant="primary"
          data-action="add-all-tasks"
          busy={add.isPending}
          onClick={() => add.mutate(addable)}
        >
          {t("meetings.tasks.all", { count: addable.length })}
        </Button>
      ) : null}
    </div>
  );
}

function Said({ meeting, view }: { meeting: MeetingNotes; view: View }) {
  const { t, i18n } = useTranslation();
  const { words } = meeting;
  if (!words) return null;
  const until = new Date(words.forgetAt);
  return (
    <section id="meeting-words" className="space-y-3">
      <details className="card px-4">
        <summary className="flex min-h-12 cursor-pointer items-center text-subhead font-medium select-none">
          {t("meetings.words.title")}
        </summary>
        <ol className="space-y-3 pb-4 select-text">
          {words.lines.map((line, at) => (
            <li key={at} className="text-subhead">
              <p className="text-footnote text-ink-2">{line.who}</p>
              <p dir="auto" className="text-pretty break-words">
                {line.said}
              </p>
            </li>
          ))}
        </ol>
      </details>
      <p className="px-1 text-footnote text-pretty text-ink-2">
        {t("meetings.words.footer", {
          date: dateFormat(i18n.language, { dateStyle: "long" }).format(until),
        })}
      </p>
      <InlineConfirm
        trigger={(open, ref) => (
          <Button ref={ref} data-action="forget-words" onClick={open}>
            {t("meetings.words.forget")}
          </Button>
        )}
        title={t("meetings.words.ask")}
        body={t("meetings.words.body")}
        confirm={t("meetings.words.forget")}
        working={t("meetings.words.forget")}
        failed={t("meetings.words.failed")}
        onConfirm={view.forgetWords}
      />
    </section>
  );
}

function Remove({ botId, view }: { botId: string; view: View }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <InlineConfirm
      trigger={(open, ref) => (
        <Button ref={ref} variant="quietDanger" data-action="delete-call" onClick={open}>
          {t("meetings.delete.action")}
        </Button>
      )}
      title={t("meetings.delete.ask")}
      body={t("meetings.delete.body")}
      confirm={t("meetings.delete.action")}
      working={t("meetings.delete.action")}
      failed={t("meetings.delete.failed")}
      onConfirm={() =>
        view.remove(
          () => void navigate({ to: "/bots/$botId/meetings", params: { botId }, replace: true }),
        )
      }
    />
  );
}
