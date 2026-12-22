import { deviceZone, setReaderZone, zoneCity, type AppearanceState } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Select, type SelectOption } from "@novogent/ui/components/select";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";

import { useShell } from "@/components/shell/shell-context";
import { useServerZone } from "@/lib/server-clock";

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

/** The clock the person reads and types times on, kept in their account, on their account page. */
export function TimeZoneChoice() {
  const { t, i18n } = useTranslation();
  const { timeZone } = useShell();
  const server = useServerZone();
  const locale = i18n.language;
  const options = useMemo((): SelectOption<string>[] => {
    const device = deviceZone();
    const known = new Set([...Intl.supportedValuesOf("timeZone"), device]);
    if (timeZone.setting) known.add(timeZone.setting);
    known.delete(server);
    const option = (zone: string, note?: string) => ({
      value: zone,
      label: zoneCity(zone),
      detail: [note, zone.replaceAll("_", " "), offsetOf(zone, locale)].filter(Boolean).join(" · "),
    });
    return [
      {
        value: DEVICE,
        label: t("settings.timeZone.device", { zone: zoneCity(device) }),
        detail: offsetOf(device, locale),
      },
      option(server, t("settings.timeZone.server")),
      ...[...known]
        .map((zone) => option(zone))
        .sort((a, b) => a.label.localeCompare(b.label, locale)),
    ];
  }, [t, locale, server, timeZone.setting]);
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
