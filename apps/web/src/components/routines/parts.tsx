import type { Routine, RoutineList } from "@novogent/api/schemas/routines";
import type { GalleryKey } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import {
  AlarmClock,
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarClock,
  CookingPot,
  Newspaper,
  PenLine,
  Sunrise,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import { BackButton } from "@/components/back-button";
import { BotFace } from "@/components/bot-face";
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
