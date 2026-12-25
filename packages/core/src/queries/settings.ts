import type { Permission } from "@novogent/api/schemas/people";
import { joinList, useTranslation } from "@novogent/i18n";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";

import { readinessGroups } from "../onboarding/readiness.ts";
import { dateFormat, deviceZone, zoneCity } from "../index.ts";
import { hostOf } from "../server-address.ts";
import { RELEASES, whatsNewFor, type Release } from "../settings/whats-new.ts";
import { useApi } from "./api.ts";
import { useCompanyZone, useServerZone } from "./clock.ts";

const quietly = { meta: { ownErrorState: true } } as const;

/** Byte sizes and times as the reader's language writes them ("17,3 GB", "17:00", "Sal"). */
export function useFormat() {
  const { i18n } = useTranslation();
  const locale = i18n.language;
  return useMemo(() => {
    const gb = new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "gigabyte",
      maximumFractionDigits: 1,
    });
    const mb = new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "megabyte",
      maximumFractionDigits: 0,
    });
    const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
    const time = dateFormat(locale, { hour: "numeric", minute: "2-digit" });
    const weekday = dateFormat(locale, { weekday: "short" });
    const day = dateFormat(locale, { month: "short", day: "numeric" });
    return {
      /** Bytes as gigabytes, or megabytes under one gigabyte. */
      bytes: (bytes: number) =>
        bytes >= 1e9 ? gb.format(bytes / 1e9) : mb.format(Math.max(0, bytes) / 1e6),
      megabytes: (value: number) => (value >= 1000 ? gb.format(value / 1000) : mb.format(value)),
      percent: (fraction: number) => percent.format(fraction),
      time: (at: Date) => time.format(at),
      weekday: (at: Date) => weekday.format(at),
      day: (at: Date) => day.format(at),
    };
  }, [locale]);
}

/** What the person may do in the installation, and whether that is known yet. */
export function useAccessStatus() {
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), ...quietly });
  return {
    isPending: access.isPending,
    data: access.data,
    /** It could not be read, which is not the same as not being an owner. */
    unread: access.isError && !access.data,
    retry: () => void access.refetch(),
    owner: access.data?.superadmin === true,
    /** Whether the person may do this in the workspace; an owner may do all of it. */
    may: (permission: Permission) => access.data?.permissions[permission] === true,
  };
}

/** The setup page: what the installation still needs, in groups, and the main Bot that helps with it. */
export function useReadiness() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  const readiness = useQuery({ ...orpc.setup.readiness.queryOptions(), ...quietly });
  const main = readiness.data?.main ?? null;
  return {
    readiness,
    owner,
    main,
    mainName: main?.name ?? t("settings.mainBot.fallback"),
    groups: readiness.data ? readinessGroups(readiness.data.items) : null,
  };
}

export type HealthTone = "success" | "warning" | "danger";

/**
 * How the server is doing, in words and a tone: well, something that needs a look, or Hermes out of
 * reach; null until it answers.
 */
export function useServerHealth(): { tone: HealthTone; words: string } | null {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const server = useQuery({ ...orpc.settings.server.queryOptions(), retry: 1, ...quietly });
  if (server.isError) return { tone: "danger", words: t("settings.index.serverUnreachable") };
  if (!server.data) return null;
  return server.data.healthy
    ? { tone: "success", words: t("settings.index.serverHealthy") }
    : { tone: "warning", words: t("settings.index.serverDegraded") };
}

// Where each section of Settings stands, for its row; null until that is known.

export function useSetupDetail(): string | null {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const readiness = useQuery({ ...orpc.setup.readiness.queryOptions(), ...quietly });
  if (!readiness.data) return null;
  const todo = readinessGroups(readiness.data.items).todo.length;
  return todo === 0 ? t("readiness.states.ready") : t("readiness.todo", { count: todo });
}

export function useModelsDetail(): string | null {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const overview = useQuery({
    ...orpc.accounts.overview.queryOptions({ input: { home: "primary" } }),
    retry: false,
    ...quietly,
  });
  const count = overview.data?.services.length;
  if (count === undefined) return null;
  return count === 0 ? t("settings.rows.modelsNone") : t("settings.index.services", { count });
}

