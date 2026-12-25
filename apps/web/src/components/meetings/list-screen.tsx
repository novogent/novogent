import {
  MEETING_LOBBY_MINUTES,
  MEETING_WORDS_DAYS,
  type MeetingsPage,
} from "@novogent/api/schemas/meetings";
import { useMeetings, useMeetingWords, useStartMeeting, useWhen } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { CalendarDays, Check, CircleAlert, Video } from "lucide-react";
import { useId } from "react";

import { BotSubpage } from "@/components/connections/bot-subpage";
import { TextField } from "@/components/connections/fields";
import { ButtonRow, LinkRow, ListGroup, Tile } from "@/components/settings/list";
import { EmptyState, Loaded, Notice } from "@/components/states";

import { CallCard } from "./call-card";

type View = ReturnType<typeof useMeetings>;

/** A Bot's notes of Google Meet calls (/bots/<id>/meetings): send it to one, and read your own. */
export function MeetingsScreen({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const view = useMeetings(botId);
  const { name } = view;
  return (
    <BotSubpage
      botId={botId}
      title={t("meetings.title")}
      intro={<p>{t("meetings.intro", { name })}</p>}
    >
      <Loaded query={view.query} failed={t("meetings.loadError")} rows={3}>
        {(page) => (
          <div className="space-y-6">
            {view.running ? (
              <CallCard meeting={view.running} now={view.now} name={name} />
            ) : (
              <Begin botId={botId} page={page} view={view} />
            )}
            <Calls page={page} view={view} />
          </div>
        )}
      </Loaded>
    </BotSubpage>
  );
}

/** The form, or what stands before it: a set-up, a right, a computer that cannot. */
function Begin({ botId, page, view }: { botId: string; page: MeetingsPage; view: View }) {
  const { t } = useTranslation();
  const { name, setUp } = view;
  if (page.ready === "unfit")
    return (
      <EmptyState title={t("meetings.unfit.title", { name })}>
        {t("meetings.unfit.body")}
      </EmptyState>
    );
  if (page.ready === "away")
    return (
      <Notice tone="warning" icon={<CircleAlert />}>
        {t("meetings.away", { name })}
      </Notice>
    );
  if (page.ready === "ready")
    return page.starts ? (
      <>
        <StartForm botId={botId} name={name} />
        <Facts name={name} />
      </>
    ) : (
      <Notice>{t("meetings.noRight", { name })}</Notice>
    );
  return (
    <section id="meetings-set-up" className="card space-y-3 p-4">
      <h2 className="font-heading text-title">{t("meetings.setUp.title", { name })}</h2>
      <p className="text-subhead text-pretty text-ink-2">
        {t(page.setsUp ? "meetings.setUp.body" : "meetings.setUp.owner", { name })}
      </p>
      {page.ready === "failed" ? (
        <Notice tone="danger" icon={<CircleAlert />}>
          {t("meetings.setUp.failed")}
        </Notice>
      ) : null}
      <p role="status" className="text-footnote text-pretty text-ink-2 empty:hidden">
        {page.ready === "settingUp" ? t("meetings.setUp.working") : null}
      </p>
      {page.setsUp ? (
        <Button
          variant="primary"
          data-action="set-up-meetings"
          busy={setUp.isPending || page.ready === "settingUp"}
          onClick={() => setUp.mutate()}
        >
          {t("meetings.setUp.action")}
        </Button>
      ) : null}
    </section>
  );
}

function StartForm({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const heading = useId();
  const spoken = useId();
  const form = useStartMeeting(botId, name);
  return (
    <>
      <form
        id="meeting-start"
        aria-labelledby={heading}
        noValidate
        autoComplete="off"
        className="card space-y-4 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          form.send();
        }}
      >
        <h2 id={heading} className="font-heading text-title">
          {t("meetings.start.title")}
        </h2>
        <TextField
          id="meeting-link"
          label={t("meetings.start.link")}
          hint={t("meetings.start.linkHint")}
          error={form.linkProblem}
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={500}
          value={form.link}
          onChange={form.setLink}
        />
        <div className="space-y-2">
          <label htmlFor={spoken} className="block px-1 text-footnote font-medium text-ink-2">
            {t("meetings.start.language")}
          </label>
          <Select
            id={spoken}
            name="callLanguage"
            value={form.language}
            onValueChange={form.setLanguage}
            options={form.languages}
          />
        </div>
        {form.problem ? <Notice tone="danger">{form.problem}</Notice> : null}
        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            data-action="take-notes"
            busy={form.busy}
            disabled={!form.link.trim()}
          >
            {t("meetings.start.action")}
          </Button>
        </div>
      </form>
      <FromCalendar botId={botId} form={form} />
    </>
  );
}

