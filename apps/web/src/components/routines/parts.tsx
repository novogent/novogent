import type { Routine, RoutineList } from "@novogent/api/schemas/routines";
import { waitNeedsPerson, type GalleryKey } from "@novogent/core";
import {
  useBotOf,
  useRoutineGroup,
  useRoutineToggle,
  useRoutineWait,
  useSkipWaiting,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import {
  AlarmClock,
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarClock,
  CookingPot,
  Hourglass,
  Newspaper,
  PenLine,
  Sunrise,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { BackButton } from "@/components/back-button";
import { BotFace } from "@/components/bot-face";
import { useBotOptions } from "@/components/bot-options";
import { PausedNotice } from "@/components/company/pause";
import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { Notice } from "@/components/states";

const PRESET_ICONS: Record<GalleryKey | "own", LucideIcon> = {
  "morning-brief": Sunrise,
  "custom-reminder": Bell,
  "news-digest": Newspaper,
  "workday-start": Briefcase,
  "weekly-review": CalendarCheck,
  "meal-plan": CookingPot,
  own: PenLine,
};

/** A routine's icon chip in the Bot's colour: a preset's own icon, or a clock for the rest. */
export function Glyph({
  preset,
  once = false,
  size = 40,
}: {
  preset?: GalleryKey | "own";
  once?: boolean;
  size?: 36 | 40;
}) {
  const Icon = preset ? PRESET_ICONS[preset] : once ? CalendarClock : AlarmClock;
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-md bg-accent-soft text-accent ${size === 36 ? "size-9" : "size-10"}`}
    >
      <Icon className="size-5" strokeWidth={2} />
    </span>
  );
}

/** A missing Bot leaves its scheduler's state unknown. */
export function RoutinesHeld({ list }: { list: RoutineList }) {
  return (
    <>
      <PausedNotice />
      {list.offline.length ? <RoutinesUnavailable ids={list.offline} /> : null}
      {list.scheduler.running ? null : <SchedulerStopped />}
    </>
  );
}

function RoutinesUnavailable({ ids }: { ids: string[] }) {
  const { t, i18n } = useTranslation();
  const { roster } = useShell();
  const machines = useBotMachines();
  const missing = new Set(ids);
  const names = roster.rows
    .filter((row) => missing.has(row.id))
    .map((row) => machines.get(row.id)?.botName ?? row.bot.name);
  return (
    <section role="status" aria-labelledby="routines-unavailable">
      <Notice tone="warning" icon={<TriangleAlert strokeWidth={2} />}>
        <h2 id="routines-unavailable" className="font-semibold">
          {t("routines.offline", { count: ids.length })}
        </h2>
        {names.length ? (
          <p className="mt-0.5 text-footnote text-ink-2">{joinList(names, i18n.language)}</p>
        ) : null}
      </Notice>
    </section>
  );
}

function SchedulerStopped() {
  const { t } = useTranslation();
  return (
    <section role="status" aria-labelledby="routines-stopped">
      <Notice tone="warning" icon={<TriangleAlert strokeWidth={2} />}>
        <h2 id="routines-stopped" className="font-semibold">
          {t("routines.stopped.title")}
        </h2>
        <p className="mt-0.5 text-footnote text-ink-2">{t("routines.stopped.body")}</p>
      </Notice>
    </section>
  );
}

/** Where the check of a routine's last run stands, and what the Bot that checked it wrote. */
export function ReportNote({ report }: { report: NonNullable<Routine["report"]> }) {
  const { t } = useTranslation();
  const { name } = useBotOf(report.by);
  return (
    <div
      data-report={report.status}
      className="mt-3 rounded-xl bg-fill-1 px-3.5 py-3 text-footnote compact:text-subhead"
    >
      <p className="font-semibold">{t(`routines.detail.report.${report.status}`, { name })}</p>
      {report.note ? <p className="mt-1 break-words text-ink-2">{report.note}</p> : null}
    </div>
  );
}

/** The group a routine's results also go to, or why the newest one stayed out of it. */
export function GroupNote({
  routine,
  group,
}: {
  routine: Routine;
  group: NonNullable<Routine["group"]>;
}) {
  const { t } = useTranslation();
  const name = useRoutineGroup(routine);
  const { name: bot } = useBotOf(routine.botId);
  if (name === undefined && !group.miss) return null;
  return (
    <p
      data-routine-group={group.miss ?? "in"}
      className="mt-3 rounded-xl bg-fill-1 px-3.5 py-3 text-footnote break-words compact:text-subhead"
    >
      {group.miss
        ? t(`routines.group.miss.${group.miss}`, { bot })
        : name
          ? t("routines.group.to", { group: name })
          : t("routines.group.toOther")}
    </p>
  );
}

/** Who checks a routine's results: the Bot above when something goes wrong, or one Bot every time. */
export function CheckerChoice({
  botId,
  botName,
  value,
  onChange,
}: {
  botId: string;
  botName: string;
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const others = useBotOptions(
    roster.rows.flatMap((row) => (row.bot && row.id !== botId ? [row.bot] : [])),
  );
  return (
    <Field
      label={t("routines.form.checker.label")}
      hint={
        value
          ? t("routines.form.checker.everyNote")
          : t("routines.form.checker.aboveNote", { name: botName })
      }
    >
      {({ id, describedBy }) => (
        <Select
          id={id}
          name="routine-checker"
          value={value ?? ""}
          onValueChange={(next) => onChange(next || null)}
          options={[{ value: "", label: t("routines.form.checker.above") }, ...others]}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );
}

/** A failing routine, told once for the whole streak, with what to do about it. */
export function FailingNote({
  failing,
  botName,
  className,
}: {
  failing: NonNullable<Routine["failing"]>;
  botName: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const headline =
    failing.kind === "delivery"
      ? t("routines.failing.delivery")
      : t("routines.failing.run", { count: failing.times });
  return (
    <div
      data-failing={failing.kind}
      className={cn("flex items-start gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3", className)}
    >
      <TriangleAlert
        className="mt-px size-4.5 shrink-0 text-warning"
        strokeWidth={2.1}
        aria-hidden
      />
      <div className="min-w-0 flex-1 text-footnote compact:text-subhead">
        <p className="font-semibold">{headline}</p>
        {failing.reason ? <p>{t("routines.failing.reason", { reason: failing.reason })}</p> : null}
        <p className="mt-1 text-ink-2">{t("routines.failing.help", { name: botName })}</p>
      </div>
    </div>
  );
}

/** Why a routine waits and what ends the wait; its run can be left out while it waits. */
export function WaitNote({ routine, className }: { routine: Routine; className?: string }) {
  const { t } = useTranslation();
  const says = useRoutineWait();
  const skipping = useSkipWaiting();
  const { pending, toggle } = useRoutineToggle();
  const { waits } = routine;
  if (!waits) return null;
  const calm = !waitNeedsPerson(waits);
  return (
    <div
      data-waits={waits.cause}
      className={cn(
        "flex items-start gap-2.5 rounded-xl px-3.5 py-3",
        calm ? "bg-fill-1" : "bg-warning-soft",
        className,
      )}
    >
      <Hourglass
        className={cn("mt-px size-4.5 shrink-0", calm ? "text-ink-2" : "text-warning")}
        strokeWidth={2.1}
        aria-hidden
      />
      <div className="min-w-0 flex-1 text-footnote compact:text-subhead">
        <p className="font-semibold">{says.line(waits)}</p>
        {routine.startTrouble ? (
          <p>{t(`routines.starts.trouble.${routine.startTrouble.cause}`)}</p>
        ) : waits.reason ? (
          <p>{t("routines.failing.reason", { reason: waits.reason })}</p>
        ) : null}
        <p className="mt-1 text-ink-2">{says.help(waits)}</p>
        {says.skippable(waits) ? (
          <Button
            size="sm"
            data-action={waits.skip ? "keep-run" : "skip-run"}
            busy={skipping.pending(routine)}
            onClick={() => skipping.set(routine, !waits.skip)}
            className="mt-2"
          >
            {t(waits.skip ? "routines.waits.keep" : "routines.waits.skip")}
          </Button>
        ) : null}
        {waits.cause === "unread" ? (
          <Button
            size="sm"
            data-action="run-as-before"
            busy={pending(routine)}
            onClick={() => toggle(routine, true)}
            className="mt-2"
          >
            {t("routines.waits.asBefore")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** The routines of a Bot that is gone, or not open to the person: that, and the way back. */
export function RoutinesBotGone({ botId }: { botId: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-pane flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="sr-only">{t("routines.title")}</h1>
      <BotFace botId={botId} size={64} state="offline" />
      <p className="text-title">{t("routines.botGone")}</p>
      <BackButton fallback={{ to: "/" }} />
    </div>
  );
}