/** Minutes from midnight as the reader's language writes a time of day; the zone plays no part. */
export function useMinutesClock(): (minutes: number) => string {
  const { i18n } = useTranslation();
  const locale = i18n.language;
  return useMemo(() => {
    const clock = new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    });
    return (minutes) => clock.format(Date.UTC(2000, 0, 1, 0, minutes));
  }, [locale]);
}

export function useQuietDetail(): string | null {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const show = useMinutesClock();
  const overview = useQuery({
    ...orpc.notifications.overview.queryOptions({ input: {} }),
    ...quietly,
  });
  const quiet = overview.data?.quietHours;
  return quiet
    ? t("settings.index.quiet", { start: show(quiet.start), end: show(quiet.end) })
    : null;
}

export function useRemoteAccessDetail(): string | null {
  const { orpc } = useApi();
  const status = useQuery({ ...orpc.remoteAccess.status.queryOptions(), retry: false, ...quietly });
  const address = status.data
    ? status.data.installed
      ? status.data.url
      : status.data.addresses[0]
    : undefined;
  return address ? hostOf(address) : null;
}

export function useBackupsDetail(): string | null {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const backups = useQuery({ ...orpc.backups.status.queryOptions(), retry: false, ...quietly });
  if (!backups.data?.available) return null;
  return backups.data.on ? t("settings.rows.backupsOn") : t("settings.rows.backupsOff");
}

export function useAboutDetail(): string | null {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const about = useQuery({ ...orpc.settings.about.queryOptions(), ...quietly });
  return about.data ? t("settings.index.version", { version: about.data.novogentVersion }) : null;
}

/** How far a zone's clock is from UTC now, as the language writes it ("GMT+3"). */
export function zoneOffset(zone: string, locale: string): string {
  try {
    const parts = new Intl.DateTimeFormat(locale, {
      timeZone: zone,
      timeZoneName: "shortOffset",
    }).formatToParts();
    return parts.find((part) => part.type === "timeZoneName")?.value ?? "";
  } catch {
    return "";
  }
}

export interface ZoneOption {
  value: string;
  label: string;
  detail: string;
}

/**
 * Every zone to choose from, `first` ones on top with their notes, the others by city. `names` are
 * the zones this runtime knows.
 */
function useZoneOptions(
  names: readonly string[],
  first: { zone: string; note: string },
  chosen: string | null,
): ZoneOption[] {
  const { i18n } = useTranslation();
  const locale = i18n.language;
  const { zone: top, note } = first;
  return useMemo(() => {
    const known = new Set([...names, deviceZone()]);
    if (chosen) known.add(chosen);
    known.delete(top);
    const option = (zone: string, said?: string): ZoneOption => ({
      value: zone,
      label: zoneCity(zone),
      detail: [said, zone.replaceAll("_", " "), zoneOffset(zone, locale)]
        .filter(Boolean)
        .join(" · "),
    });
    return [
      option(top, note),
      ...[...known]
        .map((zone) => option(zone))
        .sort((a, b) => a.label.localeCompare(b.label, locale)),
    ];
  }, [names, top, note, locale, chosen]);
}

/** The choice that follows the device, kept as no choice in the account. */
const DEVICE = "device";

/** The clocks a person can read by, the device's own first; `setting` is null while it follows it. */
export function usePersonZones(names: readonly string[], setting: string | null) {
  const { t, i18n } = useTranslation();
  const company = useCompanyZone();
  const zones = useZoneOptions(
    names,
    { zone: company, note: t("settings.timeZone.company") },
    setting,
  );
  const device = deviceZone();
  return {
    value: setting ?? DEVICE,
    options: [
      {
        value: DEVICE,
        label: t("settings.timeZone.device", { zone: zoneCity(device) }),
        detail: zoneOffset(device, i18n.language),
      },
      ...zones,
    ],
    /** What the account keeps for a picked option. */
    settingOf: (value: string): string | null => (value === DEVICE ? null : value),
  };
}

