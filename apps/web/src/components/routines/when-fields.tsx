import type { Routine, RoutineChoices } from "@novogent/api/schemas/routines";
import { dayKey, draftZone, withKind, type RoutineDraft, type WhenKind } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Select } from "@novogent/ui/components/select";
import { useId } from "react";

import { ChoiceList } from "@/components/choice-list";
import { DateField } from "@/components/date-field";
import { TimeField } from "@/components/time-field";

import { ClockChoice } from "./clock-choice";
import { DayPicker, Field } from "./controls";
import { StartFields } from "./start-fields";
import { EveryField, HoursField, LineField, MonthDayField, YearDayField } from "./rhythm-fields";

const NO_GROUP = "none";

/**
 * When a routine runs and how its results arrive, shared by the new-routine and edit sheets.
 * `kinds` are the rhythms offered: a ready-made routine runs at a time; the person's own may have
 * any of them; an edited one may keep a schedule set elsewhere. `notify` offers
 * when the person hears about a run, which a new routine asks and its page changes later.
 * `routine` is the one an edit changes.
 */
export function WhenFields({
  draft,
  onChange,
  routine,
  kinds,
  singleDay = false,
  keepText,
  botId,
  botName,
  owner,
  channels,
  groups,
  review,
  past,
  notify = false,
}: {
  draft: RoutineDraft;
  onChange: (draft: RoutineDraft) => void;
  routine?: Routine;
  kinds: readonly WhenKind[];
  singleDay?: boolean;
  keepText?: string;
  botId: string;
  botName: string;
  owner: boolean;
  channels: RoutineChoices["channels"];
  groups: RoutineChoices["groups"];
  review: boolean;
  past: boolean;
  notify?: boolean;
}) {
  const { t } = useTranslation();
  const when = useId();
  const time = useId();
  const days = useId();
  const date = useId();
  const dateLabel = useId();
  const group = useId();
  const set = (change: Partial<RoutineDraft>) => onChange({ ...draft, ...change });
  const kindLabel: Record<WhenKind, string> = {
    time: t("routines.form.atTime"),
    times: t("routines.form.times"),
    every: t("routines.form.hourly"),
    month: t("routines.form.monthly"),
    year: t("routines.form.yearly"),
    once: t("routines.form.once"),
    cron: t("routines.form.custom"),
    keep: t("routines.form.keep"),
  };
  const pastHint = past ? (
    <span className="text-footnote text-danger">{t("routines.form.problem.past")}</span>
  ) : null;

  const looks = draft.starts !== null && draft.starts.kind !== "call";

  return (
    <>
      {/* A ready-made routine is one kind of work at one kind of time. */}
      {kinds.length > 1 ? (
        <StartFields
          botId={botId}
          botName={botName}
          draft={draft}
          onChange={onChange}
          owner={owner}
        />
      ) : null}
      {kinds.length > 1 ? (
        <Field
          label={t(looks ? "routines.starts.looks" : "routines.form.when")}
          labelId={when}
          note={looks ? t("routines.starts.looksNote", { name: botName }) : undefined}
        >
          <Select
            name="when"
            aria-labelledby={when}
            value={draft.kind}
            onValueChange={(kind) => onChange(withKind(draft, kind))}
            options={kinds
              .filter((kind) => !looks || kind !== "once")
              .map((kind) => ({ value: kind, label: kindLabel[kind] }))}
            className="h-12"
          />
        </Field>
      ) : null}

      {draft.kind === "keep" && keepText ? (
        <p className="-mt-3 px-1 text-footnote text-ink-2">
          {t("routines.form.keepNote", { text: keepText })}
        </p>
      ) : null}

      {draft.kind === "every" ? (
        <EveryField value={draft.every} onChange={(every) => set({ every })} />
      ) : null}
      {draft.kind === "times" ? <HoursField draft={draft} onChange={set} /> : null}
      {draft.kind === "month" ? (
        <MonthDayField value={draft.monthDay} onChange={(monthDay) => set({ monthDay })} />
      ) : null}
      {draft.kind === "year" ? <YearDayField draft={draft} onChange={set} /> : null}
      {draft.kind === "cron" ? (
        <LineField value={draft.line} onChange={(line) => set({ line })} />
      ) : null}

      {draft.kind === "once" ? (
        <Field label={t("routines.form.date")} labelFor={date} labelId={dateLabel}>
          <DateField
            id={date}
            labelledBy={dateLabel}
            value={draft.onceDate}
            min={dayKey(Date.now(), draftZone(draft))}
            onChange={(onceDate) => set({ onceDate })}
          />
        </Field>
      ) : null}

      {draft.kind === "time" ||
      draft.kind === "once" ||
      draft.kind === "month" ||
      draft.kind === "year" ? (
        <Field
          label={t("routines.form.time")}
          labelId={time}
          hint={draft.kind === "once" ? pastHint : null}
        >
          <TimeField
            labelledBy={time}
            name="time"
            minutes={draft.hour * 60 + draft.minute}
            onChange={(minutes) => set({ hour: Math.floor(minutes / 60), minute: minutes % 60 })}
          />
        </Field>
      ) : null}

      <ClockChoice draft={draft} routine={routine} onChange={(zone) => set({ zone })} />

      {draft.kind === "time" || draft.kind === "times" ? (
        <Field
          label={singleDay ? t("routines.form.day") : t("routines.form.days")}
          labelId={days}
          hint={
            draft.days.length === 0 ? (
              <span className="text-footnote text-danger">{t("routines.form.problem.days")}</span>
            ) : null
          }
        >
          <DayPicker
            labelledBy={days}
            days={draft.days}
            single={singleDay}
            onChange={(picked) => set({ days: picked })}
          />
        </Field>
      ) : null}

      <ResultChoice
        value={draft.result}
        onChange={(result) => set({ result })}
        botName={botName}
        review={review}
      />

      {channels.length > 0 ? (
        <ul aria-label={t("routines.form.results")} className="-mt-3 card overflow-hidden">
          {channels.map((channel) => {
            const on = draft.channels.includes(channel.id);
            return (
              <li key={channel.id} className="not-first:separator-t">
                <label className="flex min-h-13 cursor-pointer items-center gap-3 px-4 py-3 text-subhead">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      set({
                        channels: on
                          ? draft.channels.filter((c) => c !== channel.id)
                          : [...draft.channels, channel.id],
                      })
                    }
                    className="size-5 accent-[var(--ng-accent)]"
                  />
                  {t("routines.form.alsoOn", { channel: channel.name })}
                </label>
              </li>
            );
          })}
        </ul>
      ) : null}

      {groups.length > 0 || draft.groupId ? (
        <Field
          label={t("routines.group.label")}
          labelId={group}
          note={draft.groupId ? t("routines.group.note") : undefined}
        >
          <Select
            name="routine-group"
            aria-labelledby={group}
            value={draft.groupId ?? NO_GROUP}
            onValueChange={(id) => set({ groupId: id === NO_GROUP ? null : id })}
            className="h-12"
            options={[
              { value: NO_GROUP, label: t("routines.group.none") },
              ...groups.map(({ id, name }) => ({ value: id, label: name })),
              ...(draft.groupId && !groups.some(({ id }) => id === draft.groupId)
                ? [{ value: draft.groupId, label: t("routines.group.notYours") }]
                : []),
            ]}
          />
        </Field>
      ) : null}

      {notify ? (
        <NotifyChoice value={draft.notify} onChange={(choice) => set({ notify: choice })} />
      ) : null}
    </>
  );
}

