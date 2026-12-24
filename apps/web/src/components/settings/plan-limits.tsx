import { planSummary, type PlanMeter } from "@novogent/core";
import {
  meterKey,
  urgentMeters,
  useAccountLimits,
  useMeterNote,
  useMeterOwner,
  useResetText,
  useWindowName,
  type AccountLimits,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useId } from "react";

import { useHomeChoice } from "@/components/roster/home-choice";

import { homeSearch } from "./model-home";
import { Gauge, PlanWindows } from "./plan-line";

/** The limits of every connected account, on one computer or on all that are online. */
function useLimits(only?: string): AccountLimits[] {
  const { options } = useHomeChoice(only ?? "primary");
  return useAccountLimits(
    [...options.values()].filter(
      (home) => !home.disabled && (only === undefined || home.value === only),
    ),
  );
}

function MeterHead({ limits, meter }: { limits: AccountLimits; meter: PlanMeter }) {
  const { service, reading } = limits;
  const note = useMeterNote()(meter, reading);
  const which = useMeterOwner()(limits, meter);
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
      <span className="min-w-0 truncate text-subhead font-medium">{service.name}</span>{" "}
      {which.length > 0 ? (
        <span className="min-w-0 truncate text-footnote text-ink-2">{which.join(" · ")}</span>
      ) : null}{" "}
      {note ? (
        <span className={cn("ms-auto text-footnote", note.warm ? "text-warning" : "text-ink-2")}>
          {note.words}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Every connected account with each window of its own plan: how much is used, how much is left and
 * when it starts again. An account opens its service in Settings. Nothing shows without one.
 */
export function PlanLimits({ home }: { home?: string }) {
  const { t } = useTranslation();
  const id = useId();
  const all = useLimits(home);
  if (all.length === 0) return null;
  return (
    <section aria-labelledby={id} data-plan-limits="" className="@container space-y-1.5">
      <h2 id={id} className="px-1 text-footnote font-medium text-ink-2">
        {t("accounts.limits.title")}
      </h2>
      <ul className="card divide-y divide-line overflow-hidden">
        {all.flatMap((limits) =>
          limits.meters.map((meter) => (
            <li key={meterKey(limits, meter)} data-plan-service={limits.service.id}>
              <Link
                to="/settings/models"
                search={{ ...homeSearch(limits.home), service: limits.service.id }}
                className="flex min-h-12 items-center gap-2 px-4 pt-2.5 pb-2 hover:bg-fill-1 focus-visible:-outline-offset-2"
              >
                <MeterHead limits={limits} meter={meter} />
                <ChevronRight aria-hidden className="-me-1 size-4 flex-none text-ink-3" />
              </Link>
              {meter.windows.length > 0 ? (
                <div className="px-4 pt-1 pb-4">
                  <PlanWindows
                    windows={meter.windows}
                    className="grid gap-x-8 gap-y-4 @md:grid-cols-2 @2xl:grid-cols-3"
                  />
                </div>
              ) : null}
            </li>
          )),
        )}
      </ul>
    </section>
  );
}

/**
 * The same limits in the workspace panel, on the frame's black: one row per account that has
 * something to say, with its tightest window, so many accounts stay a short list. A row opens the
 * service, which shows every window.
 */
export function PlanLimitsPanel({ close }: { close: () => void }) {
  const { t } = useTranslation();
  const id = useId();
  const rows = urgentMeters(useLimits());
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby={id} data-plan-limits="" className="flex-none pb-1.5">
      <h2 id={id} className="px-2 pt-1.5 pb-1 text-footnote font-medium text-ink-2">
        {t("accounts.limits.title")}
      </h2>
      {/* Five rows and a half, so the cut row shows that the list goes on. */}
      <ul className="max-h-77 overflow-y-auto overscroll-contain compact:max-h-66">
        {rows.map(({ limits, meter }) => (
          <PanelRow key={meterKey(limits, meter)} limits={limits} meter={meter} close={close} />
        ))}
      </ul>
    </section>
  );
}

function PanelRow({
  limits,
  meter,
  close,
}: {
  limits: AccountLimits;
  meter: PlanMeter;
  close: () => void;
}) {
  const { t } = useTranslation();
  const resetText = useResetText();
  const windowName = useWindowName();
  const note = useMeterNote()(meter, limits.reading);
  const which = useMeterOwner()(limits, meter);
  const { service, home } = limits;
  const tightest = planSummary(meter.windows);
  const low = tightest?.level === "low" || tightest?.level === "empty";
  const every = meter.windows
    .map((each) => `${windowName(each)}: ${t("accounts.window.left", { left: each.left })}`)
    .join(" · ");
  return (
    <li data-plan-service={service.id}>
      <Link
        to="/settings/models"
        search={{ ...homeSearch(home), service: service.id }}
        onClick={close}
        title={every || undefined}
        className="pressable flex min-h-14 flex-col justify-center gap-0.5 rounded-xl px-2 hover:bg-fill-2 focus-visible:-outline-offset-2 compact:min-h-12"
      >
        {/* The name shares its line with the short figure only: a reset time is long in many languages. */}
        <span className="flex items-baseline gap-2">
          <span
            data-plan-name=""
            className="min-w-0 flex-1 truncate text-subhead compact:text-body"
          >
            {[service.name, ...which].join(" · ")}
          </span>
          {tightest && !note?.warm ? (
            <span className="flex-none text-footnote font-medium tabular-nums">
              {t("accounts.window.left", { left: tightest.left })}
            </span>
          ) : null}
        </span>
        {note?.warm || !tightest ? (
          <span className="text-footnote text-warning">{note?.words}</span>
        ) : (
          <span className="flex items-center gap-2">
            {/* A low plan says when it starts again, any other which window is the tightest. */}
            <span className="min-w-0 flex-1 truncate text-footnote text-ink-2 first-letter:uppercase">
              {low && tightest.reset
                ? resetText(tightest.reset)
                : tightest.period
                  ? t(`accounts.window.${tightest.period}`)
                  : null}
            </span>
            <Gauge left={tightest.left} className="w-16" />
          </span>
        )}
      </Link>
    </li>
  );
}
