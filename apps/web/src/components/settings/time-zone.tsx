import { deviceZone, setReaderZone, type AppearanceState } from "@novogent/core";
import { useCompanyZoneChoice, usePersonZones } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Select } from "@novogent/ui/components/select";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";

import { ListGroup, Row } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";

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

const useZoneNames = () => useMemo(() => Intl.supportedValuesOf("timeZone"), []);

/** The clock the person reads and types times on, kept in their account, on their account page. */
export function TimeZoneChoice() {
  const { t } = useTranslation();
  const { timeZone } = useShell();
  const zones = usePersonZones(useZoneNames(), timeZone.setting);
  return (
    <Select
      aria-label={t("settings.timeZone.title")}
      name="timeZone"
      value={zones.value}
      onValueChange={(value) => timeZone.set(zones.settingOf(value))}
      options={zones.options}
      className="w-52 shrink-0 rounded-full"
    />
  );
}

/** The owner's choice of the clock the company's weeks and new routines are on. */
export function CompanyTimeZone() {
  const { t } = useTranslation();
  const zones = useCompanyZoneChoice(useZoneNames());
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
            value={zones.value}
            onValueChange={zones.set}
            disabled={zones.busy}
            options={zones.options}
            className="w-52 shrink-0 rounded-full"
          />
        }
      />
    </ListGroup>
  );
}
