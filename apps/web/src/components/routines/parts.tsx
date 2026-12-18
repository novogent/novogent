import type { Routine } from "@novogent/api/schemas/routines";
import type { GalleryKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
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

import { PausedNotice } from "@/components/company/pause";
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

/**
 * What holds every routine, over a list of routines or one routine: the company's pause, which a
 * member resumes here, and Hermes's scheduler stopped on the server.
 */
export function RoutinesHeld({ running }: { running: boolean }) {
  return (
    <>
      <PausedNotice />
      {running ? null : <SchedulerStopped />}
    </>
  );
}

/** Hermes's scheduler has stopped: nothing runs on time until the operator starts it again. */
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