/** The calls of the next day in the person's own calendar; a press fills the form with one. */
function FromCalendar({
  botId,
  form,
}: {
  botId: string;
  form: ReturnType<typeof useStartMeeting>;
}) {
  const { t } = useTranslation();
  const { ahead } = useWhen();
  const { data, isPending, isError } = form.upcoming;
  if (isPending) return null;
  const connects = data?.connected === false && data.meetings.length === 0;
  return (
    <div id="meetings-upcoming">
      <ListGroup
        title={t("meetings.upcoming.title")}
        footer={
          connects
            ? null
            : isError
              ? t("meetings.upcoming.failed")
              : data.meetings.length === 0
                ? t("meetings.upcoming.none")
                : t("meetings.upcoming.footer")
        }
      >
        {connects ? (
          <LinkRow
            to="/bots/$botId/connections"
            params={{ botId }}
            icon={
              <Tile>
                <CalendarDays />
              </Tile>
            }
            title={t("meetings.upcoming.connect")}
            subtitle={t("meetings.upcoming.connectNote")}
            wrap
          />
        ) : (
          data?.meetings.map((each) => (
            <ButtonRow
              key={`${each.link} ${each.startsAt}`}
              icon={
                <Tile>
                  <CalendarDays />
                </Tile>
              }
              title={each.title || t("meetings.untitled")}
              detail={ahead(each.startsAt)}
              trailing={
                form.chosen(each) ? (
                  <Check aria-hidden className="size-4.5 shrink-0" strokeWidth={2} />
                ) : null
              }
              onClick={() => form.choose(each)}
            />
          ))
        )}
      </ListGroup>
    </div>
  );
}

/** What a person has to know before a Bot joins people who did not ask for it. */
function Facts({ name }: { name: string }) {
  const { t } = useTranslation();
  const heading = useId();
  return (
    <section aria-labelledby={heading} id="meeting-facts" className="card space-y-2.5 p-4">
      <h2 id={heading} className="font-heading text-title">
        {t("meetings.facts.title")}
      </h2>
      <ul className="list-disc space-y-2 ps-5 text-subhead text-pretty text-ink-2">
        <li>{t("meetings.facts.notice", { name })}</li>
        <li>{t("meetings.facts.enters", { minutes: MEETING_LOBBY_MINUTES })}</li>
        <li>{t("meetings.facts.server")}</li>
        <li>{t("meetings.facts.source")}</li>
        <li>{t("meetings.facts.kept", { name, days: MEETING_WORDS_DAYS })}</li>
      </ul>
    </section>
  );
}

function Calls({ page, view: { running, now, name } }: { page: MeetingsPage; view: View }) {
  const { t } = useTranslation();
  const { day } = useWhen();
  const words = useMeetingWords(name);
  const ended = page.meetings.filter(({ id }) => id !== running?.id);
  if (ended.length === 0)
    return running ? null : (
      <EmptyState quiet id="meetings-empty">
        {t("meetings.list.empty")}
      </EmptyState>
    );
  return (
    <div id="meetings-list">
      <ListGroup title={t("meetings.list.title")} footer={t("meetings.list.footer")}>
        {ended.map((each) => (
          <LinkRow
            key={each.id}
            to="/bots/$botId/meetings/$meetingId"
            params={{ botId: each.botId, meetingId: each.id }}
            icon={
              <Tile>
                <Video />
              </Tile>
            }
            title={words.title(each)}
            subtitle={words.stage(each, now)}
            detail={day(each.startedAt)}
          />
        ))}
      </ListGroup>
    </div>
  );
}
