import type { AutonomyScope } from "@novogent/api/schemas/autonomy";
import { useAutonomy } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Select } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

/** How far one Bot or a lead's team decides alone, for an owner to choose. */
export function AutonomyField({ scope }: { scope: AutonomyScope }) {
  const { t } = useTranslation();
  const { ready, value, options, hint, choose } = useAutonomy(scope);
  return (
    <View className="gap-1.5">
      <Select
        testID={scope.team ? "team-autonomy" : "bot-autonomy"}
        label={t(scope.team ? "company.autonomy.teamTitle" : "company.autonomy.title")}
        value={value}
        options={options}
        disabled={!ready}
        onChange={choose}
      />
      <Text size="footnote" tone="ink-2">
        {hint}
      </Text>
    </View>
  );
}