/**
 * How a routine's results arrive: a card in the chat, the Bot's review, or the list of runs.
 * `review` says whether the Bot can review them in the person's own chat.
 */
export function ResultChoice({
  value,
  onChange,
  botName,
  review,
}: {
  review: boolean;
  value: RoutineDraft["result"];
  onChange: (value: RoutineDraft["result"]) => void;
  botName: string;
}) {
  const { t } = useTranslation();
  return (
    <ChoiceList
      legend={t("routines.form.results")}
      value={value}
      onChange={onChange}
      options={[
        {
          value: "card",
          label: t("routines.form.result.card"),
          hint: t("routines.form.result.cardNote", { name: botName }),
        },
        ...(review || value === "review"
          ? [
              {
                value: "review" as const,
                label: t("routines.form.result.review", { name: botName }),
                hint: t("routines.form.result.reviewNote", { name: botName }),
              },
            ]
          : []),
        {
          value: "list",
          label: t("routines.form.result.list"),
          hint: t("routines.form.result.listNote"),
        },
      ]}
    />
  );
}

/** When the person hears about a routine's runs: only what needs them, or every run. */
export function NotifyChoice({
  value,
  onChange,
}: {
  value: RoutineDraft["notify"];
  onChange: (value: RoutineDraft["notify"]) => void;
}) {
  const { t } = useTranslation();
  return (
    <ChoiceList
      legend={t("routines.form.notify")}
      value={value}
      onChange={onChange}
      options={[
        {
          value: "needs",
          label: t("routines.form.notifyChoice.needs"),
          hint: t("routines.form.notifyChoice.needsNote"),
        },
        {
          value: "every",
          label: t("routines.form.notifyChoice.every"),
          hint: t("routines.form.notifyChoice.everyNote"),
        },
      ]}
    />
  );
}
