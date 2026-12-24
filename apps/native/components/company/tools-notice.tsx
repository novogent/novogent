import { useBotTools } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Tile } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { Building2 } from "lucide-react-native";
import { View } from "react-native";

import { useBotRights } from "@/components/bot-page/rights";

/**
 * On a Bot's page, a Bot the server could not give Novogent's Hermes plugin by itself: it works
 * outside the company layer (no operating policy, no company tools) until it is brought in. Nothing
 * shows while the answer is unknown, or for a Bot whose plugin somebody turned off in Hermes.
 */
export function CompanyToolsNotice({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const owner = useBotRights(botId).may("owner");
  const { outside, join, busy } = useBotTools(botId, name);
  if (!outside) return null;
  return (
    <View testID="company-tools-off" className="gap-3 rounded-3xl bg-elevated p-4 shadow-card">
      <View className="flex-row items-center gap-3">
        <Tile icon={Building2} />
        <View className="flex-1">
          <Text size="subhead" strong accessibilityRole="header">
            {t("company.botTools.off", { name })}
          </Text>
          <Text size="footnote" tone="ink-2">
            {t("company.botTools.offDetail")}
          </Text>
        </View>
      </View>
      {owner ? (
        <Button testID="join-company" variant="primary" busy={busy} onPress={join}>
          {t("company.botTools.turnOn")}
        </Button>
      ) : null}
    </View>
  );
}
