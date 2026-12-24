import { deviceZone, setReaderZone, zoneCity, type AppearanceState } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Select, type SelectOption } from "@novogent/ui/components/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { toast } from "sonner";

import { useShell } from "@/components/shell/shell-context";
import { ListGroup, Row } from "@/components/settings/list";
import { useCompanyZone, useServerZone } from "@novogent/core/queries";
import { orpc } from "@/utils/orpc";

/** The choice that follows the device, kept as no choice in the account. */
const DEVICE = "device";

/**
 * Puts the app on the clock the person reads by: the zone in their account, else this device's,
 * looked at again each time the app comes to the front, since a device travels. The account learns
 * the device's zone, for what the server does by the person's clock while no app is open.
 */
export function useReaderZone(
  { appearance, loaded, update }: AppearanceState,
  visible: boolean,
): void {
  const { timeZone, deviceTimeZone } = appearance;
  // Told once per visit: a zone the server refuses would otherwise be sent without end.
  const told = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (visible) setReaderZone(timeZone);
  }, [visible, timeZone]);
  useEffect(() => {
    if (!visible) told.current = null;
    if (!visible || !loaded) return;
    const device = deviceZone();
    if (device === deviceTimeZone || told.current === device) return;
    told.current = device;
    update({ deviceTimeZone: device });
  }, [visible, loaded, deviceTimeZone, update]);
}

/** How far a zone's clock is from UTC now, as the language writes it ("GMT+3"). */
function offsetOf(zone: string, locale: string): string {
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    timeZoneName: "shortOffset",
  }).formatToParts();
  return parts.find((part) => part.type === "timeZoneName")?.value ?? "";
}

/** Every zone to choose from, `first` ones on top with their notes, the others by city. */
function useZoneOptions(first: { zone: string; note: string }[], chosen: string | null) {
  const { i18n } = useTranslation();
  const locale = i18n.language;
  const key = JSON.stringify(first);
  return useMemo((): SelectOption<string>[] => {
    const top = JSON.parse(key) as typeof first;
    const known = new Set([...Intl.supportedValuesOf("timeZone"), deviceZone()]);
    if (chosen) known.add(chosen);
    for (const { zone } of top) known.delete(zone);
    const option = (zone: string, note?: string) => ({
      value: zone,
      label: zoneCity(zone),
      detail: [note, zone.replaceAll("_", " "), offsetOf(zone, locale)].filter(Boolean).join(" · "),
    });
    return [
      ...top.map(({ zone, note }) => option(zone, note)),
      ...[...known]
        .map((zone) => option(zone))
        .sort((a, b) => a.label.localeCompare(b.label, locale)),
    ];
  }, [key, locale, chosen]);
}

/** The clock the person reads and types times on, kept in their account, on their account page. */
export function TimeZoneChoice() {
  const { t, i18n } = useTranslation();
  const { timeZone } = useShell();
  const company = useCompanyZone();
  const zones = useZoneOptions(
    [{ zone: company, note: t("settings.timeZone.company") }],
    timeZone.setting,
  );
  const device = deviceZone();
  const options = [
    {
      value: DEVICE,
      label: t("settings.timeZone.device", { zone: zoneCity(device) }),
      detail: offsetOf(device, i18n.language),
    },
    ...zones,
  ];
  return (
    <Select
      aria-label={t("settings.timeZone.title")}
      name="timeZone"
      value={timeZone.setting ?? DEVICE}
      onValueChange={(value) => timeZone.set(value === DEVICE ? null : value)}
      options={options}
      className="w-52 shrink-0 rounded-full"
    />
  );
}

/** The owner's choice of the clock the company's weeks and new routines are on. */
export function CompanyTimeZone() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const company = useCompanyZone();
  const options = useZoneOptions(
    [{ zone: useServerZone(), note: t("settings.timeZone.server") }],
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
      onError: () => toast.error(t("settings.company.timeZoneFailed")),
    }),
  );
  return (
    <ListGroup>
      <Row
        id="company-time-zone"
        title={t("settings.company.timeZone")}
        subtitle={t("settings.company.timeZoneNote")}
        wrap
        trailing={
          <Select
            aria-label={t("settings.company.timeZone")}
            name="companyTimeZone"
            value={save.isPending ? save.variables.timeZone : company}
            onValueChange={(timeZone) => save.mutate({ timeZone })}
            disabled={save.isPending}
            options={options}
            className="w-52 shrink-0 rounded-full"
          />
        }
      />
    </ListGroup>
  );
}
