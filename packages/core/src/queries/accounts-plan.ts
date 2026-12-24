import type { AccountsOverview, PlanWindow, Service } from "@novogent/api/schemas/accounts";
import { useTranslation } from "@novogent/i18n";
import { useQueries, useQueryClient } from "@tanstack/react-query";

import {
  daysBetween,
  planMeters,
  planSummary,
  type PlanMeter,
  type ResetWhen,
} from "../settings/plan-usage.ts";
import { useApi } from "./api.ts";
import { useFormat } from "./settings.ts";

/** "resets in 12 min", "resets 5 PM", "resets tomorrow", "resets Tue". */
export function useResetText() {
  const { t } = useTranslation();
  const format = useFormat();
  return (when: ResetWhen): string => {
    switch (when.kind) {
      case "minutes":
        return t("accounts.plan.resetsMinutes", { count: when.minutes });
      case "today":
        return t("accounts.plan.resetsToday", { time: format.time(when.at) });
      case "tomorrow":
        return t("accounts.plan.resetsTomorrow");
      case "weekday":
        return t("accounts.plan.resetsDay", { day: format.weekday(when.at) });
      case "date":
        return t("accounts.plan.resetsDay", { day: format.day(when.at) });
    }
  };
}

/** A time later today, else the weekday: when a resting service or model is back. */
export function useBackAt() {
  const format = useFormat();
  return (at: Date) => (daysBetween(new Date(), at) <= 0 ? format.time(at) : format.weekday(at));
}

/** A window's name: "This week", "Opus, this week", or Hermes's own label. */
export function useWindowName() {
  const { t } = useTranslation();
  return (w: PlanWindow) => {
    const period = w.period ? t(`accounts.window.${w.period}`) : w.label;
    if (!w.family) return period;
    return w.period ? t("accounts.window.family", { family: w.family, period }) : w.family;
  };
}

/** "Plenty left this week · resets Tue", "12% left · resets 5 PM", "All used"; null with no plan. */
export function usePlanWords() {
  const { t } = useTranslation();
  const resetText = useResetText();
  return (plan: PlanWindow[]): { words: string; left: number } | null => {
    const summary = planSummary(plan, new Date());
    if (!summary) return null;
    const lead =
      summary.level === "empty"
        ? t("accounts.plan.empty")
        : summary.level === "low"
          ? t("accounts.plan.low", { left: summary.left })
          : summary.level === "plenty"
            ? summary.period
              ? t(`accounts.plan.plenty_${summary.period}`)
              : t("accounts.plan.plenty")
            : summary.period
              ? t(`accounts.plan.some_${summary.period}`, { left: summary.left })
              : t("accounts.plan.some", { left: summary.left });
    const reset = summary.reset ? resetText(summary.reset) : null;
    return {
      words: reset ? t("accounts.plan.line", { lead, reset }) : lead,
      left: summary.left,
    };
  };
}

const EVERY = 60_000;
/** Hermes answers from its cache and reads the providers behind it, so a first answer can lack them. */
const FIRST_READS = { every: 4_000, times: 4 };

const waitsForReading = (overview: AccountsOverview | undefined) =>
  overview?.services.some(
    (service) =>
      (service.kind === "account" || service.kind === "key") &&
      planMeters(service).every((meter) => meter.state === "unknown"),
  ) ?? false;

export interface AccountLimits {
  home: string;
  /** The computer the account is signed in on, named once the workspace has several. */
  computer: string | null;
  service: Service;
  meters: PlanMeter[];
  /** The first readings are still coming, so an account without limits may yet report them. */
  reading: boolean;
}

/** The limits of every connected account on `homes`, the computers that are online. */
export function useAccountLimits(
  homes: readonly { value: string; label: string }[],
): AccountLimits[] {
  const { orpc } = useApi();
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
export function useMeterNote() {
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

/** Which account and computer a meter is of, where the service's name alone does not say. */
export function useMeterOwner() {
  const { t } = useTranslation();
  return ({ computer }: AccountLimits, meter: PlanMeter): string[] => [
    ...(meter.account === null ? [] : [t("accounts.service.accountName", { n: meter.account })]),
    ...(computer ? [computer] : []),
  ];
}

export const meterKey = ({ home, service }: AccountLimits, meter: PlanMeter) =>
  `${home}/${service.id}/${meter.account ?? 0}`;

const urgency = ({ state, windows }: PlanMeter) =>
  state === "unavailable" || state === "limited" ? -1 : (planSummary(windows)?.left ?? 100);

/** One row per account with something to say: signed out or at a limit first, then the least left. */
export const urgentMeters = (all: readonly AccountLimits[]) =>
  all
    .flatMap((limits) => limits.meters.map((meter) => ({ limits, meter })))
    .filter(({ meter }) => meter.state !== "unknown")
    .sort((a, b) => urgency(a.meter) - urgency(b.meter));
