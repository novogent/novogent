import { useTranslation } from "@novogent/i18n";
import { Row, Tile } from "@novogent/ui-native/components/list";
import { SlidersHorizontal } from "lucide-react-native";

import { go } from "@/lib/go";

/** The row on a Bot's page that opens how it works: its limits, speed and the rest of Hermes. */
export function SettingsRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  return (
    <Row
      testID="bot-settings"
      leading={<Tile icon={SlidersHorizontal} />}
      title={t("botSettings.row", { name })}
      subtitle={t("botSettings.rowNote")}
      opens
      onPress={() => go(`/bots/${botId}/settings`)}
    />
  );
}