/** The owner's choice of the clock the company's weeks and new routines are on. */
export function useCompanyZoneChoice(names: readonly string[]) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const company = useCompanyZone();
  const options = useZoneOptions(
    names,
    { zone: useServerZone(), note: t("settings.timeZone.server") },
    company,
  );
  const save = useMutation(
    orpc.company.setTimeZone.mutationOptions({
      onSuccess: (clock) => {
        queryClient.setQueryData(orpc.settings.clock.queryKey(), clock);
        // The weeks start on another clock now, and Novogent's reviews moved with it.
        for (const queryKey of [orpc.reports.key(), orpc.goals.key(), orpc.routines.key()])
          void queryClient.invalidateQueries({ queryKey });
      },
      onError: () => tell({ tone: "error", text: t("settings.company.timeZoneFailed") }),
    }),
  );
  return {
    value: save.isPending ? save.variables.timeZone : company,
    options,
    busy: save.isPending,
    set: (timeZone: string) => save.mutate({ timeZone }),
  };
}

/** The Bots, the people and the teams of the company, counted and named once they are known. */
export function useCompanyContents() {
  const { i18n } = useTranslation();
  const { orpc } = useApi();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), ...quietly });
  const chart = useQuery({ ...orpc.organization.chart.queryOptions(), ...quietly });
  const members = chart.data?.members ?? [];
  const named = (names: string[]) =>
    names.length > 0 ? joinList(names, i18n.language) : undefined;
  const people = members.filter((member) => member.kind === "person");
  // Each team is named by who leads it.
  const leads = (chart.data?.teams ?? []).flatMap((key) =>
    members.filter((member) => member.key === key).map((member) => member.name),
  );
  return {
    bots: { count: bots.data?.length },
    people: {
      count: chart.data ? people.length : undefined,
      names: named(people.map((member) => member.name)),
    },
    teams: { count: chart.data?.teams.length, names: named(leads) },
  };
}

/** This month's spend and the company's monthly limit, as `money` writes cents. */
export function useCompanySpending(money: (cents: number) => string) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), ...quietly });
  if (!budget.data) return { limit: undefined, spent: undefined };
  const rule = budget.data.rules.find((each) => each.botId === null);
  const cents = Math.round(budget.data.spent * 100);
  const share = rule && rule.limitCents > 0 ? Math.round((cents / rule.limitCents) * 100) : null;
  return {
    limit: rule ? money(rule.limitCents) : t("settings.company.noLimit"),
    spent:
      share === null
        ? money(cents)
        : t("settings.company.spentShare", { spent: money(cents), share }),
  };
}

const CHANGES_PAGE = 30;

/** Every company-layer change with who made it, newest first (ADR-004); only an owner reads it. */
export function useChangeLog(owner: boolean) {
  const { orpc } = useApi();
  const log = useInfiniteQuery({
    ...orpc.company.audit.infiniteOptions({
      input: (cursor: string | undefined) => ({ cursor, limit: CHANGES_PAGE }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    enabled: owner,
    ...quietly,
  });
  return { log, entries: log.data?.pages.flatMap((page) => page.entries) ?? [] };
}

/** The notes of the running version, for the About page to open again. */
export function currentRelease(version: string): Release[] {
  return RELEASES.filter((release) => release.version === version);
}

/**
 * The notes to show once after Novogent was updated, on whichever device the person uses next. A
 * first visit, or an update whose releases brought no notes, is recorded as read in silence.
 */
export function useWhatsNew() {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const state = useQuery({
    ...orpc.settings.whatsNew.queryOptions(),
    staleTime: Number.POSITIVE_INFINITY,
    ...quietly,
  });
  const { mutate } = useMutation({
    ...orpc.settings.markWhatsNew.mutationOptions(),
    onSuccess: (read) => queryClient.setQueryData(orpc.settings.whatsNew.queryKey(), read),
  });
  const [open, setOpen] = useState(true);
  const marked = useRef(false);
  const current = state.data?.current;
  const unread = state.data ? whatsNewFor(state.data.current, state.data.seen) : null;
  const silent = unread?.mark ?? false;

  useEffect(() => {
    if (!current || !silent || marked.current) return;
    marked.current = true;
    mutate({ version: current });
  }, [current, silent, mutate]);

  if (!current || !unread || unread.releases.length === 0) return null;
  return {
    open,
    releases: unread.releases,
    close: () => {
      setOpen(false);
      if (marked.current) return;
      marked.current = true;
      mutate({ version: current });
    },
  };
}
