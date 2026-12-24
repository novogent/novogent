import { BOT_ACTION_DAYS } from "@novogent/api/schemas/actions";
import { useTranslation } from "@novogent/i18n";
import { Row, Tile } from "@novogent/ui-native/components/list";
import { History } from "lucide-react-native";

import { go } from "@/lib/go";

/** The row on a Bot's page that opens what it did. */
export function ActionsRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  return (
    <Row
      testID="bot-actions"
      leading={<Tile icon={History} />}
      title={t("actions.open", { name })}
      subtitle={t("actions.openNote", { count: BOT_ACTION_DAYS })}
      opens
      onPress={() => go(`/bots/${botId}/actions`)}
    />
  );
}
