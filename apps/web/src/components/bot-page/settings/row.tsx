import { useTranslation } from "@novogent/i18n";
import { SlidersHorizontal } from "lucide-react";

import { LinkRow, Tile } from "@/components/settings/list";

/** The row on a Bot's page that opens how it works: its limits, speed and the rest of Hermes. */
export function SettingsRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  return (
    <LinkRow
      to="/bots/$botId/settings"
      params={{ botId }}
      icon={
        <Tile>
          <SlidersHorizontal />
        </Tile>
      }
      title={t("botSettings.row", { name })}
      detail={t("botSettings.rowNote")}
    />
  );
}
