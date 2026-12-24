import { useCompanyZoneChoice, usePersonZones } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { useShell } from "@/components/shell/shell-context";

import { ZONE_NAMES } from "./zone-names";

/** The zones this phone's engine knows, or the kept list where it cannot name them. */
const names: readonly string[] =
  typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ZONE_NAMES;

/** The clock the person reads and types times on, kept in their account. */
export function TimeZoneChoice() {
  const { t } = useTranslation();
  const { appearance, update } = useShell().appearance;
  const zones = usePersonZones(names, appearance.timeZone);
  return (
    <View className="gap-1.5 px-4 py-2">
      <Select
        testID="settings-time-zone"
        label={t("settings.timeZone.title")}
        value={zones.value}
        options={zones.options}
        onChange={(value) => update({ timeZone: zones.settingOf(value) })}
      />
      <Text size="footnote" tone="ink-2">
        {t("settings.timeZone.note")}
      </Text>
    </View>
  );
}

/** The owner's choice of the clock the company's weeks and new routines are on. */
export function CompanyTimeZone() {
  const { t } = useTranslation();
  const zones = useCompanyZoneChoice(names);
  return (
    <ListGroup>
      <View className="gap-1.5 px-4 py-2">
        <Select
          testID="company-time-zone"
          label={t("settings.company.timeZone")}
          value={zones.value}
          options={zones.options}
          disabled={zones.busy}
          onChange={zones.set}
        />
        <Text size="footnote" tone="ink-2">
          {t("settings.company.timeZoneNote")}
        </Text>
      </View>
    </ListGroup>
  );
}
