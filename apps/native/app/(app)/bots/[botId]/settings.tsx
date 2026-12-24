import { useKnownSettings } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Loaded } from "@novogent/ui-native/components/states";
import { useLocalSearchParams } from "expo-router";
import { History } from "lucide-react-native";

import { BotGate } from "@/components/bot-page/rights";
import { AdvancedSettings } from "@/components/bot-page/settings/advanced";
import { PlainSettings } from "@/components/bot-page/settings/plain";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { go } from "@/lib/go";

/** How one Bot works, for an owner. */
export default function BotSettingsRoute() {
  const { botId } = useLocalSearchParams<{ botId: string }>();
  return (
    <BotGate botId={botId} need="owner">
      <BotSettings key={botId} botId={botId} />
    </BotGate>
  );
}

/** How one Bot works, as Hermes's own settings of it: the few a person would change, then the rest. */
function BotSettings({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const list = useKnownSettings(botId);
  return (
    <BotSubpage
      botId={botId}
      title={t("botSettings.title", { name })}
      intro={t("botSettings.intro")}
    >
      <Loaded query={list} failed={t("botSettings.loadError")} rows={6}>
        {(data) => (
          <>
            <PlainSettings botId={botId} settings={data.settings} />
            <ListGroup>
              <Row
                testID="settings-changes"
                leading={<Tile icon={History} />}
                title={t("botSettings.changes")}
                opens
                onPress={() => go("/settings/changes")}
              />
            </ListGroup>
            <AdvancedSettings botId={botId} />
          </>
        )}
      </Loaded>
    </BotSubpage>
  );
}
