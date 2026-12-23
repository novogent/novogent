import type { AccountsOverview, Service } from "@novogent/api/schemas/accounts";
import { planMeters, planSummary, type PlanMeter } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useId } from "react";

import { useHomeChoice } from "@/components/roster/home-choice";
import { orpc } from "@/utils/orpc";

import { homeSearch } from "./model-home";
import { Gauge, PlanWindows, useBackAt, useResetText, useWindowName } from "./plan-line";

const EVERY = 60_000;
/** Hermes answers from its cache and reads the providers behind it, so a first answer can lack them. */
const FIRST_READS = { every: 4_000, times: 4 };

const waitsForReading = (overview: AccountsOverview | undefined) =>
  overview?.services.some(
    (service) =>
      (service.kind === "account" || service.kind === "key") &&
      planMeters(service).every((meter) => meter.state === "unknown"),
  ) ?? false;

interface Limits {
  home: string;
  /** The computer the account is signed in on, named once the workspace has several. */
  computer: string | null;
  service: Service;
  meters: PlanMeter[];
  /** The first readings are still coming, so an account without limits may yet report them. */
  reading: boolean;
}

/** The limits of every connected account, on one computer or on all that are online. */
function useLimits(only?: string): Limits[] {
  const { options } = useHomeChoice(only ?? "primary");
  const homes = [...options.values()].filter(
    (home) => !home.disabled && (only === undefined || home.value === only),
  );
  const queryClient = useQueryClient();
  const answers = useQueries({
    queries: homes.map((home) => ({
      ...orpc.accounts.overview.queryOptions({ input: { home: home.value } }),
      staleTime: EVERY,
      refetchInterval: (query: {
        state: { data?: AccountsOverview | undefined; dataUpdateCount: number };
      }) =>
        query.state.dataUpdateCount < FIRST_READS.times && waitsForReading(query.state.data)
          ? FIRST_READS.every
          : EVERY,
      meta: { ownErrorState: true },
    })),
  });
  return homes.flatMap((home, index) => {
    const answer = answers[index];
    const { queryKey } = orpc.accounts.overview.queryOptions({ input: { home: home.value } });
    // Reading `dataUpdatedAt` renders again after an answer that changed nothing, so this ends.
    const reading =
      !!answer?.dataUpdatedAt &&
      (queryClient.getQueryState(queryKey)?.dataUpdateCount ?? 0) < FIRST_READS.times;
    const computer = homes.length > 1 ? home.label : null;
    return (answer?.data?.services ?? []).flatMap((service) => {
      const meters = planMeters(service);
      return meters.length > 0 ? [{ home: home.value, computer, service, meters, reading }] : [];
    });
  });
}

/** What stands beside an account's name: its limit, its sign-in, or how old the reading is. */
function useMeterNote() {
  const { t } = useTranslation();
  const backAt = useBackAt();
  return (meter: PlanMeter, reading: boolean): { words: string; warm: boolean } | null => {
    if (meter.state === "limited" || meter.state === "unavailable") {
      const state = t(`accounts.service.accountState.${meter.state}`);
      const back =
        meter.state === "limited" && meter.backAt
          ? t("accounts.service.backOn", { time: backAt(meter.backAt) })
          : null;
      return {
        words: back ? t("accounts.plan.line", { lead: state, reset: back }) : state,
        warm: true,
      };
    }
    if (meter.state === "unknown")
      return {
        words: t(reading ? "accounts.limits.reading" : "accounts.service.accountState.unknown"),
        warm: false,
      };
    return meter.readAt
      ? { words: t("accounts.limits.readAt", { time: backAt(meter.readAt) }), warm: false }
      : null;
  };
}

function MeterHead({
  limits: { service, computer, reading },
  meter,
}: {
  limits: Limits;
  meter: PlanMeter;
}) {
  const { t } = useTranslation();
  const note = useMeterNote()(meter, reading);
  const which = [
    meter.account === null ? null : t("accounts.service.accountName", { n: meter.account }),
    computer,
  ].filter(Boolean);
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

const meterKey = ({ home, service }: Limits, meter: PlanMeter) =>
  `${home}/${service.id}/${meter.account ?? 0}`;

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

/** Accounts that need attention first: signed out or at a limit, then the least left. */
const urgency = ({ state, windows }: PlanMeter) =>
  state === "unavailable" || state === "limited" ? -1 : (planSummary(windows)?.left ?? 100);

/**
 * The same limits in the workspace panel, on the frame's black: one row per account that has
 * something to say, with its tightest window, so many accounts stay a short list. A row opens the
 * service, which shows every window.
 */
export function PlanLimitsPanel({ close }: { close: () => void }) {
  const { t } = useTranslation();
  const id = useId();
  const rows = useLimits()
    .flatMap((limits) => limits.meters.map((meter) => ({ limits, meter })))
    .filter(({ meter }) => meter.state !== "unknown")
    .sort((a, b) => urgency(a.meter) - urgency(b.meter));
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
  limits: Limits;
  meter: PlanMeter;
  close: () => void;
}) {
  const { t } = useTranslation();
  const resetText = useResetText();
  const windowName = useWindowName();
  const note = useMeterNote()(meter, limits.reading);
  const { service, home, computer } = limits;
  const which = [
    meter.account === null ? null : t("accounts.service.accountName", { n: meter.account }),
    computer,
  ].filter(Boolean);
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
